import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Layers,
  Loader2,
  Play,
  Plus,
  Scissors,
  Trash2,
} from 'lucide-react';
import {
  LanguageMode,
  PronunciationEntry,
  StudioParagraph,
  VoiceProfile,
  VoiceSettings,
} from '../types/studio';
import { applyPronunciationDictionary, splitTextIntoParagraphs } from '../utils/scriptProcessor';
import { generateSpeechTimeline, mergeWavUrls } from '../utils/ttsComposer';
import { AudioPlayerBar } from './AudioPlayerBar';

interface StudioProjectWorkspaceProps {
  voices: VoiceProfile[];
  defaultSettings: VoiceSettings;
  paragraphs: StudioParagraph[];
  onChangeParagraphs: (next: StudioParagraph[]) => void;
  dictionary: PronunciationEntry[];
  onChangeDictionary: (next: PronunciationEntry[]) => void;
  onMergedAudioReady: (audioDataUrl: string, durationSec: number) => void;
  onSendToMixer: (url: string, title: string) => void;
  onSendToTranscribe: (url: string, title: string) => void;
  initialSubTab?: 'editor' | 'dictionary';
}

const EMOTION_OPTIONS = [
  { value: '', label: 'Otomatis / Dari Tag Naskah' },
  { value: '[softly]', label: '[softly] Lembut' },
  { value: '[whispering]', label: '[whispering] Berbisik' },
  { value: '[excited]', label: '[excited] Antusias' },
  { value: '[playful]', label: '[playful] Ceria' },
  { value: '[tired]', label: '[tired] Lelah' },
  { value: '[voice breaking]', label: '[voice breaking] Terharu' },
  { value: '[angry]', label: '[angry] Tegas / Marah' },
  { value: '[slowly]', label: '[slowly] Lambat' },
];

