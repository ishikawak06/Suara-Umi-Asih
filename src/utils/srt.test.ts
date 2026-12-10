import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSrt, generateVtt, msToSrtTime, parseSrt, srtTimeToMs } from './srt';

test('msToSrtTime and srtTimeToMs round-trip accurately', () => {
  assert.equal(msToSrtTime(0), '00:00:00,000');
  assert.equal(msToSrtTime(65432), '00:01:05,432');
  assert.equal(msToSrtTime(3661005), '01:01:01,005');
  assert.equal(srtTimeToMs('01:01:01,005'), 3661005);
});

test('generateSrt produces valid numbered SubRip format and parseSrt reads it back', () => {
  const cues = [
    { id: 'c1', index: 1, startMs: 0, endMs: 2500, text: 'Pagi mulai dari bikin mi.' },
    { id: 'c2', index: 2, startMs: 2600, endMs: 5800, text: 'Sampai malam lihat pelanggan makan lahap.' },
  ];
  const srt = generateSrt(cues);
  assert.ok(srt.includes('1\n00:00:00,000 --> 00:00:02,500\nPagi mulai dari bikin mi.'));
  assert.ok(srt.includes('2\n00:00:02,600 --> 00:00:05,800\nSampai malam lihat pelanggan makan lahap.'));

  const parsed = parseSrt(srt);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[1].startMs, 2600);
  assert.equal(parsed[1].text, 'Sampai malam lihat pelanggan makan lahap.');
});

test('generateVtt starts with WEBVTT header and dot millisecond separator', () => {
  const vtt = generateVtt([{ id: '1', index: 1, startMs: 1200, endMs: 3400, text: 'Halo' }]);
  assert.ok(vtt.startsWith('WEBVTT\n\n00:00:01.200 --> 00:00:03.400\nHalo'));
});
