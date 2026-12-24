<p align="center">
  <img src="public/logo.png" alt="PathMate" width="320" />
</p>

# PathMate — Light at night. Shade by day. Family always with you.

**Masla:** Maps sab se chota rasta deta hai — aksar andheri, sunsaan gali se. Aur
net ya balance khatam ho jaye to family se rabta hi toot jata hai.

**Hal:** PathMate raat ko roshni+bheer wala, din mein chaon wala **mehfooz rasta**
deta hai (score: faasla 40 + roshni/chaon 35 + bheer 25), aur live location
**chhe raaston** se bhejta hai — internet waves, SMS, WhatsApp, Bluetooth radio
packet (mesh relay), 18–19 kHz awaz wala beacon, aur WiFi Direct peer. QR
location saatwaan offline raasta hai.

**Asar:** Paidal chalne wali larki, raat ki shift wala mazdoor, buzurg walid —
safar mehfooz, aur ghar walay bina app install kiye, bina login, sirf ek link
se live location dekhte hain.

Ek hi Next.js project mein homepage + PWA web app + backend (REST API) hai.
Android APK aur ye PWA **ek hi MongoDB database aur ek hi backend** use karte
hain — idhar web hoga, udhar APK hoga, data dono ka shared hoga. Homepage ka
primary button Android APK download hai (`public/PathMate.apk`, asal file check
karke size dikhta hai — fake download kabhi nahi), secondary live demo (`/app`).

## Screenshots / assets

Repo mein abhi asal app screenshots mojood nahi hain, is liye yahan placeholder
tasaveer nahi lagayi gayin. Neeche wohi asal brand assets hain jo homepage,
web app aur PWA istemal karte hain:

| Asset | File | Kahan istemal hota hai |
|---|---|---|
| <img src="public/logo.png" alt="PathMate logo" width="180" /> | `public/logo.png` | Homepage nav/hero/footer, login, loading screen |
| <img src="public/logo-pin.png" alt="PathMate pin" width="64" /> | `public/logo-pin.png` | Phone preview, map pin branding |
| <img src="public/icons/icon-512.png" alt="PathMate app icon" width="64" /> | `public/icons/icon-512.png` | PWA install icon (`public/icons/icon-192.png` bhi hai) |

Homepage par phone preview asal route-score UI ka saaf namuna hai (Recommended
route, score badge, voice line) — screenshot ka dawa nahi kiya gaya.

## Features

| Feature | Kahan | Note |
|---|---|---|
| Mehfooz Rasta — Night / Day | App + Web | Raat ko roshni+bheer, din mein chaon; score 40/35/25 |
| Paidal · Bike · Gaari | App + Web | Shortest / Recommended / Safest, manzil lock |
| Voice Navigation (English) | App + Web | "In two hundred meters, turn right" |
| Voice Search | App + Web | Bol kar manzil; mic sirf naam sunta hai, recording nahi |
| Report Pins | App + Web | Andhera / chaon / khatra — route scoring mein foran shamil |
| Andhera Naapo | App | Light sensor se asal lux reading, andaza nahi |
| Gali ka Mood — Sannata Score | App | Mic level (recording nahi) + roshni + pins = sunsaan score |
| Mehfooz Dukan — Safe Haven | App | Masjid, chai dhaba, petrol pump, hospital tak mehfooz rasta |
| Bina Map ke Teer | App | Offline compass arrow manzil ki simt |
| GharWala Mode — Family Tracking | App + Web | Live location, ETA, battery |
| Public Live Link | Web | `/live/CODE` — bina app, bina login |
| Family Circle Live Board | Web | `/circle/CODE` — ek link, sab members ek map par |
| Live Waves — Internet Channel | App + Web | Net ho to har 30 second mein live location |
| SMS Backup + WhatsApp | App | Net band ho to har 5 minute SMS; na jaye to WhatsApp |
| Bluetooth Radio Packet | App | BLE packet + mesh relay (3 hops tak), SOS bhi isi se |
| Sound Beacon | App | 18–19 kHz awaz mein location, speaker se mic tak |
| WiFi Direct Peer | App | Bina router, do phone seedha jud kar location share |
| QR Location | App | Screen ka QR scan = offline location pin |
| Rakshak Mode — Guardian Timer | App | Check-in na mile to khud SOS (dead-man switch) |
| Girna Detection + SOS | App | Girne par 10s countdown, phir auto SOS sab channels se |

