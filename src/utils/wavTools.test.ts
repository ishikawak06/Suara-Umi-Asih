import test from 'node:test';
import assert from 'node:assert/strict';
import { concatenateWavBuffers, createSilencePcm, createWavHeader, parseWavBytes } from './wavTools';

test('createWavHeader and parseWavBytes preserve sample rate, channels, and PCM payload', () => {
  const pcm = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]);
  const header = createWavHeader({
    dataByteLength: pcm.length,
    sampleRate: 24000,
    numChannels: 1,
    bitsPerSample: 16,
  });
  const wav = new Uint8Array(44 + pcm.length);
  wav.set(header, 0);
  wav.set(pcm, 44);

  const parsed = parseWavBytes(wav);
  assert.equal(parsed.sampleRate, 24000);
  assert.equal(parsed.numChannels, 1);
  assert.equal(parsed.bitsPerSample, 16);
  assert.deepEqual(Array.from(parsed.pcmBytes), Array.from(pcm));
});

test('concatenateWavBuffers merges two WAV clips with silence gap', () => {
  const makeWav = (bytes: number[]) => {
    const pcm = new Uint8Array(bytes);
    const header = createWavHeader({ dataByteLength: pcm.length, sampleRate: 24000 });
    const wav = new Uint8Array(44 + pcm.length);
    wav.set(header, 0);
    wav.set(pcm, 44);
    return wav;
  };

  const wav1 = makeWav([1, 2, 3, 4]);
  const wav2 = makeWav([5, 6, 7, 8]);
  const gapLen = createSilencePcm(100, 24000, 1, 16).length; // 2400 samples * 2 bytes = 4800

  const merged = concatenateWavBuffers([wav1, wav2], 100);
  const parsed = parseWavBytes(merged.wavBytes);
  assert.equal(parsed.pcmBytes.length, 4 + gapLen + 4);
  assert.deepEqual(Array.from(parsed.pcmBytes.slice(0, 4)), [1, 2, 3, 4]);
  assert.deepEqual(Array.from(parsed.pcmBytes.slice(-4)), [5, 6, 7, 8]);
});