export const StudioProjectWorkspace: React.FC<StudioProjectWorkspaceProps> = ({
  voices,
  defaultSettings,
  paragraphs,
  onChangeParagraphs,
  dictionary,
  onChangeDictionary,
  onMergedAudioReady,
  onSendToMixer,
  onSendToTranscribe,
  initialSubTab = 'editor',
}) => {
  const [subTab, setSubTab] = useState<'editor' | 'dictionary'>(initialSubTab);
  const [bulkScript, setBulkScript] = useState('');
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [gapMs, setGapMs] = useState(450);
  const [language, setLanguage] = useState<LanguageMode>('mixed');
  const [isMergingAll, setIsMergingAll] = useState(false);
  const [mergedAudio, setMergedAudio] = useState<{ url: string; durationSec: number } | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);

  // Dictionary form state
  const [dictTerm, setDictTerm] = useState('');
  const [dictPron, setDictPron] = useState('');
  const [dictCat, setDictCat] = useState<PronunciationEntry['category']>('Arabic');
  const [dictCase, setDictCase] = useState(false);
  const [dictTestInput, setDictTestInput] = useState(
    'InsyaAllah pembayaran QRIS untuk UMKM melalui API sudah aktif. Alhamdulillah!',
  );

  const updateParagraph = (id: string, patch: Partial<StudioParagraph>) => {
    onChangeParagraphs(paragraphs.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const addParagraph = () => {
    const nextIdx = paragraphs.length + 1;
    onChangeParagraphs([
      ...paragraphs,
      {
        id: `para-${Date.now()}`,
        title: `Paragraf ${nextIdx}`,
        text: '',
        voiceId: voices[0].id,
        emotionTag: '',
        speed: 1.0,
        status: 'idle',
      },
    ]);
  };

  const moveParagraph = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= paragraphs.length) return;
    const copy = [...paragraphs];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChangeParagraphs(copy);
  };

  const handleSplitBulkScript = () => {
    const blocks = splitTextIntoParagraphs(bulkScript);
    if (blocks.length === 0) return;
    const next: StudioParagraph[] = blocks.map((text, idx) => ({
      id: `para-${Date.now()}-${idx}`,
      title: `Paragraf ${idx + 1}`,
      text,
      voiceId: voices[0].id,
      emotionTag: '',
      speed: 1.0,
      status: 'idle',
    }));
    onChangeParagraphs(next);
    setShowBulkImport(false);
    setBulkScript('');
  };

  const generateSingleParagraph = async (para: StudioParagraph): Promise<string> => {
    if (!para.text.trim()) {
      throw new Error(`Teks pada "${para.title}" masih kosong.`);
    }
    const voice = voices.find((v) => v.id === para.voiceId) ?? voices[0];
    const combinedText =
      para.emotionTag && !para.text.includes(para.emotionTag)
        ? `${para.emotionTag} ${para.text}`
        : para.text;

    updateParagraph(para.id, { status: 'generating', errorMessage: undefined });
    try {
      const result = await generateSpeechTimeline({
        text: combinedText,
        voice,
        settings: { ...defaultSettings, speed: para.speed },
        language,
        dictionary,
      });
      updateParagraph(para.id, {
        status: 'ready',
        audioDataUrl: result.audioDataUrl,
        durationSec: result.durationSec,
      });
      return result.audioDataUrl;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghasilkan paragraf.';
      updateParagraph(para.id, { status: 'error', errorMessage: msg });
      throw err;
    }
  };

  const handleRenderAndMergeAll = async () => {
    if (paragraphs.length === 0) return;
    setProjectError(null);
    setIsMergingAll(true);

    try {
      const urls: string[] = [];
      for (const para of paragraphs) {
        if (!para.text.trim()) continue;
        if (para.status === 'ready' && para.audioDataUrl) {
          urls.push(para.audioDataUrl);
        } else {
          const url = await generateSingleParagraph(para);
          urls.push(url);
        }
      }

      if (urls.length === 0) {
        throw new Error('Tidak ada paragraf berisi teks untuk digabungkan.');
      }

      const merged = await mergeWavUrls(urls, gapMs);
      setMergedAudio({ url: merged.audioDataUrl, durationSec: merged.durationSec });
      onMergedAudioReady(merged.audioDataUrl, merged.durationSec);
    } catch (err) {
      setProjectError(err instanceof Error ? err.message : 'Gagal menggabungkan proyek.');
    } finally {
      setIsMergingAll(false);
    }
  };

  const handleAddDictionaryEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dictTerm.trim() || !dictPron.trim()) return;
    const next: PronunciationEntry = {
      id: `dict-${Date.now()}`,
      term: dictTerm.trim(),
      pronunciation: dictPron.trim(),
      category: dictCat,
      caseSensitive: dictCase,
      enabled: true,
    };
    onChangeDictionary([next, ...dictionary]);
    setDictTerm('');
    setDictPron('');
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 self-start">
          <button
            type="button"
            onClick={() => setSubTab('editor')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'editor'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Editor Naskah Per Paragraf ({paragraphs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('dictionary')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'dictionary'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Kamus Pelafalan ({dictionary.filter((d) => d.enabled).length})
          </button>
        </div>

        {subTab === 'editor' && (
          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Bahasa proyek"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageMode)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
            >
              <option value="mixed">ID + EN Campuran</option>
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>

            <select
              aria-label="Jeda antar paragraf"
              value={gapMs}
              onChange={(e) => setGapMs(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
            >
              <option value={250}>Jeda 0.25s</option>
              <option value={450}>Jeda 0.45s</option>
              <option value={800}>Jeda 0.80s</option>
              <option value={1200}>Jeda 1.20s</option>
            </select>

            <button
              type="button"
              onClick={() => setShowBulkImport((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Scissors className="h-3.5 w-3.5" />
              Pecah Naskah Panjang
            </button>

            <button
              type="button"
              onClick={handleRenderAndMergeAll}
              disabled={isMergingAll}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {isMergingAll ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Menggabungkan...
                </>
              ) : (
                'Render & Gabungkan Semua'
              )}
            </button>
          </div>
        )}
      </div>

      {subTab === 'editor' ? (
        <div className="space-y-4">
          {showBulkImport && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <p className="text-xs font-semibold text-slate-900">
                Tempel naskah lengkap (pisahkan tiap paragraf dengan baris kosong)
              </p>
              <textarea
                rows={5}
                value={bulkScript}
                onChange={(e) => setBulkScript(e.target.value)}
                placeholder={'Paragraf pertama...\n\nParagraf kedua...\n\nParagraf ketiga...'}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkImport(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSplitBulkScript}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Pecah Jadi Blok Paragraf
                </button>
              </div>
            </div>
          )}

          {projectError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
            >
              {projectError}
            </div>
          )}

          {/* Paragraph Blocks */}
          <div className="space-y-3">
            {paragraphs.map((para, idx) => (
              <div
                key={para.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-1 items-center gap-2 min-w-0">
                    <span className="font-mono text-xs tabular-nums text-slate-400 shrink-0">
                      #{String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      value={para.title}
                      onChange={(e) => updateParagraph(para.id, { title: e.target.value })}
                      aria-label={`Judul blok ${idx + 1}`}
                      className="w-full max-w-md text-sm font-semibold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => moveParagraph(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Pindah ${para.title} ke atas`}
                      className="rounded p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveParagraph(idx, 1)}
                      disabled={idx === paragraphs.length - 1}
                      aria-label={`Pindah ${para.title} ke bawah`}
                      className="rounded p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeParagraphs(paragraphs.filter((p) => p.id !== para.id))
                      }
                      aria-label={`Hapus ${para.title}`}
                      className="rounded p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={para.text}
                  onChange={(e) =>
                    updateParagraph(para.id, { text: e.target.value, status: 'idle' })
                  }
                  placeholder="Tulis isi paragraf dan tambahkan tag seperti [softly], [pause], [laughing]..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Suara untuk ${para.title}`}
                      value={para.voiceId}
                      onChange={(e) =>
                        updateParagraph(para.id, { voiceId: e.target.value, status: 'idle' })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Emosi untuk ${para.title}`}
                      value={para.emotionTag}
                      onChange={(e) =>
                        updateParagraph(para.id, { emotionTag: e.target.value, status: 'idle' })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                    >
                      {EMOTION_OPTIONS.map((opt) => (
                        <option key={opt.label} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1">
                      <span className="text-[11px] text-slate-500">Speed</span>
                      <input
                        type="range"
                        min={0.7}
                        max={1.4}
                        step={0.05}
                        value={para.speed}
                        onChange={(e) =>
                          updateParagraph(para.id, {
                            speed: Number(e.target.value),
                            status: 'idle',
                          })
                        }
                        className="studio-slider w-16"
                        aria-label={`Kecepatan ${para.title}`}
                      />
                      <span className="font-mono text-[11px] tabular-nums text-slate-800">
                        {para.speed.toFixed(2)}x
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {para.status === 'ready' && para.audioDataUrl && (
                      <audio controls src={para.audioDataUrl} className="h-8 w-44" />
                    )}
                    <button
                      type="button"
                      onClick={() => generateSingleParagraph(para).catch(() => {})}
                      disabled={para.status === 'generating'}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      {para.status === 'generating' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      {para.status === 'ready' ? 'Render Ulang' : 'Render Blok'}
                    </button>
                  </div>
                </div>

                {para.errorMessage && (
                  <p className="text-xs text-red-600">{para.errorMessage}</p>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addParagraph}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white py-3 text-xs font-semibold text-slate-700 hover:border-slate-900 hover:text-slate-900 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Tambah Paragraf Baru
          </button>

          {mergedAudio && (
            <div className="pt-2 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Hasil Gabungan Proyek ({mergedAudio.durationSec.toFixed(1)} detik)
              </h3>
              <AudioPlayerBar
                title="Master Narasi Proyek"
                subtitle={`${paragraphs.length} paragraf digabungkan · jeda ${gapMs}ms`}
                src={mergedAudio.url}
                downloadFileName="studio-project-master.wav"
                onSendToMixer={() => onSendToMixer(mergedAudio.url, 'Master Narasi Proyek')}
                onSendToTranscribe={() =>
                  onSendToTranscribe(mergedAudio.url, 'Master Narasi Proyek')
                }
              />
            </div>
          )}
        </div>
      ) : (
        /* Pronunciation Dictionary Tab */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <form
            onSubmit={handleAddDictionaryEntry}
            className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Tambah Aturan Pelafalan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur cara baca istilah Arab, nama orang/brand, dan singkatan agar TTS melafalkannya dengan tepat.
              </p>
            </div>

            <div>
              <label htmlFor="dict-term" className="block text-xs font-medium text-slate-700 mb-1">
                Kata / Singkatan Asli
              </label>
              <input
                id="dict-term"
                type="text"
                value={dictTerm}
                onChange={(e) => setDictTerm(e.target.value)}
                placeholder="Contoh: BPJS, Syukron, Qurban"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="dict-pron" className="block text-xs font-medium text-slate-700 mb-1">
                Cara Baca (Fonetik)
              </label>
              <input
                id="dict-pron"
                type="text"
                value={dictPron}
                onChange={(e) => setDictPron(e.target.value)}
                placeholder="Contoh: be-pe-je-es, syuk-ron"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dict-cat" className="block text-xs font-medium text-slate-700 mb-1">
                  Kategori
                </label>
                <select
                  id="dict-cat"
                  value={dictCat}
                  onChange={(e) =>
                    setDictCat(e.target.value as PronunciationEntry['category'])
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                >
                  <option value="Arabic">Istilah Arab</option>
                  <option value="Acronym">Singkatan</option>
                  <option value="Name">Nama Orang</option>
                  <option value="Brand">Merek / Brand</option>
                  <option value="Custom">Lainnya</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dictCase}
                    onChange={(e) => setDictCase(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Peka huruf kapital
                </label>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Simpan ke Kamus
            </button>

            <div className="border-t border-slate-100 pt-4 space-y-2">
              <label htmlFor="dict-test" className="block text-xs font-semibold text-slate-800">
                Uji Coba Kalimat Langsung
              </label>
              <textarea
                id="dict-test"
                rows={2}
                value={dictTestInput}
                onChange={(e) => setDictTestInput(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800 focus:border-slate-900 focus:outline-none"
              />
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <p className="text-[11px] text-slate-500 mb-1">Hasil pembacaan:</p>
                <p className="font-mono text-xs text-slate-900">
                  {applyPronunciationDictionary(dictTestInput, dictionary)}
                </p>
              </div>
            </div>
          </form>

          {/* Dictionary Table */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Daftar Kamus Pelafalan ({dictionary.length})
              </h3>
            </div>

            <div className="divide-y divide-slate-100">
              {dictionary.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={entry.enabled}
                      onChange={() =>
                        onChangeDictionary(
                          dictionary.map((d) =>
                            d.id === entry.id ? { ...d, enabled: !d.enabled } : d,
                          ),
                        )
                      }
                      aria-label={`Aktifkan aturan ${entry.term}`}
                      className="rounded border-slate-300"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-semibold text-slate-900">{entry.term}</span>
                        <span className="text-slate-400">→</span>
                        <span className="font-mono text-xs text-slate-700">
                          {entry.pronunciation}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {entry.category} · {entry.caseSensitive ? 'Case-sensitive' : 'Semua kapitalisasi'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeDictionary(dictionary.filter((d) => d.id !== entry.id))
                    }
                    aria-label={`Hapus aturan ${entry.term}`}
                    className="rounded p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