Web par jo cheez mumkin nahi (SMS bhejna, Bluetooth radio packet) wahan app
saaf batati hai aur public live link ki taraf guide karti hai — fake success nahi.
Web par permission (location/mic) pehle apni zuban mein samjhai jati hai, phir
mangi jati hai.

## Har channel ki range

| Channel | Range | Kab kaam aata hai |
|---|---|---|
| Awaz wala beacon (Sound) | 1–3 m | Bilkul qareeb walon ke liye, maslan bheer mein family |
| QR Location | 0.2–0.8 m | Aamne saamne, bilkul offline |
| Bluetooth radio packet (BLE) | 10–30 m | Ek phone se doosre tak seedha |
| BLE mesh relay | 40–80 m | Beech walay phone packet aage pohchate hain (3 hops) |
| WiFi Direct peer | 20–50 m | Bina router, BLE se zyada range/data |
| SMS | Jahan signal, wahan tak | Net/balance na ho tab bhi aam SMS se |
| Internet waves | Duniya bhar | Net ho to har 30 second mein live |

Ye aam halaat ki range hai — deewarein, bheer aur phone ka model isay kam ya
zyada kar sakte hain. Isi liye ek channel par bharosa nahi rakha gaya.

## Privacy, business, scale (judges ke sawal)

- **Privacy:** Location sirf tab share hoti hai jab user khud tracking/live
  link ON kare; har link expire hota hai (default 24 ghante, max 7 din).
  Viewer ko login nahi chahiye — **code hi chaabi hai**, code leak matlab
  location leak, is liye code sirf family ko. Imaandari se: online location
  MongoDB mein plaintext lat/lng hai (end-to-end encrypted nahi), offline
  packets (SMS/BLE/awaz/QR) bhi encrypted nahi hain — qareeb wala receiver
  padh sakta hai. Password bcrypt hash, OTP hash + limited attempts.
- **Business:** Safety core (mehfooz rasta, SOS, family tracking, live link)
  hamesha free. Future premium family plans (zyada circles, history, buzurg
  alerts) aur institutions (schools, raat-shift staff, fleets) ke paid
  dashboard. **Abhi chalane ka kharcha zero** — serverless + MongoDB free
  tiers, koi paid map/SMS gateway nahi, SMS user ke SIM se jata hai.
- **Scale:** Crowdsourced report pins + lux readings se roshni ka naqsha khud
  behtar hota hai; BLE mesh ki coverage users ki density se barhti hai;
  backend serverless API routes + MongoDB hai, expire links ki safai khud
  hoti hai. Had: live board abhi polling (har chand second refresh) par hai —
  hazaaron users par websocket/Redis live channel lagega.

## Architecture

```
                 ┌──────────────────────────────┐
  Android APK ──▶│                              │──▶ MongoDB Atlas
  (offline       │  Next.js (Vercel, serverless)│    users · pins
   channels:     │  ├─ /            homepage    │    share sessions
   BLE mesh,     │  ├─ /app         PWA web app │    journeys · circles
   sound, SMS,   │  ├─ /live/CODE   public live │
   WiFi Direct,  │  ├─ /circle/CODE family board│
   QR)           │  └─ /api/*       REST backend│
  Browser/PWA ──▶│                              │──▶ SMTP (OTP email)
  Family viewer ─▶  bina login, sirf code/link  │
                 └──────────────────────────────┘
  Routes/search: OSRM + Nominatim · Map: MapLibre (Google tiles)
  Live waves: MQTT · Auth: JWT (5 din) + email OTP
```

