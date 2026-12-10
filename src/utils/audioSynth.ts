import { MusicComposition, SfxBlueprint } from '../types/studio';
import { createWavHeader } from './wavTools';

export function audioBufferToWavBytes(buffer: AudioBuffer): Uint8Array {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const dataByteLength = length * numChannels * bytesPerSample;

  const header = createWavHeader({
    dataByteLength,
    sampleRate,
    numChannels,
    bitsPerSample: 16,
  });

  const wav = new Uint8Array(44 + dataByteLength);
  wav.set(header, 0);

  const view = new DataView(wav.buffer);
  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }
  return wav;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function audioBufferToWavDataUrl(buffer: AudioBuffer): string {
  const wavBytes = audioBufferToWavBytes(buffer);
  return `data:audio/wav;base64,${uint8ToBase64(wavBytes)}`;
}

export async function decodeAudioDataUrl(
  url: string,
  ctx?: BaseAudioContext,
): Promise<AudioBuffer> {
  const response = await fetch(url);
  const arrayBuffer = await response.arrayBuffer();
  const tempCtx =
    ctx ??
    new OfflineAudioContext(1, 24000, 24000);
  return await tempCtx.decodeAudioData(arrayBuffer);
}

function createNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  pink = false,
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (!pink) {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // Paul Kellet's refined pink noise filter
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return buffer;
}

