// PathMate service worker v3 — offline shell + asal map-tile cache management.
//
// Masla jo ye theek karta hai: net band ho to map ke chunk ghayab ho jate thay.
// Wajahen (purana SW): (1) tiles cache hoti hi nahi theen theek se — har cheez
// ek hi cache mein network-first thi, (2) MapLibre mt0..mt3 subdomains rotate
// karta hai, to ek hi tile chaar alag URL se mangi jati thi aur offline miss
// ho jati thi, (3) APK/video bhi cache mein ja kar quota kha jate thay aur
// browser purani entries ura deta tha, (4) SW update par saari caches delete
// ho jati theen — tiles samait.
//
// Ab: shell aur tiles alag versioned caches mein hain. Tile cache shell
// update par NAHI urta. Tile key canonical hai (hamesha mt0), cache-first
// serve hoti hai, entry/size cap ke saath LRU-ish trim hota hai, aur missing
// tile par pehle parent-zoom tile ka hissa (crop) warna saaf OFFLINE
// placeholder milta hai — khaali chunk kabhi nahi.

const SHELL_VERSION = 'v3';
const SHELL_CACHE = 'pathmate-shell-' + SHELL_VERSION;
// Tile cache ka version shell se alag hai taake app update par download kiya
// hua offline map na ure. Version badalna ho to activate mein purani tile
// cache nayi mein migrate hoti hai (neeche dekhein), delete nahi hoti seedha.
const TILE_CACHE = 'pathmate-tiles-v1';

// Cap: Karachi z12-15 download = 1,618 tiles. 3,500 entry cap us ke upar
// ghoomne-phirne ki tiles ke liye bhi jagah deta hai. Size cap takreeban
// 96 MB hai; opaque (no-cors) tiles ka asal size browser nahi batata, is
// liye un ka size layer ke hisaab se estimate hota hai (neeche).
const TILE_MAX_ENTRIES = 3500;
const TILE_MAX_BYTES = 96 * 1024 * 1024;
const TILE_EST_BYTES = { m: 18 * 1024, s: 45 * 1024, y: 45 * 1024, traffic: 12 * 1024, other: 20 * 1024 };

const SHELL = [
  '/',
  '/app',
  '/manifest.webmanifest',
  '/logo.png',
  '/logo-light.png',
  '/logo-pin.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/legacy/ui-body.html',
  '/legacy/ui.js',
  '/legacy/web-bridge.js',
  '/legacy/web-overrides.js',
  '/legacy/offline-map.js',
  '/legacy/map-engine.js',
  '/legacy/maplibre-gl.js',
  '/legacy/maplibre-gl.css',
  '/legacy/mqtt.min.js',
];

// Navigations jin ka HTML offline fallback ke liye cache hota hai. /live/CODE
// jaisi live pages cache nahi hotin — purani location kabhi cache se nahi.
const NAV_CACHE_PATHS = ['/', '/app', '/login', '/signup', '/profile'];

