import React, { useState } from 'react';
import {
  Disc3,
  Loader2,
  Music,
  Sliders,
  Trash2,
  Upload,
  Waves,
} from 'lucide-react';
import { SFX_TAG_LIST } from '../data/audioTags';
import { BgmTrack, SfxBlueprint, SfxItem } from '../types/studio';
import {
  mapTagToSfxBlueprint,
  mixMasterTracks,
  synthesizeBgmToWav,
  synthesizeSfxToWav,
} from '../utils/audioSynth';
import { AudioPlayerBar } from './AudioPlayerBar';

interface SfxMixerWorkspaceProps {
  sfxItems: SfxItem[];
  onAddSfx: (item: SfxItem) => void;
  onDeleteSfx: (id: string) => void;
  bgmTracks: BgmTrack[];
  onAddBgm: (track: BgmTrack) => void;
  onDeleteBgm: (id: string) => void;
  voiceSource: { url: string; title: string } | null;
  onSendMasterToTranscribe: (url: string, title: string) => void;
}

const BGM_MOOD_PRESETS = [
  'Warm Acoustic Lo-Fi',
  'Soft Emotional Piano',
  'Calm Ambient Cafe',
  'Cinematic Documentary',
  'Upbeat Morning Groove',
];

export const SfxMixerWorkspace: React.FC<SfxMixerWorkspaceProps> = ({
  sfxItems,
  onAddSfx,
  onDeleteSfx,
  bgmTracks,
  onAddBgm,
  onDeleteBgm,
  voiceSource,
  onSendMasterToTranscribe,
}) => {
  // SFX Generator state
  const [sfxPrompt, setSfxPrompt] = useState('Hujan rintik malam hari di atap warung');
  const [sfxDuration, setSfxDuration] = useState(3.0);
  const [isGeneratingSfx, setIsGeneratingSfx] = useState(false);
  const [sfxError, setSfxError] = useState<string | null>(null);

  // BGM Composer state
  const [bgmPrompt, setBgmPrompt] = useState('Warm Acoustic Lo-Fi');
  const [bgmBpm, setBgmBpm] = useState(84);
  const [bgmDuration, setBgmDuration] = useState(14);
  const [isComposingBgm, setIsComposingBgm] = useState(false);
  const [bgmError, setBgmError] = useState<string | null>(null);

  // Mixer state
  const [selectedVoiceUrl, setSelectedVoiceUrl] = useState<string>(voiceSource?.url ?? '');
  const [selectedBgmId, setSelectedBgmId] = useState<string>(bgmTracks[0]?.id ?? '');
  const [selectedSfxId, setSelectedSfxId] = useState<string>(sfxItems[0]?.id ?? '');

  const [voiceVol, setVoiceVol] = useState(100);
  const [bgmVol, setBgmVol] = useState(28);
  const [bgmLoop, setBgmLoop] = useState(true);
  const [autoDucking, setAutoDucking] = useState(true);
  const [fadeInSec, setFadeInSec] = useState(1.0);
  const [fadeOutSec, setFadeOutSec] = useState(1.5);
  const [sfxVol, setSfxVol] = useState(65);
  const [sfxOffsetSec, setSfxOffsetSec] = useState(0.5);
  const [isMixing, setIsMixing] = useState(false);
  const [masterMix, setMasterMix] = useState<{ url: string; durationSec: number } | null>(null);
  const [mixError, setMixError] = useState<string | null>(null);

  const activeVoiceUrl = selectedVoiceUrl || voiceSource?.url || '';
  const activeBgm = bgmTracks.find((b) => b.id === selectedBgmId) ?? bgmTracks[0] ?? null;
  const activeSfx = sfxItems.find((s) => s.id === selectedSfxId) ?? sfxItems[0] ?? null;

  const handleGenerateSfx = async (overridePrompt?: string) => {
    const promptToUse = (overridePrompt ?? sfxPrompt).trim();
    if (!promptToUse) return;
    setSfxError(null);
    setIsGeneratingSfx(true);

    try {
      let blueprint: SfxBlueprint;
      if (promptToUse.startsWith('[') && promptToUse.endsWith(']')) {
        blueprint = {
          ...mapTagToSfxBlueprint(promptToUse),
          durationSec: sfxDuration,
        };
      } else {
        const res = await fetch('/api/sfx/plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: promptToUse, durationSec: sfxDuration }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal merancang efek suara.');
        blueprint = data.blueprint;
      }

      const rendered = await synthesizeSfxToWav(blueprint);
      const item: SfxItem = {
        id: `sfx-${Date.now()}`,
        prompt: promptToUse,
        durationSec: rendered.durationSec,
        audioDataUrl: rendered.audioDataUrl,
        blueprint,
        createdAt: new Date().toISOString(),
      };
      onAddSfx(item);
      setSelectedSfxId(item.id);
    } catch (err) {
      setSfxError(err instanceof Error ? err.message : 'Gagal membuat efek suara.');
    } finally {
      setIsGeneratingSfx(false);
    }
  };

  const handleComposeBgm = async () => {
    if (!bgmPrompt.trim()) return;
    setBgmError(null);
    setIsComposingBgm(true);

    try {
      const res = await fetch('/api/bgm/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: bgmPrompt,
          bpm: bgmBpm,
          durationSec: bgmDuration,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyusun musik latar.');

      const rendered = await synthesizeBgmToWav(data.composition);
      const track: BgmTrack = {
        id: `bgm-${Date.now()}`,
        title: data.composition.title || bgmPrompt,
        prompt: bgmPrompt,
        bpm: bgmBpm,
        durationSec: rendered.durationSec,
        audioDataUrl: rendered.audioDataUrl,
        createdAt: new Date().toISOString(),
      };
      onAddBgm(track);
      setSelectedBgmId(track.id);
    } catch (err) {
      setBgmError(err instanceof Error ? err.message : 'Gagal membuat musik latar.');
    } finally {
      setIsComposingBgm(false);
    }
  };

  const handleUploadBgm = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const track: BgmTrack = {
        id: `bgm-upload-${Date.now()}`,
        title: file.name.replace(/\.[^.]+$/, ''),
        prompt: 'Uploaded BGM',
        bpm: 90,
        durationSec: 15,
        audioDataUrl: String(reader.result || ''),
        createdAt: new Date().toISOString(),
      };
      onAddBgm(track);
      setSelectedBgmId(track.id);
    };
    reader.readAsDataURL(file);
  };

  const handleMixMaster = async () => {
    if (!activeVoiceUrl && !activeBgm && !activeSfx) {
      setMixError('Pilih minimal satu trek (Suara, BGM, atau SFX) untuk digabungkan.');
      return;
    }
    setMixError(null);
    setIsMixing(true);
    try {
      const result = await mixMasterTracks({
        voiceUrl: activeVoiceUrl || undefined,
        voiceVolume: voiceVol / 100,
        bgmUrl: activeBgm?.audioDataUrl,
        bgmVolume: bgmVol / 100,
        bgmLoop,
        bgmAutoDucking: autoDucking,
        fadeInSec,
        fadeOutSec,
        sfxUrl: activeSfx?.audioDataUrl,
        sfxVolume: sfxVol / 100,
        sfxOffsetSec,
      });
      setMasterMix({ url: result.audioDataUrl, durationSec: result.durationSec });
    } catch (err) {
      setMixError(err instanceof Error ? err.message : 'Gagal menggabungkan trek audio.');
    } finally {
      setIsMixing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Sound Effects Generator */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Waves className="h-4 w-4 text-slate-700" />
              <h2 className="text-base font-semibold text-slate-900">
                Generator Efek Suara (SFX)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Buat efek suara dari prompt (hujan, ketukan pintu, bel, mesin) atau pilih preset cepat.
            </p>
          </div>

          <div>
            <label htmlFor="sfx-prompt" className="block text-xs font-medium text-slate-700 mb-1.5">
              Deskripsi Efek Suara
            </label>
            <textarea
              id="sfx-prompt"
              rows={2}
              value={sfxPrompt}
              onChange={(e) => setSfxPrompt(e.target.value)}
              placeholder="Contoh: ketukan pintu kayu 3 kali, hujan deras..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label htmlFor="sfx-dur" className="font-medium text-slate-700">
                Durasi SFX
              </label>
              <span className="font-mono tabular-nums text-slate-900">
                {sfxDuration.toFixed(1)}s
              </span>
            </div>
            <input
              id="sfx-dur"
              type="range"
              min={1.0}
              max={8.0}
              step={0.5}
              value={sfxDuration}
              onChange={(e) => setSfxDuration(Number(e.target.value))}
              className="studio-slider w-full"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-slate-500 mb-2">Preset Cepat</p>
            <div className="flex flex-wrap gap-1.5">
              {SFX_TAG_LIST.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setSfxPrompt(tag);
                    handleGenerateSfx(tag);
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700 hover:border-slate-900 hover:bg-slate-50 cursor-pointer"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {sfxError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {sfxError}
            </div>
          )}

          <button
            type="button"
            onClick={() => handleGenerateSfx()}
            disabled={isGeneratingSfx}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {isGeneratingSfx ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyintesis SFX...
              </>
            ) : (
              'Buat Efek Suara'
            )}
          </button>

          {/* SFX Library */}
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <p className="text-xs font-semibold text-slate-800">
              Pustaka SFX ({sfxItems.length})
            </p>
            {sfxItems.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada efek suara dibuat.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto pr-1">
                {sfxItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-900 truncate">
                        {item.prompt}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedSfxId(item.id)}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                            activeSfx?.id === item.id
                              ? 'bg-slate-900 text-white'
                              : 'border border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {activeSfx?.id === item.id ? 'Di Mixer' : 'Pakai'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSfx(item.id)}
                          aria-label={`Hapus SFX ${item.prompt}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <audio controls src={item.audioDataUrl} className="w-full h-7" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right: Background Music & 3-Track Simple Mixer */}
        <section className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <Music className="h-4 w-4 text-slate-700" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Musik Latar (Background Music)
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Komposisi musik latar otomatis atau unggah trek instrumental sendiri.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 self-start">
                <Upload className="h-3.5 w-3.5" />
                Unggah BGM
                <input type="file" accept="audio/*" onChange={handleUploadBgm} className="hidden" />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {BGM_MOOD_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBgmPrompt(preset)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    bgmPrompt === preset
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="bgm-prompt" className="block text-xs font-medium text-slate-700 mb-1">
                  Prompt Gaya Musik
                </label>
                <input
                  id="bgm-prompt"
                  type="text"
                  value={bgmPrompt}
                  onChange={(e) => setBgmPrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="bgm-bpm" className="font-medium text-slate-700">Tempo</label>
                  <span className="font-mono tabular-nums text-slate-900">{bgmBpm} BPM</span>
                </div>
                <input
                  id="bgm-bpm"
                  type="range"
                  min={60}
                  max={135}
                  value={bgmBpm}
                  onChange={(e) => setBgmBpm(Number(e.target.value))}
                  className="studio-slider w-full mt-2"
                />
              </div>
            </div>

            {bgmError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {bgmError}
              </div>
            )}

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span>Durasi loop:</span>
                <select
                  aria-label="Durasi BGM"
                  value={bgmDuration}
                  onChange={(e) => setBgmDuration(Number(e.target.value))}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                >
                  <option value={10}>10 detik</option>
                  <option value={14}>14 detik</option>
                  <option value={20}>20 detik</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleComposeBgm}
                disabled={isComposingBgm}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {isComposingBgm ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Menyusun Musik...
                  </>
                ) : (
                  <>
                    <Disc3 className="h-3.5 w-3.5" />
                    Buat Musik Latar
                  </>
                )}
              </button>
            </div>

            {bgmTracks.length > 0 && (
              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                {bgmTracks.map((track) => (
                  <div
                    key={track.id}
                    className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{track.title}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {track.bpm} BPM · {track.durationSec.toFixed(1)}s
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <audio controls src={track.audioDataUrl} className="h-7 w-40" />
                      <button
                        type="button"
                        onClick={() => setSelectedBgmId(track.id)}
                        className={`rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          activeBgm?.id === track.id
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {activeBgm?.id === track.id ? 'Aktif' : 'Pilih'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBgm(track.id)}
                        aria-label={`Hapus BGM ${track.title}`}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3-Track Simple Mixer */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-slate-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  Mixer 3-Trek Sederhana
                </h2>
              </div>
              <span className="text-xs text-slate-500">Auto-Ducking · Fade In/Out</span>
            </div>

            <div className="space-y-3 divide-y divide-slate-100">
              {/* Track 1: Voice */}
              <div className="pt-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Trek 1 · Narasi Suara</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {activeVoiceUrl
                        ? voiceSource?.title || 'Audio Suara Terpilih'
                        : 'Belum ada TTS/Proyek dikirim. Pakai tombol "Kirim ke Mixer" atau unggah/pakai sampel.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedVoiceUrl('/assets/aistudio/My_Video_1b31ab36.mp3')}
                    className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    Pakai Sampel Referensi
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-600 w-16">Volume</span>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={voiceVol}
                    onChange={(e) => setVoiceVol(Number(e.target.value))}
                    className="studio-slider flex-1"
                    aria-label="Volume trek suara"
                  />
                  <span className="font-mono text-xs tabular-nums text-slate-900 w-12 text-right">
                    {voiceVol}%
                  </span>
                </div>
              </div>

              {/* Track 2: BGM */}
              <div className="pt-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-semibold text-slate-900">
                    Trek 2 · Musik Latar ({activeBgm ? activeBgm.title : 'Belum dipilih'})
                  </p>
                  <div className="flex items-center gap-3 text-xs text-slate-700">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bgmLoop}
                        onChange={(e) => setBgmLoop(e.target.checked)}
                      />
                      Loop
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoDucking}
                        onChange={(e) => setAutoDucking(e.target.checked)}
                      />
                      Auto-Ducking
                    </label>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-600 w-16">Volume</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={bgmVol}
                    onChange={(e) => setBgmVol(Number(e.target.value))}
                    className="studio-slider flex-1"
                    aria-label="Volume musik latar"
                  />
                  <span className="font-mono text-xs tabular-nums text-slate-900 w-12 text-right">
                    {bgmVol}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">Fade In</span>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      step={0.5}
                      value={fadeInSec}
                      onChange={(e) => setFadeInSec(Number(e.target.value))}
                      className="studio-slider flex-1"
                    />
                    <span className="font-mono tabular-nums text-slate-700">{fadeInSec}s</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">Fade Out</span>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      step={0.5}
                      value={fadeOutSec}
                      onChange={(e) => setFadeOutSec(Number(e.target.value))}
                      className="studio-slider flex-1"
                    />
                    <span className="font-mono tabular-nums text-slate-700">{fadeOutSec}s</span>
                  </div>
                </div>
              </div>

              {/* Track 3: SFX */}
              <div className="pt-3 space-y-2">
                <p className="text-xs font-semibold text-slate-900">
                  Trek 3 · Efek Suara ({activeSfx ? activeSfx.prompt : 'Belum dipilih'})
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600">Vol</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sfxVol}
                      onChange={(e) => setSfxVol(Number(e.target.value))}
                      className="studio-slider flex-1"
                    />
                    <span className="font-mono text-xs tabular-nums text-slate-900">{sfxVol}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600">Mulai di</span>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={0.5}
                      value={sfxOffsetSec}
                      onChange={(e) => setSfxOffsetSec(Number(e.target.value))}
                      className="studio-slider flex-1"
                    />
                    <span className="font-mono text-xs tabular-nums text-slate-900">{sfxOffsetSec}s</span>
                  </div>
                </div>
              </div>
            </div>

            {mixError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {mixError}
              </div>
            )}

            <button
              type="button"
              onClick={handleMixMaster}
              disabled={isMixing}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {isMixing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menggabungkan Trek...
                </>
              ) : (
                'Render Master Mix (.WAV)'
              )}
            </button>
          </div>

          {masterMix && (
            <AudioPlayerBar
              title="Master Audio Mix"
              subtitle={`Durasi ${masterMix.durationSec.toFixed(1)}s · Auto-ducking ${autoDucking ? 'Aktif' : 'Nonaktif'}`}
              src={masterMix.url}
              downloadFileName="suaracraft-master-mix.wav"
              onSendToTranscribe={() =>
                onSendMasterToTranscribe(masterMix.url, 'Master Audio Mix')
              }
            />
          )}
        </section>
      </div>
    </div>
  );
};
