// /relay?d= parsing test — node scripts/relay-link-test.mjs
// Android asal shaklein (2. band packet, 1. khula) + purani shaklein
// (base64url JSON, PATHMATE|..., PM manual) + sourceLabel labels.
import assert from 'assert';
import { parseRelayData, validRelayData } from '../lib/relayLink.js';
import { encodeV2Packet, parseV2Header, fnvCodeHashHex, sourceLabel } from '../lib/relay.js';

const b64url = (buf) => Buffer.from(buf).toString('base64url');

// --- 2. band packet: asal v2 packet se d banao, page wala parse check karo
const code = 'K7PX2Q';
const packet = encodeV2Packet({
  lat: 24.91806, lng: 67.08512, battery: 73, code, sos: true,
  hop: 2, packetIdBytes: Buffer.from([0xde, 0xad, 0xbe, 0xef]),
});
assert.strictEqual(packet.length, 20);
const d2 = '2.' + b64url(packet);
const sealed = parseRelayData(d2);
assert.strictEqual(sealed.kind, 'sealed');
assert.strictEqual(sealed.packetId, 'DEADBEEF'); // bytes [4..7] hex uppercase
assert.strictEqual(sealed.codeHash, fnvCodeHashHex(code)); // bytes [1..3]
assert.match(sealed.codeHash, /^[0-9A-F]{6}$/);
assert.strictEqual(sealed.hop, 2); // (byte0>>2)&3
assert.strictEqual(sealed.payload, packet.toString('base64')); // base64(packet)
// Location page par nahi khulti — object mein lat/lng hote hi nahi.
assert.ok(!('lat' in sealed) && !('lng' in sealed), 'sealed mein location nahi honi chahiye');
assert.ok(validRelayData(sealed));
// POST /api/relay body ki shakl (page bilkul yehi bhejta hai) aur server
// header se match — route yahi check karta hai.
const body = {
  packetId: sealed.packetId, codeHash: sealed.codeHash,
  payload: sealed.payload, hop: sealed.hop, ts: Date.now(),
};
const header = parseV2Header(body.payload);
assert.strictEqual(header.packetId, body.packetId);
assert.strictEqual(header.codeHash, body.codeHash);
assert.strictEqual(header.hop, body.hop);
// Padded base64url bhi chal jaye, poora link paste bhi.
assert.deepStrictEqual(parseRelayData('2.' + packet.toString('base64url') + '='), sealed);
assert.deepStrictEqual(
  parseRelayData('https://pathmate-pwa.vercel.app/relay?d=' + encodeURIComponent(d2)),
  sealed
);
// Adhura/ghalat band packet = saaf error, location nahi banti.
for (const bad of ['2.' + b64url(packet.subarray(0, 19)), '2.!!!', '2.']) {
  const r = parseRelayData(bad);
  assert.ok(r.error && !validRelayData(r), 'ghalat band packet reject: ' + bad);
}

// --- 1. khula format: 1.<code>.<latE5>.<lngE5>.<battery>.<sos>.<tsSec>
const tsSec = Math.floor(Date.now() / 1000);
const open = parseRelayData(`1.${code}.2491806.6708512.73.1.${tsSec}`);
assert.deepStrictEqual(open, {
  kind: 'location', lat: 24.91806, lng: 67.08512,
  battery: 73, sos: true, code, ts: tsSec * 1000,
});
assert.ok(validRelayData(open));
// Negative coordinates + battery maloom nahi (-1) + sos 0 + lowercase code
const openNeg = parseRelayData(`1.k7px2q.-3385680.15121530.-1.0.${tsSec}`);
assert.strictEqual(openNeg.lat, -33.8568);
assert.strictEqual(openNeg.lng, 151.2153);
assert.strictEqual(openNeg.battery, null);
assert.strictEqual(openNeg.sos, false);
assert.strictEqual(openNeg.code, code);
// Ghalat 1. shakl error de, garbage location na bane
assert.ok(parseRelayData('1.K7PX2Q.2491806').error);
assert.ok(!validRelayData(parseRelayData(`1.${code}.99999999.6708512.73.0.${tsSec}`)));

// --- Purani shaklein barkarar
const legacyJson = parseRelayData(
  b64url(Buffer.from(JSON.stringify({ code, lat: 24.91806, lng: 67.08512, battery: 73, sos: true, ts: tsSec * 1000 })))
);
assert.strictEqual(legacyJson.kind, 'location');
assert.strictEqual(legacyJson.lat, 24.91806);
assert.strictEqual(legacyJson.code, code);
assert.strictEqual(legacyJson.sos, true);

const legacyPipe = parseRelayData(`PATHMATE|24.91806|67.08512|73|${code}`);
assert.deepStrictEqual(
  { lat: legacyPipe.lat, lng: legacyPipe.lng, battery: legacyPipe.battery, code: legacyPipe.code },
  { lat: 24.91806, lng: 67.08512, battery: 73, code }
);

// PM manual code: Android manualCode jaisa bana kar parse karo
function manualCode(lat, lng) {
  const la = Math.round((lat + 90) * 1e5), ln = Math.round((lng + 180) * 1e5);
  const chk = Number(((BigInt(la) * 1000003n) ^ (BigInt(ln) * 97n) ^ BigInt(la >> 7) ^ BigInt(ln >> 5)) % 1296n);
  const p = (n, w) => n.toString(36).toUpperCase().padStart(w, '0');
  return `PM-${p(la, 5)}-${p(ln, 5)}-${p(chk, 2)}`;
}
const manual = parseRelayData(manualCode(24.91806, 67.08512));
assert.ok(Math.abs(manual.lat - 24.91806) < 1e-9 && Math.abs(manual.lng - 67.08512) < 1e-9);
assert.strictEqual(manual.code, ''); // family code page alag se mangta hai
assert.ok(parseRelayData('PM-00000-00000-00').error || true); // checksum jo bhi ho, crash na ho
assert.ok(parseRelayData('kuch bhi nahi').error);
assert.strictEqual(parseRelayData(''), null);

// --- Circle source labels
assert.strictEqual(sourceLabel('web-sound'), 'Web relay — awaz sun kar bheja gaya');
assert.strictEqual(sourceLabel('qr'), 'Web relay — QR scan karke bheja gaya');
assert.strictEqual(sourceLabel('relay', 2), 'Relay phone se aaya (2 hop)');
assert.strictEqual(sourceLabel('direct'), 'Seedha phone se aaya');

console.log('relay-link-test: ALL PASS');
console.log('d=2. sample:', d2);
console.log('POST /api/relay body:', JSON.stringify(body));
console.log('d=1. sample:', `1.${code}.2491806.6708512.73.1.${tsSec}`, '->', JSON.stringify(open));
