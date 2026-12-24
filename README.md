# PathMate PWA + Backend

**Light at night. Shade by day. Family always with you.**

Ek hi Next.js project mein frontend (PWA) + backend (REST API) hai.
Android APK aur ye PWA **ek hi MongoDB database aur ek hi backend** use karte hain —
idhar web hoga, udhar APK hoga, data dono ka shared hoga.

## Kya kya hai

- **Same UI as Android app** — navy `#0A1628` / yellow `#FFC400`, PathMate logo, sheets,
  MapLibre map (Google tiles), search, voice search, routes scoring
  (Distance 40 + Light/Shade 35 + Crowd 25), Paidal/Bike/Gaari modes,
  navigation follow + heading-up + voice guidance (Web Speech), destination lock,
  report pins, family mode, Live Waves (MQTT).
- **PWA** — installable (`manifest.webmanifest`), service worker offline shell.
- **Public Live Link (nayi functionality)** — tracking ON karne par share code ke saath
  public link banta hai: `https://your-domain/live/CODE`.
  Jo location dekh raha hai usay **app ki zaroorat nahi, login ki bhi nahi** —
  woh website par aakar live location, battery, ETA, aakhri update aur
  journey status (LIVE / SOS / POHNCH GAYA) dekh sakta hai. Page har 5 second
  mein khud update hota hai. Link 24 ghante (max 7 din) valid, phir expire.
- **Backend** — MongoDB (mongoose), JWT 5-day session (Android jaisa),
  OTP email SMTP se (code screen par kabhi nahi dikhta, demo fallback nahi hai),
  CORS enabled taake Android app bhi yehi API use kare.

Web par jo cheez mumkin nahi (SMS bhejna, Bluetooth radio packet) wahan app
saaf batati hai aur public live link ki taraf guide karti hai — fake success nahi.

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
  page.js                 PWA app (Android wali UI)
  login|signup|profile/   Wohi UI shell, sahi screen se khulta hai
  live/[code]/page.js     PUBLIC live location page (bina login)
  api/                    REST backend (auth, profile, reports, family, journey, live)
lib/
  db.js                   MongoDB lazy connect (build time par connect nahi hota)
  models.js               User, ReportPin, ShareSession, Journey + seed pins
  auth.js                 JWT, OTP hash, requireUser
  mailer.js               SMTP OTP email
components/PathMateApp.jsx  Android UI ko Next shell mein load karta hai
public/
  manifest.webmanifest, sw.js, icons/   PWA
  legacy/                 Android UI (ui-body.html, ui.js, map-engine, MapLibre, MQTT)
                          + web-bridge.js (GPS/voice/battery) + web-overrides.js (API wiring)
```

## Env vars

`.env.example` dekho: `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`,
`CORS_ORIGIN`, `SMTP_HOST/PORT/SECURE/USER/PASS/FROM`,
`NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_SITE_URL`.