function createImpulseReverb(
  ctx: BaseAudioContext,
  seconds = 1.4,
  decay = 2.6,
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

export async function synthesizeSfxToWav(
  blueprint: SfxBlueprint,
): Promise<{ audioDataUrl: string; durationSec: number }> {
  const sampleRate = 24000;
  const durationSec = Math.max(0.8, Math.min(12, blueprint.durationSec || 2.5));
  const ctx = new OfflineAudioContext(1, Math.floor(sampleRate * durationSec), sampleRate);

  const master = ctx.createGain();
  master.gain.value = 0.85;
  master.connect(ctx.destination);

  if (blueprint.reverbMix > 0.05) {
    const convolver = ctx.createConvolver();
    convolver.buffer = createImpulseReverb(ctx, 1.2, 2.8);
    const wet = ctx.createGain();
    wet.gain.value = Math.min(0.65, blueprint.reverbMix);
    master.connect(convolver);
    convolver.connect(wet);
    wet.connect(ctx.destination);
  }

  const cat = blueprint.category;

  if (cat === 'rain') {
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, durationSec, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100 + blueprint.brightness * 1800;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, 0);
    g.gain.linearRampToValueAtTime(0.45, 0.35);
    g.gain.setValueAtTime(0.45, Math.max(0.4, durationSec - 0.4));
    g.gain.linearRampToValueAtTime(0.01, durationSec);
    noise.connect(bp).connect(g).connect(master);
    noise.start(0);

    // Droplet pings
    const dropCount = Math.floor(durationSec * (8 + blueprint.density * 14));
    for (let i = 0; i < dropCount; i++) {
      const t = Math.random() * (durationSec - 0.1);
      const osc = ctx.createOscillator();
      const dg = ctx.createGain();
      osc.type = 'sine';
      const f = 900 + Math.random() * 2400;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.04);
      dg.gain.setValueAtTime(0.001, t);
      dg.gain.linearRampToValueAtTime(0.08, t + 0.005);
      dg.gain.exponentialRampToValueAtTime(0.0008, t + 0.055);
      osc.connect(dg).connect(master);
      osc.start(t);
      osc.stop(t + 0.06);
    }
  } else if (cat === 'door_knock') {
    const knockTimes = [0.12, 0.38, 0.64, ...(durationSec > 1.8 ? [1.2, 1.46] : [])];
    for (const t of knockTimes) {
      if (t >= durationSec - 0.15) continue;
      // Wood thud
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, t);
      osc.frequency.exponentialRampToValueAtTime(68, t + 0.09);
      og.gain.setValueAtTime(0.85, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(og).connect(master);
      osc.start(t);
      osc.stop(t + 0.14);

      // Transient tap
      const tap = ctx.createBufferSource();
      tap.buffer = createNoiseBuffer(ctx, 0.04, false);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1200;
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.55, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
      tap.connect(bp).connect(tg).connect(master);
      tap.start(t);
    }
  } else if (cat === 'keyboard') {
    let t = 0.05;
    while (t < durationSec - 0.08) {
      const click = ctx.createBufferSource();
      click.buffer = createNoiseBuffer(ctx, 0.03, false);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2200 + Math.random() * 1800;
      hp.Q.value = 2.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.35 + Math.random() * 0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
      click.connect(hp).connect(g).connect(master);
      click.start(t);

      // Mechanical body thock
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.frequency.setValueAtTime(240 + Math.random() * 70, t);
      osc.frequency.exponentialRampToValueAtTime(90, t + 0.02);
      og.gain.setValueAtTime(0.22, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
      osc.connect(og).connect(master);
      osc.start(t);
      osc.stop(t + 0.03);

      t += 0.065 + Math.random() * 0.095;
    }
  } else if (cat === 'bell') {
    const partials = [1, 2.0, 2.756, 3.98, 5.4];
    const base = blueprint.basePitchHz || 780;
    const hitTimes = durationSec > 2.2 ? [0.08, 1.15] : [0.08];
    for (const start of hitTimes) {
      partials.forEach((ratio, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * ratio, start);
        const amp = 0.4 / (idx + 1);
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(amp, start + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0005, Math.min(durationSec, start + 1.5 / (idx * 0.4 + 1)));
        osc.connect(g).connect(master);
        osc.start(start);
        osc.stop(durationSec);
      });
    }
  } else if (cat === 'phone') {
    let t = 0.05;
    while (t < durationSec - 0.3) {
      const ringLen = Math.min(0.65, durationSec - t);
      for (const freq of [440, 480]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.28, t + 0.02);
        g.gain.setValueAtTime(0.28, t + ringLen - 0.03);
        g.gain.linearRampToValueAtTime(0.001, t + ringLen);
        osc.connect(g).connect(master);
        osc.start(t);
        osc.stop(t + ringLen);
      }
      t += 1.25;
    }
  } else if (cat === 'heartbeat') {
    let t = 0.1;
    while (t < durationSec - 0.35) {
      for (const [offset, peak] of [[0, 0.9], [0.22, 0.6]]) {
        const start = t + offset;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(75, start);
        osc.frequency.exponentialRampToValueAtTime(34, start + 0.14);
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(peak, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
        osc.connect(g).connect(master);
        osc.start(start);
        osc.stop(start + 0.2);
      }
      t += 0.85;
    }
  } else if (cat === 'drum_roll') {
    const steps = Math.floor(durationSec * 18);
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * (durationSec - 0.25);
      const progress = i / steps;
      const hit = ctx.createBufferSource();
      hit.buffer = createNoiseBuffer(ctx, 0.06, false);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 950;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.1 + progress * 0.55, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      hit.connect(hp).connect(g).connect(master);
      hit.start(t);
    }
    // Final impact
    const endT = Math.max(0.1, durationSec - 0.35);
    const boom = ctx.createOscillator();
    const bg = ctx.createGain();
    boom.frequency.setValueAtTime(140, endT);
    boom.frequency.exponentialRampToValueAtTime(48, endT + 0.25);
    bg.gain.setValueAtTime(0.8, endT);
    bg.gain.exponentialRampToValueAtTime(0.001, endT + 0.32);
    boom.connect(bg).connect(master);
    boom.start(endT);
    boom.stop(durationSec);
  } else if (cat === 'applause' || cat === 'cheering') {
    const clapCount = Math.floor(durationSec * 36);
    for (let i = 0; i < clapCount; i++) {
      const t = Math.random() * (durationSec - 0.08);
      const clap = ctx.createBufferSource();
      clap.buffer = createNoiseBuffer(ctx, 0.045, false);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100 + Math.random() * 1600;
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      const env = Math.sin((t / durationSec) * Math.PI);
      g.gain.setValueAtTime(0.28 * (0.4 + env * 0.6), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      clap.connect(bp).connect(g).connect(master);
      clap.start(t);
    }
    if (cat === 'cheering') {
      const roar = ctx.createBufferSource();
      roar.buffer = createNoiseBuffer(ctx, durationSec, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 650;
      bp.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, 0);
      g.gain.linearRampToValueAtTime(0.35, durationSec * 0.4);
      g.gain.linearRampToValueAtTime(0.01, durationSec);
      roar.connect(bp).connect(g).connect(master);
      roar.start(0);
    }
  } else if (cat === 'dog_bark') {
    const barks = [0.1, 0.48, ...(durationSec > 1.6 ? [1.05] : [])];
    for (const t of barks) {
      if (t > durationSec - 0.2) continue;
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.04);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.16);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(750, t);
      bp.Q.value = 2.2;
      g.gain.setValueAtTime(0.01, t);
      g.gain.linearRampToValueAtTime(0.7, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(bp).connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.19);
    }
  } else if (cat === 'engine') {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(38, 0);
    osc.frequency.linearRampToValueAtTime(92, 0.55);
    osc.frequency.linearRampToValueAtTime(58, 1.0);
    osc.frequency.linearRampToValueAtTime(115, Math.min(durationSec, 1.8));
    osc.frequency.linearRampToValueAtTime(62, durationSec);
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    g.gain.setValueAtTime(0.05, 0);
    g.gain.linearRampToValueAtTime(0.55, 0.3);
    g.gain.setValueAtTime(0.45, Math.max(0.4, durationSec - 0.3));
    g.gain.linearRampToValueAtTime(0.01, durationSec);
    osc.connect(lp).connect(g).connect(master);
    osc.start(0);
    osc.stop(durationSec);
  } else {
    // echo_chime or custom_noise
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, durationSec, true);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = Math.max(200, blueprint.basePitchHz || 600);
    filter.Q.value = 1.5;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.01, 0);
    ng.gain.linearRampToValueAtTime(0.35 * blueprint.density, 0.25);
    ng.gain.linearRampToValueAtTime(0.01, durationSec);
    noise.connect(filter).connect(ng).connect(master);
    noise.start(0);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = Math.max(120, blueprint.basePitchHz || 440);
    og.gain.setValueAtTime(0.01, 0);
    og.gain.linearRampToValueAtTime(0.25, 0.08);
    og.gain.exponentialRampToValueAtTime(0.001, durationSec);
    osc.connect(og).connect(master);
    osc.start(0);
    osc.stop(durationSec);
  }

  const rendered = await ctx.startRendering();
  return {
    audioDataUrl: audioBufferToWavDataUrl(rendered),
    durationSec: rendered.duration,
  };
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export async function synthesizeBgmToWav(
  composition: MusicComposition,
): Promise<{ audioDataUrl: string; durationSec: number }> {
  const sampleRate = 24000;
  const durationSec = Math.max(4, Math.min(45, composition.durationSec || 16));
  const ctx = new OfflineAudioContext(2, Math.floor(sampleRate * durationSec), sampleRate);

  const master = ctx.createGain();
  master.gain.value = 0.7;

  const convolver = ctx.createConvolver();
  convolver.buffer = createImpulseReverb(ctx, 1.8, 2.4);
  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.28;

  master.connect(ctx.destination);
  master.connect(convolver);
  convolver.connect(wetGain);
  wetGain.connect(ctx.destination);

  const secPerBeat = 60 / Math.max(50, Math.min(170, composition.bpm || 84));

  for (const note of composition.notes) {
    const start = note.timeBeat * secPerBeat;
    const dur = Math.max(0.12, note.durationBeats * secPerBeat);
    if (start >= durationSec - 0.1) continue;
    const end = Math.min(durationSec, start + dur);

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    const freq = midiToFreq(note.midi);
    osc.frequency.setValueAtTime(freq, start);

    if (note.instrument === 'pad') {
      osc.type = 'triangle';
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(note.velocity * 0.22, start + Math.min(0.45, dur * 0.35));
      g.gain.setValueAtTime(note.velocity * 0.2, Math.max(start + 0.05, end - 0.35));
      g.gain.linearRampToValueAtTime(0.0005, end);
    } else if (note.instrument === 'bass') {
      osc.type = 'sine';
      filter.type = 'lowpass';
      filter.frequency.value = 400;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(note.velocity * 0.32, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, end);
    } else {
      osc.type = note.instrument === 'bell' ? 'sine' : 'triangle';
      filter.type = 'lowpass';
      filter.frequency.value = 2600;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(note.velocity * 0.24, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, end);
    }

    osc.connect(filter).connect(g).connect(master);
    osc.start(start);
    osc.stop(end + 0.02);
  }

  // Optional subtle rhythm pulse
  if (composition.drumPattern !== 'none') {
    const totalBeats = Math.floor(durationSec / secPerBeat);
    for (let b = 0; b < totalBeats; b++) {
      const t = b * secPerBeat;
      if (b % 2 === 0) {
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(105, t);
        kick.frequency.exponentialRampToValueAtTime(42, t + 0.12);
        kg.gain.setValueAtTime(0.28, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        kick.connect(kg).connect(master);
        kick.start(t);
        kick.stop(t + 0.16);
      }
      if (composition.drumPattern === 'lofi' || composition.drumPattern === 'upbeat') {
        const hatTime = t + secPerBeat * 0.5;
        if (hatTime < durationSec - 0.05) {
          const hat = ctx.createBufferSource();
          hat.buffer = createNoiseBuffer(ctx, 0.03, false);
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 5500;
          const hg = ctx.createGain();
          hg.gain.setValueAtTime(0.06, hatTime);
          hg.gain.exponentialRampToValueAtTime(0.001, hatTime + 0.025);
          hat.connect(hp).connect(hg).connect(master);
          hat.start(hatTime);
        }
      }
    }
  }

  const rendered = await ctx.startRendering();
  return {
    audioDataUrl: audioBufferToWavDataUrl(rendered),
    durationSec: rendered.duration,
  };
}

export async function applyEchoAndSpeedToWav(params: {
  audioDataUrl: string;
  speed: number;
  hasEcho: boolean;
}): Promise<{ audioDataUrl: string; durationSec: number }> {
  const sourceBuffer = await decodeAudioDataUrl(params.audioDataUrl);
  const safeSpeed = Math.max(0.5, Math.min(1.75, params.speed || 1));

  if (Math.abs(safeSpeed - 1) < 0.02 && !params.hasEcho) {
    return {
      audioDataUrl: params.audioDataUrl,
      durationSec: sourceBuffer.duration,
    };
  }

  const targetDuration = sourceBuffer.duration / safeSpeed + (params.hasEcho ? 0.65 : 0);
  const ctx = new OfflineAudioContext(
    1,
    Math.max(1, Math.ceil(targetDuration * sourceBuffer.sampleRate)),
    sourceBuffer.sampleRate,
  );

  const src = ctx.createBufferSource();
  src.buffer = sourceBuffer;
  src.playbackRate.value = safeSpeed;

  src.connect(ctx.destination);

  if (params.hasEcho) {
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.24;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.36;
    const wet = ctx.createGain();
    wet.gain.value = 0.34;
    src.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(ctx.destination);
  }

  src.start(0);
  const rendered = await ctx.startRendering();
  return {
    audioDataUrl: audioBufferToWavDataUrl(rendered),
    durationSec: rendered.duration,
  };
}

export interface MixTracksInput {
  voiceUrl?: string;
  voiceVolume: number; // 0 - 1.5
  bgmUrl?: string;
  bgmVolume: number; // 0 - 1.0
  bgmLoop: boolean;
  bgmAutoDucking: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  sfxUrl?: string;
  sfxVolume: number; // 0 - 1.0
  sfxOffsetSec: number;
}

export async function mixMasterTracks(
  input: MixTracksInput,
): Promise<{ audioDataUrl: string; durationSec: number }> {
  const sampleRate = 24000;
  const voiceBuf = input.voiceUrl ? await decodeAudioDataUrl(input.voiceUrl) : null;
  const bgmBuf = input.bgmUrl ? await decodeAudioDataUrl(input.bgmUrl) : null;
  const sfxBuf = input.sfxUrl ? await decodeAudioDataUrl(input.sfxUrl) : null;

  const durationSec = Math.max(
    voiceBuf?.duration ?? 0,
    bgmBuf && !voiceBuf ? bgmBuf.duration : 0,
    sfxBuf ? input.sfxOffsetSec + sfxBuf.duration : 0,
    2,
  );

  const ctx = new OfflineAudioContext(2, Math.ceil(durationSec * sampleRate), sampleRate);

  if (voiceBuf) {
    const vSrc = ctx.createBufferSource();
    vSrc.buffer = voiceBuf;
    const vGain = ctx.createGain();
    vGain.gain.value = input.voiceVolume;
    vSrc.connect(vGain).connect(ctx.destination);
    vSrc.start(0);
  }

  if (bgmBuf) {
    const bSrc = ctx.createBufferSource();
    bSrc.buffer = bgmBuf;
    bSrc.loop = input.bgmLoop;
    const bGain = ctx.createGain();

    const baseVol = Math.max(0.0001, input.bgmVolume);
    bGain.gain.setValueAtTime(input.fadeInSec > 0 ? 0.001 : baseVol, 0);
    if (input.fadeInSec > 0) {
      bGain.gain.linearRampToValueAtTime(baseVol, Math.min(durationSec, input.fadeInSec));
    }

    // Automatic voice-energy ducking in 150ms windows
    if (input.bgmAutoDucking && voiceBuf) {
      const data = voiceBuf.getChannelData(0);
      const stepSec = 0.15;
      const stepSamples = Math.floor(voiceBuf.sampleRate * stepSec);
      const totalSteps = Math.floor(data.length / stepSamples);
      for (let s = 0; s < totalSteps; s++) {
        let sumSq = 0;
        const startIdx = s * stepSamples;
        for (let j = 0; j < stepSamples; j++) {
          const val = data[startIdx + j];
          sumSq += val * val;
        }
        const rms = Math.sqrt(sumSq / stepSamples);
        const t = s * stepSec;
        if (t > input.fadeInSec && t < durationSec - input.fadeOutSec) {
          const targetVol = rms > 0.02 ? baseVol * 0.28 : baseVol;
          bGain.gain.setTargetAtTime(targetVol, t, 0.08);
        }
      }
    }

    if (input.fadeOutSec > 0 && durationSec > input.fadeOutSec) {
      bGain.gain.setValueAtTime(baseVol * 0.7, durationSec - input.fadeOutSec);
      bGain.gain.linearRampToValueAtTime(0.0001, durationSec);
    }

    bSrc.connect(bGain).connect(ctx.destination);
    bSrc.start(0);
    bSrc.stop(durationSec);
  }

  if (sfxBuf) {
    const sSrc = ctx.createBufferSource();
    sSrc.buffer = sfxBuf;
    const sGain = ctx.createGain();
    sGain.gain.value = input.sfxVolume;
    sSrc.connect(sGain).connect(ctx.destination);
    sSrc.start(Math.max(0, Math.min(durationSec - 0.1, input.sfxOffsetSec)));
  }

  const rendered = await ctx.startRendering();
  return {
    audioDataUrl: audioBufferToWavDataUrl(rendered),
    durationSec: rendered.duration,
  };
}

export function mapTagToSfxBlueprint(tag: string): SfxBlueprint {
  const clean = tag.toLowerCase();
  const map: Record<string, SfxBlueprint['category']> = {
    '[rain falling]': 'rain',
    '[knocking on door]': 'door_knock',
    '[keyboard typing]': 'keyboard',
    '[bell ringing]': 'bell',
    '[phone ringing]': 'phone',
    '[dog barking]': 'dog_bark',
    '[crowd cheering]': 'cheering',
    '[applause]': 'applause',
    '[drum roll]': 'drum_roll',
    '[heartbeat]': 'heartbeat',
    '[engine starting]': 'engine',
    '[echoing]': 'echo_chime',
  };
  return {
    title: tag,
    category: map[clean] ?? 'custom_noise',
    durationSec: clean === '[knocking on door]' || clean === '[dog barking]' ? 1.4 : 2.0,
    brightness: 0.65,
    density: 0.7,
    reverbMix: 0.25,
    basePitchHz: 680,
    description: `Sound effect for ${tag}`,
  };
}
