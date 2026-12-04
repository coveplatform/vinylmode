import type { DeckAudio } from './DeckEngine';

/** Browsers cannot decode AIFF (Safari aside), so PCM AIFF is parsed here. */
export function decodeAiff(buffer: ArrayBuffer): DeckAudio {
  const view = new DataView(buffer);
  const tag = (o: number) => String.fromCharCode(view.getUint8(o), view.getUint8(o + 1), view.getUint8(o + 2), view.getUint8(o + 3));
  if (tag(0) !== 'FORM' || (tag(8) !== 'AIFF' && tag(8) !== 'AIFC')) throw new Error('This is not an AIFF file.');
  const isAifc = tag(8) === 'AIFC';
  let channels = 0;
  let frames = 0;
  let bits = 0;
  let sampleRate = 0;
  let littleEndian = false;
  let dataOffset = -1;
  let pos = 12;
  while (pos + 8 <= view.byteLength) {
    const id = tag(pos);
    const size = view.getUint32(pos + 4);
    const body = pos + 8;
    if (id === 'COMM') {
      channels = view.getInt16(body);
      frames = view.getUint32(body + 2);
      bits = view.getInt16(body + 6);
      sampleRate = readExtended(view, body + 8);
      if (isAifc) {
        const compression = tag(body + 18);
        if (compression === 'sowt') littleEndian = true;
        else if (compression !== 'NONE') throw new Error(`Compressed AIFF (${compression}) is not supported. Convert it to WAV or plain AIFF.`);
      }
    } else if (id === 'SSND') {
      dataOffset = body + 8 + view.getUint32(body);
    }
    pos = body + size + (size % 2);
  }
  if (dataOffset < 0 || channels < 1 || !sampleRate) throw new Error('This AIFF file is incomplete.');
  if (![16, 24, 32].includes(bits)) throw new Error(`${bits}-bit AIFF is not supported.`);

  const bytes = bits / 8;
  const available = Math.min(frames, Math.floor((view.byteLength - dataOffset) / (bytes * channels)));
  const left = new Float32Array(available);
  const right = new Float32Array(available);
  const read = (o: number): number => {
    if (bits === 16) return view.getInt16(o, littleEndian) / 32768;
    if (bits === 32) return view.getInt32(o, littleEndian) / 2147483648;
    const b0 = view.getUint8(o);
    const b1 = view.getUint8(o + 1);
    const b2 = view.getUint8(o + 2);
    const value = littleEndian ? (b2 << 16) | (b1 << 8) | b0 : (b0 << 16) | (b1 << 8) | b2;
    return (value & 0x800000 ? value - 0x1000000 : value) / 8388608;
  };
  for (let i = 0; i < available; i++) {
    const o = dataOffset + i * bytes * channels;
    left[i] = read(o);
    right[i] = channels > 1 ? read(o + bytes) : left[i];
  }
  return { left, right, sampleRate };
}

/** 80-bit IEEE 754 extended, as used for the AIFF sample rate. */
function readExtended(view: DataView, offset: number): number {
  const expon = view.getUint16(offset) & 0x7fff;
  const hi = view.getUint32(offset + 2);
  const lo = view.getUint32(offset + 6);
  if (expon === 0 && hi === 0 && lo === 0) return 0;
  return hi * Math.pow(2, expon - 16383 - 31) + lo * Math.pow(2, expon - 16383 - 63);
}

const isAiff = (name: string) => /\.aiff?$/i.test(name);

/** Decodes any supported file to stereo Float32Arrays. */
export async function decodeFile(blob: Blob, name: string): Promise<DeckAudio> {
  const data = await blob.arrayBuffer();
  if (isAiff(name)) return decodeAiff(data);
  const ctx = new OfflineAudioContext(2, 1, 44100);
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(data);
  } catch {
    throw new Error('This browser could not decode the file. Try MP3, WAV, AAC or FLAC.');
  }
  const left = decoded.getChannelData(0).slice();
  const right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1).slice() : left.slice();
  return { left, right, sampleRate: decoded.sampleRate };
}