// 256x256 OFFLINE placeholder (grid + text) — missing base tile ki jagah.
const PLACEHOLDER_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAIAAADTED8xAAATQUlEQVR42u3dd0BT198G8JNAQpgJmLBHURygKLhH3QNFVNx7'
  + 'Vqyr1Vatdv3U1tnWOirOKq3VOuoWFHf1rYgFSURAxYAsSQiQwQwJ4b5/hMY0QgCLCvJ8/gr3nvu9JyFP7jmBey+N+osANFl0'
  + 'vASAAAA0Uaa6R7bTur+OHVhx3YvyMl7fE0B91H8FssPROAIAIACAAAAgAAAIAAACAIAAACAAAAgAAAIAgAAAIAAACAAAAgCA'
  + 'AAAgAAAIAAACAIAAACAAAAgAAAIAgAAAIAAACAAAAgCAAAAgAABvE013fwC3pRPwckATkbnthPbBi6tDv6Zr/OLqxKjfkOtj'
  + 'CASYAwAgAAAIAAACAIAAACAAAAgAAAIAgAAAIAAACAAAAgCAAAAgAAAIAAACAIAAACAAAAgAAAIAgAAAIAAACAAAAgCAAAAg'
  + 'AAAIAAACAIAAALxJuD8ANEW4PwDqoz6GQIA5AF4CQAAAEAAABAAAAQBAAAAQAAAEAAABAEAAABAAAAQAAAEAQAAAEAAABAAA'
  + 'AQBAAAAQAAAEAAABAEAAABAAgIbFFC+BAXde2bwh4v7tFO68MqZphaz4wX0h6/fbvIj7dro2C4aKNkxLr3LzPl/6Pky3rEub'
  + 'aELInUc2Qet9Xm6pK6JroF926YHmv9601z6e0Ctv7wIhIeR8jN3M7a30WkYb6QAgAP8ypnv+znkp5swK3RIHdmlgp9LATrJL'
  + 'cbazf2pZpm5Ax8zPx2b+EcUtKcNhHAGoDx2bF+1ZIGSYUISQ3ZFOOyKcZEWmAT3MvpsQ7cBRD+so+35m2sc/N9ffpLpP7rq2'
  + 'eTUOHPXiwOzvzri+rQ5gDvBOWTUmS/vuv5XI/uKwh1jGLFPTbyQ5LTlQ+aaf1lfSwlHZQHqrqaARQj4eLrJnq/G7QwD+K6Yp'
  + '1adtgfbxb3/y9Fdd5tuKZUxCCI1GBraXN5AOX4ixU5SYWrI0q8Zk4deHIdB/Zc9WmTEqh/7pEpbB2jSJmaOtSjtF1l/ey7tA'
  + 'dvjFLPNZDqvjMj+DbWvT5hXIik23nndeMyljej/J7khHIy1fUwfetQBYcd1f0z5eX+V6rG9pW0IIX/uYxXa04trp1zdhCgkp'
  + 'JIQwWDZWXHczSyUhVXzDQzcx1XWmTm1MGGZVPouXG+iWMFhWh+/7hQTkudiWrJuRF/HAlRAhIcSUaWHQ0kgHms7v9yXRhgFo'
  + '4vcHeCanytR07UHAwSytKK9Iv74bp3J0lJJZVpSXUVYsq35+WdmZOrXRqMuqfBYvN9AtUSuL8kXP1x132j0/ZYjv8+zcyplA'
  + 'uarEoKWRDjSd3y/mADVQldNuJ9poH0/vl6u/KsBfph3/UBS5Hs9pUN0+cYen/UbfoM+AANTZptOuag2NENK3rWL91HQHjtqM'
  + 'UdHfW7T9g1RtgyO37VPErAbV5wqKrDnmTggxoVP4DWIS/J/EpVrN3+MVGpLCYlYsHCZaOEykv/ZSnO3yX957Tbs2mKcSQhbt'
  + 'a/H7bV5ttr3xkH0zgd2/neJ1FEcAmpbTd5vdF1rNGyLu76vw4CkZppSs2Oy+0Fz7rxBUQ/2QXX3Uve+6h3QafoF19uIukbbT'
  + 'ujflSTDqN6n6ukMi5gCASTAAAgCAAAAgAAAIAAACAIAAACAAAAgAAAIAgAAAIAAACEBTtW3rlqEBAa+woa2t7aWL4TY2Ng2q'
  + 'V2+ykwhAk3vTQ4OFE2KM2bFj25WbUeFnKv8ffekny/Ca4AgAgCNAIzE8cFjQiKAFCxZpf3Rxdt63b8/sOXMlEom5OWvmjBk9'
  + 'evawtLBITEwK3bVbIpHob/v5qpUtvbxaenktCpnx5MmTpZ8s27Z1S2TklcjLl/Wb1ViHEGJnZ7fk4498fdvl5eVduBChv4pt'
  + 'Y71ozgp/fz+Kou7fj9u7b3+H9u1nzZoxN+RDQsiM6dMmT540e85csVjcunXrDeu/nTBxskajCd35071793za+rRq2VIqle7a'
  + 'vScujm+wUw6H8+G8kI6dOlVoyrWVCwsLCSFr16zu2rULRVESieTylavHjh2nKMp4J3EEaKxu3Lxpz+P5+FReFWdY4LA4Pl/7'
  + 'Bl2+bJmLi/PKlatmzJydmZX1v6+/pNH+dVLtxk2bnwqFofsPDQsMMjL4qbGONksqtWrOByGr13wzePBA/VWfLp5raWm5aPFH'
  + 'Hy9ZyuVxVyxfJnjwwNnZ2Z7HI4T4+/s9z8729/fTPo6Pf6jRaLQbDhw0MCzsl8lTpl27fmPF8mUv7/SLz1dZWlou/2q9rrJ2'
  + '+eo1a4cFBgWNGPXtug2DBg7s17dvjZ1EABqr0lLl9Rs3hgcOI4QwGIzBgwZFRl4mhHC53J49e2zbvkMszikpKTlw4KCTk5OH'
  + 'h0dd69emjpOTU7t2bUNDd8vlcpFIdDDsF90qR0dHnzYtQ3ftzs+X5ubm7dm9t0uXzkwmUygU+vn7WVhYuLm5nTjxR0d/f0KI'
  + 'v58fXyDQbXvu7LknT5LLysrCwyM4HI6dnZ3+Th0dHX1924Xu2i2TKXSV9dtUVFSkpKScv3Che/duxjuJIVDjFh5+8acd2/bu'
  + '29e5c2dNhebevb8JIY6ODoSQw78d0m/p4GCflpZWp+K1qcPlNlMqlXK5XPujSCTWreLxuBpNRU5OjvbHbJFIu5DPF/j7+RUW'
  + 'FD56/DgmJnbuB3PMzVne3m12hu7SbStXVF4HRaVSEULMzJj6feDxuBqNJicnR3tdQV1lqVTau/f7EyeMd3FxYbFYhJCkpCTj'
  + 'nUQAGreMjIwnT5IHDxrUs2ePa1evlZeXE0IkORKKoiZNnlJQUGhkW6qihguh1KZOXl4+i8XicDjat5ej44sL2ebm5pmY0O15'
  + 'PEluLiHE2clJu5AvEHz22YrCokJ+HF8mk+VLpcHBwQUFhZmZmbV81rm5eSYmJvY8XglF9CvbcjirVn62bv0GgeCBUqkcNWpk'
  + 'v759jHcSQ6B34CAQMW7cWG9vb938VZKbGx1979NPP3FxcTEzM2vVquX/vv6KwWAYbCiVSj3cXE1MTKoNQC3qiESipKSkhQvm'
  + 's9lsR0fH2bNm6laJxeKkJ8KFixbY2dnxeNz5Cz6MjY2VSqWJiUmWFhYDBwzQjnkEfMG4sWMEeuOfGonF4oSEhIWLFthy2PqV'
  + 'mWZmNBqtpLikvLy8TZvWo0cH19hJBKDRi7p7l6Ko+Pj47OwXF3v7/octWZlZ675de+zokYUL5l+9ek2tNrzTxB8nT/l38Dl3'
  + '9vS2rVuqK16bOhs2bjY3Z4Ud/PmbtauvX7+hv2rrzp+Vpcrdu3b+tGN7fl7+9z/8SAhRq9UJiYkqlSotLZ0QEsfnW1hY8PmC'
  + 'Oj3rDRs3K0uVW9Z/qV85JyfnwMGwlas+O33qj3khc6PuRNWmk++wJnFhLAaDceTwodBdu2/dut0Y+4/69V5Wd2Gsd//+ADQa'
  + 'bXjAAHW5RvA489V60jivf4/6xjWZ+wOcO3u6uLj4x63bFDnP8AmK+k3uW6BRwWMIQFOeBAMgAAAIAAACAIAAvCGhO38aMKD/'
  + '62sPCECjhLMrGwicEvl24OxKHAEAcARohGP6Ks9FrO48Q0KIq4vLpk0bDNpXeXalkfaHf/t1y49btf8Px+Vyfzv0y7jxE4uL'
  + 'i43vGhCA+jdw0MANGzampaWPHh28YvmyKVOnUxS1es1aQgidTvf09Pzi81Vikfjmn38aaV/X+kbaG9k1YAhU/4yci2hwnmGN'
  + '7eta34gqdw04AtS/Ks9FrPI8QyPt61rfCCO7BgTgTajuPMN6VFamYjIrk8DhsN/krjEEghpUd55hPUpNTR0yeLClpaW9vf2c'
  + '2bPf5K5xBIAa6M4ztLayEgqFUXeivL3b1O8uDhwMW/bpJ0cOHxKJxeHhEdorBb2ZXb/bmsQpkaiP+gZ0p0RiCASYAwAgAAAI'
  + 'AAACAIAAACAAAAgAAAIAgAAAIAAACAAAAgDQ6L34b1C3pRPwckATkbnthPbBu39/ANRHfSOa6AkxNDp9ePDEtr7+crl07/ZN'
  + 'uuWz538iiL3Lj41+C4NROn148ERvXz+FXLZ3+6Y2bTsMGT7ahs3Rrj1z/FBifBw+uRGA+tGytY+r+3vbNv+vTKl0cnGbNW/J'
  + 'xtXL33KX2rR1cX9v++bVZUol3cQkMHjC2eOHUoVPCCEfLln11vOJADQsk2fNb9GyDSFErVbniJ7fvBKe/kxY+82dXNyeZ6aX'
  + 'KZWEENHzzDf27nfz8OzdP8DV3ZNuQs+T5NyLuvUss/Iu2Y7Orrousdkcc3OL1JRkg83D9mzFWxYBqPR31K0rEWfsnL26dOow'
  + 'YfrcXVvWFRcX1XJblrmFprz8v/dhcGCwqSnjoSAmKyOtxsZerX3GT5lz5/a1iLPHVSpVy9Y+Q4PGxvHjrodnGHSJZW5RodEQ'
  + 'XOANAaiRSqW6EXmhS7f3Xdw9kx89DFm8QvgkydXD08nFLeLM8bSU5CFBYzxbtKIISUl+dDXiTGlpyaQZ87xa+xBCOnbtqS2i'
  + 'KS83OAgwmWb9hwxv5e3LMrfITEu5dP6kQi59ee+C2Gj/Lj3GTZmjUqkeCmISBLEyaX410w7a0BHj+LHRt69HahfE82Moihox'
  + 'dkrsX9eGjRxn0CVCyFfrtxUWKLZvXl3lFCVk8YqnjxNdPTydXdyLCgsiw0+lPn38r56zzDPTU2//FVWUZ9iXkMUr0lKfOru6'
  + 'Ozq5KhSyC6d+d/No3q1XP6aZWVI8/+K5E9pr0VW+UBQll8sE96P/+vOqNpMhi1cIkx+5v9fcwdFFrlBcOns0M/0ZAtBQdOjU'
  + '7eTvYc+z0qmKiulzF6tVqv07v6fRaCPHTR01ftqxQ/uOHdo3dMQ4Op1+8dwJ7XBo1rwlBkVGjZ9qasr47eeddHPbjh3ajp86'
  + '58CuLS9fojBXIr4ScebqpXPNW7Rq16FTyOLPcsTPH/Jjkx7ylcpS/ZZcngPH1u6hIEZ/YUJ8XNCYyc29WlXZpRoHZr7+XU4d'
  + 'DcvNEXfr1XfU+GlbN35NKErX89KS4t4DAoJGjNy/I/Hlnrf2aX/qaFh+riQgaMzU2QsT4+P27dhsbmE5I+SjNsIOjxIEhJBj'
  + 'h/ZpvzBwcHQeM2mWXJqf8OC+dvNOXXv+ceSgODurx4Dhk2Z+GLplXUmtD78NSqP/QxiTyRwQEKRSqZ5nVg5CYqP/LyvjGVVR'
  + 'YWvXzMPTK/LCycICRYFCfjn8tFdrHytrmxpr2rA5rX3ah585Jpflq1Sq65HnbZtxefaO1bWnKipSnj4+d/LIzh++UZaWBgZP'
  + '6N57gEEbS0srQkhhgcJgw5KSEgsr61ceBGZnZajVqth7dywtraytbfR7XlamvB55nsPhVNnzmLu3Rc8zVaqyeH4Mk8m8cvFM'
  + 'aWmJND83LfWpk7OrQSfF2Vkxd2+38m6nW3j/76j0Z8KyMmVsTExhgaKNT3scAd60rj37du3ZV61WS8TZJw7/XFxUqF2uUMj/'
  + 'eR/bVlRUyGWVQxdZfp72zV1UWGC8MsfWjhCyZOVa/YVsWztJjqjq0Q2d7tmiVbsOndr4tM8RZ188dyIpnm/QRjs/sbZhF/zT'
  + 'Pe2GFhYWJf/0vK50H7rlajUhhMFgaONdm56/2La8XK1Wq1UqXSlTBkP72LudX6++g5px7RlMJiFEf5wjl+bpPc63ZrMRgLcz'
  + 'Ca7iDyX/HO4LFDI6nc7m2CrkMkKIbTMuIUT//VcdhVxGUdSPG74qLSk2/ocYrr2jf+fubdt3VKlUCYLY/Tu/q24OkJebo5BL'
  + 'ff26PM9M1y1s174jnU5PFSbX12ui33Ptklf+Q5KllfWYiTNOHg17lpKsUqm69ujTtn1Hvc+IZi8e2zVLfpTQSN9F7/L/Asmk'
  + '+RlpKUNHjLOytrFhcwKCxqQkP6rx41/7Nkp+lDBy7BQ7Ls/U1NTZ1X381A9MTKv4sPDv3N2UwTj5e9iuH9fdvhFZ7QyYEEJR'
  + 'kRdO+Xfp0WfgUBs2x9zcwte/y9AR4/6+d6/K6fUrB0DXcwaD6ezqPmLkyCp7XiMGg0Gj0cqUSo1G4+rm0a1XP/21Hbv18vD0'
  + 'YpqZderU2caG8zgpHkeAhuj0sV8HBwbP+3gloaiUp4+vRpyp5YbnTh7u0z9g8sz5VtY2EnH2nVvXqvza9OrFs7XvzNPHiUcO'
  + '7uo9IKD7+/1N6Ca5EvGViNMpGeL6fcovem5lLckRxfEFr/aFr1wmvXb5wuiJM1jmFuLszCdJ8S5u7+nW8v+O6jd4uIOTs0JR'
  + 'cOzQ3kY6Aya4NCLqv4KQxSui/7r5UBBLcGlEgEYNAYAmDZdHhzrbv/N7HAEAEAAABAAAAQBAAAAQAAAEAAABAEAAABAAAAQA'
  + 'AAEAQAAAEAAABADg7cL9AaApwv0BUB/1MQQCzAHwEgACAIAAACAAAAgAAAIAgAAAIAAACAAAAgCAAAAgAAAIAAACAIAAACAA'
  + 'AAgAAAIAgAAAIAAACAAAAgCAAAAgAAAIAAACAIAAACAAAAgAwJuG+wNAU4T7A6A+6mMIBJgD4CUABAAAAQBAAAAQAAAEAAAB'
  + 'AEAAABAAAAQAAAEAQAAAEAAABAAAAQBAAAAQAAAEAAABAEAAABAAAAQAAAEAQAAAEAAABADgLXtxcVwAHAEAEACAJuP/AX1H'
  + '6Sh90jzJAAAAAElFTkSuQmCC';
