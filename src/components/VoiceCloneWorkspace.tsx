import React, { useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Mic,
  RefreshCw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { SAMPLE_REFERENCE_AUDIO_URL } from '../data/defaultData';
import { VoiceProfile } from '../types/studio';
import { postJson } from '../utils/apiClient';
import { AudioPlayerBar } from './AudioPlayerBar';

interface VoiceCloneWorkspaceProps {
  voices: VoiceProfile[];
  selectedVoiceId: string;
  onSelectVoice: (id: string) => void;
  onAddVoice: (voice: VoiceProfile) => void;
  onUpdateVoice: (voice: VoiceProfile) => void;
  onDeleteVoice: (id: string) => void;
}

function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const VoiceCloneWorkspace: React.FC<VoiceCloneWorkspaceProps> = ({
  voices,
  selectedVoiceId,
  onSelectVoice,
  onAddVoice,
  onUpdateVoice,
  onDeleteVoice,
}) => {
  const primaryVoice = voices.find((v) => v.isPrimaryBase) ?? voices[0];
  const [newVoiceName, setNewVoiceName] = useState('');
  const [uploadedBlob, setUploadedBlob] = useState<Blob | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string>('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isReanalyzingBase, setIsReanalyzingBase] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedBlob(file);
    setUploadedFileName(file.name);
    setUploadedPreviewUrl(URL.createObjectURL(file));
    if (!newVoiceName.trim()) {
      setNewVoiceName(file.name.replace(/\.[^.]+$/, ''));
    }
    setErrorMsg(null);
  };

  const startRecording = async () => {
    try {
      setErrorMsg(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        setUploadedBlob(blob);
        setUploadedFileName('Rekaman Mikrofon');
        setUploadedPreviewUrl(URL.createObjectURL(blob));
        if (!newVoiceName.trim()) {
          setNewVoiceName(`Suara Rekaman ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`);
        }
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSec(0);
      timerRef.current = window.setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg('Izin mikrofon tidak tersedia. Silakan unggah file audio sebagai gantinya.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
  };

  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadedBlob) {
      setErrorMsg('Unggah file audio atau rekam suara terlebih dahulu.');
      return;
    }
    if (!newVoiceName.trim()) {
      setErrorMsg('Masukkan nama profil suara.');
      return;
    }

    setErrorMsg(null);
    setIsAnalyzing(true);

    try {
      const dataUrl = await fileToBase64(uploadedBlob);
      const data = await postJson<{
        gender: VoiceProfile['gender'];
        baseVoiceName: VoiceProfile['baseVoiceName'];
        languages: string[];
        pitchDescriptor: string;
        paceDescriptor: string;
        acousticSummary: string;
        stylePrompt: string;
        referenceTranscript: string;
      }>(
        '/api/voice/analyze',
        {
          audioBase64: dataUrl,
          mimeType: uploadedBlob.type || 'audio/mp3',
          customName: newVoiceName.trim(),
        },
        'Gagal menganalisis sampel suara.',
      );

      const cloned: VoiceProfile = {
        id: `voice-clone-${Date.now()}`,
        name: `${newVoiceName.trim()} (Cloned)`,
        subtitle: `Cloned from ${uploadedFileName || 'Audio Sample'} · ${data.gender}`,
        isCloned: true,
        referenceAudioUrl: dataUrl,
        referenceTranscript: data.referenceTranscript,
        baseVoiceName: data.baseVoiceName,
        gender: data.gender,
        languages: data.languages,
        acousticSummary: data.acousticSummary,
        stylePrompt: data.stylePrompt,
        pitchDescriptor: data.pitchDescriptor,
        paceDescriptor: data.paceDescriptor,
        createdAt: new Date().toISOString(),
      };

      onAddVoice(cloned);
      onSelectVoice(cloned.id);
      setNewVoiceName('');
      setUploadedBlob(null);
      setUploadedFileName('');
      setUploadedPreviewUrl('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat kloning suara.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleReanalyzeBase = async () => {
    if (!primaryVoice) return;
    setIsReanalyzingBase(true);
    setErrorMsg(null);
    try {
      const data = await postJson<{
        gender: VoiceProfile['gender'];
        baseVoiceName: VoiceProfile['baseVoiceName'];
        languages: string[];
        pitchDescriptor: string;
        paceDescriptor: string;
        acousticSummary: string;
        stylePrompt: string;
        referenceTranscript: string;
      }>(
        '/api/voice/analyze',
        {
          useSampleAsset: true,
          customName: primaryVoice.name,
        },
        'Gagal menganalisis ulang suara referensi.',
      );
      onUpdateVoice({
        ...primaryVoice,
        baseVoiceName: data.baseVoiceName,
        gender: data.gender,
        languages: data.languages,
        acousticSummary: data.acousticSummary,
        stylePrompt: data.stylePrompt,
        pitchDescriptor: data.pitchDescriptor,
        paceDescriptor: data.paceDescriptor,
        referenceTranscript: data.referenceTranscript || primaryVoice.referenceTranscript,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menganalisis ulang.');
    } finally {
      setIsReanalyzingBase(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Primary Base Voice Reference (My_Video_1b31ab36.mp3) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Suara Basis Utama · Sample Referensi Aktif
            </p>
            <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
              {primaryVoice.name}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {primaryVoice.pitchDescriptor} · {primaryVoice.paceDescriptor} · Base Persona: {primaryVoice.baseVoiceName}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReanalyzeBase}
              disabled={isReanalyzingBase}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isReanalyzingBase ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Analisis Ulang Audio
            </button>
            <button
              type="button"
              onClick={() => onSelectVoice(primaryVoice.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                selectedVoiceId === primaryVoice.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {selectedVoiceId === primaryVoice.id && <Check className="h-3.5 w-3.5" />}
              {selectedVoiceId === primaryVoice.id ? 'Dipakai di TTS' : 'Gunakan Suara Ini'}
            </button>
          </div>
        </div>

        <AudioPlayerBar
          title="Sampel Referensi Asli (My_Video_1b31ab36.mp3)"
          subtitle={primaryVoice.referenceTranscript}
          src={primaryVoice.referenceAudioUrl || SAMPLE_REFERENCE_AUDIO_URL}
          downloadFileName="My_Video_1b31ab36.mp3"
        />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 border-t border-slate-100 pt-4">
          <div>
            <p className="text-xs font-semibold text-slate-800">Ringkasan Akustik</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              {primaryVoice.acousticSummary}
            </p>
          </div>
          <div>
            <label
              htmlFor="base-style-prompt"
              className="block text-xs font-semibold text-slate-800"
            >
              Profil Persona Voice Design (Dapat Diedit)
            </label>
            <textarea
              id="base-style-prompt"
              rows={4}
              value={primaryVoice.stylePrompt}
              onChange={(e) =>
                onUpdateVoice({ ...primaryVoice, stylePrompt: e.target.value })
              }
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-slate-50/50 p-2.5 text-xs leading-relaxed text-slate-700 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Clone a New Voice */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <form
          onSubmit={handleCloneSubmit}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Kloning Suara Baru
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unggah rekaman bersih (5–30 detik) atau rekam langsung dari mikrofon untuk mengekstrak karakter vokal.
            </p>
          </div>

          <div>
            <label
              htmlFor="new-voice-name"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Nama Profil Suara
            </label>
            <input
              id="new-voice-name"
              type="text"
              value={newVoiceName}
              onChange={(e) => setNewVoiceName(e.target.value)}
              placeholder="Contoh: Nadia · Host Podcast"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center hover:border-slate-900 transition-colors">
              <Upload className="h-4 w-4 text-slate-600" />
              <span className="text-xs font-medium text-slate-800">Unggah Audio</span>
              <span className="text-[11px] text-slate-500">MP3 / WAV / M4A</span>
              <input
                type="file"
                accept="audio/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border px-3 py-4 text-center transition-colors cursor-pointer ${
                isRecording
                  ? 'border-red-500 bg-red-50 text-red-700'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-900'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  <span className="text-xs font-semibold font-mono tabular-nums">
                    Stop ({recordSec}s)
                  </span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 text-slate-600" />
                  <span className="text-xs font-medium">Rekam Mikrofon</span>
                  <span className="text-[11px] text-slate-500">Langsung di browser</span>
                </>
              )}
            </button>
          </div>

          {uploadedPreviewUrl && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-medium text-slate-800 mb-2">
                Preview: {uploadedFileName}
              </p>
              <audio controls src={uploadedPreviewUrl} className="w-full h-8" />
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isAnalyzing}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menganalisis Karakter Suara...
              </>
            ) : (
              'Analisis & Simpan Kloning Suara'
            )}
          </button>
        </form>

        {/* Saved Voices Library */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-semibold text-slate-900">
              Pustaka Suara ({voices.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih suara utama untuk TTS atau gunakan variasi suara berbeda per paragraf di Studio Proyek.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {voices.map((voice) => {
              const isSelected = voice.id === selectedVoiceId;
              return (
                <div
                  key={voice.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-slate-900">
                        {voice.name}
                      </p>
                      <span className="text-xs text-slate-500">
                        {voice.isCloned ? 'Cloned' : 'Preset'} · {voice.baseVoiceName}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {voice.acousticSummary}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400">
                      {voice.pitchDescriptor} · {voice.paceDescriptor}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectVoice(voice.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isSelected ? 'Aktif' : 'Pilih'}
                    </button>
                    {!voice.isPrimaryBase && voice.isCloned && (
                      <button
                        type="button"
                        onClick={() => onDeleteVoice(voice.id)}
                        aria-label={`Hapus ${voice.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
