import {
  PronunciationEntry,
  StudioParagraph,
  VoiceProfile,
  VoiceSettings,
} from '../types/studio';

export const SAMPLE_REFERENCE_AUDIO_URL = '/assets/aistudio/My_Video_1b31ab36.mp3';

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  stability: 72,
  similarity: 88,
  style: 45,
  speed: 1.0,
};

export const INITIAL_VOICES: VoiceProfile[] = [
  {
    id: 'voice-sari-base',
    name: 'Sari · Suara Utama (Cloned)',
    subtitle: 'Cloned from My_Video_1b31ab36.mp3 · Warm Indonesian Female',
    isCloned: true,
    isPrimaryBase: true,
    referenceAudioUrl: SAMPLE_REFERENCE_AUDIO_URL,
    referenceTranscript:
      'Pagi mulai dari bikin mi, rebus, racik satu-satu, sampai malam lihat pelanggan makan lahap capek tapi senang banget.',
    baseVoiceName: 'Kore',
    gender: 'female',
    languages: ['id', 'en'],
    acousticSummary:
      'Warm, grounded Indonesian female conversational storyteller voice with natural breath pacing, gentle smile in phrasing, clear mid-range resonance, and effortless Indonesian-English code-switching.',
    stylePrompt:
      'Warm, intimate, authentic Indonesian female storyteller matching the reference recording: natural conversational cadence, gentle smile on positive phrases, relaxed unhurried rhythm, clear articulation without theatrical over-acting, seamlessly pronouncing English loanwords with crisp natural English accent.',
    pitchDescriptor: 'Mid-warm alto-mezzo (190–225 Hz)',
    paceDescriptor: 'Conversational · ~135 WPM',
    createdAt: '2026-12-10T09:00:00Z',
  },
  {
    id: 'voice-nora-bilingual',
    name: 'Nora · Bilingual Narrator',
    subtitle: 'Studio Preset · Clear ID & EN Documentary',
    isCloned: false,
    baseVoiceName: 'Zephyr',
    gender: 'female',
    languages: ['id', 'en'],
    acousticSummary:
      'Crisp, bright, studio-clean bilingual female voice tailored for explainers, audiobooks, and seamless Indonesian-English business narration.',
    stylePrompt:
      'Articulate, modern Indonesian-English bilingual narrator. Smooth breath control, crisp consonants, natural English pronunciation for English terms and warm fluent Jakarta-standard Indonesian intonation.',
    pitchDescriptor: 'Clear soprano-mezzo (210–250 Hz)',
    paceDescriptor: 'Balanced · ~145 WPM',
    createdAt: '2026-12-10T09:00:00Z',
  },
  {
    id: 'voice-rama-baritone',
    name: 'Rama · Deep Storyteller',
    subtitle: 'Studio Preset · Calm Male Podcast & Narration',
    isCloned: false,
    baseVoiceName: 'Charon',
    gender: 'male',
    languages: ['id', 'en'],
    acousticSummary:
      'Rich, composed baritone male voice suited for documentaries, late-night storytelling, and calm persuasive voiceovers.',
    stylePrompt:
      'Calm, authoritative yet warm Indonesian male baritone. Controlled low-end chest resonance, unhurried thoughtful pauses, natural mixed Indonesian-English pronunciation.',
    pitchDescriptor: 'Warm baritone (105–135 Hz)',
    paceDescriptor: 'Measured · ~125 WPM',
    createdAt: '2026-12-10T09:00:00Z',
  },
  {
    id: 'voice-danu-dynamic',
    name: 'Danu · Energetic Host',
    subtitle: 'Studio Preset · Expressive Commercial & Reel',
    isCloned: false,
    baseVoiceName: 'Puck',
    gender: 'male',
    languages: ['id', 'en'],
    acousticSummary:
      'Upbeat, expressive young male voice ideal for short-form video hooks, product launches, and lively bilingual dialogue.',
    stylePrompt:
      'Energetic, friendly young Indonesian male creator voice. Bright vocal attack, engaging upward inflections, natural bilingual English phrasing.',
    pitchDescriptor: 'Dynamic tenor (130–165 Hz)',
    paceDescriptor: 'Brisk · ~155 WPM',
    createdAt: '2026-12-10T09:00:00Z',
  },
];

export const INITIAL_PRONUNCIATION_DICTIONARY: PronunciationEntry[] = [
  {
    id: 'dict-1',
    term: 'InsyaAllah',
    pronunciation: 'in-syaa al-laah',
    category: 'Arabic',
    caseSensitive: false,
    enabled: true,
  },
  {
    id: 'dict-2',
    term: 'Alhamdulillah',
    pronunciation: 'al-ham-du-lil-laah',
    category: 'Arabic',
    caseSensitive: false,
    enabled: true,
  },
  {
    id: 'dict-3',
    term: 'Assalamualaikum',
    pronunciation: 'as-sa-laa-mu a-lai-kum',
    category: 'Arabic',
    caseSensitive: false,
    enabled: true,
  },
  {
    id: 'dict-4',
    term: 'Bismillah',
    pronunciation: 'bis-mil-laah',
    category: 'Arabic',
    caseSensitive: false,
    enabled: true,
  },
  {
    id: 'dict-5',
    term: 'QRIS',
    pronunciation: 'kris',
    category: 'Acronym',
    caseSensitive: false,
    enabled: true,
  },
  {
    id: 'dict-6',
    term: 'UMKM',
    pronunciation: 'u-em-ka-em',
    category: 'Acronym',
    caseSensitive: true,
    enabled: true,
  },
  {
    id: 'dict-7',
    term: 'API',
    pronunciation: 'ei-pi-ai',
    category: 'Acronym',
    caseSensitive: true,
    enabled: true,
  },
];

export const INITIAL_TTS_SCRIPT =
  `[softly] Pagi ini dapur sudah hangat lagi. [pause] Mulai dari nyiapin kuah kaldu, racik bumbu satu-satu, sampai customer pertama datang.\n\n[playful] Honestly, capeknya kerasa banget, [chuckling] tapi pas lihat mereka makan lahap, Alhamdulillah rasanya senang banget!`;

export const INITIAL_STUDIO_PARAGRAPHS: StudioParagraph[] = [
  {
    id: 'para-1',
    title: 'Paragraf 1 · Pembuka Hangat',
    text: '[softly] Pagi mulai dari bikin mi, rebus, lalu racik bumbu satu-satu sebelum warung buka.',
    voiceId: 'voice-sari-base',
    emotionTag: '[softly]',
    speed: 0.96,
    status: 'idle',
  },
  {
    id: 'para-2',
    title: 'Paragraf 2 · Suasana Ramai',
    text: '[bell ringing] Begitu pintu dibuka, pelanggan mulai berdatangan. Today is going to be a busy shift!',
    voiceId: 'voice-sari-base',
    emotionTag: '[excited]',
    speed: 1.04,
    status: 'idle',
  },
  {
    id: 'para-3',
    title: 'Paragraf 3 · Refleksi Malam',
    text: '[tired] Malam hari kaki pegal semua, [sighing] tapi melihat mangkuk kosong dan senyum pelanggan, Alhamdulillah rasanya senang banget.',
    voiceId: 'voice-sari-base',
    emotionTag: '[softly]',
    speed: 0.94,
    status: 'idle',
  },
];
