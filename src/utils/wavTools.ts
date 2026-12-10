export interface ParsedWav {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcmBytes: Uint8Array;
  durationSec: number;
}

export function createWavHeader(params: {
  dataByteLength: number;
  sampleRate?: number;
  numChannels?: number;
  bitsPerSample?: number;
}): Uint8Array {
  const sampleRate = params.sampleRate ?? 24000;
  const numChannels = params.numChannels ?? 1;
  const bitsPerSample = params.bitsPerSample ?? 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  const header = new Uint8Array(44);
  const view = new DataView(header.buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      header[offset + i] = str.charCodeAt(i);
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + params.dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, params.dataByteLength, true);

  return header;
}

export function parseWavBytes(wavBytes: Uint8Array): ParsedWav {
  if (wavBytes.length < 44) {
    throw new Error('Invalid WAV buffer: shorter than 44 bytes');
  }
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  const numChannels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const bitsPerSample = view.getUint16(34, true);

  // Locate the 'data' subchunk robustly (in case extra metadata chunks exist)
  let offset = 12;
  let dataStart = 44;
  let dataLength = wavBytes.length - 44;

  while (offset + 8 <= wavBytes.length) {
    const id = String.fromCharCode(
      wavBytes[offset],
      wavBytes[offset + 1],
      wavBytes[offset + 2],
      wavBytes[offset + 3],
    );
    const chunkSize = view.getUint32(offset + 4, true);
    if (id === 'data') {
      dataStart = offset + 8;
      dataLength = Math.min(chunkSize, wavBytes.length - dataStart);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  const pcmBytes = wavBytes.slice(dataStart, dataStart + dataLength);
  const bytesPerSecond = (sampleRate * numChannels * bitsPerSample) / 8;
  const durationSec = bytesPerSecond > 0 ? pcmBytes.length / bytesPerSecond : 0;

  return {
    sampleRate,
    numChannels,
    bitsPerSample,
    pcmBytes,
    durationSec,
  };
}

export function createSilencePcm(
  durationMs: number,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16,
): Uint8Array {
  const samples = Math.max(0, Math.round((durationMs / 1000) * sampleRate));
  const bytesPerSample = (bitsPerSample / 8) * numChannels;
  return new Uint8Array(samples * bytesPerSample);
}

export function concatenateWavBuffers(
  wavBuffers: Uint8Array[],
  gapMs = 0,
): { wavBytes: Uint8Array; durationSec: number } {
  if (wavBuffers.length === 0) {
    const header = createWavHeader({ dataByteLength: 0 });
    return { wavBytes: header, durationSec: 0 };
  }

  const parsed = wavBuffers.map(parseWavBytes);
  const targetSampleRate = parsed[0].sampleRate;
  const targetChannels = parsed[0].numChannels;
  const targetBits = parsed[0].bitsPerSample;

  const chunks: Uint8Array[] = [];
  const gapBytes =
    gapMs > 0
      ? createSilencePcm(gapMs, targetSampleRate, targetChannels, targetBits)
      : null;

  for (let i = 0; i < parsed.length; i++) {
    chunks.push(parsed[i].pcmBytes);
    if (gapBytes && i < parsed.length - 1) {
      chunks.push(gapBytes);
    }
  }

  const totalPcmLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const header = createWavHeader({
    dataByteLength: totalPcmLength,
    sampleRate: targetSampleRate,
    numChannels: targetChannels,
    bitsPerSample: targetBits,
  });

  const result = new Uint8Array(44 + totalPcmLength);
  result.set(header, 0);
  let cursor = 44;
  for (const chunk of chunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }

  const bytesPerSec = (targetSampleRate * targetChannels * targetBits) / 8;
  return {
    wavBytes: result,
    durationSec: bytesPerSec > 0 ? totalPcmLength / bytesPerSec : 0,
  };
}