// 1x1 transparent — missing traffic tile ki jagah (base map chhupna nahi chahiye).
const TRANSPARENT_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
function placeholderResponse(kind) {
  const body = b64ToBytes(kind === 'traffic' ? TRANSPARENT_B64 : PLACEHOLDER_B64);
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      // Placeholder kabhi tile cache mein na jaye, warna asal tile ki jagah
      // hamesha ke liye yehi chipak jayega.
      'Cache-Control': 'no-store',
      'X-PathMate-Tile': 'placeholder',
    },
  });
}

// ---------- Tile pehchan + canonical key ----------
// Web app ke tile sources (map-engine.js / ui.js): Google mt0-3 /vt?lyrs=...
// lyrs: m=roadmap, s=satellite, y=hybrid, m,traffic=traffic overlay.
function parseTile(url) {
  if (!/^mt[0-3]\.google\.com$/.test(url.hostname) || url.pathname !== '/vt') return null;
  const lyrs = url.searchParams.get('lyrs') || 'm';
  const x = Number(url.searchParams.get('x'));
  const y = Number(url.searchParams.get('y'));
  const z = Number(url.searchParams.get('z'));
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) return null;
  return { lyrs, x, y, z };
}
function tileKey(t) {
  // Canonical: subdomain hamesha mt0, params hamesha isi tartib mein. Isi se
  // mt2 se download ki hui tile mt0 ki request par bhi milti hai.
  return (
    'https://mt0.google.com/vt?lyrs=' + encodeURIComponent(t.lyrs) +
    '&x=' + t.x + '&y=' + t.y + '&z=' + t.z
  );
}
function tileKind(lyrs) {
  if (lyrs.indexOf('traffic') >= 0) return 'traffic';
  if (lyrs === 's' || lyrs === 'y') return lyrs;
  if (lyrs === 'm') return 'm';
  return 'other';
}

