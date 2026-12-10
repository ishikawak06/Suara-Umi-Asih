import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  History,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
  Volume2,
} from 'lucide-react';
import { AUDIO_TAGS, TAG_CATEGORIES } from '../data/audioTags';
import { DEFAULT_VOICE_SETTINGS } from '../data/defaultData';
import {
  GeneratedClip,
  LanguageMode,
  PronunciationEntry,
  TagCategory,
  VoiceProfile,
  VoiceSettings,
} from '../types/studio';
import { applyPronunciationDictionary, detectLanguageMix } from '../utils/scriptProcessor';
import { generateSpeechTimeline } from '../utils/ttsComposer';
import { AudioPlayerBar } from './AudioPlayerBar';

interface TtsWorkspaceProps {
  voices: VoiceProfile[];
  selectedVoiceId: string;
  onSelectVoice: (id: string) => void;
  settings: VoiceSettings;
  onUpdateSettings: (next: VoiceSettings) => void;
  script: string;
  onChangeScript: (val: string) => void;
  dictionary: PronunciationEntry[];
  clips: GeneratedClip[];
  onAddClip: (clip: GeneratedClip) => void;
  onDeleteClip: (id: string) => void;
  onSendToMixer: (clip: GeneratedClip) => void;
  onSendToTranscribe: (clip: GeneratedClip) => void;
  onOpenDictionary: () => void;
}

