import { AudioTagDefinition, TagCategory } from '../types/studio';

export const TAG_CATEGORIES: TagCategory[] = [
  'Emotion',
  'Vocalizations',
  'Delivery',
  'Character',
  'Sound effects',
];

export const AUDIO_TAGS: AudioTagDefinition[] = [
  // Emotion
  { tag: '[weak]', label: '[weak]', category: 'Emotion', description: 'Lemah, lirih, atau kurang bertenaga' },
  { tag: '[angry]', label: '[angry]', category: 'Emotion', description: 'Tegas, kesal, atau marah' },
  { tag: '[bored]', label: '[bored]', category: 'Emotion', description: 'Datar, bosan, atau lesu' },
  { tag: '[menacing]', label: '[menacing]', category: 'Emotion', description: 'Mengancam, gelap, dan penuh tekanan' },
  { tag: '[playful]', label: '[playful]', category: 'Emotion', description: 'Ceria, jenaka, dan ringan' },
  { tag: '[tired]', label: '[tired]', category: 'Emotion', description: 'Lelah setelah beraktivitas panjang' },
  { tag: '[excited]', label: '[excited]', category: 'Emotion', description: 'Antusias, bersemangat, dan ekspresif' },

  // Vocalizations
  { tag: '[clears throat]', label: '[clears throat]', category: 'Vocalizations', description: 'Dehem singkat sebelum berbicara' },
  { tag: '[coughing]', label: '[coughing]', category: 'Vocalizations', description: 'Batuk ringan di sela kalimat' },
  { tag: '[chuckling]', label: '[chuckling]', category: 'Vocalizations', description: 'Tawa kecil hangat atau terkekeh' },
  { tag: '[sighing]', label: '[sighing]', category: 'Vocalizations', description: 'Helaan napas lega atau haru' },
  { tag: '[sniffling]', label: '[sniffling]', category: 'Vocalizations', description: 'Isak ringan atau suara agak tersumbat' },
  { tag: '[yawning]', label: '[yawning]', category: 'Vocalizations', description: 'Menguap mengantuk' },
  { tag: '[laughing]', label: '[laughing]', category: 'Vocalizations', description: 'Tertawa lepas dan natural' },
  { tag: '[sharp exhale]', label: '[sharp exhale]', category: 'Vocalizations', description: 'Hembusan napas tajam mendadak' },
  { tag: '[scoffing]', label: '[scoffing]', category: 'Vocalizations', description: 'Dengusan sinis atau tak percaya' },
  { tag: '[humming]', label: '[humming]', category: 'Vocalizations', description: 'Bersenandung pelan' },
  { tag: '[panting]', label: '[panting]', category: 'Vocalizations', description: 'Napas terengah-engah' },
  { tag: '[gasping]', label: '[gasping]', category: 'Vocalizations', description: 'Tarik napas kaget atau terkesiap' },

  // Delivery
  { tag: '[whispering]', label: '[whispering]', category: 'Delivery', description: 'Berbisik intim dekat mikrofon' },
  { tag: '[singing]', label: '[singing]', category: 'Delivery', description: 'Nada bernyanyi melodis' },
  { tag: '[slowly]', label: '[slowly]', category: 'Delivery', description: 'Tempo lambat dan penuh penekanan' },
  { tag: '[softly]', label: '[softly]', category: 'Delivery', description: 'Lembut, hangat, dan menenangkan' },
  { tag: '[pause]', label: '[pause]', category: 'Delivery', description: 'Jeda hening natural (~0.75 detik)', isPause: true },
  { tag: '[voice breaking]', label: '[voice breaking]', category: 'Delivery', description: 'Suara bergetar menahan haru atau sedih' },

  // Character
  { tag: '[sleepy drowsy voice]', label: '[sleepy drowsy voice]', category: 'Character', description: 'Karakter mengantuk berat & lambat' },
  { tag: '[witch voice]', label: '[witch voice]', category: 'Character', description: 'Karakter penyihir serak dan misterius' },
  { tag: '[drunken voice]', label: '[drunken voice]', category: 'Character', description: 'Karakter agak cadel dan melantur' },

  // Sound effects
  { tag: '[keyboard typing]', label: '[keyboard typing]', category: 'Sound effects', description: 'Suara ketikan keyboard mekanik', isSfx: true },
  { tag: '[echoing]', label: '[echoing]', category: 'Sound effects', description: 'Efek gema ruangan besar pada suara', isEcho: true },
  { tag: '[knocking on door]', label: '[knocking on door]', category: 'Sound effects', description: 'Ketukan pintu kayu', isSfx: true },
  { tag: '[bell ringing]', label: '[bell ringing]', category: 'Sound effects', description: 'Dentang bel toko atau lonceng', isSfx: true },
  { tag: '[phone ringing]', label: '[phone ringing]', category: 'Sound effects', description: 'Dering telepon klasik', isSfx: true },
  { tag: '[dog barking]', label: '[dog barking]', category: 'Sound effects', description: 'Gonggongan anjing di kejauhan', isSfx: true },
  { tag: '[crowd cheering]', label: '[crowd cheering]', category: 'Sound effects', description: 'Sorak sorai kerumunan', isSfx: true },
  { tag: '[applause]', label: '[applause]', category: 'Sound effects', description: 'Tepuk tangan audiens', isSfx: true },
  { tag: '[rain falling]', label: '[rain falling]', category: 'Sound effects', description: 'Rintik hujan menenangkan', isSfx: true },
  { tag: '[drum roll]', label: '[drum roll]', category: 'Sound effects', description: 'Tabuhan snare drum dramatis', isSfx: true },
  { tag: '[heartbeat]', label: '[heartbeat]', category: 'Sound effects', description: 'Detak jantung berdebar', isSfx: true },
  { tag: '[engine starting]', label: '[engine starting]', category: 'Sound effects', description: 'Suara mesin kendaraan menyala', isSfx: true },
];

export const SFX_TAG_LIST = AUDIO_TAGS.filter((t) => t.isSfx).map((t) => t.tag);