// ---------- LRU-ish trim ----------
// Cache API keys insertion order mein milti hain. Hit par entry ko (throttle
// ke saath) dobara daal kar aakhir mein le jate hain — yani jo tile haal mein
// istemal hui woh purani nahi samjhi jati. Trim sab se purani (shuru wali)
// entries pehle urata hai.
const lastTouch = new Map();
let putsSinceTrim = 0;

async function touchTile(cache, key) {
  const now = Date.now();
  if (now - (lastTouch.get(key) || 0) < 10 * 60 * 1000) return;
  lastTouch.set(key, now);
  try {
    const hit = await cache.match(key);
    if (!hit) return;
    await cache.delete(key);
    await cache.put(key, hit);
  } catch (e) { /* touch fail ho to koi nuqsan nahi */ }
}

async function estimateEntryBytes(cache, request) {
  const t = parseTile(new URL(request.url));
  const est = TILE_EST_BYTES[t ? tileKind(t.lyrs) : 'other'];
  try {
    const res = await cache.match(request);
    if (!res || res.type === 'opaque') return est;
    const blob = await res.clone().blob();
    return blob.size > 0 ? blob.size : est;
  } catch (e) {
    return est;
  }
}

// full=false: sirf entry cap (sasta, har 50 puts par).
// full=true: entry + size cap (activate / UI ke kehne / har 500 puts par).
async function trimTiles(full) {
  const cache = await caches.open(TILE_CACHE);
  let keys = await cache.keys();
  if (keys.length > TILE_MAX_ENTRIES) {
    const target = Math.floor(TILE_MAX_ENTRIES * 0.9);
    const excess = keys.slice(0, keys.length - target);
    await Promise.all(excess.map((k) => cache.delete(k)));
    keys = keys.slice(excess.length);
  }
  if (!full) return { count: keys.length };
  let total = 0;
  const sizes = [];
  for (const k of keys) {
    const s = await estimateEntryBytes(cache, k);
    sizes.push(s);
    total += s;
  }
  if (total > TILE_MAX_BYTES) {
    const target = TILE_MAX_BYTES * 0.9;
    for (let i = 0; i < keys.length && total > target; i++) {
      await cache.delete(keys[i]);
      total -= sizes[i];
    }
    keys = await cache.keys();
  }
  return { count: keys.length, approxBytes: total };
}

