// PathMate Sound Beacon codec — Android SoundCodec.java ka exact JS port.
// Scheme (Android se match, koi tabdeeli nahi):
//   4-FSK tones 18000 / 18333 / 18667 / 19000 Hz, 2 bits/symbol, 50 ms/symbol
//   Frame: 14 preamble symbols (tone0/tone3 alternating) + 2 sync [1,2]
//          + 16 bytes x 4 symbols = 80 symbols = 4.0 second per repeat
//   Packet 16 bytes: [0] flags (bit0=SOS, bits1-3=version 1)
//     [1..4] lat int32 BE x1e5, [5..8] lng int32 BE x1e5, [9] battery %
//     [10..12] family-code hash (FNV-1a-64 low 3 bytes), [13] seq
//     [14..15] CRC-16/CCITT (poly 0x1021, init 0xFFFF)
//   Byte ke symbols MSB pehle: (v>>6)&3, (v>>4)&3, (v>>2)&3, v&3
// Receiver: har 10 ms hop par 25 ms Hann window se Goertzel magnitude,
//   har tone ke 3 frequency-offset bins (-90/0/+90 Hz, clock farq ke liye),
//   preamble ratio + sync + CRC16 se ghalat packet reject, drift candidates
//   aur 1/2-symbol flip correction (CRC hi faisla karta hai) — bilkul Java jaisa.
//
// Farq sirf itna: Android sample rate fixed 44100 hai, browser ka
// AudioContext aksar 48000 hota hai. Is liye timing sample-rate se derive
// hoti hai (50/10/25 ms wohi rehte hain, tones wohi Hz rehte hain).

export const SOUND_TONES = [18000, 18333, 18667, 19000];
const PREAMBLE_SYMBOLS = 14;
const SYNC = [1, 2];
const PAYLOAD_BYTES = 16;
const DATA_SYMBOLS = PAYLOAD_BYTES * 4;
const TOTAL_SYMBOLS = PREAMBLE_SYMBOLS + SYNC.length + DATA_SYMBOLS;
const HOPS_PER_SYMBOL = 5;