- **PWA** — installable (`manifest.webmanifest`), service worker offline shell.
- **Public Live Link** — tracking ON karne par share code ke saath public link
  banta hai: `https://your-domain/live/CODE`. Viewer ko **app ki zaroorat
  nahi, login ki bhi nahi** — live location, battery, ETA, aakhri update aur
  journey status (LIVE / SOS / POHNCH GAYA) har 5 second mein khud update.
  Expired/band link par polling ruk jati hai, jhooti "LIVE" kabhi nahi.
- **Backend** — MongoDB (mongoose), JWT 5-day session (Android jaisa),
  OTP email SMTP se (code screen par kabhi nahi dikhta, demo fallback nahi hai),
  CORS enabled taake Android app bhi yehi API use kare.

## Demo steps (judges ke liye, ~5 minute)

1. **Homepage** kholein — masla/hal/asar, phir "Judges ke sawal" section
   (privacy, range table, business, scale).
2. **Android APK download** karein (primary button, asal size ke saath) ya
   **Live demo** (`/app`) browser mein kholein — location permission pehle
   samjhai jayegi, phir mangi jayegi.
3. Signup karein (email OTP aayega), manzil chunein, Paidal/Bike/Gaari mode
   mein Shortest / Recommended / Safest route scores dekhein.
4. GharWala Mode / tracking ON karein — public live link banta hai. Woh link
   doosre browser (incognito) mein kholein: bina login live location, battery,
   ETA. Family Circle code se `/circle/CODE` board bhi aise hi khulta hai.
5. App mein offline channels dekhein: Bluetooth Radio Packet, Sound Beacon,
   WiFi Direct, QR Location, Rakshak Mode, Girna Detection — net band karke
   bhi location/SOS ke raastay mojood hain (range table upar hai).

## Setup (zero cost)

1. **MongoDB Atlas free cluster** banao: https://www.mongodb.com/atlas
   - Free M0 cluster → Database Access mein user banao → Network Access mein
     `0.0.0.0/0` (ya apna IP) allow karo → Connect → Drivers → connection string copy karo.
2. **Env set karo:**
   ```bash
   cp .env.example .env.local
   ```
   `.env.local` mein `MONGODB_URI`, `JWT_SECRET` (lambi random string),
   aur OTP ke liye `SMTP_*` bharo. Gmail ke liye App Password use karo,
   account password kabhi nahi. Asal creds kabhi commit nahi karne.
3. **Run:**
   ```bash
   npm install
   npm run dev        # http://localhost:3000
   npm run build      # production build verify
   npm start
   ```

## Deploy (Vercel, free)

1. Project GitHub par push karo (`.env.local` gitignore mein hai).
2. Vercel par import karo, Environment Variables mein `.env.example` wali
   saari values daalo (`NEXT_PUBLIC_SITE_URL` = apna Vercel domain).
3. Deploy — PWA, API aur `/live/CODE` public page sab ek hi domain par chalenge.

## API Contract (Android app + PWA dono ke liye)

Base URL: `https://your-domain` — Auth header: `Authorization: Bearer <jwt>`
JWT login/verify par milta hai, 5 din valid hai. Saaray jawab JSON: `{ ok: true, ... }`
ya `{ ok: false, error: "..." }`.

### Auth
| Method | Endpoint | Auth | Body | Jawab |
|---|---|---|---|---|
| POST | `/api/auth/signup` | — | `{name,email,phone,password}` | OTP email bhejta hai |
| POST | `/api/auth/verify-otp` | — | `{email,code}` | `{token,user}` |
| POST | `/api/auth/resend-otp` | — | `{email}` | OTP dobara |
| POST | `/api/auth/login` | — | `{email,password}` | `{token,user}` |
| GET | `/api/auth/me` | Bearer | — | `{user}` |
| POST | `/api/auth/forgot` | — | `{email}` | Reset code email |
| POST | `/api/auth/reset-password` | — | `{email,code,newPassword}` | Password reset |

### Profile / Trusted contact
| Method | Endpoint | Auth | Body |
|---|---|---|---|
| GET | `/api/profile` | Bearer | — |
| PATCH | `/api/profile` | Bearer | `{name?,phone?,trusted?,transport?}` |