async function tileStats() {
  const cache = await caches.open(TILE_CACHE);
  const keys = await cache.keys();
  let approxBytes = 0;
  for (const k of keys) approxBytes += await estimateEntryBytes(cache, k);
  return {
    count: keys.length,
    approxBytes,
    maxEntries: TILE_MAX_ENTRIES,
    maxBytes: TILE_MAX_BYTES,
    cacheName: TILE_CACHE,
  };
}

// ---------- Missing tile: parent zoom se crop, warna placeholder ----------
// Download z15 tak hai, user z16-17 zoom kare to woh tiles cache mein nahi
// hongi. Parent tile (z-1, z-2, z-3) cache mein ho to us ka mutaliqa hissa
// kaat kar bara karke de dete hain — dhundla hoga magar chunk ghayab nahi.
async function parentTileResponse(cache, t) {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  for (let level = 1; level <= 3 && t.z - level >= 0; level++) {
    const parent = { lyrs: t.lyrs, x: t.x >> level, y: t.y >> level, z: t.z - level };
    const hit = await cache.match(tileKey(parent));
    if (!hit) continue;
    try {
      const bmp = await createImageBitmap(await hit.clone().blob());
      const cells = Math.pow(2, level);
      const cell = 256 / cells;
      const sx = (t.x - parent.x * cells) * cell;
      const sy = (t.y - parent.y * cells) * cell;
      const canvas = new OffscreenCanvas(256, 256);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(bmp, sx, sy, cell, cell, 0, 0, 256, 256);
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      return new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'no-store',
          'X-PathMate-Tile': 'parent-z' + parent.z,
        },
      });
    } catch (e) {
      return null;
    }
  }
  return null;
}