// Family code ka 3-byte hash (6 hex uppercase) — Java codeHash() exact.
// NOTE: sound packet mein asal code nahi hota, sirf ye hash hota hai.
export function codeHashHex(code) {
  let h = 0xcbf29ce484222325n;
  const c = String(code || '').trim().toUpperCase();
  for (let i = 0; i < c.length; i++) {
    h ^= BigInt(c.charCodeAt(i));
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  const b = [Number((h >> 16n) & 0xffn), Number((h >> 8n) & 0xffn), Number(h & 0xffn)];
  return b.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function crc16(data, len) {
  let crc = 0xffff;
  for (let i = 0; i < len; i++) {
    crc ^= (data[i] & 0xff) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc;
}

export function encodePacket(lat, lng, battery, code, sos, seq) {
  if (!Number.isFinite(lat)) lat = 0;
  if (!Number.isFinite(lng)) lng = 0;
  lat = Math.max(-90, Math.min(90, lat));
  lng = Math.max(-180, Math.min(180, lng));
  const b = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(b.buffer);
  b[0] = (1 << 1) | (sos ? 1 : 0);
  dv.setInt32(1, Math.round(lat * 1e5), false);
  dv.setInt32(5, Math.round(lng * 1e5), false);
  b[9] = Math.max(0, Math.min(100, Math.round(battery || 0)));
  const hash = codeHashHex(code);
  for (let i = 0; i < 3; i++) b[10 + i] = parseInt(hash.slice(i * 2, i * 2 + 2), 16);
  b[13] = (seq || 0) & 0xff;
  const crc = crc16(b, 14);
  b[14] = (crc >> 8) & 0xff;
  b[15] = crc & 0xff;
  return b;
}

export function decodePacket(data) {
  if (!data || data.length < PAYLOAD_BYTES) return null;
  const expect = ((data[14] & 0xff) << 8) | (data[15] & 0xff);
  if (crc16(data, 14) !== expect) return null;
  if (((data[0] >> 1) & 0x7) !== 1) return null;
  const dv = new DataView(data.buffer, data.byteOffset, PAYLOAD_BYTES);
  const lat = dv.getInt32(1, false) / 1e5;
  const lng = dv.getInt32(5, false) / 1e5;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return {
    lat,
    lng,
    battery: Math.min(100, data[9] & 0xff),
    sos: (data[0] & 1) !== 0,
    codeHash: [data[10], data[11], data[12]]
      .map((v) => (v & 0xff).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase(),
    seq: data[13] & 0xff,
  };
}

export function frameSymbols(packet) {
  const syms = new Array(TOTAL_SYMBOLS);
  let i = 0;
  for (let k = 0; k < PREAMBLE_SYMBOLS; k++) syms[i++] = k % 2 === 0 ? 0 : 3;
  for (const s of SYNC) syms[i++] = s;
  for (let by = 0; by < PAYLOAD_BYTES; by++) {
    const v = packet[by] & 0xff;
    syms[i++] = (v >> 6) & 3;
    syms[i++] = (v >> 4) & 3;
    syms[i++] = (v >> 2) & 3;
    syms[i++] = v & 3;
  }
  return syms;
}

// Ek repeat ka float PCM (-1..1) — test/simulation ke liye (Java renderPcm
// jaisa: phase continuous, har symbol ke kinaron par 3 ms fade).
export function renderPcm(packet, sampleRate = 44100) {
  if (!packet || packet.length < PAYLOAD_BYTES) return new Float32Array(0);
  const syms = frameSymbols(packet);
  const symbolSamples = Math.round(sampleRate * 0.05);
  const pcm = new Float32Array(syms.length * symbolSamples);
  const fade = Math.round(sampleRate * 0.003);
  let phase = 0;
  for (let s = 0; s < syms.length; s++) {
    const step = (2 * Math.PI * SOUND_TONES[syms[s]]) / sampleRate;
    for (let n = 0; n < symbolSamples; n++) {
      let env = 1;
      if (n < fade) env = 0.5 - 0.5 * Math.cos((Math.PI * n) / fade);
      else if (n >= symbolSamples - fade)
        env = 0.5 - 0.5 * Math.cos((Math.PI * (symbolSamples - 1 - n)) / fade);
      pcm[s * symbolSamples + n] = Math.sin(phase) * env * 0.95;
      phase += step;
      if (phase > 2 * Math.PI) phase -= 2 * Math.PI;
    }
  }
  return pcm;
}

function goertzelAmp(x, n, freq, sampleRate) {
  const w = (2 * Math.PI * freq) / sampleRate;
  const coeff = 2 * Math.cos(w);
  let s0 = 0, s1 = 0, s2 = 0;
  for (let i = 0; i < n; i++) {
    const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    s0 = x[i] * hann + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
  return (4 * Math.sqrt(Math.max(0, power))) / n;
}

const FREQ_OFFSETS = [-90, 0, 90];
const MAX_HOPS = 1400; // 14 second ki history (Java jaisi)

// Streaming decoder: float PCM chunks feed karein (mic se), jab poora
// packet CRC ke saath mil jaye to packet return hota hai, warna null.
export class SoundDecoder {
  constructor(sampleRate = 44100) {
    this.sampleRate = sampleRate;
    this.hopSamples = Math.max(1, Math.round(sampleRate * 0.01)); // 10 ms
    this.windowSamples = Math.round((sampleRate * 1102) / 44100); // ~25 ms
    this.mags = new Float32Array(MAX_HOPS * 12);
    this.hopCount = 0;
    this.sampleBuf = new Float32Array(this.windowSamples + this.hopSamples * 4);
    this.sampleLen = 0;
    this.lastTriedStart = -1;
    this.lastKey = '';
    this.lastKeyHop = -100000;
    this.lastLevel = 0; // aakhri hop ki sab se bari tone amplitude (0..~1)
    this.noiseLevel = 0;
  }

  feed(samples) {
    if (!samples || !samples.length) return null;
    let found = null;
    let off = 0;
    while (off < samples.length) {
      const space = this.sampleBuf.length - this.sampleLen;
      const take = Math.min(space, samples.length - off);
      this.sampleBuf.set(samples.subarray(off, off + take), this.sampleLen);
      this.sampleLen += take;
      off += take;
      while (this.sampleLen >= this.windowSamples) {
        const p = this.processHop();
        if (p) found = p;
        this.sampleBuf.copyWithin(0, this.hopSamples, this.sampleLen);
        this.sampleLen -= this.hopSamples;
      }
    }
    return found;
  }

  processHop() {
    const base = (this.hopCount % MAX_HOPS) * 12;
    let best = 0;
    for (let t = 0; t < 4; t++) {
      for (let o = 0; o < 3; o++) {
        const m = goertzelAmp(
          this.sampleBuf,
          this.windowSamples,
          SOUND_TONES[t] + FREQ_OFFSETS[o],
          this.sampleRate
        );
        this.mags[base + t * 3 + o] = m;
        if (o === 1 && m > best) best = m;
      }
    }
    this.lastLevel = best;
    this.noiseLevel = this.noiseLevel * 0.98 + best * 0.02;
    this.hopCount++;
    return this.tryDecode();
  }

  magAt(hop, tone, offIdx = 1) {
    if (hop < 0 || hop >= this.hopCount || this.hopCount - hop > MAX_HOPS) return 0;
    return this.mags[(hop % MAX_HOPS) * 12 + tone * 3 + offIdx];
  }

  centerHop(startHop, symbol) {
    return startHop + symbol * HOPS_PER_SYMBOL;
  }

  tryDecode() {
    const totalHops = TOTAL_SYMBOLS * HOPS_PER_SYMBOL;
    if (this.hopCount < totalHops) return null;
    const latestStart = this.hopCount - totalHops;
    const from = Math.max(this.lastTriedStart + 1, latestStart - 60);
    for (let start = from; start <= latestStart; start++) {
      this.lastTriedStart = start;
      const p = this.tryAt(start);
      if (p) return p;
    }
    return null;
  }

  tryAt(start) {
    let expSum = 0, otherSum = 0, offIdx = 1;
    for (let o = 0; o < 3; o++) {
      let e = 0, ot = 0;
      for (let k = 0; k < PREAMBLE_SYMBOLS; k++) {
        const h = this.centerHop(start, k);
        const exp = k % 2 === 0 ? 0 : 3;
        const oth = k % 2 === 0 ? 3 : 0;
        e += this.magAt(h, exp, o);
        ot += this.magAt(h, oth, o);
      }
      if (e > expSum) { expSum = e; otherSum = ot; offIdx = o; }
    }
    if (expSum / PREAMBLE_SYMBOLS < 0.0035) return null; // bohat halki awaaz
    if (expSum < otherSum * 1.8) return null; // preamble pattern saaf nahi
    for (let k = 0; k < SYNC.length; k++) {
      if (this.argmax(this.centerHop(start, PREAMBLE_SYMBOLS + k), offIdx) !== SYNC[k]) return null;
    }
    let p = null;
    const drifts = [0, 0.0025, -0.0025, 0.005, -0.005, 0.0075, -0.0075];
    for (const drift of drifts) {
      const syms = new Array(DATA_SYMBOLS);
      const margin = new Float32Array(DATA_SYMBOLS);
      let weak = 0;
      for (let s = 0; s < DATA_SYMBOLS; s++) {
        const frameSym = PREAMBLE_SYMBOLS + SYNC.length + s;
        const h = start + Math.round(frameSym * HOPS_PER_SYMBOL * (1 + drift));
        const sym = this.argmax(h, offIdx);
        const top = this.magAt(h, sym, offIdx);
        let second = 0;
        for (let t = 0; t < 4; t++) if (t !== sym) second = Math.max(second, this.magAt(h, t, offIdx));
        syms[s] = sym;
        margin[s] = second > 0 ? top / second : 99;
        if (top < 0.0025 || top < second * 1.25) weak++;
      }
      if (weak > 14) continue;
      p = decodePacket(symbolsToBytes(syms));
      if (!p && drift === 0) p = this.correctByFlipping(syms, margin);
      if (p) break;
    }
    if (!p) return null;
    const key = [p.codeHash, p.seq, p.lat, p.lng, p.sos].join('|');
    if (key === this.lastKey && this.hopCount - this.lastKeyHop < 1500) return null; // repeat dedupe 15s
    this.lastKey = key;
    this.lastKeyHop = this.hopCount;
    return p;
  }

  correctByFlipping(syms, margin) {
    const order = Array.from({ length: DATA_SYMBOLS }, (_, i) => i)
      .sort((a, b) => margin[a] - margin[b]);
    const trial = syms.slice();
    for (let a = 0; a < DATA_SYMBOLS; a++) {
      const idx = order[a], orig = trial[idx];
      for (let alt = 0; alt < 4; alt++) {
        if (alt === orig) continue;
        trial[idx] = alt;
        const p = decodePacket(symbolsToBytes(trial));
        if (p) return p;
      }
      trial[idx] = orig;
    }
    for (let a = 0; a < 8; a++) {
      for (let b = a + 1; b < 8; b++) {
        const ia = order[a], ib = order[b];
        const oa = trial[ia], ob = trial[ib];
        for (let alta = 0; alta < 4; alta++) {
          if (alta === oa) continue;
          for (let altb = 0; altb < 4; altb++) {
            if (altb === ob) continue;
            trial[ia] = alta; trial[ib] = altb;
            const p = decodePacket(symbolsToBytes(trial));
            if (p) return p;
          }
        }
        trial[ia] = oa; trial[ib] = ob;
      }
    }
    return null;
  }

  argmax(hop, offIdx) {
    let best = 0;
    for (let t = 1; t < 4; t++) {
      if (this.magAt(hop, t, offIdx) > this.magAt(hop, best, offIdx)) best = t;
    }
    return best;
  }
}

function symbolsToBytes(syms) {
  const data = new Uint8Array(PAYLOAD_BYTES);
  for (let s = 0; s < DATA_SYMBOLS; s++) {
    data[(s / 4) | 0] = ((data[(s / 4) | 0] << 2) | syms[s]) & 0xff;
  }
  return data;
}
