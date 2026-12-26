// PathMate Web Relay link parsing — Android asal QR format ke mutabiq.
// Link: https://pathmate-pwa.vercel.app/relay?d=<d>
// d ki shaklein:
//  1) "2." + base64url(20-byte band packet)   [Android v40, pasandeeda]
//     Packet encrypted hai — is page par location NAHI khulti/dikhti.
//     Sirf header parha jata hai aur ek tap par POST /api/relay ko
//     { packetId: bytes[4..7] hex uppercase, codeHash: bytes[1..3] hex
//       uppercase, payload: base64(packet), hop: (byte0>>2)&3,
//       ts: Date.now() } bheja jata hai. Packet banne ke 2 ghantay baad
//     expire ho jata hai (lib/relay.js RELAY_V2_EXPIRY_MS).
//  2) "1.<code>.<latE5>.<lngE5>.<battery>.<sos>.<tsSec>"  [khula format]
//     latE5/lngE5 = signed round(lat*1e5) / round(lng*1e5) (SoundCodec
//     wali hi convention), battery -1/127 = maloom nahi, sos 0/1,
//     tsSec = epoch seconds. Ye maujooda POST /api/relay-web flow mein
//     jata hai.
//  Purani shaklein barkarar:
//  3) base64url(JSON {code,lat,lng,battery?,sos?,ts?})
//  4) PATHMATE|lat|lng|battery|code
//  5) PM-XXXXX-XXXXX-CC manual code (family code is mein nahi hota —
//     page alag se code mangta hai)
//
// Ye file pure JS hai (browser + node dono) taake scripts/relay-link-test.mjs
// isay seedha import karke test kar sake. lib/relay.js node crypto istemaal
// karta hai, is liye client page woh import nahi kar sakta.

const hexUpper = (bytes, from, to) =>
  Array.from(bytes.slice(from, to))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();

function base64UrlToBytes(s) {
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(s)) return null;
  try {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch (e) {
    return null;
  }
}

const bytesToBase64 = (bytes) => btoa(String.fromCharCode(...bytes));

// "2." wala band packet. Location is mein parhi hi nahi jati — return
// object mein lat/lng hote hi nahi, sirf /api/relay ko bhejne wala header.
function parseSealedPacket(rest) {
  const bytes = base64UrlToBytes(rest);
  if (!bytes || bytes.length !== 20) {
    return { error: 'Band packet adhura ya ghalat hai — sender se naya QR mangwayein (packet 2 ghantay mein expire ho jata hai)' };
  }
  return {
    kind: 'sealed',
    packetId: hexUpper(bytes, 4, 8), // bytes [4..7]
    codeHash: hexUpper(bytes, 1, 4), // bytes [1..3]
    payload: bytesToBase64(bytes), // base64 poora 20-byte packet
    hop: (bytes[0] >> 2) & 3,
  };
}

// "1.<code>.<latE5>.<lngE5>.<battery>.<sos>.<tsSec>" khula format.
function parseOpenV1(t) {
  const m = t.match(/^1\.([A-Za-z0-9]{6})\.(-?\d+)\.(-?\d+)\.(-?\d+)\.(0|1|true|false)\.(\d+)$/i);
  if (!m) {
    return { error: 'QR/link ka data samajh nahi aaya — sender se naya QR mangwayein, ya neeche awaz wala raasta istemaal karein' };
  }
  const battery = parseInt(m[4], 10);
  const tsSec = parseInt(m[6], 10);
  return {
    kind: 'location',
    lat: parseInt(m[2], 10) / 1e5,
    lng: parseInt(m[3], 10) / 1e5,
    battery: battery >= 0 && battery <= 100 ? battery : null, // -1/127 = maloom nahi
    sos: m[5] === '1' || m[5].toLowerCase() === 'true',
    code: m[1].toUpperCase(),
    ts: tsSec > 0 ? tsSec * 1000 : null,
  };
}

export function parseRelayData(raw) {
  let t = String(raw || '').trim();
  if (!t) return null;
  // Poora link paste ho jaye to us mein se d nikaal lo.
  if (/^https?:\/\//i.test(t)) {
    try {
      const d = new URL(t).searchParams.get('d');
      if (d) t = d.trim();
    } catch (e) { /* link nahi hai — neeche wali shaklein try hongi */ }
  }
  // Android asal shaklein pehle — ghalat hon to saaf error, purani shakl
  // mein gir kar garbage location nahi banna chahiye.
  if (t.startsWith('2.')) return parseSealedPacket(t.slice(2));
  if (t.startsWith('1.')) return parseOpenV1(t);
  // base64url JSON (purani shakl)
  try {
    const bytes = base64UrlToBytes(t);
    if (bytes) {
      const json = decodeURIComponent(
        Array.from(bytes)
          .map((b) => '%' + b.toString(16).padStart(2, '0'))
          .join('')
      );
      const d = JSON.parse(json);
      if (d && typeof d.lat === 'number' && typeof d.lng === 'number') {
        return {
          kind: 'location',
          lat: d.lat,
          lng: d.lng,
          battery: typeof d.battery === 'number' ? d.battery : null,
          sos: d.sos === true,
          code: String(d.code || '').trim().toUpperCase(),
          ts: typeof d.ts === 'number' ? d.ts : null,
        };
      }
    }
  } catch (e) { /* agli shakl try karo */ }
  // PATHMATE|lat|lng|battery|code (purani shakl)
  const m = t.match(/PATHMATE\|(-?\d+(?:\.\d+)?)\|(-?\d+(?:\.\d+)?)\|(\d+)\|([A-Za-z0-9]*)/i);
  if (m) {
    return {
      kind: 'location',
      lat: parseFloat(m[1]),
      lng: parseFloat(m[2]),
      battery: parseInt(m[3], 10),
      sos: false,
      code: (m[4] || '').toUpperCase(),
      ts: null,
    };
  }
  // PM-XXXXX-XXXXX-CC manual code (Android manualCode jaisa, purani shakl)
  const mm = t.toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^PM([0-9A-Z]{5})([0-9A-Z]{5})([0-9A-Z]{2})$/);
  if (mm) {
    const la = parseInt(mm[1], 36), ln = parseInt(mm[2], 36), chk = parseInt(mm[3], 36);
    const expect = Number(
      ((BigInt(la) * 1000003n) ^ (BigInt(ln) * 97n) ^ BigInt(la >> 7) ^ BigInt(ln >> 5)) % 1296n
    );
    if (expect !== chk) return { error: 'Manual code ka checksum match nahi hua — code dobara check karke likhein' };
    return { kind: 'location', lat: la / 1e5 - 90, lng: ln / 1e5 - 180, battery: null, sos: false, code: '', ts: null };
  }
  return { error: 'QR/link ka data samajh nahi aaya — sender se naya QR mangwayein, ya neeche awaz wala raasta istemaal karein' };
}

// Band packet hamesha "valid" hai bhejne ke liye (location server/family
// kholta hai); khuli location range + (0,0) check se guzarti hai.
export const validRelayData = (d) =>
  !!d &&
  !d.error &&
  (d.kind === 'sealed' ||
    (Math.abs(d.lat) <= 90 && Math.abs(d.lng) <= 180 && !(d.lat === 0 && d.lng === 0)));
