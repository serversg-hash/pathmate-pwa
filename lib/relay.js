import crypto from 'crypto';

// ============================================================================
// RELAY PACKET SCHEME — Android asal contract (RelayCodec.java / Api.java)
// ============================================================================
// POST /api/relay   JSON: { packetId, codeHash, payload, hop, ts }
//   packetId : 8 hex uppercase (packet bytes [4..7])
//   codeHash : 6 hex uppercase (packet bytes [1..3], FNV-1a-64 low 3 bytes)
//   payload  : base64 poora 20-byte v2 packet (header + ciphertext)
//   hop      : 0..3 (packet byte [0] ke bits 2..3)
//   ts       : relay phone ko packet milne ka waqt, epoch ms
//
// FAMILY CODE = maujooda 6-harf share code (ShareSession.code, /live/CODE
// wala) — ya Family Circle code bhi chalega. Normalization Android wali:
// trim + uppercase (Locale.US). Code khud packet/body mein kabhi nahi aata.
//
// ANDROID v2 PACKET (20 bytes) — backend sab se pehle yehi kholta hai:
//   [0]      version<<4 | hop<<2          (version=2, hop 0..3)
//   [1..3]   familyCodeHash: FNV-1a-64(normalized code) ke low 3 bytes
//            (h=0xcbf29ce484222325; har char: h^=char, h*=0x100000001b3,
//             bytes [(h>>16)&ff, (h>>8)&ff, h&ff])
//   [4..7]   packetId: 4 random bytes (dedupe + CTR nonce ka hissa)
//   [8..9]   expiry: uint16 big-endian epoch-minutes mod 65536
//            (origin waqt + 120 minute)
//   [10..19] ciphertext (10 bytes), plaintext bit-packed (80 bits), tartib:
//            latOffset 25 ((lat+90)*1e5), lngOffset 26 ((lng+180)*1e5),
//            tsMinutes 16 (epoch-min mod 65536), battery 7 (0..100,
//            127=maloom nahi), sos 1, check 5 (checkBits neeche)
//   key = SHA-256("PathMateRelayV2|" + normalizedCode)[0..15]  (AES-128-CTR)
//   IV  = "PMR2" + codeHash(3) + packetId(4) + expiry(2) + 0,0,0 (16 bytes)
//         Hop IV mein NAHI hai — relay hop badalta hai, ciphertext nahi.
//   Decrypt validate: codeHash match + check-bits + lat/lng/battery range
//   + ts window (future skew 10min, expiry 120min — Android isExpired jaisa).
//   FNV sirf 24-bit hai, collision mumkin hai: route har candidate family
//   par decrypt try karta hai, jo validate ho jaye wohi asal family hai.
//
// LEGACY FALLBACK (purana backend scheme, Android ab ye nahi bhejta):
//   codeHash = SHA-256 hex (lowercase) of UTF-8 "pathmate-relay-code-v1:" + CODE
//   key      = SHA-256 bytes of UTF-8 "pathmate-relay-key-v1:" + CODE  (32 bytes)
//   plaintext= UTF-8 JSON: { "lat":24.9, "lng":67.1, "ts":<epoch ms>,
//                            "battery":0-100, "sos":true/false,
//                            "name"?: "...", "accuracy"?: m, "mode"?: "walk" }
//   payload  = base64( IV(12 random bytes) || AES-256-GCM ciphertext || tag(16) )
//              (GCM AAD nahi hai)
//
// BACKEND FALLBACKS (scheme mismatch par packet phir bhi chal jaye —
// coordinator match verify karte waqt inhein canonical na samjhe):
//   codeHash variants: SHA-256(CODE), SHA-256(code lowercase),
//     SHA-256("pathmate-family:"+CODE), SHA-1/MD5 of the same strings.
//   key variants: SHA-256(CODE), SHA-256(code lowercase),
//     SHA-256("pathmate-family-key:"+CODE).
//   payload variants, isi tartib mein try hote hain:
//     1. AES-256-GCM  IV(12) || ct || tag(16)      [canonical]
//     2. AES-256-GCM  IV(12) || tag(16) || ct
//     3. JSON envelope base64 ke andar: {iv|nonce, ct|data|ciphertext, tag}
//        (har field base64/base64url/hex) — GCM, tag alag ya ct ke aakhir mein
//     4. AES-256-CBC  IV(16) || ct (PKCS7)
//     5. XOR keystream: key bytes repeat (key variants + raw CODE bytes)
//     6. Plain base64 JSON (encryption na ho tab bhi — codeHash match lazmi hai)
//   Har koshish sirf tab kamyab mani jati hai jab plaintext JSON bane aur
//   lat/lng sahi range mein hon — ghalat key se garbage kabhi location nahi banta.
//
// AGAR KOI SCHEME NA KHULE: packet opaque store hota hai aur family live
// endpoint (GET /api/live/CODE, board) par relay.payload mein wapas milta
// hai, taake family phone (jis ke paas asal code/key hai) khud decode kar
// sake. Location update / email tab nahi hota (server ko lat/lng maloom nahi).
//
// PRIVACY: relay phone ke paas family code nahi hota — woh sirf codeHash
// aur band (encrypted) payload aage bhejta hai, location parh nahi sakta.
// Server codeHash ko family records se match karke code nikaalta hai aur
// packet kholta hai, is liye ye server ke liye end-to-end encrypted nahi hai.
// ============================================================================