async function handleTile(event, t) {
  const key = tileKey(t);
  const cache = await caches.open(TILE_CACHE);
  const kind = tileKind(t.lyrs);

  if (kind === 'traffic') {
    // Traffic purana ho to gumrah karta hai: pehle network, fail ho to cache,
    // woh bhi na ho to transparent (base map saaf dikhta rahe).
    try {
      const res = await fetch(event.request);
      if (res.ok || res.type === 'opaque') {
        event.waitUntil(cache.put(key, res.clone()).catch(() => {}));
        return res;
      }
      throw new Error('traffic HTTP ' + res.status);
    } catch (e) {
      const hit = await cache.match(key);
      return hit || placeholderResponse('traffic');
    }
  }

  // Base layers (roadmap/satellite/hybrid): cache-first. Cached tile lazmi
  // serve hogi, net ho ya na ho — yehi offline map ki bunyad hai.
  const hit = await cache.match(key);
  if (hit) {
    event.waitUntil(touchTile(cache, key));
    return hit;
  }
  try {
    const res = await fetch(event.request);
    if (res.ok || res.type === 'opaque') {
      const copy = res.clone();
      event.waitUntil(
        cache.put(key, copy).then(() => {
          putsSinceTrim++;
          if (putsSinceTrim >= 500) { putsSinceTrim = 0; return trimTiles(true); }
          if (putsSinceTrim % 50 === 0) return trimTiles(false);
        }).catch(() => {})
      );
      return res;
    }
    // HTTP error (404/429 waghera): error cache nahi karte, placeholder dete
    // hain taake map mein khaali chunk na bane.
    return (await parentTileResponse(cache, t)) || placeholderResponse(kind);
  } catch (e) {
    // Net band hai aur tile cache mein nahi: parent crop ya saaf placeholder.
    return (await parentTileResponse(cache, t)) || placeholderResponse(kind);
  }
}

