export function safeParseJson<T = unknown>(
  rawText: string,
): { ok: true; data: T } | { ok: false } {
  const trimmed = rawText.trim();
  if (!trimmed) return { ok: false };
  try {
    return { ok: true, data: JSON.parse(trimmed) as T };
  } catch {
    return { ok: false };
  }
}

function unwrapNestedErrorMessage(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{')) {
      const parsed = safeParseJson<{ error?: unknown; message?: unknown }>(trimmed);
      if (parsed.ok) {
        return (
          unwrapNestedErrorMessage(parsed.data.error) ||
          unwrapNestedErrorMessage(parsed.data.message) ||
          trimmed
        );
      }
    }
    return trimmed;
  }
  if (typeof value === 'object') {
    const obj = value as { message?: unknown; error?: unknown };
    return (
      unwrapNestedErrorMessage(obj.error) ||
      unwrapNestedErrorMessage(obj.message) ||
      null
    );
  }
  return null;
}

export function extractApiErrorMessage(
  rawText: string,
  status: number,
  fallbackMessage = 'Terjadi kesalahan pada server.',
): string {
  const parsed = safeParseJson<{ error?: unknown; message?: unknown }>(rawText);

  if (parsed.ok) {
    const extracted =
      unwrapNestedErrorMessage(parsed.data.error) ||
      unwrapNestedErrorMessage(parsed.data.message);
    if (extracted) {
      if (
        status === 429 ||
        /RESOURCE_EXHAUSTED|quota exceeded|rate limit/i.test(extracted)
      ) {
        return 'Kuota API Gemini sedang mencapai batas sementara. Coba lagi sebentar atau periksa kuota API Anda.';
      }
      return extracted;
    }
  }

  const trimmed = rawText.trim();
  if (
    status === 404 ||
    /page could not be found|cannot (post|get)|<!doctype html|<html/i.test(trimmed)
  ) {
    return `Endpoint API tidak ditemukan atau server backend belum aktif (HTTP ${status || 404}). Pastikan aplikasi dijalankan melalui server Node/Express (npm run dev / npm start).`;
  }

  if (status === 429) {
    return 'Kuota permintaan AI sedang penuh. Silakan tunggu sebentar lalu coba lagi.';
  }

  if (status >= 500) {
    return `Server mengalami gangguan sementara (HTTP ${status}). Silakan coba lagi.`;
  }

  return trimmed ? `${fallbackMessage} (${trimmed.slice(0, 140)})` : fallbackMessage;
}

export async function postJson<T>(
  url: string,
  body: unknown,
  fallbackError = 'Permintaan gagal diproses.',
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      'Gagal terhubung ke server studio. Periksa koneksi jaringan atau pastikan server berjalan.',
    );
  }

  const rawText = await response.text();
  const parsed = safeParseJson<T & { error?: unknown; message?: unknown }>(rawText);

  if (!response.ok) {
    throw new Error(extractApiErrorMessage(rawText, response.status, fallbackError));
  }

  if (!parsed.ok) {
    throw new Error(extractApiErrorMessage(rawText, response.status, fallbackError));
  }

  return parsed.data;
}