export const RELAY_EMAIL_THROTTLE_MS = 15 * 60 * 1000; // normal: max 1 email / 15 min / family
export const RELAY_PACKET_TTL_MS = 7 * 24 * 3600 * 1000; // dedupe/opaque packet 7 din
export const RELAY_NEW_LOCATION_METERS = 25; // is se kam harkat "nayi location" nahi

const sha256 = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest();
const sha256hex = (s) => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex');

export function normFamilyCode(code) {
  return String(code || '').trim().toUpperCase();
}

// ---------- Android v2 packet (RelayCodec.java ka exact mirror) ----------
export const RELAY_V2_VERSION = 2;
export const RELAY_V2_PACKET_BYTES = 20;
export const RELAY_V2_MAX_HOPS = 3;
export const RELAY_V2_EXPIRY_MS = 2 * 60 * 60 * 1000; // origin + 120 minute
export const RELAY_V2_CLOCK_SKEW_MS = 10 * 60 * 1000; // sender ghari aagay ho to bhi qabool

// FNV-1a-64(normalized code) ke low 3 bytes, 6 hex uppercase.
// Java long overflow = BigInt ko har step par 64-bit mask karna.
export function fnvCodeHashHex(code) {
  const c = normFamilyCode(code);
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < c.length; i++) {
    h ^= BigInt(c.charCodeAt(i)); // Java charAt = UTF-16 code unit
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return [16, 8, 0].map((s) => Number((h >> BigInt(s)) & 0xffn).toString(16).padStart(2, '0')).join('').toUpperCase();
}

const bufHex = (buf, off, len) => buf.subarray(off, off + len).toString('hex').toUpperCase();

