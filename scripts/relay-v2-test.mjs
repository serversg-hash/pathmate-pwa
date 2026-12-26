// Android v2 relay packet test — node scripts/relay-v2-test.mjs
// Encoder yahan RelayCodec.java ke spec se independent likha hai (80-bit
// BigInt packing), backend lib/relay.js ka decode usay kholta hai; aur
// ulta backend ka encodeV2Packet yahan ke independent decoder se khulta hai.
// Dono taraf match = scheme asal Android packet se aligned hai.
import crypto from 'crypto';
import assert from 'assert';
import { fnvCodeHashHex, parseV2Header, decodeV2Packet, encodeV2Packet } from '../lib/relay.js';

// --- independent Android-spec implementation ---
function fnvHex(code) {
  let h = 0xcbf29ce484222325n;
  for (const ch of code.trim().toUpperCase()) {
    h ^= BigInt(ch.charCodeAt(0));
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return Buffer.from([Number((h >> 16n) & 0xffn), Number((h >> 8n) & 0xffn), Number(h & 0xffn)])
    .toString('hex')
    .toUpperCase();
}
function checkBits(latOff, lngOff, tsMinMod, bat, sos) {
  let v = latOff ^ (lngOff << 1) ^ (tsMinMod << 3) ^ (bat << 5) ^ (sos ? 0x5a5a : 0) ^ 0x2b;
  v ^= v >> 16; v ^= v >> 8; v ^= v >> 4;
  return v & 0x1f;
}
// headerCode: jis code ka hash header mein jaye; keyCode: jis se encrypt ho
// (collision simulation ke liye alag rakha ja sakta hai).
function androidEncode({ lat, lng, battery, headerCode, keyCode = headerCode, sos, tsMs, hop = 0, packetId }) {
  const latOff = Math.round((lat + 90) * 1e5);
  const lngOff = Math.round((lng + 180) * 1e5);
  const tsMinMod = Math.floor(tsMs / 60000) & 0xffff;
  const bat = battery < 0 ? 127 : Math.min(100, battery);
  const plain80 =
    (BigInt(latOff) << 55n) | (BigInt(lngOff) << 29n) | (BigInt(tsMinMod) << 13n) |
    (BigInt(bat) << 6n) | (BigInt(sos ? 1 : 0) << 5n) |
    BigInt(checkBits(latOff, lngOff, tsMinMod, bat, sos));
  const plain = Buffer.from(plain80.toString(16).padStart(20, '0'), 'hex');

  const packet = Buffer.alloc(20);
  packet[0] = (2 << 4) | (hop << 2);
  Buffer.from(fnvHex(headerCode), 'hex').copy(packet, 1);
  packetId.copy(packet, 4);
  packet.writeUInt16BE(Math.floor((tsMs + 120 * 60000) / 60000) & 0xffff, 8);

  const key = crypto.createHash('sha256').update('PathMateRelayV2|' + keyCode.trim().toUpperCase()).digest().subarray(0, 16);
  const iv = Buffer.concat([Buffer.from('PMR2'), packet.subarray(1, 10), Buffer.alloc(3)]);
  const cipher = crypto.createCipheriv('aes-128-ctr', key, iv);
  Buffer.concat([cipher.update(plain), cipher.final()]).copy(packet, 10);
  return packet;
}
function androidDecode(packet, code) {
  const key = crypto.createHash('sha256').update('PathMateRelayV2|' + code.trim().toUpperCase()).digest().subarray(0, 16);
  const iv = Buffer.concat([Buffer.from('PMR2'), packet.subarray(1, 10), Buffer.alloc(3)]);
  const d = crypto.createDecipheriv('aes-128-ctr', key, iv);
  const plain = Buffer.concat([d.update(packet.subarray(10)), d.final()]);
  const v = BigInt('0x' + plain.toString('hex'));
  return {
    lat: Number(v >> 55n) / 1e5 - 90,
    lng: Number((v >> 29n) & 0x3ffffffn) / 1e5 - 180,
    tsMinMod: Number((v >> 13n) & 0xffffn),
    battery: Number((v >> 6n) & 0x7fn),
    sos: Number((v >> 5n) & 1n) === 1,
    check: Number(v & 0x1fn),
  };
}

// --- tests ---
const now = Date.now();
const code = 'K7PX2Q';
const packetId = Buffer.from([0xde, 0xad, 0xbe, 0xef]);
const packet = androidEncode({ lat: 24.91806, lng: 67.08512, battery: 73, headerCode: code, sos: true, tsMs: now, hop: 2, packetId });
const payload = packet.toString('base64');

// Contract shape: packetId 8 hex uppercase, codeHash 6 hex uppercase, 20 bytes
assert.strictEqual(packet.length, 20);
const header = parseV2Header(payload);
assert.deepStrictEqual(
  { hop: header.hop, codeHash: header.codeHash, packetId: header.packetId },
  { hop: 2, codeHash: fnvHex(code), packetId: 'DEADBEEF' }
);
assert.match(header.packetId, /^[0-9A-F]{8}$/);
assert.match(header.codeHash, /^[0-9A-F]{6}$/);
assert.strictEqual(fnvCodeHashHex(' k7px2q '), fnvHex(code), 'normalization trim+uppercase');

// Backend decrypts Android packet
const out = decodeV2Packet(payload, code, now);
assert.ok(out, 'backend decode fail');
assert.strictEqual(out.scheme, 'android-v2-aes-128-ctr');
assert.ok(Math.abs(out.location.lat - 24.91806) < 1e-9);
assert.ok(Math.abs(out.location.lng - 67.08512) < 1e-9);
assert.strictEqual(out.location.battery, 73);
assert.strictEqual(out.location.sos, true);
assert.strictEqual(out.location.hop, 2);
assert.strictEqual(out.location.ts, Math.floor(now / 60000) * 60000);

// Backend encoder -> independent Android decoder
const mine = encodeV2Packet({ lat: -33.8568, lng: 151.2153, battery: -1, code, sos: false, tsMs: now, hop: 3, packetIdBytes: packetId });
const back = androidDecode(mine, code);
assert.ok(Math.abs(back.lat - -33.8568) < 1e-9);
assert.ok(Math.abs(back.lng - 151.2153) < 1e-9);
assert.strictEqual(back.battery, 127, 'unknown battery = 127');
assert.strictEqual(back.sos, false);
assert.strictEqual(parseV2Header(mine).hop, 3);
// battery 127 backend par -1 banta hai
assert.strictEqual(decodeV2Packet(mine, code, now).location.battery, -1);

// Ghalat code nahi khulta
assert.strictEqual(decodeV2Packet(payload, 'ZZZZ99', now), null);
// FNV collision simulation: header hash code ka, encryption doosre code se —
// candidate try fail hona chahiye (check/range/ts validate), asal code khule.
const collision = androidEncode({ lat: 24.91806, lng: 67.08512, battery: 73, headerCode: code, keyCode: 'OTHER1', sos: false, tsMs: now, packetId });
assert.strictEqual(decodeV2Packet(collision, code, now), null, 'collision candidate galti se khul gaya');
// Tampered ciphertext nahi khulta
const tampered = Buffer.from(packet); tampered[10] ^= 0xff;
assert.strictEqual(decodeV2Packet(tampered, code, now), null);
// Expire packet (origin 3 ghantay purana) nahi khulta
const old = androidEncode({ lat: 24.9, lng: 67.1, battery: 50, headerCode: code, sos: false, tsMs: now - 3 * 3600 * 1000, packetId });
assert.strictEqual(decodeV2Packet(old, code, now), null, 'expired packet khul gaya');
// Future packet (1 ghanta aagay, skew 10min se zyada) nahi khulta
const future = androidEncode({ lat: 24.9, lng: 67.1, battery: 50, headerCode: code, sos: false, tsMs: now + 3600 * 1000, packetId });
assert.strictEqual(decodeV2Packet(future, code, now), null, 'future packet khul gaya');

console.log('relay-v2-test: ALL PASS');
console.log('sample body:', JSON.stringify({ packetId: header.packetId, codeHash: header.codeHash, payload, hop: header.hop, ts: now }));
console.log('decoded:', JSON.stringify(out.location));
