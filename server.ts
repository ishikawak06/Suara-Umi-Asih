import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  applyPronunciationDictionary,
  buildVoiceDesignStylePrompt,
  detectLanguageMix,
  parseScriptTimeline,
} from './src/utils/scriptProcessor.ts';
import type {
  GeminiVoiceName,
  LanguageMode,
  PronunciationEntry,
  VoiceProfile,
  VoiceSettings,
} from './src/types/studio.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY is not configured in environment variables.');
  }
  return key;
}

let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;

function getAi(): GoogleGenAI {
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: getApiKey(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

function getTtsAi(): GoogleGenAI {
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey: getApiKey(),
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

function normalizeGeminiVoiceName(name: string | undefined): GeminiVoiceName {
  const allowed: GeminiVoiceName[] = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
  if (name && allowed.includes(name as GeminiVoiceName)) {
    return name as GeminiVoiceName;
  }
  return 'Kore';
}

const PRIMARY_TTS_MODEL = 'gemini-3.8-flash-tts';
const FALLBACK_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
let primaryTtsCooldownUntil = 0;

function isQuotaOrRateLimitError(raw: string): boolean {
  return /429|RESOURCE_EXHAUSTED|quota|rate[- ]?limit|Too Many Requests/i.test(raw);
}

function parseUpstreamGeminiError(
  err: unknown,
  fallbackMessage: string,
): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || fallbackMessage);
  if (isQuotaOrRateLimitError(raw)) {
    return {
      status: 429,
      message: 'Kuota API Gemini sedang mencapai batas sementara. Silakan tunggu sebentar lalu coba lagi.',
    };
  }
  try {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; message?: string };
        message?: string;
      };
      const nestedMsg = parsed?.error?.message || parsed?.message;
      const code = parsed?.error?.code;
      if (nestedMsg) {
        return {
          status: code && code >= 400 && code < 600 ? code : 500,
          message: nestedMsg,
        };
      }
    }
  } catch {
    // Keep raw message if not JSON
  }
  return { status: 500, message: raw || fallbackMessage };
}

async function synthesizeSpeechSegment(params: {
  ttsAi: GoogleGenAI;
  speechText: string;
  stylePrompt: string;
  baseVoice: GeminiVoiceName;
}): Promise<{ base64Audio: string; modelUsed: string }> {
  const { ttsAi, speechText, stylePrompt, baseVoice } = params;
  const usePrimary = Date.now() >= primaryTtsCooldownUntil;
  const modelsToTry = usePrimary
    ? [PRIMARY_TTS_MODEL, FALLBACK_TTS_MODEL]
    : [FALLBACK_TTS_MODEL, PRIMARY_TTS_MODEL];

  let lastError: unknown = null;

  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    try {
      const ttsResponse = await ttsAi.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: speechText,
                speechMetadata: {
                  style: stylePrompt,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: baseVoice },
            },
          },
        },
      });

      const base64Audio =
        ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        throw new Error('Model TTS tidak mengembalikan data audio.');
      }

      return { base64Audio, modelUsed: model };
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err || '');
      if (model === PRIMARY_TTS_MODEL && isQuotaOrRateLimitError(errMsg)) {
        primaryTtsCooldownUntil = Date.now() + 10 * 60 * 1000;
      }
      const hasFallback = i < modelsToTry.length - 1;
      if (!hasFallback) {
        throw err;
      }
    }
  }

  throw lastError ?? new Error('Gagal menghasilkan audio TTS.');
}

