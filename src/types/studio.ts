export type LanguageMode = 'mixed' | 'id' | 'en';

export type GeminiVoiceName = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export type TagCategory =
  | 'Emotion'
  | 'Vocalizations'
  | 'Delivery'
  | 'Character'
  | 'Sound effects';

export interface AudioTagDefinition {
  tag: string;
  label: string;
  category: TagCategory;
  description: string;
  isSfx?: boolean;
  isPause?: boolean;
  isEcho?: boolean;
}

export interface VoiceSettings {
  stability: number; // 0 - 100
  similarity: number; // 0 - 100
  style: number; // 0 - 100
  speed: number; // 0.5 - 1.75
}

export interface VoiceProfile {
  id: string;
  name: string;
  subtitle: string;
  isCloned: boolean;
  isPrimaryBase?: boolean;
  referenceAudioUrl?: string;
  referenceTranscript?: string;
  baseVoiceName: GeminiVoiceName;
  gender: 'female' | 'male' | 'neutral';
  languages: string[];
  acousticSummary: string;
  stylePrompt: string;
  pitchDescriptor: string;
  paceDescriptor: string;
  createdAt: string;
}

export interface PronunciationEntry {
  id: string;
  term: string;
  pronunciation: string;
  category: 'Arabic' | 'Acronym' | 'Name' | 'Brand' | 'Custom';
  caseSensitive: boolean;
  enabled: boolean;
}

export interface StudioParagraph {
  id: string;
  title: string;
  text: string;
  voiceId: string;
  emotionTag: string; // '' for auto/none or '[whispering]', etc.
  speed: number;
  audioDataUrl?: string;
  durationSec?: number;
  status: 'idle' | 'generating' | 'ready' | 'error';
  errorMessage?: string;
}

export interface GeneratedClip {
  id: string;
  title: string;
  text: string;
  voiceName: string;
  language: LanguageMode;
  audioDataUrl: string;
  durationSec: number;
  createdAt: string;
}

export interface SfxBlueprint {
  title: string;
  category:
    | 'rain'
    | 'door_knock'
    | 'keyboard'
    | 'bell'
    | 'phone'
    | 'dog_bark'
    | 'cheering'
    | 'applause'
    | 'drum_roll'
    | 'heartbeat'
    | 'engine'
    | 'echo_chime'
    | 'custom_noise';
  durationSec: number;
  brightness: number; // 0.1 - 1.0
  density: number; // 0.1 - 1.0
  reverbMix: number; // 0.0 - 0.8
  basePitchHz: number;
  description: string;
}

export interface SfxItem {
  id: string;
  prompt: string;
  durationSec: number;
  audioDataUrl: string;
  blueprint: SfxBlueprint;
  createdAt: string;
}

export interface MusicNoteEvent {
  timeBeat: number;
  durationBeats: number;
  midi: number;
  velocity: number;
  instrument: 'pad' | 'pluck' | 'bass' | 'bell';
}

export interface MusicComposition {
  title: string;
  bpm: number;
  durationSec: number;
  mood: string;
  drumPattern: 'none' | 'lofi' | 'ambient_pulse' | 'upbeat';
  notes: MusicNoteEvent[];
}

export interface BgmTrack {
  id: string;
  title: string;
  prompt: string;
  bpm: number;
  durationSec: number;
  audioDataUrl: string;
  createdAt: string;
}

export interface SubtitleCue {
  id: string;
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  language?: string;
}
