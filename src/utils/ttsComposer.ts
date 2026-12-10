import {
  LanguageMode,
  PronunciationEntry,
  VoiceProfile,
  VoiceSettings,
} from '../types/studio';
import {
  applyEchoAndSpeedToWav,
  decodeAudioDataUrl,
  mapTagToSfxBlueprint,
  synthesizeSfxToWav,
  uint8ToBase64,
} from './audioSynth';
import { concatenateWavBuffers, createSilencePcm, createWavHeader } from './wavTools';

interface ServerTtsSegment {
  type: 'speech' | 'pause' | 'sfx';
  audioDataUrl?: string;
  hasEcho?: boolean;
  durationMs?: number;
  sfxTag?: string;
}

function dataUrlToUint8(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function generateSpeechTimeline(params: {
  text: string;
  voice: VoiceProfile;
  settings: VoiceSettings;
  language: LanguageMode;
  dictionary: PronunciationEntry[];
}): Promise<{
  audioDataUrl: string;
  durationSec: number;
  processedText: string;
  detectedLanguage: LanguageMode;
}> {
  const response = await fetch('/api/tts/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Gagal menghasilkan suara.');
  }

  const segments = (data.segments || []) as ServerTtsSegment[];
  const wavChunks: Uint8Array[] = [];

  for (const seg of segments) {
    if (seg.type === 'pause') {
      const silencePcm = createSilencePcm(seg.durationMs ?? 750, 24000, 1, 16);
      const header = createWavHeader({
        dataByteLength: silencePcm.length,
        sampleRate: 24000,
        numChannels: 1,
        bitsPerSample: 16,
      });
      const wav = new Uint8Array(44 + silencePcm.length);
      wav.set(header, 0);
      wav.set(silencePcm, 44);
      wavChunks.push(wav);
    } else if (seg.type === 'sfx') {
      const blueprint = mapTagToSfxBlueprint(seg.sfxTag || '[rain falling]');
      const sfx = await synthesizeSfxToWav(blueprint);
      wavChunks.push(dataUrlToUint8(sfx.audioDataUrl));
    } else if (seg.type === 'speech' && seg.audioDataUrl) {
      const processed = await applyEchoAndSpeedToWav({
        audioDataUrl: seg.audioDataUrl,
        speed: params.settings.speed,
        hasEcho: Boolean(seg.hasEcho),
      });
      wavChunks.push(dataUrlToUint8(processed.audioDataUrl));
    }
  }

  const merged = concatenateWavBuffers(wavChunks, 0);
  const finalDataUrl = `data:audio/wav;base64,${uint8ToBase64(merged.wavBytes)}`;

  // Verify exact decoded duration if needed
  let durationSec = merged.durationSec;
  try {
    const decoded = await decodeAudioDataUrl(finalDataUrl);
    durationSec = decoded.duration;
  } catch {
    // Fallback to WAV header calculation
  }

  return {
    audioDataUrl: finalDataUrl,
    durationSec,
    processedText: data.processedText,
    detectedLanguage: data.detectedLanguage,
  };
}

export async function mergeWavUrls(
  audioUrls: string[],
  gapMs = 450,
): Promise<{ audioDataUrl: string; durationSec: number }> {
  const buffers = audioUrls.map(dataUrlToUint8);
  const merged = concatenateWavBuffers(buffers, gapMs);
  return {
    audioDataUrl: `data:audio/wav;base64,${uint8ToBase64(merged.wavBytes)}`,
    durationSec: merged.durationSec,
  };
}
