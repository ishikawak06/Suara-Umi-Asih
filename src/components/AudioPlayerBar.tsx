import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Sliders, Subtitles } from 'lucide-react';

interface AudioPlayerBarProps {
  title: string;
  subtitle?: string;
  src: string;
  downloadFileName?: string;
  onSendToMixer?: () => void;
  onSendToTranscribe?: () => void;
  onTimeUpdate?: (currentMs: number) => void;
  seekToMs?: number | null;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  title,
  subtitle,
  src,
  downloadFileName = 'suaracraft-audio.wav',
  onSendToMixer,
  onSendToTranscribe,
  onTimeUpdate,
  seekToMs,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(src);
        const arr = await res.arrayBuffer();
        const ctx = new OfflineAudioContext(1, 24000, 24000);
        const buf = await ctx.decodeAudioData(arr);
        if (cancelled) return;
        setDuration(buf.duration);
        const data = buf.getChannelData(0);
        const bars = 64;
        const step = Math.max(1, Math.floor(data.length / bars));
        const nextPeaks: number[] = [];
        for (let i = 0; i < bars; i++) {
          let max = 0;
          const start = i * step;
          for (let j = 0; j < step && start + j < data.length; j++) {
            const v = Math.abs(data[start + j]);
            if (v > max) max = v;
          }
          nextPeaks.push(Math.max(0.08, Math.min(1, max)));
        }
        setPeaks(nextPeaks);
      } catch {
        // Fallback deterministic bars if decode fails
        setPeaks(Array.from({ length: 64 }, (_, i) => 0.25 + ((i * 17) % 60) / 100));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (seekToMs != null && audioRef.current) {
      const sec = seekToMs / 1000;
      audioRef.current.currentTime = sec;
      setCurrentTime(sec);
      if (audioRef.current.paused) {
        audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    }
  }, [seekToMs]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const progress = duration > 0 ? currentTime / duration : 0;
    const barWidth = width / peaks.length;

    peaks.forEach((amp, i) => {
      const barH = Math.max(4, amp * (height - 6));
      const x = i * barWidth + 1;
      const y = (height - barH) / 2;
      const filled = i / peaks.length <= progress;
      ctx.fillStyle = filled ? '#0f172a' : '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(2, barWidth - 2), barH, 2);
      ctx.fill();
    });
  }, [peaks, currentTime, duration]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      await el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = audioRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas || !duration) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <audio
        ref={audioRef}
        src={src}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setCurrentTime(t);
          onTimeUpdate?.(Math.round(t * 1000));
        }}
        onEnded={() => setIsPlaying(false)}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">{title}</p>
            {subtitle && (
              <p className="text-xs text-slate-500 truncate">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <span className="font-mono text-xs tabular-nums text-slate-600 mr-1">
            {formatSec(currentTime)} / {formatSec(duration)}
          </span>
          {onSendToMixer && (
            <button
              type="button"
              onClick={onSendToMixer}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sliders className="h-3.5 w-3.5" />
              Kirim ke Mixer
            </button>
          )}
          {onSendToTranscribe && (
            <button
              type="button"
              onClick={onSendToTranscribe}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Subtitles className="h-3.5 w-3.5" />
              Buat SRT
            </button>
          )}
          <a
            href={src}
            download={downloadFileName}
            aria-label={`Download ${title}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            {downloadFileName.toLowerCase().endsWith('.mp3') ? 'Unduh MP3' : 'Unduh WAV'}
          </a>
        </div>
      </div>

      <div className="mt-3">
        <canvas
          ref={canvasRef}
          width={640}
          height={42}
          onClick={handleCanvasClick}
          className="h-10 w-full cursor-pointer rounded-md bg-slate-50"
          aria-label={`Waveform scrubber for ${title}`}
        />
      </div>
    </div>
  );
};