export const TtsWorkspace: React.FC<TtsWorkspaceProps> = ({
  voices,
  selectedVoiceId,
  onSelectVoice,
  settings,
  onUpdateSettings,
  script,
  onChangeScript,
  dictionary,
  clips,
  onAddClip,
  onDeleteClip,
  onSendToMixer,
  onSendToTranscribe,
  onOpenDictionary,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [language, setLanguage] = useState<LanguageMode>('mixed');
  const [activeCategory, setActiveCategory] = useState<TagCategory | 'All'>('All');
  const [showDictPreview, setShowDictPreview] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeClip, setActiveClip] = useState<GeneratedClip | null>(clips[0] ?? null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const selectedVoice = useMemo(
    () => voices.find((v) => v.id === selectedVoiceId) ?? voices[0],
    [voices, selectedVoiceId],
  );

  const processedPreview = useMemo(
    () => applyPronunciationDictionary(script, dictionary),
    [script, dictionary],
  );

  const detectedMix = useMemo(() => detectLanguageMix(script), [script]);

  const charCount = script.length;
  const wordCount = useMemo(
    () => script.replace(/\[[^\]]+\]/g, ' ').trim().split(/\s+/).filter(Boolean).length,
    [script],
  );

  const insertTagAtCursor = (tag: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChangeScript(`${script}${script.endsWith(' ') || !script ? '' : ' '}${tag} `);
      return;
    }
    const start = el.selectionStart ?? script.length;
    const end = el.selectionEnd ?? script.length;
    const before = script.slice(0, start);
    const after = script.slice(end);
    const padBefore = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : '';
    const padAfter = after.length > 0 && !after.startsWith(' ') && !after.startsWith('\n') ? ' ' : ' ';
    const updated = `${before}${padBefore}${tag}${padAfter}${after}`;
    onChangeScript(updated);

    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + padBefore.length + tag.length + padAfter.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleGenerate = async () => {
    if (!script.trim()) {
      setErrorMsg('Masukkan teks naskah terlebih dahulu.');
      return;
    }
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const result = await generateSpeechTimeline({
        text: script,
        voice: selectedVoice,
        settings,
        language,
        dictionary,
      });

      const clip: GeneratedClip = {
        id: `clip-${Date.now()}`,
        title: `${selectedVoice.name.split('·')[0].trim()} · ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`,
        text: script.slice(0, 120) + (script.length > 120 ? '...' : ''),
        voiceName: selectedVoice.name,
        language,
        audioDataUrl: result.audioDataUrl,
        durationSec: result.durationSec,
        createdAt: new Date().toISOString(),
      };

      onAddClip(clip);
      setActiveClip(clip);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghasilkan audio.');
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleSamplePreview = () => {
    if (!selectedVoice.referenceAudioUrl || !previewAudioRef.current) return;
    if (previewAudioRef.current.paused) {
      previewAudioRef.current.play().catch(() => {});
      setPreviewPlaying(true);
    } else {
      previewAudioRef.current.pause();
      setPreviewPlaying(false);
    }
  };

  const visibleCategories = activeCategory === 'All' ? TAG_CATEGORIES : [activeCategory];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left/Main Column: Script Editor + Audio Tags */}
        <div className="lg:col-span-8 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Naskah Text to Speech
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Campurkan Bahasa Indonesia dan Inggris secara natural, sisipkan audio tags di posisi kursor.
                </p>
              </div>

              {/* Language Mode Segmented Selector */}
              <div
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto"
                role="group"
                aria-label="Language mode selector"
              >
                {(
                  [
                    { id: 'mixed', label: 'ID + EN Campuran' },
                    { id: 'id', label: 'Indonesia' },
                    { id: 'en', label: 'English' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLanguage(item.id)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      language === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="tts-script-input" className="sr-only">
                Naskah teks suara
              </label>
              <textarea
                id="tts-script-input"
                ref={textareaRef}
                value={script}
                onChange={(e) => onChangeScript(e.target.value)}
                rows={7}
                placeholder="Tulis naskah di sini... contoh: [softly] Pagi ini kita mulai lagi. [pause] Honestly, rasanya hangat banget."
                className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span>{wordCount} kata</span>
                <span aria-hidden="true">·</span>
                <span>{charCount} karakter</span>
                <span aria-hidden="true">·</span>
                <span>
                  Deteksi:{' '}
                  {detectedMix === 'mixed'
                    ? 'ID + EN'
                    : detectedMix === 'id'
                      ? 'Indonesia'
                      : 'English'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowDictPreview((v) => !v)}
                  className="text-xs font-medium text-slate-700 hover:text-slate-900 underline-offset-4 hover:underline cursor-pointer"
                >
                  {showDictPreview ? 'Tutup Preview Kamus' : 'Preview Kamus Pelafalan'}
                </button>
                <button
                  type="button"
                  onClick={onOpenDictionary}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Atur Kamus ({dictionary.filter((d) => d.enabled).length})
                </button>
              </div>
            </div>

            {showDictPreview && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <p className="font-medium text-slate-900 mb-1">
                  Hasil teks setelah Kamus Pelafalan diterapkan:
                </p>
                <p className="font-mono leading-relaxed text-slate-600 whitespace-pre-wrap">
                  {processedPreview}
                </p>
              </div>
            )}
          </div>

          {/* Audio Tags Palette (All 5 Categories from Reference Images) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Audio Tags & Kontrol Emosi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik tag untuk menyisipkan ekspresi, vokal, karakter, jeda, atau efek suara ke naskah.
                </p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(['All', ...TAG_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeCategory === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat === 'All' ? 'Semua' : cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {visibleCategories.map((category) => {
                const items = AUDIO_TAGS.filter((t) => t.category === category);
                return (
                  <div key={category}>
                    <p className="text-xs font-medium text-slate-500 mb-2">{category}</p>
                    <div className="flex flex-wrap gap-2">
                      {items.map((item) => (
                        <button
                          key={item.tag}
                          type="button"
                          onClick={() => insertTagAtCursor(item.tag)}
                          title={item.description}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 hover:border-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Voice Selector + 4 Voice Settings Sliders + Generate */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
            <div>
              <label
                htmlFor="tts-voice-select"
                className="block text-sm font-semibold text-slate-900 mb-2"
              >
                Pilih Suara
              </label>
              <select
                id="tts-voice-select"
                value={selectedVoice.id}
                onChange={(e) => onSelectVoice(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>

              <div className="mt-3 border-t border-slate-100 pt-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-800">
                      {selectedVoice.isCloned ? 'Suara Kloning Aktif' : 'Suara Preset Studio'} · {selectedVoice.baseVoiceName}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      {selectedVoice.acousticSummary}
                    </p>
                  </div>
                  {selectedVoice.referenceAudioUrl && (
                    <>
                      <audio
                        ref={previewAudioRef}
                        src={selectedVoice.referenceAudioUrl}
                        onEnded={() => setPreviewPlaying(false)}
                      />
                      <button
                        type="button"
                        onClick={toggleSamplePreview}
                        aria-label="Putar sampel suara referensi"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer"
                      >
                        <Play className="h-3 w-3" />
                        {previewPlaying ? 'Stop' : 'Sampel'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* 4 Voice Sliders */}
            <div className="space-y-4 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Pengaturan Suara</h3>
                <button
                  type="button"
                  onClick={() => onUpdateSettings(DEFAULT_VOICE_SETTINGS)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="slider-stability" className="font-medium text-slate-700">
                    Stability
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {settings.stability}%
                  </span>
                </div>
                <input
                  id="slider-stability"
                  type="range"
                  min={0}
                  max={100}
                  value={settings.stability}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, stability: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
                <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                  <span>Lebih ekspresif</span>
                  <span>Lebih stabil</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="slider-similarity" className="font-medium text-slate-700">
                    Similarity
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {settings.similarity}%
                  </span>
                </div>
                <input
                  id="slider-similarity"
                  type="range"
                  min={0}
                  max={100}
                  value={settings.similarity}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, similarity: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
                <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                  <span>Fleksibel</span>
                  <span>Mirip referensi</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="slider-style" className="font-medium text-slate-700">
                    Style
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {settings.style}%
                  </span>
                </div>
                <input
                  id="slider-style"
                  type="range"
                  min={0}
                  max={100}
                  value={settings.style}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, style: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
                <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                  <span>Netral</span>
                  <span>Dramatis</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="slider-speed" className="font-medium text-slate-700">
                    Speed
                  </label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {settings.speed.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="slider-speed"
                  type="range"
                  min={0.5}
                  max={1.75}
                  step={0.05}
                  value={settings.speed}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, speed: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
                <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                  <span>0.50x Lambat</span>
                  <span>1.75x Cepat</span>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memproses Suara...
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" />
                  Hasilkan Audio (Generate Speech)
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Active Output Player */}
      {activeClip && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Hasil Audio Terbaru</h3>
          <AudioPlayerBar
            title={activeClip.title}
            subtitle={`${activeClip.voiceName} · ${activeClip.language.toUpperCase()} · ${activeClip.durationSec.toFixed(1)}s`}
            src={activeClip.audioDataUrl}
            downloadFileName={`tts-${activeClip.id}.wav`}
            onSendToMixer={() => onSendToMixer(activeClip)}
            onSendToTranscribe={() => onSendToTranscribe(activeClip)}
          />
        </div>
      )}

      {/* History List */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900">
              Riwayat Generasi ({clips.length})
            </h3>
          </div>
        </div>

        {clips.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Belum ada audio yang dihasilkan. Tulis naskah dan klik "Hasilkan Audio" untuk memulai.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {clips.map((clip) => (
              <div
                key={clip.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {clip.title}
                  </p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">{clip.text}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {clip.durationSec.toFixed(1)}s
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveClip(clip)}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Putar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteClip(clip.id)}
                    aria-label={`Hapus ${clip.title}`}
                    className="rounded-md p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