// payload base64/base64url -> Buffer, ghalat ho to null.
export function relayPayloadBytes(payloadB64) {
  try {
    const raw = Buffer.from(String(payloadB64 || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    return raw && raw.length ? raw : null;
  } catch {
    return null;
  }
}

// 20-byte v2 packet ka header; v2 na ho to null.
export function parseV2Header(packet) {
  const p = Buffer.isBuffer(packet) ? packet : relayPayloadBytes(packet);
  if (!p || p.length !== RELAY_V2_PACKET_BYTES || (p[0] >> 4) !== RELAY_V2_VERSION) return null;
  return {
    version: RELAY_V2_VERSION,
    hop: (p[0] >> 2) & 0x03,
    codeHash: bufHex(p, 1, 3), // 6 hex uppercase
    packetId: bufHex(p, 4, 4), // 8 hex uppercase
    expiryMinMod: p.readUInt16BE(8),
  };
}

// Android isExpired: expiry window (120min + 10min skew) se bahar = expire.
export function isV2Expired(header, nowMs = Date.now()) {
  if (!header) return true;
  const nowMinMod = Math.floor(nowMs / 60000) & 0xffff;
  const ahead = (header.expiryMinMod - nowMinMod) & 0xffff;
  return ahead > (RELAY_V2_EXPIRY_MS + RELAY_V2_CLOCK_SKEW_MS) / 60000;
}

function v2CheckBits(latOff, lngOff, tsMinMod, bat, sos) {
  let v = (latOff ^ (lngOff << 1) ^ (tsMinMod << 3) ^ (bat << 5) ^ (sos ? 0x5a5a : 0) ^ 0x2b) >>> 0;
  v ^= v >> 16;
  v ^= v >> 8;
  v ^= v >> 4;
  return v & 0x1f;
}

function v2Crypt(normalizedCode, packet, data) {
  const key = sha256('PathMateRelayV2|' + normalizedCode).subarray(0, 16);
  const iv = Buffer.alloc(16);
  iv.write('PMR2', 0, 'ascii');
  packet.copy(iv, 4, 1, 4); // codeHash
  packet.copy(iv, 7, 4, 8); // packetId
  packet.copy(iv, 11, 8, 10); // expiry; aakhri 3 bytes 0
  const c = crypto.createCipheriv('aes-128-ctr', key, iv);
  return Buffer.concat([c.update(data), c.final()]);
}

// Android encode ka mirror — test packet banane ke liye (scripts/relay-v2-test.mjs).
// packetIdBytes na do to 4 random bytes.
export function encodeV2Packet({ lat, lng, battery = -1, code, sos = false, tsMs = Date.now(), hop = 0, packetIdBytes = null }) {
  const normalized = normFamilyCode(code);
  if (normalized.length < 4) return null;
  const clat = Math.max(-90, Math.min(90, Number.isFinite(lat) ? lat : 0));
  const clng = Math.max(-180, Math.min(180, Number.isFinite(lng) ? lng : 0));
  const latOff = Math.round((clat + 90) * 1e5);
  const lngOff = Math.round((clng + 180) * 1e5);
  const tsMinMod = Math.floor(tsMs / 60000) & 0xffff;
  const bat = battery < 0 ? 127 : Math.min(100, Math.round(battery));
  const check = v2CheckBits(latOff, lngOff, tsMinMod, bat, !!sos);
  const hi = (BigInt(latOff) << 39n) | (BigInt(lngOff) << 13n) | BigInt(tsMinMod >> 3);
  const lo = ((tsMinMod & 0x07) << 13) | (bat << 6) | ((sos ? 1 : 0) << 5) | check;
  const plain = Buffer.alloc(10);
  plain.writeBigUInt64BE(hi, 0);
  plain.writeUInt16BE(lo, 8);

  const packet = Buffer.alloc(RELAY_V2_PACKET_BYTES);
  packet[0] = (RELAY_V2_VERSION << 4) | (Math.max(0, Math.min(RELAY_V2_MAX_HOPS, hop)) << 2);
  Buffer.from(fnvCodeHashHex(normalized), 'hex').copy(packet, 1);
  (packetIdBytes ? Buffer.from(packetIdBytes) : crypto.randomBytes(4)).copy(packet, 4, 0, 4);
  packet.writeUInt16BE(Math.floor((tsMs + RELAY_V2_EXPIRY_MS) / 60000) & 0xffff, 8);
  v2Crypt(normalized, packet, plain).copy(packet, 10);
  return packet;
}

// Android decode ka mirror + ts window validate. Ghalat code (FNV collision
// wala doosra candidate), garbage, expire ya future packet par null.
// Kamyabi: { location: {lat,lng,ts,battery,sos,hop,packetId,codeHash,...}, scheme }
export function decodeV2Packet(payload, code, nowMs = Date.now()) {
  const packet = Buffer.isBuffer(payload) ? payload : relayPayloadBytes(payload);
  const header = parseV2Header(packet);
  if (!header) return null;
  const normalized = normFamilyCode(code);
  if (normalized.length < 4) return null;
  if (header.codeHash !== fnvCodeHashHex(normalized)) return null;
  if (isV2Expired(header, nowMs)) return null;

  const plain = v2Crypt(normalized, packet, packet.subarray(10, 20));
  const hi = plain.readBigUInt64BE(0);
  const lo = plain.readUInt16BE(8);
  const latOff = Number(hi >> 39n);
  const lngOff = Number((hi >> 13n) & 0x3ffffffn);
  const tsMinMod = Number(((hi & 0x1fffn) << 3n) | BigInt(lo >> 13));
  const bat = (lo >> 6) & 0x7f;
  const sos = ((lo >> 5) & 1) !== 0;
  const check = lo & 0x1f;
  if (check !== v2CheckBits(latOff, lngOff, tsMinMod, bat, sos)) return null;
  if (latOff > 18000000 || lngOff > 36000000) return null;
  if (bat > 100 && bat !== 127) return null;
  const lat = latOff / 1e5 - 90;
  const lng = lngOff / 1e5 - 180;
  if (lat === 0 && lng === 0) return null;

  // ts minute ko now ke qareeb wale mod-65536 window mein resolve karo
  // (Android decode jaisa), phir window validate: 10min se zyada future
  // ya 130min se zyada purana packet location nahi mana jata.
  const nowMin = Math.floor(nowMs / 60000);
  let cand = nowMin - (nowMin & 0xffff) + tsMinMod;
  if (cand > nowMin + 32768) cand -= 65536;
  if (cand < nowMin - 32768) cand += 65536;
  const tsMs = cand * 60000;
  if (tsMs > nowMs + RELAY_V2_CLOCK_SKEW_MS) return null;
  if (tsMs < nowMs - (RELAY_V2_EXPIRY_MS + RELAY_V2_CLOCK_SKEW_MS)) return null;

  return {
    scheme: 'android-v2-aes-128-ctr',
    header,
    location: {
      lat,
      lng,
      ts: tsMs,
      battery: bat === 127 ? -1 : bat,
      sos,
      hop: header.hop,
      packetId: header.packetId,
      codeHash: header.codeHash,
      name: '',
      accuracy: null,
      mode: '',
      destination: '',
    },
  };
}

// Canonical codeHash — naye records par yehi store hota hai (indexed lookup).
export function canonicalCodeHash(code) {
  return sha256hex('pathmate-relay-code-v1:' + normFamilyCode(code));
}

// Ek code ke tamam qabool-shuda codeHash variants (canonical pehle).
export function codeHashVariants(code) {
  const CODE = normFamilyCode(code);
  const lower = CODE.toLowerCase();
  const strings = [
    'pathmate-relay-code-v1:' + CODE,
    CODE,
    lower,
    'pathmate-family:' + CODE,
    'pathmate-relay:' + CODE,
  ];
  const out = [];
  for (const s of strings) {
    out.push(sha256hex(s));
    out.push(crypto.createHash('sha1').update(s, 'utf8').digest('hex'));
    out.push(crypto.createHash('md5').update(s, 'utf8').digest('hex'));
  }
  return [...new Set(out)];
}

export function codeMatchesHash(code, codeHash) {
  const raw = String(codeHash || '').trim();
  // Android v2: 6 hex FNV codeHash (uppercase aata hai, case-insensitive match).
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return fnvCodeHashHex(code) === raw.toUpperCase();
  const want = raw.toLowerCase();
  if (!/^[0-9a-f]{32,64}$/.test(want)) return false;
  const wantBuf = Buffer.from(want, 'utf8');
  return codeHashVariants(code).some((v) => {
    const b = Buffer.from(v, 'utf8');
    return b.length === wantBuf.length && crypto.timingSafeEqual(b, wantBuf);
  });
}

function keyVariants(code) {
  const CODE = normFamilyCode(code);
  return [
    { name: 'pathmate-relay-key-v1', key: sha256('pathmate-relay-key-v1:' + CODE) },
    { name: 'sha256(code)', key: sha256(CODE) },
    { name: 'sha256(code-lower)', key: sha256(CODE.toLowerCase()) },
    { name: 'pathmate-family-key', key: sha256('pathmate-family-key:' + CODE) },
  ];
}

// Plaintext JSON ko ek saaf location shape mein badlo; na bane to null.
// lat/lng ke baghair packet location nahi mana jata (SOS bhi coords ke saath).
export function normalizePlaintext(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const lat = Number(obj.lat ?? obj.latitude);
  const lng = Number(obj.lng ?? obj.lon ?? obj.longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return null;
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) return null;
  const batteryRaw = Number(obj.battery ?? obj.batt ?? obj.batteryPercent);
  const sosRaw = obj.sos ?? obj.isSos ?? obj.emergency;
  return {
    lat,
    lng,
    ts: normalizeTs(obj.ts ?? obj.timestamp ?? obj.time),
    battery: Number.isFinite(batteryRaw) ? Math.min(100, Math.max(-1, Math.round(batteryRaw))) : -1,
    sos: sosRaw === true || sosRaw === 1 || sosRaw === '1' || sosRaw === 'true',
    name: typeof obj.name === 'string' ? obj.name.replace(/[<>]/g, '').trim().slice(0, 80) : '',
    accuracy: Number.isFinite(Number(obj.accuracy)) ? Number(obj.accuracy) : null,
    mode: typeof obj.mode === 'string' ? obj.mode.replace(/[<>]/g, '').trim().slice(0, 30) : '',
    destination:
      typeof obj.destination === 'string' ? obj.destination.replace(/[<>]/g, '').trim().slice(0, 200) : '',
  };
}

// ts epoch ms / seconds / ISO string — sab ms mein. Ghalat ho to null.
export function normalizeTs(v) {
  if (v == null || v === '') return null;
  let n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) {
    const parsed = Date.parse(String(v));
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (n > 0 && n < 1e11) n = n * 1000; // epoch seconds
  return n > 0 ? Math.round(n) : null;
}

function tryParsePlaintext(buf) {
  try {
    const text = buf.toString('utf8').trim();
    if (!text.startsWith('{')) return null;
    return normalizePlaintext(JSON.parse(text));
  } catch {
    return null;
  }
}

function decodeField(v) {
  if (typeof v !== 'string' || !v) return null;
  const s = v.trim();
  if (/^[0-9a-fA-F]+$/.test(s) && s.length % 2 === 0 && s.length >= 24) return Buffer.from(s, 'hex');
  try {
    return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  } catch {
    return null;
  }
}

function tryGcm(key, iv, ct, tag) {
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]);
  } catch {
    return null;
  }
}

