'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ThemeToggle from './ThemeToggle';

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
    text: 'GharWala Mode mein family ko live location, ETA aur battery dikhti hai. Chhe raastay hain — internet waves, SMS, WhatsApp, Bluetooth radio packet, awaz wala beacon aur WiFi Direct.',
    icon: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1.2-3.4 3.8-5 6.5-5s5.3 1.6 6.5 5M16 5.2a3.5 3.5 0 0 1 0 6.1M17.8 15.4c1.8.7 3.1 2.2 3.7 4.6" /></>,
  },
  {
    title: 'Public live link — bina app, bina login',
    text: 'Tracking on karo, ek link banta hai. Jo dekh raha hai woh browser mein link khole — live location map par, koi app install nahi, koi login nahi.',
    icon: <><path d="M10 14a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 10a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  },
  {
    title: 'Voice navigation',
    text: 'Screen dekhna mushkil hota hai safar mein. PathMate mor se pehle awaz mein batata hai — "In two hundred meters, turn right".',
    icon: <><path d="M11 5L6.5 9H3v6h3.5L11 19z" /><path d="M14.5 9.5a4 4 0 0 1 0 5M17 7a7.5 7.5 0 0 1 0 10" /></>,
  },
  {
    title: 'Logon ki report, sheher ka haal',
    text: 'Yahan andhera hai, yahan chaon hai, yahan khatra hai — log khud pin lagate hain aur route scoring mein foran shamil ho jata hai.',
    icon: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.6" /></>,
  },
];


