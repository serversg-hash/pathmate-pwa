'use client';
import { useEffect } from 'react';
import Link from 'next/link';

const FEATURES = [
  {
    title: 'Raat ko roshni wala rasta',
    text: 'Sab se chota rasta aksar andheri, sunsaan galiyon se guzarta hai. PathMate raat ko woh rasta deta hai jahan roshni zyada, log zyada — aur faasla bhi kam.',
    icon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 1 0 10.5 10.5z" />,
  },
  {
    title: 'Din mein chaon wala rasta',
    text: 'Karachi ki dhoop mein paidal chalna mushkil hai. Din ke mode mein route chaon aur bheer ko dekh kar banta hai, taake safar thanda aur mehfooz rahe.',
    icon: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  },
  {
    title: 'Family hamesha saath',
    text: 'GharWala Mode mein family ko live location, ETA aur battery dikhti hai. Chaar raastay hain — internet waves, SMS, WhatsApp aur Bluetooth radio packet.',
    icon: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1.2-3.4 3.8-5 6.5-5s5.3 1.6 6.5 5M16 5.2a3.5 3.5 0 0 1 0 6.1M17.8 15.4c1.8.7 3.1 2.2 3.7 4.6" /></>,
  },
  {
    title: 'Public live link — bina app, bina login',
    text: 'Tracking on karo, ek link banta hai. Jo dekh raha hai woh browser mein link khole — live location map par, koi app install nahi, koi login nahi.',
    icon: <><path d="M10 14a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 10a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  },
  {
    title: 'Voice navigation',
    text: 'Screen dekhna mushkil hota hai safar mein. PathMate mor se pehle awaz mein batata hai — "Daayein mudein, do sau meter baad".',
    icon: <><path d="M11 5L6.5 9H3v6h3.5L11 19z" /><path d="M14.5 9.5a4 4 0 0 1 0 5M17 7a7.5 7.5 0 0 1 0 10" /></>,
  },
  {
    title: 'Logon ki report, sheher ka haal',
    text: 'Yahan andhera hai, yahan chaon hai, yahan khatra hai — log khud pin lagate hain aur route scoring mein foran shamil ho jata hai.',
    icon: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.6" /></>,
  },
];

const CHANNELS = [
  ['Internet waves', 'Net ho to location har 30 second mein real-time family ke phone par.'],
  ['SMS backup', 'Net band ho jaye to har 5 minute mein SMS se location jati hai.'],
  ['WhatsApp', 'SMS bhi na jaye to ek tap par WhatsApp par location bhej dein.'],
  ['Bluetooth radio packet', 'Sab band ho to sirf Bluetooth on rakho — location packet ban kar aas paas walon tak, SOS bhi isi se.'],
];

const STEPS = [
  ['Manzil chunein', 'Search karein, voice se bolein, ya map par tap karein. Paidal, Bike ya Gaari — mode apna chunein.'],
  ['Rasta chunein', 'Shortest, Recommended aur Safest — har route ka score saaf dikhta hai. Route select karte hi manzil lock ho jati hai.'],
  ['Family ko saath rakhein', 'Navigation awaz mein guide karegi, aur ghar walay live location dekhte rahenge — manzil par pohnchne ki khabar bhi khud jayegi.'],
];

function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12M7 10.5 12 15.5 17 10.5" />
      <path d="M4 19.5h16" />
    </svg>
  );
}

function SectionHead({ no, label, title, lead }) {
  return (
    <div className="pm-sec-head">
      <p className="pm-kicker"><span>{no}</span>{label}</p>
      <h2>{title}</h2>
      {lead ? <p className="pm-sec-lead">{lead}</p> : null}
    </div>
  );
}