// Payload kholne ki tamam koshishen. Kamyabi par { location, scheme },
// warna null (caller packet ko opaque store karega).
export function decryptRelayPayload(payloadB64, code) {
  let raw;
  try {
    raw = Buffer.from(String(payloadB64).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  } catch {
    return null;
  }
  if (!raw || raw.length < 2) return null;
  // Android asal scheme sab se pehle: 20-byte v2 packet.
  const v2 = decodeV2Packet(raw, code);
  if (v2) return v2;
  const keys = keyVariants(code);

  // JSON envelope: base64 ke andar {iv, ct, tag} waghera
  const envelopeText = raw.toString('utf8').trim();
  if (envelopeText.startsWith('{')) {
    try {
      const env = JSON.parse(envelopeText);
      const plain = normalizePlaintext(env);
      if (plain) return { location: plain, scheme: 'plain-json' };
      const iv = decodeField(env.iv || env.nonce);
      const ct = decodeField(env.ct || env.data || env.ciphertext || env.payload);
      const tag = decodeField(env.tag || env.authTag);
      if (iv && ct) {
        for (const { name, key } of keys) {
          const attempts = [];
          if (tag) attempts.push([ct, tag]);
          if (ct.length > 16) attempts.push([ct.subarray(0, -16), ct.subarray(-16)]);
          for (const [c, t] of attempts) {
            const out = tryGcm(key, iv, c, t);
            const loc = out && tryParsePlaintext(out);
            if (loc) return { location: loc, scheme: `aes-256-gcm-envelope(${name})` };
          }
        }
      }
    } catch {
      /* envelope nahi hai — neeche binary schemes try hongi */
    }
  }

  // 1) AES-256-GCM canonical: IV(12) || ct || tag(16)
  // 2) AES-256-GCM alt:       IV(12) || tag(16) || ct
  if (raw.length > 12 + 16) {
    const iv = raw.subarray(0, 12);
    for (const { name, key } of keys) {
      let out = tryGcm(key, iv, raw.subarray(12, -16), raw.subarray(-16));
      let loc = out && tryParsePlaintext(out);
      if (loc) return { location: loc, scheme: `aes-256-gcm(${name})` };
      out = tryGcm(key, iv, raw.subarray(28), raw.subarray(12, 28));
      loc = out && tryParsePlaintext(out);
      if (loc) return { location: loc, scheme: `aes-256-gcm-tag-first(${name})` };
    }
  }

  // 3) AES-256-CBC: IV(16) || ct
  if (raw.length > 32 && (raw.length - 16) % 16 === 0) {
    for (const { name, key } of keys) {
      try {
        const d = crypto.createDecipheriv('aes-256-cbc', key, raw.subarray(0, 16));
        const out = Buffer.concat([d.update(raw.subarray(16)), d.final()]);
        const loc = tryParsePlaintext(out);
        if (loc) return { location: loc, scheme: `aes-256-cbc(${name})` };
      } catch {
        /* agli key */
      }
    }
  }

  // 4) XOR keystream (key bytes repeat; raw code bytes bhi)
  const xorKeys = [
    ...keys.map(({ name, key }) => ({ name, key })),
    { name: 'raw-code', key: Buffer.from(normFamilyCode(code), 'utf8') },
    { name: 'raw-code-lower', key: Buffer.from(normFamilyCode(code).toLowerCase(), 'utf8') },
  ];
  for (const { name, key } of xorKeys) {
    if (!key.length) continue;
    const out = Buffer.alloc(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw[i] ^ key[i % key.length];
    const loc = tryParsePlaintext(out);
    if (loc) return { location: loc, scheme: `xor(${name})` };
  }

  // 5) Plain base64 JSON
  const plain = tryParsePlaintext(raw);
  if (plain) return { location: plain, scheme: 'plain-json' };

  return null;
}

// Do coordinates ke darmiyan faasla (meters) — "nayi location" check ke liye.
export function distanceMeters(aLat, aLng, bLat, bLng) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Location "nayi" hai? Pehli location hamesha nayi; warna kam az kam
// RELAY_NEW_LOCATION_METERS harkat chahiye (GPS jitter par email nahi).
export function isNewLocation(prev, next) {
  if (!next || typeof next.lat !== 'number') return false;
  if (!prev || typeof prev.lat !== 'number' || typeof prev.lng !== 'number') return true;
  return distanceMeters(prev.lat, prev.lng, next.lat, next.lng) >= RELAY_NEW_LOCATION_METERS;
}

// Live UI ke liye source ka insaani label. 'web-sound'/'qr' web relay
// (/relay page, /api/relay-web) se aate hain — circle board par bhi yehi
// label dikhta hai (lib/familyBoard.js).
export function sourceLabel(source, hop) {
  if (source === 'relay') return hop != null ? `Relay phone se aaya (${hop} hop)` : 'Relay phone se aaya';
  if (source === 'web-sound') return 'Web relay — awaz sun kar bheja gaya';
  if (source === 'qr') return 'Web relay — QR scan karke bheja gaya';
  if (source === 'sos') return 'SOS se aaya';
  return 'Seedha phone se aaya';
}
