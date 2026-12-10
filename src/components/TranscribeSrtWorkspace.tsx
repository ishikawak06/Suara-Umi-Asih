import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileAudio,
  Loader2,
  Plus,
  Subtitles,
  Trash2,
  Upload,
} from 'lucide-react';
import { SAMPLE_REFERENCE_AUDIO_URL } from '../data/defaultData';
import { SubtitleCue } from '../types/studio';
import { generateSrt, generateVtt, msToSrtTime } from '../utils/srt';
import { AudioPlayerBar } from './AudioPlayerBar';

interface TranscribeSrtWorkspaceProps {
  cues: SubtitleCue[];
  onChangeCues: (next: SubtitleCue[]) => void;
  incomingAudio: { url: string; title: string } | null;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export const TranscribeSrtWorkspace: React.FC<TranscribeSrtWorkspaceProps> = ({
  cues,
  onChangeCues,
  incomingAudio,
}) => {
  const [sourceUrl, setSourceUrl] = useState<string>(
    incomingAudio?.url || SAMPLE_REFERENCE_AUDIO_URL,
  );
  const [sourceTitle, setSourceTitle] = useState<string>(
    incomingAudio?.title || 'Sampel Referensi (My_Video_1b31ab36.mp3)',
  );
  const [sourceMime, setSourceMime] = useState<string>('audio/mp3');
  const [transcript, setTranscript] = useState<string>('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentPlayMs, setCurrentPlayMs] = useState(0);
  const [seekToMs, setSeekToMs] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const srtOutput = useMemo(() => generateSrt(cues), [cues]);
  const vttOutput = useMemo(() => generateVtt(cues), [cues]);

  const handleUploadAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await blobToDataUrl(file);
    setSourceUrl(dataUrl);
    setSourceTitle(file.name);
    setSourceMime(file.type || 'audio/mp3');
    setErrorMsg(null);
  };

  const handleTranscribe = async () => {
    setErrorMsg(null);
    setIsTranscribing(true);
    try {
      const isSample = sourceUrl === SAMPLE_REFERENCE_AUDIO_URL;
      let audioBase64: string | undefined;
      let mimeType = sourceMime;

      if (!isSample) {
        if (sourceUrl.startsWith('data:')) {
          audioBase64 = sourceUrl;
          const mimeMatch = sourceUrl.match(/^data:([^;]+);/);
          if (mimeMatch) mimeType = mimeMatch[1];
        } else {
          const res = await fetch(sourceUrl);
          const blob = await res.blob();
          audioBase64 = await blobToDataUrl(blob);
          mimeType = blob.type || 'audio/wav';
        }
      }

      const response = await fetch('/api/stt/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          useSampleAsset: isSample,
          audioBase64,
          mimeType,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Gagal mentranskripsi audio.');
      }

      setTranscript(data.transcript || '');
      onChangeCues(data.cues || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat transkrip.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const downloadTextFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopySrt = async () => {
    if (!srtOutput) return;
    await navigator.clipboard.writeText(srtOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const updateCue = (id: string, patch: Partial<SubtitleCue>) => {
    onChangeCues(cues.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const addEmptyCue = () => {
    const lastEnd = cues.length > 0 ? cues[cues.length - 1].endMs : 0;
    onChangeCues([
      ...cues,
      {
        id: `cue-${Date.now()}`,
        index: cues.length + 1,
        startMs: lastEnd + 200,
        endMs: lastEnd + 2200,
        text: 'Baris subtitle baru',
      },
    ]);
  };

  return (
    <div className="space-y-6">
      {/* Audio Source Selection */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Speech to Text & Generator Subtitle (.SRT)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Transkripsi otomatis Bahasa Indonesia, Inggris, atau campuran beserta penanda waktu subtitle.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSourceUrl(SAMPLE_REFERENCE_AUDIO_URL);
                setSourceTitle('Sampel Referensi (My_Video_1b31ab36.mp3)');
                setSourceMime('audio/mp3');
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                sourceUrl === SAMPLE_REFERENCE_AUDIO_URL
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Pakai Sampel Referensi
            </button>

            {incomingAudio && (
              <button
                type="button"
                onClick={() => {
                  setSourceUrl(incomingAudio.url);
                  setSourceTitle(incomingAudio.title);
                  setSourceMime('audio/wav');
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  sourceUrl === incomingAudio.url
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Pakai Audio Studio Terbaru
              </button>
            )}

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" />
              Unggah Audio
              <input
                type="file"
                accept="audio/*"
                onChange={handleUploadAudio}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <AudioPlayerBar
          title={sourceTitle}
          subtitle="Klik baris subtitle di bawah untuk melompat ke timestamp audio"
          src={sourceUrl}
          onTimeUpdate={setCurrentPlayMs}
          seekToMs={seekToMs}
        />

        {errorMsg && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            Sumber aktif: <span className="font-medium text-slate-800">{sourceTitle}</span>
          </p>
          <button
            type="button"
            onClick={handleTranscribe}
            disabled={isTranscribing}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {isTranscribing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Mentranskripsi Audio...
              </>
            ) : (
              <>
                <Subtitles className="h-4 w-4" />
                Transkripsi & Buat SRT
              </>
            )}
          </button>
        </div>
      </section>

      {/* Transcript + Cue Editor + Live SRT Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Cue Editor */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Editor Baris Subtitle ({cues.length})
            </h3>
            <button
              type="button"
              onClick={addEmptyCue}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Cue
            </button>
          </div>

          {transcript && (
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold text-slate-600 mb-1">
                Transkrip Lengkap
              </p>
              <p className="text-xs leading-relaxed text-slate-800">{transcript}</p>
            </div>
          )}

          {cues.length === 0 ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center text-center space-y-2">
              <FileAudio className="h-8 w-8 text-slate-300" />
              <p className="text-xs text-slate-500 max-w-xs">
                Klik "Transkripsi & Buat SRT" untuk menghasilkan daftar subtitle dengan timestamp otomatis.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {cues.map((cue, idx) => {
                const isActive =
                  currentPlayMs >= cue.startMs && currentPlayMs <= cue.endMs;
                return (
                  <div
                    key={cue.id}
                    className={`rounded-lg border p-3 transition-colors ${
                      isActive
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                        <button
                          type="button"
                          onClick={() => setSeekToMs(cue.startMs)}
                          className="rounded bg-slate-100 px-2 py-0.5 text-slate-800 hover:bg-slate-200 cursor-pointer"
                          title="Putar dari waktu ini"
                        >
                          #{idx + 1} · {msToSrtTime(cue.startMs)}
                        </button>
                        <span className="text-slate-400">→</span>
                        <span className="text-slate-600">{msToSrtTime(cue.endMs)}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="text-[11px] text-slate-500">
                          Start(ms)
                          <input
                            type="number"
                            value={cue.startMs}
                            onChange={(e) =>
                              updateCue(cue.id, { startMs: Number(e.target.value) })
                            }
                            className="ml-1 w-16 rounded border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] text-slate-800"
                          />
                        </label>
                        <label className="text-[11px] text-slate-500">
                          End(ms)
                          <input
                            type="number"
                            value={cue.endMs}
                            onChange={(e) =>
                              updateCue(cue.id, { endMs: Number(e.target.value) })
                            }
                            className="ml-1 w-16 rounded border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] text-slate-800"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeCues(cues.filter((c) => c.id !== cue.id))
                          }
                          aria-label={`Hapus subtitle ${idx + 1}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={cue.text}
                      onChange={(e) => updateCue(cue.id, { text: e.target.value })}
                      aria-label={`Teks subtitle ${idx + 1}`}
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: SRT & VTT Export Preview */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Preview Ekspor .SRT
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopySrt}
                disabled={!srtOutput}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Tersalin' : 'Salin'}
              </button>
            </div>
          </div>

          <pre className="min-h-[260px] max-h-[420px] overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
            {srtOutput || 'Format SubRip (.srt) akan tampil di sini setelah transkripsi.'}
          </pre>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={!srtOutput}
              onClick={() => downloadTextFile(srtOutput, 'subtitles.srt')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh .SRT
            </button>
            <button
              type="button"
              disabled={!vttOutput || cues.length === 0}
              onClick={() => downloadTextFile(vttOutput, 'subtitles.vtt')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh .VTT
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
