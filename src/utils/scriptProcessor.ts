import {
  LanguageMode,
  PronunciationEntry,
  VoiceProfile,
  VoiceSettings,
} from '../types/studio';
import { AUDIO_TAGS } from '../data/audioTags';

export interface ScriptSegment {
  type: 'speech' | 'pause' | 'sfx';
  text?: string;
  cleanedText?: string;
  tags: string[];
  hasEcho?: boolean;
  sfxTag?: string;
  durationMs?: number;
}

const SFX_TAG_SET = new Set(
  AUDIO_TAGS.filter((t) => t.isSfx).map((t) => t.tag.toLowerCase()),
);

const TAG_MAP = new Map(
  AUDIO_TAGS.map((t) => [t.tag.toLowerCase(), t]),
);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Applies enabled Pronunciation Dictionary entries to plain text while leaving
 * bracketed audio tags like [whispering] or [knocking on door] completely untouched.
 */
export function applyPronunciationDictionary(
  input: string,
  entries: PronunciationEntry[],
): string {
  const active = entries
    .filter((e) => e.enabled && e.term.trim() && e.pronunciation.trim())
    .sort((a, b) => b.term.length - a.term.length);

  if (active.length === 0 || !input) return input;

  // Split by bracketed tags so replacements never touch [tags]
  const parts = input.split(/(\[[^\]]+\])/g);
  return parts
    .map((part) => {
      if (part.startsWith('[') && part.endsWith(']')) {
        return part;
      }
      let updated = part;
      for (const entry of active) {
        const flags = entry.caseSensitive ? 'g' : 'gi';
        const escaped = escapeRegExp(entry.term.trim());
        const regex = new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, flags + 'u');
        updated = updated.replace(regex, entry.pronunciation.trim());
      }
      return updated;
    })
    .join('');
}

const INDONESIAN_COMMON = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'untuk', 'dengan', 'tidak',
  'gak', 'nggak', 'sudah', 'udah', 'belum', 'bisa', 'ada', 'tapi', 'kalau',
  'pagi', 'malam', 'siang', 'sore', 'bikin', 'makan', 'banget', 'sampai',
  'satu', 'lihat', 'saya', 'aku', 'kamu', 'kita', 'kami', 'mereka', 'rasanya',
  'capek', 'senang', 'mulai', 'lalu', 'pelanggan', 'hangat', 'dapur', 'hari',
]);

const ENGLISH_COMMON = new Set([
  'the', 'and', 'is', 'are', 'was', 'were', 'this', 'that', 'with', 'for',
  'from', 'you', 'your', 'we', 'they', 'it', 'today', 'going', 'to', 'be',
  'honestly', 'customer', 'shift', 'busy', 'happy', 'morning', 'night', 'just',
  'really', 'very', 'good', 'great', 'hello', 'welcome', 'please', 'thank',
]);

export function detectLanguageMix(text: string): LanguageMode {
  const plain = text.replace(/\[[^\]]+\]/g, ' ').toLowerCase();
  const words = plain.match(/[a-z']+/g) ?? [];
  let idCount = 0;
  let enCount = 0;
  for (const w of words) {
    if (INDONESIAN_COMMON.has(w)) idCount++;
    if (ENGLISH_COMMON.has(w)) enCount++;
  }
  if (idCount > 0 && enCount > 0) return 'mixed';
  if (enCount > idCount * 2 && enCount >= 2) return 'en';
  if (idCount > 0) return 'id';
  return 'mixed';
}

/**
 * Converts our UI [tag] vocabulary into Gemini TTS vocal burst markers and
 * natural acoustic delivery instructions.
 */
export function convertTagsForTtsPrompt(rawText: string): {
  ttsText: string;
  activeTags: string[];
  hasEcho: boolean;
} {
  const activeTags: string[] = [];
  let hasEcho = false;

  const replaced = rawText.replace(/\[([^\]]+)\]/g, (full) => {
    const lower = full.toLowerCase();
    const def = TAG_MAP.get(lower);
    if (!def) return '';
    activeTags.push(def.tag);
    if (def.isEcho) {
      hasEcho = true;
      return '';
    }
    if (lower === '[laughing]' || lower === '[chuckling]') return '<laugh>';
    if (lower === '[gasping]' || lower === '[panting]') return '<gasp>';
    if (lower === '[sighing]' || lower === '[sharp exhale]' || lower === '[yawning]') return '<breath>';
    if (lower === '[coughing]' || lower === '[clears throat]') return '<breath>';
    return '';
  });

  const cleaned = replaced.replace(/\s{2,}/g, ' ').trim();
  return {
    ttsText: cleaned,
    activeTags: Array.from(new Set(activeTags)),
    hasEcho,
  };
}

/**
 * Splits a full script into sequential synthesis segments:
 * - Speech segments (carrying active non-SFX emotion/delivery/character tags)
 * - Pause segments ([pause] -> 750ms silence)
 * - Inline Sound Effect segments ([knocking on door], [rain falling], etc.)
 */