// TAMAM features — ek hi jagah, har card par label: App / Website / Dono,
// aur app mein kahan milega. Judges homepage kholte hi sab dekh lein.
const ALL_FEATURES = [
  ['Mehfooz Rasta — Night / Day', 'Raat ko roshni aur bheer wala, din mein chaon wala rasta. Score: faasla 40, roshni/chaon 35, bheer 25.', 'Dono', 'App: Home tab', <path d="M6 19c6 0 6-12 12-12" />],
  ['Paidal · Bike · Gaari', 'Har sawari ka apna ETA aur scoring. Shortest, Recommended, Safest — teen route, manzil lock ke saath.', 'Dono', 'App: Home tab', <><circle cx="5.5" cy="16.5" r="3.2" /><circle cx="18.5" cy="16.5" r="3.2" /><path d="M5.5 16.5L10 9h4l4.5 7.5" /></>],
  ['Voice Navigation (English)', 'Mor se pehle awaz mein hidayat: "In two hundred meters, turn right."', 'Dono', 'App: Profile > Voice test', <><path d="M11 5L6.5 9H3v6h3.5L11 19z" /><path d="M14.5 9.5a4 4 0 0 1 0 5M17 7a7.5 7.5 0 0 1 0 10" /></>],
  ['Voice Search', 'Bol kar manzil dhoondein, likhna nahi padta.', 'Dono', 'App: Home > search mic', <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>],
  ['Report Pins', 'Andhera, chaon, khatra — log pin lagate hain, route scoring mein foran shamil.', 'Dono', 'App: Explore tab', <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.6" /></>],
  ['Andhera Naapo', 'Light sensor se asal lux naap kar andhera report — andaza nahi, sensor data.', 'App', 'App: Explore > Andhera Naapo', <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2" /></>],
  ['Gali ka Mood — Sannata Score', 'Mic sirf awaz ka level naapta hai (recording nahi) + roshni + pins = gali kitni sunsaan hai, live.', 'App', 'App: Explore > Gali ka Mood', <path d="M3 12h3l2.5-6 4 12 3-8 1.5 2H21" />],
  ['Mehfooz Dukan — Safe Haven', 'Masjid, chai dhaba, petrol pump, hospital — ek tap se wahan tak mehfooz rasta.', 'App', 'App: Home > Safe Haven', <><path d="M4 11l8-7 8 7" /><path d="M6 9.5V20h12V9.5" /></>],
  ['Bina Map ke Teer', 'Net/map na ho to compass ka bara teer manzil ki simt dikhata hai.', 'App', 'App: Home > Bina Map ke Teer', <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>],
  ['GharWala Mode — Family Tracking', 'Live location, ETA aur battery ghar walon ko — be-fikar safar.', 'Dono', 'App: Trips tab', <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1.2-3.4 3.8-5 6.5-5s5.3 1.6 6.5 5" /></>],
  ['Public Live Link', 'Bina app, bina login — browser mein link kholo, live location map par.', 'Website', 'Website: /live/CODE', <><path d="M10 14a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 10a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>],
  ['Family Circle Live Board', 'Ek link par sab ghar walay ek hi map par — location, battery, ETA, SOS.', 'Website', 'Website: /circle/CODE', <><circle cx="8" cy="9" r="3" /><circle cx="16.5" cy="9" r="3" /><path d="M2.5 20c1-3.2 3-4.8 5.5-4.8s4.5 1.6 5.5 4.8" /></>],
  ['Live Waves — Internet Channel', 'Net ho to har 30 second mein live location family code se.', 'Dono', 'App: Trips > Live Waves', <path d="M2 12c2.5-3 5-3 7.5 0S14.5 15 17 12s3.5-2.4 5-1M2 17c2.5-3 5-3 7.5 0S14.5 20 17 17" />],
  ['SMS Backup + WhatsApp', 'Net band ho to har 5 minute mein SMS se location; na jaye to WhatsApp fallback.', 'App', 'App: Trips > SMS card', <><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12.5h5" /></>],
  ['Bluetooth Radio Packet (10–30 m)', 'Net/SMS band ho to sirf Bluetooth ON — location packet hawa mein, seedha 10–30 m tak, mesh relay 3 hops tak.', 'App', 'App: Trips > Radio Packet', <path d="M7 8l10 8-5 4V4l5 4L7 16" />],
  ['Relay Packet — Doosra Phone Pohchaye', 'Net/balance khatam ho to qareebi PathMate phone aap ka band (encrypted) location packet apne net se family tak pohcha deta hai — live link par location aur family ko email. Relay phone location parh nahi sakta, aur ye sirf aap ke consent toggle ON honay par chalta hai.', 'Dono', 'App: Trips > Relay', <><circle cx="5" cy="12" r="2.4" /><circle cx="12" cy="6" r="2.4" /><circle cx="19" cy="12" r="2.4" /><path d="M7 10.5 10 7.5M14 7.5l3 3" /></>],
  ['Sound Beacon — Awaz se Location (1–3 m)', '18–19 kHz awaz mein location speaker se doosre phone ke mic tak, sirf 1–3 m. Bina net, bina SIM. Sunne walay ke paas app na ho to woh browser mein /relay khol kar awaz sun sakta hai — location family tak pohch jayegi.', 'Dono', 'App: Trips > Sound Beacon · Website: /relay', <><path d="M11 5L6.5 9H3v6h3.5L11 19z" /><path d="M15 9a4.5 4.5 0 0 1 0 6M18 6a9 9 0 0 1 0 12" /></>],
  ['WiFi Direct Peer', 'Bina router, do phone seedha WiFi se jud kar location share karte hain.', 'App', 'App: Trips > WiFi Direct', <><path d="M2.5 9a15 15 0 0 1 19 0M5.5 12.5a10 10 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0" /><circle cx="12" cy="19.4" r="1.3" fill="#FFC400" /></>],
  ['QR Location', 'Screen par QR dikhao, doosra phone scan kare — offline location pin lag jayega. QR mein /relay wala link ho to scan karne wala bina app, ek tap se location family tak bhej sakta hai.', 'Dono', 'App: Trips > QR Location · Website: /relay', <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><path d="M13.5 13.5h3v3h-3zM20.5 17.5v3h-3" /></>],
  ['Rakshak Mode — Guardian Timer', 'Waqt par jawab na mile to khud SOS sab channels se. App band ho tab bhi alarm bajta hai.', 'App', 'App: Trips > Rakshak Mode', <><path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6z" /><path d="M12 8v4l2.5 2.5" /></>],
  ['Girna Detection + SOS', 'Phone gire to 10 second countdown, phir auto SOS. SOS button se radio + waves + SMS ek saath.', 'App', 'App: Trips > Girna Detection', <><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.8v.4" /></>],
];

const CHANNELS = [
  ['Internet waves', 'Net ho to location har 30 second mein real-time family ke phone par.'],
  ['SMS backup', 'Net band ho jaye to har 5 minute mein SMS se location jati hai.'],
  ['WhatsApp', 'SMS bhi na jaye to ek tap par WhatsApp par location bhej dein.'],
  ['Bluetooth radio packet (BLE, 10–30 m)', 'Sab band ho to sirf Bluetooth on rakho — location packet ban kar 10–30 m ke andar aas paas walon tak, SOS bhi isi se.'],
  ['Awaz wala beacon (Sound, 1–3 m)', '18–19 kHz ultrasonic tone mein location speaker se doosre phone ke mic tak — bina net, bina SIM, sirf 1–3 m tak.'],
  ['WiFi Direct peer', 'Net na ho to qareeb wala PathMate phone WiFi Direct se seedha peer ban kar packet aage pohchata hai.'],
  ['Relay packet — doosra phone, us ka net', 'Aap ke paas net na ho to qareebi PathMate phone band packet le kar apne internet se family tak pohcha deta hai; family ko email aur live link par location milti hai. Relay phone packet khol nahi sakta.'],
];

// Anookhi cheezein — jo aam map apps mein nahi milti. Har card ke saath
// choti tag line: feature kis cheez par chalta hai, saaf saaf.
const UNIQUE = [
  {
    title: 'Awaz se location — speaker se mic tak',
    text: 'Ek phone 18–19 kHz ultrasonic tone mein apni location bhejta hai — insaan ko sunai nahi deta, doosre phone ka mic pakad leta hai. Na internet, na SIM, na balance. Sirf hawa.',
    tag: 'Bina net · Bina SIM · 18–19 kHz',
    icon: <><path d="M11 5L6.5 9H3v6h3.5L11 19z" /><path d="M14.5 9.5a4 4 0 0 1 0 5M17.5 6.5a8 8 0 0 1 0 11M20.5 3.5a12 12 0 0 1 0 17" /></>,
  },
  {
    title: 'Rakshak Mode — guardian timer',
    text: 'Safar se pehle timer lagao: "30 minute mein check-in karunga." Waqt par check-in na ho to PathMate khud SOS bhej deta hai — dead-man switch, jab aap bol bhi na saken.',
    tag: 'Dead-man switch · Auto SOS',
    icon: <><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6z" /><path d="M12 8v4l2.5 2.5" /></>,
  },
  {
    title: 'Girna ya cheenna — khud pehchanta hai',
    text: 'Accelerometer se zor ka girna, mic se cheenna detect hota hai. Phir 10 second ka countdown — ghalti ho to cancel kar dein, jawab na mile to auto SOS family tak.',
    tag: 'Accelerometer · 10s countdown · Auto SOS',
    icon: <><path d="M4 4l5 5M20 4l-5 5" /><circle cx="12" cy="14" r="4" /><path d="M12 21v-3M5 20l2.5-2M19 20l-2.5-2" /></>,
  },
  {
    title: 'Andhera andaza nahi, naapa hua hai',
    text: 'Phone ka ambient light sensor asal roshni naapta hai. Jahan waqai andhera hai woh darkness map par nishan banta hai, aur route us gali se bachta hai — map par "safe" likha hona kafi nahi.',
    tag: 'Light sensor · Asal reading',
    icon: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="#FFC400" stroke="none" /></>,
  },
  {
    title: 'Gali ka Mood — Sannata Score live',
    text: 'Mic sirf awaz ka level (decibel) naapta hai — recording kabhi nahi hoti. Light sensor aur logon ke pins ke saath mil kar Sannata Score banta hai: gali kitni sunsaan hai, live.',
    tag: 'Mic level only · No recording',
    icon: <><path d="M3 12h3l2.5-6 4 12 3-8 1.5 2H21" /></>,
  },
  {
    title: 'Safe-haven route — madad qareeb rakho',
    text: 'Raat bhar khuli jaghein — masjid, chai dhaba, petrol pump, hospital — route jaan boojh kar inke paas se guzarta hai, taake mushkil ghari mein panah hamesha qareeb ho.',
    tag: 'Masjid · Dhaba · Petrol pump · Hospital',
    icon: <><path d="M4 11l8-7 8 7" /><path d="M6 9.5V20h12V9.5" /><path d="M12 17.5s-2.6-1.7-2.6-3.4a1.6 1.6 0 0 1 2.6-1.2 1.6 1.6 0 0 1 2.6 1.2c0 1.7-2.6 3.4-2.6 3.4z" /></>,
  },
  {
    title: 'Mehfooz Dukan check-in',
    text: 'Khatra mehsoos ho to qareebi safe haven par ruk kar check-in karein — family ko foran pata chal jata hai ke aap kis mehfooz jagah par hain, aur kab wahan pohnche.',
    tag: 'Safe haven · Ek tap check-in',
    icon: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><path d="M9 10.2l2 2 4-4.2" /></>,
  },
  {
    title: 'Bina map ke teer — offline compass',
    text: 'Map load na ho, net band ho, phir bhi manzil ki simt milti hai: ek bara teer, seedha direction aur bacha hua faasla. Compass se chalte raho, manzil qareeb aati rahegi.',
    tag: 'Offline · Compass navigation',
    icon: <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>,
  },
  {
    title: 'Family Circle Live Board',
    text: 'Ek link, poori family ek map par. Har member ki live location, battery, ETA aur SOS status — bina app, bina login, sirf browser mein board kholo.',
    tag: 'Ek link · Sab members · Ek map',
    icon: <><circle cx="8" cy="9" r="3" /><circle cx="16.5" cy="9" r="3" /><path d="M2.5 20c1-3.2 3-4.8 5.5-4.8s4.5 1.6 5.5 4.8M13.8 15.4c2.4-.2 4.4 1.4 5.4 4.6" /></>,
  },
];

const STEPS = [
  ['Manzil chunein', 'Search karein, voice se bolein, ya map par tap karein. Paidal, Bike ya Gaari — mode apna chunein.'],
  ['Rasta chunein', 'Shortest, Recommended aur Safest — har route ka score saaf dikhta hai. Route select karte hi manzil lock ho jati hai.'],
  ['Family ko saath rakhein', 'Navigation awaz mein guide karegi, aur ghar walay live location dekhte rahenge — manzil par pohnchne ki khabar bhi khud jayegi.'],
];

// Hero ke upar hi teen saaf lines: masla, hal, asar. Judge ko pehli
// screen par hi samajh aa jaye ke PathMate kyun hai.
const PSI = [
  ['Masla', 'Maps sab se chota rasta deta hai — aksar andheri, sunsaan gali se. Aur net/balance khatam ho to family se rabta hi toot jata hai.'],
  ['Hal', 'PathMate raat ko roshni+bheer, din mein chaon wala rasta deta hai, aur location saat raaston se bhejta hai — net, SMS, WhatsApp, Bluetooth, awaz, WiFi Direct, aur relay phone.'],
  ['Asar', 'Paidal chalne wali larki, raat ki shift wala mazdoor, buzurg walid — safar mehfooz, aur ghar walay be-fikar, bina app install kiye.'],
];

// Judges ke sawal — privacy, range, business, scale. Har jawab imaandari
// ke saath: jo had hai woh saaf likhi hai, chhupai nahi.
const PRIVACY_QA = [
  ['Location kab share hoti hai?', 'Sirf jab aap khud tracking / GharWala Mode / live link ON karein. App kholne ya rasta dekhne se location kahin nahi jati. Band karte hi share session band, aur har link ki expiry hai (default 24 ghante, zyada se zyada 7 din) — us ke baad link khud mar jata hai.'],
  ['Location kis ko dikhti hai?', 'Sirf us ko jis ke paas aap ka 6-harf wala code / link hai. Viewer ko login nahi karna padta — ye jaan boojh kar hai, taake ammi bina app aur bina password ke location dekh saken. Is ka doosra rukh bhi saaf hai: code hi chaabi hai. Code leak ho gaya to location bhi leak — is liye code sirf family ko dein, aur shak ho to tracking band karke naya code banayein.'],
  ['Data kahan aur kis haal mein rehta hai?', 'Online channel par location hamare MongoDB database mein rehti hai taake live link chal sake. Imaandari se: ye end-to-end encrypted nahi hai — location database mein plaintext (lat/lng number) ki surat mein hai, jaise aam location apps mein hota hai. Password kabhi plaintext nahi rehta (bcrypt hash), OTP bhi hash ho kar rehta hai aur chand ghalat koshishon par khatam ho jata hai.'],
  ['Relay phone meri location parh sakta hai?', 'Nahi. Relay packet family code se band (encrypted) hota hai aur relay phone ke paas code nahi hota — woh sirf band packet aage bhejta hai, location parh nahi sakta. Packet hamara server family code se khol kar live link par lagata hai aur family ko email karta hai, is liye server ke liye ye end-to-end encrypted nahi hai. Relay sirf tab chalta hai jab aap app mein consent toggle ON karein; toggle band ho to na aap ka packet relay hoga, na aap ka phone doosron ka packet aage bhejega.'],
  ['Offline packets kitne private hain?', 'SMS aap ke apne SIM se jata hai, carrier ke paas plaintext hota hai. Bluetooth radio packet, awaz wala beacon aur QR bhi encrypted nahi hain — qareeb khara koi PathMate receiver woh packet padh sakta hai. Ye feature qareeb walon tak madad pohchane ke liye hai, chhup kar baat karne ke liye nahi. Mic sirf awaz ka level (decibel) naapta hai, recording kabhi nahi hoti.'],
];

const RANGES = [
  ['Awaz wala beacon (Sound)', '1–3 m', '18–19 kHz tone, speaker se mic tak. Bilkul qareeb walon ke liye — maslan bheer mein family ko dhoondhna.'],
  ['QR Location', '0.2–0.8 m', 'Screen par QR, doosra phone scan kare. Aamne saamne, bilkul offline.'],
  ['Bluetooth radio packet (BLE)', '10–30 m', 'Ek phone se doosre tak seedha. Deewarein aur bheer range kam kar deti hain.'],
  ['BLE mesh relay', '40–80 m', 'Beech walay PathMate phone packet aage pohchate hain (3 hops tak) — jitne zyada phone, utni zyada range.'],
  ['WiFi Direct peer', '20–50 m', 'Bina router, do phone seedha WiFi se. BLE se zyada data, zyada range.'],
  ['SMS', 'Jahan signal, wahan tak', 'Net/balance na ho tab bhi aam SMS se location — sheher ho ya doosra sheher.'],
  ['Internet waves', 'Duniya bhar', 'Net ho to har 30 second mein live location family code se, kahin se bhi.'],
];

const BUSINESS = [
  ['Safety hamesha free', 'Mehfooz rasta, SOS, family tracking aur live link — ye core kabhi paywall ke peeche nahi jayega. Jaan ki hifazat bechna hamara model nahi.'],
  ['Future premium — family plans', 'Aage chal kar bare khandaanon ke liye premium: zyada circles, lambi location history, buzurgon ke liye khaas alerts. Jo aaj free hai woh free rahega, premium us ke upar izafa hoga.'],
  ['Future — idaray (institutions)', 'Schools (bachon ki bus/paidal safety), companies (raat ki shift staff), delivery fleets — in ke liye dashboard aur reports wala paid plan.'],
  ['Abhi kharcha zero', 'Aaj PathMate chalane ka kharcha zero hai: serverless hosting aur MongoDB ke free tiers, koi paid map ya SMS gateway nahi — SMS user ke apne SIM se jata hai, offline channels hawa se chalte hain.'],
];

const SCALE = [
  ['Crowdsourced roshni ka naqsha', 'Har report pin aur har "Andhera Naapo" lux reading naqshe ko behtar banati hai. Jitne zyada log, utna asal roshni/andhera ka data — koi survey team nahi chahiye, sheher khud apna haal batata hai.'],
  ['Mesh density se coverage', 'Bluetooth mesh ki taqat logon ki tadaad hai: gali mein zyada PathMate phone matlab packet zyada door tak relay. Coverage kharidni nahi padti, istemal se banti hai.'],
  ['Serverless backend + MongoDB', 'Backend serverless API routes par hai aur data MongoDB mein — server sambhalna nahi padta, load barhe to khud scale hota hai, aur expire hue links ki safai khud ho jati hai.'],
  ['Had bhi saaf hai', 'Aaj live board har chand second mein refresh (polling) hota hai — hazaaron users par ye mehenga padega. Us stage par websocket/Redis wala live channel lagega; architecture mein us ki jagah pehle se rakhi hai.'],
];

function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12M7 10.5 12 15.5 17 10.5" />
      <path d="M4 19.5h16" />
    </svg>
  );
}

// APK download — asal file check karke size dikhata hai; file na ho to
// button band + saaf wajah, fake download kabhi nahi.
function ApkButton({ className = '', label = 'Android APK', variant = 'pm-btn-outline' }) {
  const [state, setState] = useState('checking'); // checking | ready | missing
  const [sizeMb, setSizeMb] = useState('');
  const [clicked, setClicked] = useState(false);

  function check() {
    setState('checking');
    fetch('/PathMate.apk', { method: 'HEAD' })
      .then((r) => {
        if (!r.ok) { setState('missing'); return; }
        const len = Number(r.headers.get('content-length') || 0);
        if (len > 0) setSizeMb((len / 1048576).toFixed(1) + ' MB');
        setState('ready');
      })
      .catch(() => setState('missing'));
  }
  useEffect(check, []);

  if (state === 'missing') {
    return (
      <button type="button" className={'pm-btn ' + variant + ' ' + className} onClick={check} title="APK file abhi server par nahi mili — dobara check karein">
        <DownloadIcon /> APK abhi available nahi — dobara check karein
      </button>
    );
  }
  return (
    <a
      href="/PathMate.apk"
      download="PathMate.apk"
      className={'pm-btn ' + variant + ' ' + className}
      aria-disabled={state === 'checking'}
      onClick={() => { setClicked(true); setTimeout(() => setClicked(false), 4000); }}
    >
      <DownloadIcon />
      {clicked ? 'Download shuru ho gaya…' : label + (sizeMb ? ' · ' + sizeMb : state === 'checking' ? ' …' : '')}
    </a>
  );
}

// Asal code opener — family se mila 6-harf code daalo, seedha live/circle
// board khulta hai. Koi demo code nahi.
function CodeOpener({ kind }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const isCircle = kind === 'circle';
  function open(e) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(c)) { setErr('6 harf/number wala code likhein — maslan ABC234'); return; }
    setErr('');
    router.push((isCircle ? '/circle/' : '/live/') + c);
  }
  return (
    <form className="pm-code-form" onSubmit={open}>
      <span className="pm-code-prefix">pathmate-pwa.vercel.app/{isCircle ? 'circle' : 'live'}/</span>
      <input
        value={code}
        onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)); setErr(''); }}
        placeholder="CODE"
        aria-label={(isCircle ? 'Family Circle' : 'Live location') + ' code'}
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        maxLength={6}
      />
      <button type="submit" className="pm-btn pm-btn-yellow">Kholein</button>
      {err ? <span className="pm-code-err" role="alert">{err}</span> : null}
    </form>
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
          <a href="#video">Video</a>
          <a href="#unique">Anookha kya hai</a>
          <a href="#features">Features</a>
          <a href="#how">Kaise kaam karta hai</a>
          <a href="#live">Live link</a>
          <a href="#judges">Judges ke sawal</a>
        </nav>
        <div className="pm-nav-cta">
          <ThemeToggle />
          <Link href="/login" className="pm-btn pm-btn-ghost">Login</Link>
          <ApkButton variant="pm-btn-yellow" label="APK download" />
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
            <dl className="pm-psi">
              {PSI.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="pm-hero-cta">
              <ApkButton variant="pm-btn-yellow" className="pm-btn-lg" label="Android APK download karein" />
              <Link href="/app" className="pm-btn pm-btn-outline pm-btn-lg">Live demo kholein</Link>
            </div>
            <p className="pm-hero-note">
              Poori taqat Android app mein hai — Bluetooth, awaz, SMS sab wahan chalte hain.
              Browser wala live demo bina install kiye foran khulta hai.{' '}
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
                In two hundred meters, turn right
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


      <section className="pm-section pm-video-sec" id="video">
        <SectionHead
          no="▶"
          label="Video guide"
          title="2 minute mein PathMate"
          lead="Tamam 21 features ek hi video mein — mehfooz rasta, family tracking, aur jab sab band ho jaye to location hawa mein. Play dabayein aur poora PathMate samajh jayein."
        />
        <div className="pm-video-wrap">
          <video
            className="pm-video"
            src="/pathmate-guide.mp4"
            poster="/pathmate-guide-poster.jpg"
            controls
            preload="metadata"
            playsInline
          />
        </div>
        <p className="pm-video-note">2:00 minute · Light theme guide · Har feature screen par naam ke saath</p>
      </section>

      <section className="pm-section pm-unique" id="unique">
        <SectionHead
          no="01"
          label="Anookha kya hai"
          title="Sab ke paas map hai. Hamare paas hawa hai."
          lead="Aam apps net mangte hain, phir rasta dete hain. PathMate hawa se baat karta hai — awaz se location, sensor se naapa andhera, aur sheher ki woh jaghein jo raat bhar jaagti hain. Ye nau cheezein aap ko kisi aam map mein nahi milengi."
        />
        <div className="pm-grid">
          {UNIQUE.map((f, i) => (
            <article className="pm-card pm-unique-card" key={f.title}>
              <div className="pm-card-top">
                <span className="pm-card-no">{String(i + 1).padStart(2, '0')}</span>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FFC400" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{f.icon}</svg>
              </div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
              <span className="pm-unique-tag">{f.tag}</span>
            </article>
          ))}
        </div>
        <p className="pm-unique-note">
          Sach ye hai: awaz wala packet kuch meters tak hi jata hai — ye qareeb walon ke liye hai,
          poore sheher ke liye nahi. Door ke liye SMS, internet waves, Bluetooth radio packet aur
          WiFi Direct pehle se hain. Mic sirf awaz ka level naapta hai, recording kabhi nahi hoti.
          Har feature ki had hum chupate nahi.
        </p>
        <p className="pm-unique-note">
          <strong>Imaandaar note — GPS aur bina net tracking:</strong> GPS sirf location{' '}
          <strong>receive</strong> karta hai, khud kuch nahi bhejta. Is liye net band ho tab bhi
          aap ko apni location milti rahegi aur download kiya hua Karachi offline map (website ke
          Profile mein "Offline map download karein (Karachi)", zoom 12–15, 1,618 tiles) chalega —
          magar family tak location tabhi jayegi jab koi raasta khula ho. Bina net ke family
          tracking <strong>Android app mein SMS se</strong> hoti hai; website khud SMS nahi bhej
          sakti. Qareebi raaston ki asal range bhi saaf hai: Sound Beacon <strong>1–3 m</strong>,
          Bluetooth radio packet (BLE) <strong>10–30 m</strong>.
        </p>
      </section>

      <section className="pm-section" id="features">
        <SectionHead
          no="02"
          label="Tamam features"
          title="Har feature, ek hi jagah — koi chhupa nahi"
          lead="Neeche PathMate ke tamam 21 features cards mein hain. Har card par label hai ke feature App par hai, Website par hai, ya Dono par — aur app mein woh kahan milega. App ke andar bhi neeche Khasusiyat tab mein yehi cards hain, har card ka button seedha usi screen par le jata hai."
        />
        <div className="pm-grid">
          {ALL_FEATURES.map(([title, text, where, appWhere, icon], i) => (
            <article className="pm-card" key={title}>
              <div className="pm-card-top">
                <span className="pm-card-no">{String(i + 1).padStart(2, '0')}</span>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFC400" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
              <span className="pm-unique-tag">{where === 'Dono' ? 'App + Website dono par' : where === 'App' ? 'Sirf Android App par' : 'Sirf Website par'} · {appWhere}</span>
            </article>
          ))}
        </div>
      </section>

      <section className="pm-section pm-how" id="how">
        <div className="pm-wrap">
          <SectionHead
            no="03"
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
          <p className="pm-kicker"><span>04</span>Public live link + Family Circle</p>
          <h2>Location dekhne walay ko app ki zaroorat nahi</h2>
          <p>
            Tracking on karte hi ek share link banta hai. Ghar walay woh link kisi bhi
            browser mein kholein — <strong>bina login, bina app</strong> — live location,
            battery, ETA aur SOS status map par dikhta hai.
          </p>
          <CodeOpener kind="live" />
          <p>
            Aur poori family ke liye <strong>Family Circle Live Board</strong> — ek hi link
            par sab members ki live location ek map par, har ek ki battery, ETA aur SOS status ke saath.
          </p>
          <CodeOpener kind="circle" />
          <div className="pm-public-link-box" style={{ marginBottom: 28 }}>
            <div className="t">Web Relay — bina app, kisi ki madad karein</div>
            <p style={{ color: 'var(--pm-muted)', lineHeight: 1.7, margin: '0 0 14px', fontSize: 15.5 }}>
              Qareeb kharay shakhs ke phone se Sound Beacon (18–19 kHz awaz) baj raha ho,
              ya un ke paas QR ho — aap ko app install nahi karna. Browser mein relay page
              kholein, awaz sunein ya QR wala link kholein, aur ek tap se un ki location
              un ki family tak pohcha dein.
            </p>
            <Link href="/relay" className="pm-btn pm-btn-yellow">Relay page kholein — /relay</Link>
          </div>
          <Link href="/signup" className="pm-btn pm-btn-yellow">Apna live link banayein</Link>
        </div>
        <div className="pm-channels">
          <h3>Location ke saat raastay</h3>
          {CHANNELS.map(([t, d], i) => (
            <div className="pm-channel" key={t}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              <div><strong>{t}</strong><p>{d}</p></div>
            </div>
          ))}
          <p className="pm-channels-note">GPS sirf receive karta hai, bhejta nahi — bina net family tracking Android app mein SMS se hoti hai, website se nahi. Sound 1–3 m, BLE 10–30 m: qareeb walon ke raastay hain, sheher bhar ke nahi.</p>
        </div>
      </section>

      <section className="pm-section pm-judges" id="judges">
        <SectionHead
          no="05"
          label="Judges ke sawal"
          title="Sakht sawal, seedhay jawab"
          lead="Privacy kya hai, har channel kitni door jata hai, paisa kahan se aayega, aur ye bare paimane par chalega kaise — chaaron jawab yahin hain, hadood samait."
        />

        <h3 className="pm-judges-sub">Privacy — location kab, kis ko, aur kitni mehfooz?</h3>
        <div className="pm-qa">
          {PRIVACY_QA.map(([q, a]) => (
            <article key={q}>
              <h4>{q}</h4>
              <p>{a}</p>
            </article>
          ))}
        </div>

        <h3 className="pm-judges-sub">Har channel ki range kitni hai?</h3>
        <div className="pm-table-wrap">
          <table className="pm-range-table">
            <thead>
              <tr><th scope="col">Channel</th><th scope="col">Range</th><th scope="col">Kab kaam aata hai</th></tr>
            </thead>
            <tbody>
              {RANGES.map(([name, range, note]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td className="pm-range">{range}</td>
                  <td>{note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="pm-judges-note">
          Ye aam halaat ki range hai — deewarein, bheer, phone ka model aur mausam isay kam ya
          zyada kar sakte hain. Isi liye ek channel par bharosa nahi: net band ho to SMS,
          woh bhi na ho to Bluetooth/awaz/WiFi — jo raasta khula ho, location usi se jati hai.
        </p>

        <h3 className="pm-judges-sub">Business model — paisa kahan se aayega?</h3>
        <div className="pm-grid">
          {BUSINESS.map(([t, d]) => (
            <article className="pm-card" key={t}>
              <h3>{t}</h3>
              <p>{d}</p>
            </article>
          ))}
        </div>

        <h3 className="pm-judges-sub">Scale — bare paimane par chalega kaise?</h3>
        <div className="pm-grid">
          {SCALE.map(([t, d]) => (
            <article className="pm-card" key={t}>
              <h3>{t}</h3>
              <p>{d}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="pm-cta">
        <img src="/logo.png" alt="PathMate" />
        <h2>Aaj raat ka safar mehfooz banayein</h2>
        <p>Browser mein kholein ya phone par install karein — PathMate PWA hai, app store ki zaroorat nahi. Android ke liye APK bhi hazir hai.</p>
        <div className="pm-hero-cta">
          <ApkButton variant="pm-btn-yellow" className="pm-btn-lg" label="Android APK download karein" />
          <Link href="/app" className="pm-btn pm-btn-outline pm-btn-lg">Live demo kholein</Link>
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
            <Link href="/relay">Web Relay — bina app madad</Link>
          </nav>
          <nav className="pm-footer-links" aria-label="Sections">
            <span>Sections</span>
            <a href="#video">Video</a>
          <a href="#video">Video guide</a>
            <a href="#unique">Anookha kya hai</a>
            <a href="#features">Features</a>
            <a href="#how">Kaise kaam karta hai</a>
            <a href="#live">Live link</a>
            <a href="#judges">Judges ke sawal</a>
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
