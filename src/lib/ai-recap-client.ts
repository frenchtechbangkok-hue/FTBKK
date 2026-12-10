// Browser side of "Write an event recap with AI": takes the sound out of a video or audio file and
// cuts it into one-minute WAV pieces (16 kHz mono, what Whisper works with) so the Worker only
// passes small pieces on to Workers AI. Nothing here runs on the server.

const RATE = 16_000;
const CHUNK_SECONDS = 60;

/** The file's sound, decoded and resampled by the browser, as one-minute WAV files. */
export async function fileToWavChunks(file: File): Promise<Uint8Array[]> {
  const ctx = new OfflineAudioContext(1, RATE, RATE);
  const audio = await ctx.decodeAudioData(await file.arrayBuffer());
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const data = audio.getChannelData(c);
    for (let i = 0; i < data.length; i++) mono[i] += data[i] / audio.numberOfChannels;
  }
  // decodeAudioData resamples to the context's rate (16 kHz).
  const step = audio.sampleRate * CHUNK_SECONDS;
  const chunks: Uint8Array[] = [];
  for (let start = 0; start < mono.length; start += step) {
    const piece = mono.subarray(start, Math.min(mono.length, start + step));
    // Under a second at the end: nothing worth sending.
    if (piece.length < audio.sampleRate) break;
    chunks.push(wav(piece, audio.sampleRate));
  }
  return chunks;
}

/** 16-bit PCM WAV. */
export function wav(samples: Float32Array, rate: number): Uint8Array {
  const out = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const ascii = (at: number, s: string) =>
    [...s].forEach((ch, i) => out.setUint8(at + i, ch.charCodeAt(0)));
  ascii(0, 'RIFF');
  out.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); // PCM
  out.setUint16(22, 1, true); // mono
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  ascii(36, 'data');
  out.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(out.buffer);
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