function resolveAudioBufferFromPayload(body: {
  audioBase64?: string;
  mimeType?: string;
  useSampleAsset?: boolean;
}): { base64: string; mimeType: string } {
  if (body.useSampleAsset) {
    const samplePath = path.join(__dirname, 'public', 'assets', 'aistudio', 'My_Video_1b31ab36.mp3');
    if (!fs.existsSync(samplePath)) {
      throw new Error('Sample reference audio file not found on server.');
    }
    const buf = fs.readFileSync(samplePath);
    return {
      base64: buf.toString('base64'),
      mimeType: 'audio/mp3',
    };
  }
  if (!body.audioBase64) {
    throw new Error('Audio data is required.');
  }
  const cleanBase64 = body.audioBase64.includes(',')
    ? body.audioBase64.split(',')[1]
    : body.audioBase64;
  return {
    base64: cleanBase64,
    mimeType: body.mimeType || 'audio/wav',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // 1. Analyze reference audio for accurate Voice Cloning DNA
  app.post('/api/voice/analyze', async (req, res) => {
    try {
      const { audioBase64, mimeType, useSampleAsset, customName } = req.body ?? {};
      const audio = resolveAudioBufferFromPayload({ audioBase64, mimeType, useSampleAsset });
      const ai = getAi();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: audio.mimeType,
                data: audio.base64,
              },
            },
            {
              text:
                'Listen carefully to this speaker reference recording. Analyze their vocal timbre, pitch range, speaking pace, warmth, breathiness, accent (Indonesian / English / bilingual), and emotional delivery. ' +
                'Pick the closest base voice from: Kore (warm expressive female), Zephyr (clear bright female), Charon (calm deep male), Puck (energetic lively male), Fenrir (bold resonant male). ' +
                'Write a highly specific Voice Design stylePrompt so a TTS model can reproduce this exact voice persona naturally and consistently across Indonesian and English.',
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              gender: { type: Type.STRING, enum: ['female', 'male', 'neutral'] },
              baseVoiceName: {
                type: Type.STRING,
                enum: ['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'],
              },
              languages: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              pitchDescriptor: { type: Type.STRING },
              paceDescriptor: { type: Type.STRING },
              acousticSummary: { type: Type.STRING },
              stylePrompt: { type: Type.STRING },
            },
            required: [
              'transcript',
              'gender',
              'baseVoiceName',
              'languages',
              'pitchDescriptor',
              'paceDescriptor',
              'acousticSummary',
              'stylePrompt',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        name: customName || 'Cloned Voice',
        gender: parsed.gender || 'female',
        baseVoiceName: normalizeGeminiVoiceName(parsed.baseVoiceName),
        languages: Array.isArray(parsed.languages) && parsed.languages.length ? parsed.languages : ['id', 'en'],
        pitchDescriptor: parsed.pitchDescriptor || 'Mid-range conversational',
        paceDescriptor: parsed.paceDescriptor || 'Conversational',
        acousticSummary: parsed.acousticSummary || 'Natural expressive speaker profile.',
        stylePrompt: parsed.stylePrompt || 'Warm, natural conversational speaker.',
        referenceTranscript: parsed.transcript || '',
      });
    } catch (err) {
      const mapped = parseUpstreamGeminiError(err, 'Gagal menganalisis suara referensi.');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2. Text-to-Speech Generation (Single & Segmented Timeline with Tags & Dictionary)
  app.post('/api/tts/generate', async (req, res) => {
    try {
      const {
        text,
        voice,
        settings,
        language = 'mixed',
        dictionary = [],
      } = req.body as {
        text: string;
        voice: VoiceProfile;
        settings: VoiceSettings;
        language: LanguageMode;
        dictionary: PronunciationEntry[];
      };

      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Teks naskah tidak boleh kosong.' });
        return;
      }

      const processedText = applyPronunciationDictionary(text, dictionary);
      const detectedMix = detectLanguageMix(processedText);
      const segments = parseScriptTimeline(processedText);

      if (segments.length === 0) {
        res.status(400).json({ error: 'Tidak ada teks atau segmen suara yang valid untuk disintesis.' });
        return;
      }

      const ttsAi = getTtsAi();
      const baseVoice = normalizeGeminiVoiceName(voice?.baseVoiceName);

      const outputSegments: Array<{
        type: 'speech' | 'pause' | 'sfx';
        audioDataUrl?: string;
        hasEcho?: boolean;
        durationMs?: number;
        sfxTag?: string;
      }> = [];

      for (const seg of segments) {
        if (seg.type === 'pause') {
          outputSegments.push({ type: 'pause', durationMs: seg.durationMs ?? 750 });
          continue;
        }
        if (seg.type === 'sfx') {
          outputSegments.push({
            type: 'sfx',
            sfxTag: seg.sfxTag ?? '[rain falling]',
            durationMs: seg.durationMs ?? 1800,
          });
          continue;
        }

        const speechText = seg.cleanedText ?? '';
        if (!speechText) continue;

        const stylePrompt = buildVoiceDesignStylePrompt({
          voice,
          settings,
          language,
          activeTags: seg.tags,
          detectedMix,
        });

        const { base64Audio } = await synthesizeSpeechSegment({
          ttsAi,
          speechText,
          stylePrompt,
          baseVoice,
        });

        outputSegments.push({
          type: 'speech',
          audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
          hasEcho: Boolean(seg.hasEcho),
        });
      }

      res.json({
        processedText,
        detectedLanguage: detectedMix,
        segments: outputSegments,
      });
    } catch (err) {
      const mapped = parseUpstreamGeminiError(err, 'Gagal menghasilkan audio TTS.');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 3. Plan Sound Effect acoustic synthesis blueprint from natural prompt
  app.post('/api/sfx/plan', async (req, res) => {
    try {
      const { prompt, durationSec = 3 } = req.body ?? {};
      if (!prompt || !String(prompt).trim()) {
        res.status(400).json({ error: 'Prompt efek suara wajib diisi.' });
        return;
      }

      const ai = getAi();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents:
          `Translate this sound effect prompt into acoustic synthesis parameters for a Web Audio synthesizer.\n` +
          `Prompt: "${String(prompt)}"\nTarget duration: ${Number(durationSec)} seconds.\n` +
          `Available categories: rain, door_knock, keyboard, bell, phone, dog_bark, cheering, applause, drum_roll, heartbeat, engine, echo_chime, custom_noise.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              category: {
                type: Type.STRING,
                enum: [
                  'rain',
                  'door_knock',
                  'keyboard',
                  'bell',
                  'phone',
                  'dog_bark',
                  'cheering',
                  'applause',
                  'drum_roll',
                  'heartbeat',
                  'engine',
                  'echo_chime',
                  'custom_noise',
                ],
              },
              durationSec: { type: Type.NUMBER },
              brightness: { type: Type.NUMBER },
              density: { type: Type.NUMBER },
              reverbMix: { type: Type.NUMBER },
              basePitchHz: { type: Type.NUMBER },
              description: { type: Type.STRING },
            },
            required: [
              'title',
              'category',
              'durationSec',
              'brightness',
              'density',
              'reverbMix',
              'basePitchHz',
              'description',
            ],
          },
        },
      });

      const blueprint = JSON.parse((response.text ?? '{}').trim());
      blueprint.durationSec = Math.max(0.8, Math.min(12, Number(durationSec) || blueprint.durationSec || 3));
      res.json({ blueprint });
    } catch (err) {
      const mapped = parseUpstreamGeminiError(err, 'Gagal merencanakan efek suara.');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 4. Compose Background Music arrangement via Gemini for stereo DSP rendering
  app.post('/api/bgm/compose', async (req, res) => {
    try {
      const { prompt, bpm = 86, durationSec = 16 } = req.body ?? {};
      if (!prompt || !String(prompt).trim()) {
        res.status(400).json({ error: 'Prompt musik latar wajib diisi.' });
        return;
      }

      const safeBpm = Math.max(55, Math.min(160, Number(bpm) || 86));
      const safeDur = Math.max(6, Math.min(32, Number(durationSec) || 16));
      const totalBeats = Math.round((safeDur * safeBpm) / 60);

      const ai = getAi();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents:
          `Compose a pleasant, musical, loop-friendly background score for voiceover mixing.\n` +
          `Style/Prompt: "${String(prompt)}"\nBPM: ${safeBpm}\nTotal beats: ${totalBeats}\n` +
          `Return warm harmonic chord pads ('pad', MIDI 48-67), deep bass notes ('bass', MIDI 36-48), and gentle melodic plucks/bells ('pluck' or 'bell', MIDI 60-81). ` +
          `Keep velocity between 0.25 and 0.85 so it supports voice narration cleanly. Generate 18 to 40 note events spanning beats 0 to ${totalBeats - 1}.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              mood: { type: Type.STRING },
              drumPattern: {
                type: Type.STRING,
                enum: ['none', 'lofi', 'ambient_pulse', 'upbeat'],
              },
              notes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    timeBeat: { type: Type.NUMBER },
                    durationBeats: { type: Type.NUMBER },
                    midi: { type: Type.INTEGER },
                    velocity: { type: Type.NUMBER },
                    instrument: {
                      type: Type.STRING,
                      enum: ['pad', 'pluck', 'bass', 'bell'],
                    },
                  },
                  required: ['timeBeat', 'durationBeats', 'midi', 'velocity', 'instrument'],
                },
              },
            },
            required: ['title', 'mood', 'drumPattern', 'notes'],
          },
        },
      });

      const comp = JSON.parse((response.text ?? '{}').trim());
      res.json({
        composition: {
          title: comp.title || 'Studio Background Track',
          bpm: safeBpm,
          durationSec: safeDur,
          mood: comp.mood || String(prompt),
          drumPattern: comp.drumPattern || 'lofi',
          notes: Array.isArray(comp.notes) ? comp.notes : [],
        },
      });
    } catch (err) {
      const mapped = parseUpstreamGeminiError(err, 'Gagal menyusun musik latar.');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 5. Speech-to-Text Transcription & Timestamped Subtitle Cues (gemini-3.5-transcribe + gemini-4-hydrogen)
  app.post('/api/stt/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType, useSampleAsset, durationHintSec } = req.body ?? {};
      const audio = resolveAudioBufferFromPayload({ audioBase64, mimeType, useSampleAsset });
      const ai = getAi();

      // Primary verbatim transcription with gemini-3.5-transcribe
      const transcribeResp = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: audio.mimeType,
                data: audio.base64,
              },
            },
            {
              text: 'Transcribe this audio accurately in its original language (Indonesian, English, or mixed). Keep natural punctuation.',
            },
          ],
        },
      });

      const fullTranscript = (transcribeResp.text ?? '').trim();

      // Timestamped subtitle segmentation with gemini-4-hydrogen
      const cueResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: audio.mimeType,
                data: audio.base64,
              },
            },
            {
              text:
                `Listen to the audio and segment the transcript into crisp subtitle cues (each 3 to 9 words, natural phrase breaks) with accurate startMs and endMs timestamps in milliseconds.` +
                (durationHintSec ? ` Total audio duration is approximately ${Math.round(Number(durationHintSec) * 1000)} ms.` : '') +
                `\nReference transcript: "${fullTranscript}"`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    startMs: { type: Type.INTEGER },
                    endMs: { type: Type.INTEGER },
                    text: { type: Type.STRING },
                    language: { type: Type.STRING },
                  },
                  required: ['startMs', 'endMs', 'text'],
                },
              },
            },
            required: ['cues'],
          },
        },
      });

      const parsedCues = JSON.parse((cueResp.text ?? '{"cues":[]}').trim());
      const cues = (Array.isArray(parsedCues.cues) ? parsedCues.cues : []).map(
        (c: { startMs: number; endMs: number; text: string; language?: string }, idx: number) => ({
          id: `cue-${Date.now()}-${idx}`,
          index: idx + 1,
          startMs: Math.max(0, Number(c.startMs) || 0),
          endMs: Math.max((Number(c.startMs) || 0) + 400, Number(c.endMs) || 1500),
          text: String(c.text || '').trim(),
          language: c.language || 'id',
        }),
      );

      res.json({
        transcript: fullTranscript,
        cues,
      });
    } catch (err) {
      const mapped = parseUpstreamGeminiError(err, 'Gagal mentranskripsi audio.');
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api')) {
      const mapped = parseUpstreamGeminiError(err, 'Kesalahan internal server API.');
      res.status(mapped.status).json({ error: mapped.message });
      return;
    }
    next(err);
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (hmrDisabled || vite.config.server.hmr === false) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) {
            next();
            return;
          }
          const patched = result.code.replace(
            /const transport = normalizeModuleRunnerTransport\([\s\S]*?\)\(\)\);/,
            'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });',
          );
          res
            .status(200)
            .set('Content-Type', 'application/javascript')
            .send(patched);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SuaraCraft Studio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
