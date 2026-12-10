import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPronunciationDictionary,
  buildVoiceDesignStylePrompt,
  convertTagsForTtsPrompt,
  detectLanguageMix,
  parseScriptTimeline,
  splitTextIntoParagraphs,
} from './scriptProcessor';
import { INITIAL_PRONUNCIATION_DICTIONARY, INITIAL_VOICES, DEFAULT_VOICE_SETTINGS } from '../data/defaultData';

test('applyPronunciationDictionary replaces Arabic terms and acronyms while keeping [tags] intact', () => {
  const input = '[softly] InsyaAllah pagi ini kita pakai QRIS dan API untuk UMKM. [whispering] Alhamdulillah!';
  const output = applyPronunciationDictionary(input, INITIAL_PRONUNCIATION_DICTIONARY);

  assert.ok(output.includes('in-syaa al-laah'));
  assert.ok(output.includes('kris'));
  assert.ok(output.includes('ei-pi-ai'));
  assert.ok(output.includes('u-em-ka-em'));
  assert.ok(output.includes('al-ham-du-lil-laah'));
  assert.ok(output.includes('[softly]'));
  assert.ok(output.includes('[whispering]'));
});

test('applyPronunciationDictionary ignores disabled entries and respects case sensitivity', () => {
  const entries = [
    { id: '1', term: 'API', pronunciation: 'ei-pi-ai', category: 'Acronym' as const, caseSensitive: true, enabled: true },
    { id: '2', term: 'api', pronunciation: 'fire', category: 'Custom' as const, caseSensitive: false, enabled: false },
  ];
  const output = applyPronunciationDictionary('api unggun dan API server', entries);
  assert.equal(output, 'api unggun dan ei-pi-ai server');
});

test('detectLanguageMix distinguishes Indonesian, English, and mixed bilingual text', () => {
  assert.equal(detectLanguageMix('Pagi ini saya bikin mi hangat untuk pelanggan.'), 'id');
  assert.equal(detectLanguageMix('Today is going to be a very busy shift for you.'), 'en');
  assert.equal(detectLanguageMix('Honestly, pagi ini capek tapi customer senang banget.'), 'mixed');
});

test('convertTagsForTtsPrompt converts vocalizations to Gemini vocal bursts and tracks echo', () => {
  const res = convertTagsForTtsPrompt('[whispering] Halo semua [laughing] ada kabar baru [echoing]');
  assert.equal(res.hasEcho, true);
  assert.ok(res.ttsText.includes('<laugh>'));
  assert.ok(!res.ttsText.includes('[whispering]'));
  assert.ok(res.activeTags.includes('[whispering]'));
  assert.ok(res.activeTags.includes('[laughing]'));
});

test('parseScriptTimeline splits speech, [pause], and inline SFX cues accurately', () => {
  const segments = parseScriptTimeline(
    '[knocking on door] Permisi! [pause] [whispering] Ada orang di dalam?',
  );
  assert.equal(segments.length, 4);
  assert.equal(segments[0].type, 'sfx');
  assert.equal(segments[0].sfxTag, '[knocking on door]');
  assert.equal(segments[1].type, 'speech');
  assert.equal(segments[1].cleanedText, 'Permisi!');
  assert.equal(segments[2].type, 'pause');
  assert.equal(segments[2].durationMs, 750);
  assert.equal(segments[3].type, 'speech');
  assert.ok(segments[3].tags.includes('[whispering]'));
});

test('buildVoiceDesignStylePrompt includes voice persona, settings, language, and active delivery tags', () => {
  const prompt = buildVoiceDesignStylePrompt({
    voice: INITIAL_VOICES[0],
    settings: { ...DEFAULT_VOICE_SETTINGS, speed: 0.75, stability: 85 },
    language: 'mixed',
    activeTags: ['[voice breaking]', '[softly]'],
    detectedMix: 'mixed',
  });
  assert.ok(prompt.includes('Indonesian female storyteller'));
  assert.ok(prompt.includes('Bilingual Indonesian & English'));
  assert.ok(prompt.includes('voice breaking'));
  assert.ok(prompt.includes('slowly'));
});

test('splitTextIntoParagraphs separates blank-line blocks cleanly', () => {
  const blocks = splitTextIntoParagraphs('Satu.\n\nDua.\n\n\nTiga.');
  assert.deepEqual(blocks, ['Satu.', 'Dua.', 'Tiga.']);
});