export default function HomePage() {
  useEffect(() => {
    document.documentElement.classList.add('pm-scroll');
    document.body.classList.add('pm-scroll');
    return () => {
      document.documentElement.classList.remove('pm-scroll');
      document.body.classList.remove('pm-scroll');
    };
  }, []);

  return (
    <div className="pm-home">
      <header className="pm-nav">
        <Link href="/" className="pm-nav-logo" aria-label="PathMate home">
          <img src="/logo.png" alt="PathMate" />
        </Link>
        <nav className="pm-nav-links">
          <a href="#features">Features</a>
          <a href="#how">Kaise kaam karta hai</a>
          <a href="#live">Live link</a>
        </nav>
        <div className="pm-nav-cta">
          <Link href="/login" className="pm-btn pm-btn-ghost">Login</Link>
          <Link href="/app" className="pm-btn pm-btn-yellow">Open App</Link>
        </div>
      </header>

      <section className="pm-hero">
        <div className="pm-hero-grid">
          <div className="pm-hero-copy">
            <p className="pm-eyebrow">Karachi ke liye mehfooz rastay</p>
            <h1>Light at night.<br />Shade by day.<br /><em>Family always with you.</em></h1>
            <p className="pm-lead">
              Google Maps rasta deta hai. PathMate <strong>mehfooz rasta</strong> deta hai —
              raat ko roshni aur bheer wala, din mein chaon wala — aur ghar walon tak
              aap ki live location, chahe net band ho ya balance khatam.
            </p>
            <div className="pm-hero-cta">
              <Link href="/app" className="pm-btn pm-btn-yellow pm-btn-lg">App kholein</Link>
              <a href="/PathMate.apk" download className="pm-btn pm-btn-outline pm-btn-lg">
                <DownloadIcon /> Android APK
              </a>
            </div>
            <p className="pm-hero-note">
              Browser mein foran kholein, ya APK install karein — Android v26.0.0, sirf ~1 MB.{' '}
              <Link href="/signup">Account banayein</Link>
            </p>
          </div>

          <div className="pm-hero-visual" aria-hidden="true">
            <div className="pm-phone">
              <div className="pm-phone-top">
                <img src="/logo-pin.png" alt="" />
                <div>
                  <strong>PathMate</strong>
                  <span>Karachi · Night Safe</span>
                </div>
                <span className="pm-live-pill"><i /> LIVE</span>
              </div>
              <svg className="pm-route-svg" viewBox="0 0 320 360" role="img" aria-label="Route preview">
                <defs>
                  <linearGradient id="pmRoute" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0" stopColor="#FFC400" />
                    <stop offset="1" stopColor="#FFD84D" />
                  </linearGradient>
                </defs>
                <g stroke="#16294A" strokeWidth="10" strokeLinecap="round">
                  <path d="M-10 70 H330M-10 150 H330M-10 235 H330M-10 315 H330" />
                  <path d="M55 -10 V370M130 -10 V370M215 -10 V370M285 -10 V370" />
                </g>
                <g stroke="#1E3A66" strokeWidth="3" strokeLinecap="round">
                  <path d="M-10 110 H330M-10 275 H330M92 -10 V370M172 -10 V370M252 -10 V370" />
                </g>
                <path d="M58 318 C58 260 128 252 128 196 C128 150 214 150 214 104 C214 76 244 66 268 52"
                  fill="none" stroke="url(#pmRoute)" strokeWidth="9" strokeLinecap="round" />
                <circle cx="58" cy="318" r="13" fill="#0A1628" stroke="#FFC400" strokeWidth="5" />
                <g transform="translate(268 42)">
                  <path d="M0 22S-16 6-16-6a16 16 0 1 1 32 0C16 6 0 22 0 22z" fill="#FFC400" />
                  <circle cx="0" cy="-6" r="6" fill="#0A1628" />
                </g>
                <g fill="#FFD84D">
                  <circle cx="92" cy="238" r="5" /><circle cx="172" cy="150" r="5" /><circle cx="215" cy="196" r="5" />
                </g>
              </svg>
              <div className="pm-phone-card">
                <div>
                  <strong>Recommended route</strong>
                  <span>Roshni zyada · Bheer zyada · 18 min</span>
                </div>
                <span className="pm-score-badge">92</span>
              </div>
              <div className="pm-phone-voice">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFC400" strokeWidth="2" strokeLinecap="round"><path d="M11 5L6.5 9H3v6h3.5L11 19z" /><path d="M14.5 9.5a4 4 0 0 1 0 5" /></svg>
                Daayein mudein, do sau meter baad
              </div>
            </div>
          </div>
        </div>

        <div className="pm-score">
          <div className="pm-score-cell"><strong>40</strong><span>Faasla</span></div>
          <div className="pm-score-cell"><strong>35</strong><span>Roshni / Chaon</span></div>
          <div className="pm-score-cell"><strong>25</strong><span>Bheer</span></div>
          <p>Har route ka score in teen cheezon se banta hai — Shortest, Recommended aur Safest, teen options har dafa.</p>
        </div>
      </section>

      <section className="pm-section" id="features">
        <SectionHead
          no="01"
          label="Features"
          title="Safar mehfooz, ghar walay be-fikar"
          lead="Ek hi app mein mehfooz rasta, voice guidance aur family tracking — net ho ya na ho."
        />
        <div className="pm-grid">
          {FEATURES.map((f, i) => (
            <article className="pm-card" key={f.title}>
              <div className="pm-card-top">
                <span className="pm-card-no">{String(i + 1).padStart(2, '0')}</span>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFC400" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{f.icon}</svg>
              </div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="pm-section pm-how" id="how">
        <div className="pm-wrap">
          <SectionHead
            no="02"
            label="Kaise kaam karta hai"
            title="Teen steps mein mehfooz safar"
          />
          <div className="pm-steps">
            {STEPS.map(([t, d], i) => (
              <article key={t}>
                <span className="pm-step-no">{i + 1}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="pm-section pm-live" id="live">
        <div className="pm-live-copy">
          <p className="pm-kicker"><span>03</span>Public live link</p>
          <h2>Location dekhne walay ko app ki zaroorat nahi</h2>
          <p>
            Tracking on karte hi ek share link banta hai. Ghar walay woh link kisi bhi
            browser mein kholein — <strong>bina login, bina app</strong> — live location,
            battery, ETA aur SOS status map par dikhta hai.
          </p>
          <div className="pm-link-demo">
            <span>pathmate.app/live/</span><strong>K7X2P9</strong>
          </div>
          <Link href="/signup" className="pm-btn pm-btn-yellow">Apna live link banayein</Link>
        </div>
        <div className="pm-channels">
          <h3>Location ke chaar raastay</h3>
          {CHANNELS.map(([t, d], i) => (
            <div className="pm-channel" key={t}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              <div><strong>{t}</strong><p>{d}</p></div>
            </div>
          ))}
          <p className="pm-channels-note">Jab sab band ho jaye — net, balance, signal — PathMate phir bhi bolta hai.</p>
        </div>
      </section>

      <section className="pm-cta">
        <img src="/logo.png" alt="PathMate" />
        <h2>Aaj raat ka safar mehfooz banayein</h2>
        <p>Browser mein kholein ya phone par install karein — PathMate PWA hai, app store ki zaroorat nahi. Android ke liye APK bhi hazir hai.</p>
        <div className="pm-hero-cta">
          <Link href="/app" className="pm-btn pm-btn-yellow pm-btn-lg">Open App</Link>
          <a href="/PathMate.apk" download className="pm-btn pm-btn-outline pm-btn-lg">
            <DownloadIcon /> Android APK download
          </a>
          <Link href="/login" className="pm-btn pm-btn-ghost pm-btn-lg">Login karein</Link>
        </div>
      </section>

      <footer className="pm-footer">
        <div className="pm-footer-main">
          <div className="pm-footer-brand">
            <img src="/logo.png" alt="PathMate" />
            <p>Light at night. Shade by day.<br />Family always with you.</p>
          </div>
          <nav className="pm-footer-links" aria-label="Footer">
            <span>PathMate</span>
            <Link href="/app">App kholein</Link>
            <a href="/PathMate.apk" download>Android APK</a>
            <Link href="/login">Login</Link>
            <Link href="/signup">Signup</Link>
          </nav>
          <nav className="pm-footer-links" aria-label="Sections">
            <span>Sections</span>
            <a href="#features">Features</a>
            <a href="#how">Kaise kaam karta hai</a>
            <a href="#live">Live link</a>
          </nav>
        </div>
        <div className="pm-footer-base">
          <small>PathMate · Karachi ke liye banaya gaya</small>
          <small>Mehfooz rasta, har safar</small>
        </div>
      </footer>
    </div>
  );
}
