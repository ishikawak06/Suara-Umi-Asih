import { useEffect, useState } from 'react';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { StudioProjectWorkspace } from './components/StudioProjectWorkspace';
import { SfxMixerWorkspace } from './components/SfxMixerWorkspace';
import { TranscribeSrtWorkspace } from './components/TranscribeSrtWorkspace';
import { TtsWorkspace } from './components/TtsWorkspace';
import { VoiceCloneWorkspace } from './components/VoiceCloneWorkspace';
import {
  BgmTrack,
  GeneratedClip,
  PronunciationEntry,
  SfxItem,
  StudioParagraph,
  SubtitleCue,
  VoiceProfile,
  VoiceSettings,
} from './types/studio';
import { loadStudioState, saveStudioState } from './utils/storage';

type WorkspaceTab = 'tts' | 'clone' | 'studio' | 'mixer' | 'transcribe';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'tts', label: 'Text to Speech' },
  { id: 'clone', label: 'Voice Clone' },
  { id: 'studio', label: 'Studio Project' },
  { id: 'mixer', label: 'SFX & Mixer' },
  { id: 'transcribe', label: 'Transcribe & SRT' },
];

export default function App() {
  const [initial] = useState(() => loadStudioState());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('tts');
  const [studioSubTab, setStudioSubTab] = useState<'editor' | 'dictionary'>('editor');

  const [voices, setVoices] = useState<VoiceProfile[]>(initial.voices);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(initial.selectedVoiceId);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(initial.voiceSettings);
  const [ttsScript, setTtsScript] = useState<string>(initial.ttsScript);
  const [dictionary, setDictionary] = useState<PronunciationEntry[]>(initial.dictionary);
  const [paragraphs, setParagraphs] = useState<StudioParagraph[]>(initial.paragraphs);
  const [clips, setClips] = useState<GeneratedClip[]>(initial.clips);
  const [sfxItems, setSfxItems] = useState<SfxItem[]>(initial.sfxItems);
  const [bgmTracks, setBgmTracks] = useState<BgmTrack[]>(initial.bgmTracks);
  const [subtitleCues, setSubtitleCues] = useState<SubtitleCue[]>(initial.subtitleCues);

  const [mixerVoiceSource, setMixerVoiceSource] = useState<{ url: string; title: string } | null>(
    initial.clips[0]
      ? { url: initial.clips[0].audioDataUrl, title: initial.clips[0].title }
      : null,
  );
  const [transcribeSource, setTranscribeSource] = useState<{ url: string; title: string } | null>(
    null,
  );

  useEffect(() => {
    saveStudioState({
      voices,
      selectedVoiceId,
      voiceSettings,
      ttsScript,
      dictionary,
      paragraphs,
      clips,
      sfxItems,
      bgmTracks,
      subtitleCues,
    });
  }, [
    voices,
    selectedVoiceId,
    voiceSettings,
    ttsScript,
    dictionary,
    paragraphs,
    clips,
    sfxItems,
    bgmTracks,
    subtitleCues,
  ]);

  const openDictionary = () => {
    setStudioSubTab('dictionary');
    setActiveTab('studio');
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900 flex flex-col">
      {/* 3-Zone Single-Row Top Bar Contract */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('tts')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            SuaraCraft
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Workspace navigation"
            className="hidden md:flex items-center gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'studio') setStudioSubTab('editor');
                    setActiveTab(item.id);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    isActive
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={openDictionary}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kamus Pelafalan
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile workspace navigation"
          className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-slate-100 px-4 py-2"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'studio') setStudioSubTab('editor');
                  setActiveTab(item.id);
                }}
                className={`py-1 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 ${
                  isActive
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Workspace Viewport */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6">
        <div className="mb-5 flex items-center justify-between gap-4 border-b border-slate-200/80 pb-3">
          <p className="text-xs text-slate-500">
            {NAV_ITEMS.find((item) => item.id === activeTab)?.label} · Studio Produksi Suara
          </p>
          <PWAInstallButton />
        </div>

        {activeTab === 'tts' && (
          <TtsWorkspace
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            onSelectVoice={setSelectedVoiceId}
            settings={voiceSettings}
            onUpdateSettings={setVoiceSettings}
            script={ttsScript}
            onChangeScript={setTtsScript}
            dictionary={dictionary}
            clips={clips}
            onAddClip={(clip) => {
              setClips((prev) => [clip, ...prev]);
              setMixerVoiceSource({ url: clip.audioDataUrl, title: clip.title });
            }}
            onDeleteClip={(id) => setClips((prev) => prev.filter((c) => c.id !== id))}
            onSendToMixer={(clip) => {
              setMixerVoiceSource({ url: clip.audioDataUrl, title: clip.title });
              setActiveTab('mixer');
            }}
            onSendToTranscribe={(clip) => {
              setTranscribeSource({ url: clip.audioDataUrl, title: clip.title });
              setActiveTab('transcribe');
            }}
            onOpenDictionary={openDictionary}
          />
        )}

        {activeTab === 'clone' && (
          <VoiceCloneWorkspace
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            onSelectVoice={(id) => {
              setSelectedVoiceId(id);
            }}
            onAddVoice={(v) => setVoices((prev) => [v, ...prev])}
            onUpdateVoice={(updated) =>
              setVoices((prev) => prev.map((v) => (v.id === updated.id ? updated : v)))
            }
            onDeleteVoice={(id) => {
              setVoices((prev) => prev.filter((v) => v.id !== id));
              if (selectedVoiceId === id) setSelectedVoiceId(voices[0].id);
            }}
          />
        )}

        {activeTab === 'studio' && (
          <StudioProjectWorkspace
            key={studioSubTab}
            initialSubTab={studioSubTab}
            voices={voices}
            defaultSettings={voiceSettings}
            paragraphs={paragraphs}
            onChangeParagraphs={setParagraphs}
            dictionary={dictionary}
            onChangeDictionary={setDictionary}
            onMergedAudioReady={(url) => {
              setMixerVoiceSource({ url, title: 'Master Narasi Proyek' });
            }}
            onSendToMixer={(url, title) => {
              setMixerVoiceSource({ url, title });
              setActiveTab('mixer');
            }}
            onSendToTranscribe={(url, title) => {
              setTranscribeSource({ url, title });
              setActiveTab('transcribe');
            }}
          />
        )}

        {activeTab === 'mixer' && (
          <SfxMixerWorkspace
            sfxItems={sfxItems}
            onAddSfx={(item) => setSfxItems((prev) => [item, ...prev])}
            onDeleteSfx={(id) => setSfxItems((prev) => prev.filter((s) => s.id !== id))}
            bgmTracks={bgmTracks}
            onAddBgm={(track) => setBgmTracks((prev) => [track, ...prev])}
            onDeleteBgm={(id) => setBgmTracks((prev) => prev.filter((b) => b.id !== id))}
            voiceSource={mixerVoiceSource}
            onSendMasterToTranscribe={(url, title) => {
              setTranscribeSource({ url, title });
              setActiveTab('transcribe');
            }}
          />
        )}

        {activeTab === 'transcribe' && (
          <TranscribeSrtWorkspace
            cues={subtitleCues}
            onChangeCues={setSubtitleCues}
            incomingAudio={transcribeSource}
          />
        )}
      </main>
      <OfflineIndicator />
    </div>
  );
}
