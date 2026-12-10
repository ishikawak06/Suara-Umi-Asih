import test from 'node:test';
import assert from 'node:assert/strict';
import { extractApiErrorMessage, safeParseJson } from './apiClient';

test('safeParseJson handles valid JSON and rejects plain text/HTML gracefully', () => {
  const valid = safeParseJson<{ ok: boolean }>('{"ok":true}');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.ok, true);
  }

  const html = safeParseJson('The page could not be found');
  assert.equal(html.ok, false);

  const empty = safeParseJson('   ');
  assert.equal(empty.ok, false);
});

test('extractApiErrorMessage turns plain-text 404 responses into clear backend guidance', () => {
  const msg = extractApiErrorMessage('The page could not be found', 404, 'Gagal TTS');
  assert.ok(msg.includes('Endpoint API tidak ditemukan'));
  assert.ok(!msg.includes('not valid JSON'));
});

test('extractApiErrorMessage unwraps nested Gemini 429 quota payloads cleanly', () => {
  const raw = JSON.stringify({
    error: JSON.stringify({
      error: {
        code: 429,
        message: 'Quota exceeded for metric: generate_content_free_tier_requests',
        status: 'RESOURCE_EXHAUSTED',
      },
    }),
  });
  const msg = extractApiErrorMessage(raw, 500, 'Gagal TTS');
  assert.ok(msg.includes('Kuota API Gemini'));
});

test('extractApiErrorMessage returns standard JSON error messages verbatim', () => {
  const msg = extractApiErrorMessage(
    JSON.stringify({ error: 'Teks naskah tidak boleh kosong.' }),
    400,
    'Gagal TTS',
  );
  assert.equal(msg, 'Teks naskah tidak boleh kosong.');
});