export function parseScriptTimeline(rawText: string): ScriptSegment[] {
  const tokens = rawText.split(/(\[[^\]]+\])/g);
  const segments: ScriptSegment[] = [];

  let currentBuffer = '';
  let persistentStyleTags: string[] = [];
  let pendingEcho = false;

  const flushSpeech = () => {
    const trimmed = currentBuffer.trim();
    if (!trimmed) {
      currentBuffer = '';
      return;
    }
    const { ttsText, activeTags, hasEcho } = convertTagsForTtsPrompt(trimmed);
    const mergedTags = Array.from(new Set([...persistentStyleTags, ...activeTags]));
    if (ttsText) {
      segments.push({
        type: 'speech',
        text: trimmed,
        cleanedText: ttsText,
        tags: mergedTags,
        hasEcho: pendingEcho || hasEcho,
      });
    }
    currentBuffer = '';
    persistentStyleTags = [];
    pendingEcho = false;
  };

  for (const token of tokens) {
    if (!token) continue;
    if (token.startsWith('[') && token.endsWith(']')) {
      const lower = token.toLowerCase();
      if (lower === '[pause]') {
        flushSpeech();
        segments.push({
          type: 'pause',
          tags: ['[pause]'],
          durationMs: 750,
        });
      } else if (SFX_TAG_SET.has(lower)) {
        flushSpeech();
        segments.push({
          type: 'sfx',
          tags: [lower],
          sfxTag: lower,
          durationMs: 1800,
        });
      } else if (lower === '[echoing]') {
        pendingEcho = true;
        persistentStyleTags.push('[echoing]');
      } else {
        // Keep vocalization tags inside speech buffer so they become <laugh>/<gasp>/<breath>,
        // and also track emotion/delivery/character tags.
        persistentStyleTags.push(lower);
        currentBuffer += ` ${token} `;
      }
    } else {
      currentBuffer += token;
    }
  }

  flushSpeech();
  return segments;
}

export function buildVoiceDesignStylePrompt(params: {
  voice: VoiceProfile;
  settings: VoiceSettings;
  language: LanguageMode;
  activeTags: string[];
  detectedMix: LanguageMode;
}): string {
  const { voice, settings, language, activeTags, detectedMix } = params;

  const stabilityNote =
    settings.stability >= 75
      ? 'Maintain very steady, consistent pitch and even vocal cadence.'
      : settings.stability <= 35
        ? 'Allow dynamic pitch range and spontaneous expressive variation.'
        : 'Balance consistent vocal identity with natural conversational inflection.';

  const similarityNote =
    settings.similarity >= 75
      ? 'Strictly preserve the exact timbre, breathiness, and vocal warmth of the reference persona.'
      : 'Keep core vocal warmth while allowing slight tonal flexibility.';

  const styleNote =
    settings.style >= 65
      ? 'Deliver with heightened emotional expressiveness and clear dramatic emphasis.'
      : settings.style <= 25
        ? 'Keep delivery understated, calm, and documentary-neutral.'
        : 'Use natural, human emotional warmth.';

  const speedNote =
    settings.speed >= 1.2
      ? 'Speak at a brisk, lively tempo.'
      : settings.speed <= 0.85
        ? 'Speak slowly and deliberately with unhurried phrasing.'
        : 'Speak at a natural conversational pace.';

  const effectiveLang = language === 'mixed' ? detectedMix : language;
  const languageDirective =
    effectiveLang === 'id'
      ? 'Language: Bahasa Indonesia. Pronounce Indonesian vowels and consonants natively and naturally.'
      : effectiveLang === 'en'
        ? 'Language: English. Pronounce all phrases with natural fluent English prosody.'
        : 'Bilingual Indonesian & English code-switching: Speak Indonesian words with authentic natural Indonesian prosody and seamlessly pronounce English words with natural English accent without robotic flattening.';

  const tagMapDescriptions = activeTags
    .map((tag) => {
      const clean = tag.replace(/[\[\]]/g, '');
      switch (clean) {
        case 'whispering':
          return 'Whisper softly close to the microphone with airy breathy intimacy';
        case 'voice breaking':
          return 'Emotionally fragile voice breaking slightly as if holding back tears';
        case 'singing':
          return 'Melodic, lyrical singing delivery';
        case 'slowly':
          return 'Deliver words slowly and thoughtfully';
        case 'softly':
          return 'Soft, gentle, tender vocal tone';
        case 'weak':
          return 'Faint, low-energy, vulnerable tone';
        case 'angry':
          return 'Firm, intense, frustrated vocal tone';
        case 'bored':
          return 'Flat, unenthusiastic, weary tone';
        case 'menacing':
          return 'Low, tense, ominous tone';
        case 'playful':
          return 'Lighthearted, smiling, playful tone';
        case 'tired':
          return 'Fatigued, slightly breathy end-of-day tone';
        case 'excited':
          return 'Bright, enthusiastic, energetic delivery';
        case 'sleepy drowsy voice':
          return 'Drowsy, half-asleep, slow heavy-lidded voice';
        case 'witch voice':
          return 'Raspy, eerie theatrical witch character voice';
        case 'drunken voice':
          return 'Slightly slurred, loose, rambling character voice';
        case 'humming':
          return 'Include a soft warm hum before or during the phrase';
        case 'scoffing':
          return 'Include a brief wry scoffing inflection';
        case 'sniffling':
          return 'Slightly tearful, sniffling emotional delivery';
        case 'clears throat':
          return 'Briefly clear throat naturally before speaking';
        default:
          return `Express ${clean}`;
      }
    })
    .filter(Boolean);

  const parts = [
    voice.stylePrompt,
    languageDirective,
    stabilityNote,
    similarityNote,
    styleNote,
    speedNote,
  ];

  if (tagMapDescriptions.length > 0) {
    parts.push(`Active direction: ${tagMapDescriptions.join('. ')}.`);
  }

  return parts.join(' ');
}

export function splitTextIntoParagraphs(script: string): string[] {
  return script
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}