// ---------- Shell / static ----------
async function handleNavigation(event, url) {
  try {
    const res = await fetch(event.request);
    if (res.ok && NAV_CACHE_PATHS.indexOf(url.pathname) >= 0) {
      const copy = res.clone();
      event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.put(url.pathname, copy)).catch(() => {}));
    }
    return res;
  } catch (e) {
    const cache = await caches.open(SHELL_CACHE);
    return (
      (await cache.match(url.pathname)) ||
      (await cache.match('/app')) ||
      (await cache.match('/')) ||
      new Response('PathMate offline hai aur app shell cache mein nahi mila. Net on karke ek dafa app kholein.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    );
  }
}

async function handleStatic(event) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(event.request);
  const network = fetch(event.request)
    .then((res) => {
      if (res.ok) event.waitUntil(cache.put(event.request, res.clone()).catch(() => {}));
      return res;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(network.catch(() => {}));
    return hit; // stale-while-revalidate
  }
  const res = await network;
  if (res) return res;
  return new Response('', { status: 504, statusText: 'Offline, cache mein nahi' });
}

// ---------- Lifecycle ----------
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // addAll atomic hota hai: ek file 404 ho to poora SW install fail ho
      // jata tha. Ab har file alag try hoti hai, baaki shell phir bhi bachta hai.
      const results = await Promise.allSettled(SHELL.map((path) => cache.add(path)));
      results.forEach((r, i) => {
        if (r.status === 'rejected') console.warn('[PathMate SW] shell precache fail:', SHELL[i]);
      });
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      // Purani tile caches nayi mein migrate karo — download kiya map na ure.
      const tileCache = await caches.open(TILE_CACHE);
      for (const name of names) {
        if (name.startsWith('pathmate-tiles-') && name !== TILE_CACHE) {
          const old = await caches.open(name);
          for (const req of await old.keys()) {
            if (!(await tileCache.match(req))) {
              const res = await old.match(req);
              if (res) await tileCache.put(req, res).catch(() => {});
            }
          }
          await caches.delete(name);
        }
      }
      // Purani shell / legacy caches saaf. Tile cache ko haath nahi lagta.
      await Promise.all(
        names
          .filter((n) => n !== SHELL_CACHE && n !== TILE_CACHE && !n.startsWith('pathmate-tiles-'))
          .map((n) => caches.delete(n))
      );
      await trimTiles(true).catch(() => {});
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  const tile = parseTile(url);
  if (tile) {
    event.respondWith(handleTile(event, tile));
    return;
  }
  if (url.origin !== self.location.origin) return; // Nominatim/OSRM waghera: live, cache nahi
  if (url.pathname.startsWith('/api/')) return; // live data hamesha network se
  // Bari files cache nahi hotin — yehi quota kha kar tiles urwati theen.
  if (/\.(apk|mp4|webm|mov)$/i.test(url.pathname)) return;

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(event, url));
    return;
  }
  event.respondWith(handleStatic(event));
});

// UI (offline-map.js) Cache API seedha bhi parh sakti hai; ye messages
// stats/trim/clear ke liye hain taake hisaab ek hi jagah (SW) rahe.
self.addEventListener('message', (event) => {
  const data = event.data || {};
  const reply = (payload) => {
    if (event.ports && event.ports[0]) event.ports[0].postMessage(payload);
  };
  if (data.type === 'PM_TILE_STATS') {
    event.waitUntil(tileStats().then(reply).catch((e) => reply({ error: String(e) })));
  } else if (data.type === 'PM_TILE_TRIM') {
    event.waitUntil(trimTiles(true).then(() => tileStats()).then(reply).catch((e) => reply({ error: String(e) })));
  } else if (data.type === 'PM_TILE_CLEAR') {
    event.waitUntil(
      caches.delete(TILE_CACHE).then(() => tileStats()).then(reply).catch((e) => reply({ error: String(e) }))
    );
  } else if (data.type === 'PM_SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Node test hook (browser/SW mein module nahi hota, ye line wahan inert hai).
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseTile, tileKey, tileKind, TILE_CACHE, TILE_MAX_ENTRIES, TILE_MAX_BYTES };
}
