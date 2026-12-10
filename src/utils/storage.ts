import {
  BgmTrack,
  GeneratedClip,
  PronunciationEntry,
  SfxItem,
  StudioParagraph,
  SubtitleCue,
  VoiceProfile,
  VoiceSettings,
} from '../types/studio';
import {
  DEFAULT_VOICE_SETTINGS,
  INITIAL_PRONUNCIATION_DICTIONARY,
  INITIAL_STUDIO_PARAGRAPHS,
  INITIAL_TTS_SCRIPT,
  INITIAL_VOICES,
} from '../data/defaultData';

const STORAGE_KEY = 'suaracraft_studio_state_v1';

export interface PersistedStudioState {
  voices: VoiceProfile[];
  selectedVoiceId: string;
  voiceSettings: VoiceSettings;
  ttsScript: string;
  dictionary: PronunciationEntry[];
  paragraphs: StudioParagraph[];
  clips: GeneratedClip[];
  sfxItems: SfxItem[];
  bgmTracks: BgmTrack[];
  subtitleCues: SubtitleCue[];
}

export function loadStudioState(): PersistedStudioState {
  const fallback: PersistedStudioState = {
    voices: INITIAL_VOICES,
    selectedVoiceId: INITIAL_VOICES[0].id,
    voiceSettings: DEFAULT_VOICE_SETTINGS,
    ttsScript: INITIAL_TTS_SCRIPT,
    dictionary: INITIAL_PRONUNCIATION_DICTIONARY,
    paragraphs: INITIAL_STUDIO_PARAGRAPHS,
    clips: [],
    sfxItems: [],
    bgmTracks: [],
    subtitleCues: [],
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedStudioState>;
    return {
      voices: parsed.voices?.length ? parsed.voices : fallback.voices,
      selectedVoiceId: parsed.selectedVoiceId || fallback.selectedVoiceId,
      voiceSettings: parsed.voiceSettings || fallback.voiceSettings,
      ttsScript: typeof parsed.ttsScript === 'string' ? parsed.ttsScript : fallback.ttsScript,
      dictionary: parsed.dictionary?.length ? parsed.dictionary : fallback.dictionary,
      paragraphs: parsed.paragraphs?.length ? parsed.paragraphs : fallback.paragraphs,
      clips: Array.isArray(parsed.clips) ? parsed.clips : [],
      sfxItems: Array.isArray(parsed.sfxItems) ? parsed.sfxItems : [],
      bgmTracks: Array.isArray(parsed.bgmTracks) ? parsed.bgmTracks : [],
      subtitleCues: Array.isArray(parsed.subtitleCues) ? parsed.subtitleCues : [],
    };
  } catch {
    return fallback;
  }
}

export function saveStudioState(state: PersistedStudioState): void {
  try {
    // Cap large binary data URLs in localStorage so quota isn't exceeded
    const trimmedClips = state.clips.slice(0, 6);
    const trimmedSfx = state.sfxItems.slice(0, 8);
    const trimmedBgm = state.bgmTracks.slice(0, 4);
    const lightweightParagraphs = state.paragraphs.map((p) => ({
      ...p,
      audioDataUrl: p.audioDataUrl && p.audioDataUrl.length < 400_000 ? p.audioDataUrl : undefined,
      status: p.audioDataUrl && p.audioDataUrl.length < 400_000 ? p.status : 'idle',
    }));

    const payload = JSON.stringify({
      ...state,
      clips: trimmedClips,
      sfxItems: trimmedSfx,
      bgmTracks: trimmedBgm,
      paragraphs: lightweightParagraphs,
    });
    localStorage.setItem(STORAGE_KEY, payload);
  } catch {
    // Ignore storage quota overflow gracefully
  }
}