### Report pins (roshni/andhera/chaon/sabeel/rush/khatra)
| Method | Endpoint | Auth | Body |
|---|---|---|---|
| GET | `/api/reports` | — | Saaray pins (pehli dafa seed pins ban jate hain) |
| POST | `/api/reports` | Bearer | `{type,label,lat,lng}` |

### Family tracking / Public live link
| Method | Endpoint | Auth | Body / Note |
|---|---|---|---|
| POST | `/api/family/share` | Bearer | `{hours?}` → `{code,publicUrl,expiresAt}` |
| DELETE | `/api/family/share` | Bearer | `{code}` share band |
| POST | `/api/family/location` | Bearer | `{code,lat,lng,battery,etaMinutes,mode,destination}` |
| GET | `/api/family/location?code=XXXXXX` | **Public** | Bina login live location |
| GET | `/api/family/status` | Bearer | Apni sessions + active journey + trusted |
| GET | `/api/live/[code]` | **Public** | `/live/CODE` page ka data (journey status samet) |
| GET/POST/DELETE | `/api/family/board` | Bearer / Public GET | Family Circle banao / dekho / band karo |
| POST | `/api/family/board/join` | Bearer | `{code}` circle join karo |
| GET | `/api/family/board/[code]` | **Public** | `/circle/CODE` board ka data (sab members) |

### Journey (ETA / reached / SOS)
| Method | Endpoint | Auth | Body |
|---|---|---|---|
| POST | `/api/journey/start` | Bearer | `{shareCode,destination,destLat,destLng,mode,dayNight,routeType,distanceMeters,etaMinutes,lat,lng,battery}` → `{journeyId}` |
| POST | `/api/journey/update` | Bearer | `{journeyId,lat,lng,etaMinutes,remainingMeters,battery}` (public link bhi update hota hai) |
| POST | `/api/journey/reached` | Bearer | `{lat,lng}` manzil pohnch gaya |
| POST | `/api/journey/end` | Bearer | Journey band |
| POST | `/api/journey/sos` | Bearer | `{shareCode,lat,lng,battery}` SOS status public link par |

### Android app integration notes
- App signup/login ke baad JWT save kare, har request mein Bearer header bheje.
- Tracking ON par pehle `POST /api/family/share` se code + public link le,
  phir har 10–30 second `POST /api/family/location` (ya journey update) bheje.
- Ghar walon ko sirf public link bhejna hai — unhein app install nahi karni.
- SMS / Bluetooth radio app ke offline backup rahenge; backend online channel hai.

## Project structure

```
app/
  page.js                 Homepage (hero, features, judges ke sawal)
  app/                    Web app / live demo (Android wali UI)
  login|signup|profile/   Wohi UI shell, sahi screen se khulta hai
  live/[code]/page.js     PUBLIC live location page (bina login)
  circle/[code]/page.js   PUBLIC Family Circle Live Board (bina login)
  error.js / not-found.js Branded error / 404 states
  api/                    REST backend (auth, profile, reports, family, journey, live)
lib/
  db.js                   MongoDB lazy connect (build time par connect nahi hota)
  models.js               User, ReportPin, ShareSession, Journey + seed pins
  auth.js                 JWT, OTP hash, requireUser
  mailer.js               SMTP OTP email
components/
  HomePage.jsx            Homepage (APK button asal file check karke size dikhata hai)
  PathMateApp.jsx         Android UI ko Next shell mein load karta hai
public/
  manifest.webmanifest, sw.js, icons/   PWA
  legacy/                 Android UI (ui-body.html, ui.js, map-engine, MapLibre, MQTT)
                          + web-bridge.js (GPS/voice/battery) + web-overrides.js (API wiring)
```

## Env vars

`.env.example` dekho: `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`,
`CORS_ORIGIN`, `SMTP_HOST/PORT/SECURE/USER/PASS/FROM`,
`NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_SITE_URL`.
