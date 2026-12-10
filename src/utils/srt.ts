import { SubtitleCue } from '../types/studio';

export function msToSrtTime(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms));
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1_000);
  const millis = safeMs % 1_000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function msToVttTime(ms: number): string {
  return msToSrtTime(ms).replace(',', '.');
}

export function srtTimeToMs(timeStr: string): number {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!match) return 0;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = Number(match[4]);
  return hours * 3_600_000 + minutes * 60_000 + seconds * 1_000 + millis;
}

export function generateSrt(cues: SubtitleCue[]): string {
  const sorted = [...cues].sort((a, b) => a.startMs - b.startMs);
  return sorted
    .map((cue, idx) => {
      const start = msToSrtTime(cue.startMs);
      const end = msToSrtTime(Math.max(cue.endMs, cue.startMs + 200));
      return `${idx + 1}\n${start} --> ${end}\n${cue.text.trim()}`;
    })
    .join('\n\n');
}

export function generateVtt(cues: SubtitleCue[]): string {
  const sorted = [...cues].sort((a, b) => a.startMs - b.startMs);
  const body = sorted
    .map((cue) => {
      const start = msToVttTime(cue.startMs);
      const end = msToVttTime(Math.max(cue.endMs, cue.startMs + 200));
      return `${start} --> ${end}\n${cue.text.trim()}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function parseSrt(srtContent: string): SubtitleCue[] {
  const blocks = srtContent.trim().split(/\r?\n\s*\r?\n/);
  const cues: SubtitleCue[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split(/\r?\n/).map((l) => l.trim());
    if (lines.length < 2) continue;
    const timeLineIdx = lines[0].includes('-->') ? 0 : 1;
    const timeLine = lines[timeLineIdx];
    if (!timeLine || !timeLine.includes('-->')) continue;
    const [startRaw, endRaw] = timeLine.split('-->').map((s) => s.trim());
    const text = lines.slice(timeLineIdx + 1).join('\n');
    cues.push({
      id: `cue-${i + 1}`,
      index: i + 1,
      startMs: srtTimeToMs(startRaw),
      endMs: srtTimeToMs(endRaw),
      text,
    });
  }
  return cues;
}
