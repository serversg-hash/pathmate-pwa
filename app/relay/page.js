'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { SoundDecoder } from '@/lib/soundCodec';
import { parseRelayData, validRelayData } from '@/lib/relayLink';

// PathMate Web Relay — bina app install kiye, sirf browser se madad.
// Do raastay:
//  1) Awaz: qareeb wala PathMate phone Sound Beacon (18–19 kHz) bajata hai,
//     ye page mic se sun kar decode karta hai aur location family ko bhejta hai.
//  2) QR: sender ke QR link /relay?d=... se data parha jata hai, phir EK TAP
//     "Family ko bhejein" se server jata hai. Browser khud bakhud kuch nahi
//     bhej sakta — tap lazmi hai, ye baat page par saaf likhi hai.
// d ki shaklein (parse lib/relayLink.js mein hai, Android asal format):
//  - "2."+base64url(20-byte band packet): location encrypted hai, is page
//    par NAHI dikhti — ek tap par packet band haalat mein POST /api/relay
//    ko jata hai, family tak pohchta hai. 2 ghantay mein expire ho jata hai.
//  - "1.<code>.<latE5>.<lngE5>.<battery>.<sos>.<tsSec>": khuli location,
//    maujooda POST /api/relay-web flow.
//  - Purani shaklein: base64url JSON, PATHMATE|lat|lng|battery|code,
//    PM-XXXXX-XXXXX-CC manual code (is mein family code nahi hota —
//    page alag se code mangta hai)

export default function RelayPage() {
  const [qr, setQr] = useState(null); // QR se parha data
  const [qrError, setQrError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [paste, setPaste] = useState('');
  const [phase, setPhase] = useState('idle'); // idle|listening|sending|sent|error
  const [message, setMessage] = useState('');
  const [level, setLevel] = useState(0);
  const [result, setResult] = useState(null);
  const [sentKind, setSentKind] = useState('');
  const audioRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const d = params.get('d');
    if (d) {
      const parsed = parseRelayData(d);
      if (validRelayData(parsed)) setQr(parsed);
      else setQrError((parsed && parsed.error) || 'QR/link ka data ghalat hai');
    } else if (params.get('lat') && params.get('lng')) {
      const parsed = {
        kind: 'location',
        lat: parseFloat(params.get('lat')),
        lng: parseFloat(params.get('lng')),
        battery: params.get('battery') ? parseInt(params.get('battery'), 10) : null,
        sos: params.get('sos') === '1' || params.get('sos') === 'true',
        code: String(params.get('code') || '').toUpperCase(),
        ts: null,
      };
      if (validRelayData(parsed)) setQr(parsed);
      else setQrError('Link mein location ghalat hai');
    }
    return () => stopListening();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopListening = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    const a = audioRef.current;
    if (a) {
      try { a.processor && a.processor.disconnect(); } catch (e) {}
      try { a.source && a.source.disconnect(); } catch (e) {}
      try { a.stream && a.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      try { a.ctx && a.ctx.close(); } catch (e) {}
      audioRef.current = null;
    }
    setLevel(0);
  }, []);

  async function sendToServer(payload, kind, endpoint) {
    setPhase('sending');
    setMessage('Family ko bhej rahe hain…');
    setResult(null);
    try {
      const r = await fetch(endpoint || '/api/relay-web', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Server jawab nahi de raha');
      setResult(d);
      setSentKind(kind);
      setPhase('sent');
      setMessage(
        kind === 'qr-sealed'
          ? d.deduped
            ? 'Ye band packet pehle hi family tak pohch chuka tha — dobara bhejne ki zaroorat nahi. Shukriya!'
            : d.decrypted === false
              ? 'Band packet family tak pohcha diya gaya hai — location is page par nahi khuli. Shukriya — aap ne kisi ki madad ki hai.'
              : 'Band packet family tak pohch gaya hai. Shukriya — aap ne kisi ki madad ki hai.'
          : d.deduped
            ? 'Ye location abhi abhi family tak pohch chuki thi — dobara bhejne ki zaroorat nahi. Shukriya!'
            : 'Location family tak pohch gayi. Shukriya — aap ne kisi ki madad ki hai.'
      );
    } catch (e) {
      setPhase('error');
      setMessage(
        'Bhejna nahi ho saka: ' + (e.message || 'internet check karein') +
        ' — internet check karke dobara try karein.'
      );
    }
  }

  async function startListening() {
    setResult(null);
    setMessage('');
    if (!window.isSecureContext) {
      setPhase('error');
      setMessage('Mic sirf mehfooz (HTTPS) page par chalta hai. Ye page https:// walay link se kholein.');
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !AC) {
      setPhase('error');
      setMessage('Is browser mein mic se sunna support nahi hai. Chrome/Edge/Safari ke naye version mein kholein, ya QR wala raasta istemaal karein.');
      return;
    }
    let stream;
    try {
      // Noise cancellation / echo band — warna browser 18–19 kHz tone ko
      // shor samajh kar daba deta hai.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (e) {
      setPhase('error');
      setMessage(
        e && e.name === 'NotAllowedError'
          ? 'Mic ki ijazat nahi mili. Browser ki address bar mein mic allow karein, phir dobara button dabayein.'
          : e && e.name === 'NotFoundError'
            ? 'Is device par mic nahi mila. Doosray phone/browser se try karein, ya QR wala raasta istemaal karein.'
            : 'Mic shuru nahi ho saka — koi doosri app mic istemaal kar rahi ho sakti hai. Woh band karke dobara try karein.'
      );
      return;
    }
    try {
      const ctx = new AC();
      await ctx.resume();
      if (ctx.sampleRate <= 39000) {
        stream.getTracks().forEach((t) => t.stop());
        try { ctx.close(); } catch (e) {}
        setPhase('error');
        setMessage('Is device ka mic 18–19 kHz wali awaz nahi pakad sakta (sample rate kam hai). Doosray phone se try karein, ya QR wala raasta istemaal karein.');
        return;
      }
      const decoder = new SoundDecoder(ctx.sampleRate);
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const mute = ctx.createGain();
      mute.gain.value = 0;
      let lastLevelAt = 0;
      processor.onaudioprocess = (ev) => {
        const samples = ev.inputBuffer.getChannelData(0);
        const packet = decoder.feed(samples);
        const now = Date.now();
        if (now - lastLevelAt > 150) {
          lastLevelAt = now;
          setLevel(Math.min(1, decoder.lastLevel));
        }
        if (packet) {
          stopListening();
          // Packet mein asal family code nahi, sirf us ka hash hota hai —
          // server hash se family dhoond leta hai.
          sendToServer(
            {
              code: packet.codeHash,
              lat: packet.lat,
              lng: packet.lng,
              battery: packet.battery,
              sos: packet.sos,
              source: 'web-sound',
            },
            'web-sound'
          );
        }
      };
      source.connect(processor);
      processor.connect(mute);
      mute.connect(ctx.destination);
      audioRef.current = { ctx, stream, source, processor };
      setPhase('listening');
      setMessage('Sun rahe hain… doosray phone ko qareeb (1–3 meter) rakhein, volume full karein, aur Sound Beacon chalaye rakhein. Ek packet takreeban 4 second ka hota hai.');
      timerRef.current = setTimeout(() => {
        stopListening();
        setPhase((p) => (p === 'listening' ? 'error' : p));
        setMessage('Ek minute mein koi packet nahi mila. Phone aur qareeb layein (1–3 meter), volume full karein, khamosh jagah par dobara try karein — ya QR wala raasta istemaal karein.');
      }, 60000);
    } catch (e) {
      try { stream.getTracks().forEach((t) => t.stop()); } catch (err) {}
      setPhase('error');
      setMessage('Awaz sunna shuru nahi ho saka. Page refresh karke dobara try karein, ya QR wala raasta istemaal karein.');
    }
  }

  function sendQr() {
    if (!qr) return;
    if (qr.kind === 'sealed') {
      // Band packet jaisa hai waisa hi /api/relay ko — location is page
      // par kabhi khuli hi nahi. ts = packet milne/bhejne ka waqt (ms).
      sendToServer(
        {
          packetId: qr.packetId,
          codeHash: qr.codeHash,
          payload: qr.payload,
          hop: qr.hop,
          ts: Date.now(),
        },
        'qr-sealed',
        '/api/relay'
      );
      return;
    }
    const code = (qr.code || manualCode).trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      setPhase('error');
      setMessage('Family code 6 harf/number ka hona chahiye — sender se un ka family code pooch kar likhein.');
      return;
    }
    sendToServer(
      {
        code,
        lat: qr.lat,
        lng: qr.lng,
        battery: qr.battery,
        sos: qr.sos,
        source: 'qr',
        ts: qr.ts || undefined,
      },
      'qr'
    );
  }

  function applyPaste() {
    const parsed = parseRelayData(paste);
    if (validRelayData(parsed)) {
      setQr(parsed);
      setQrError('');
      setPhase('idle');
      setMessage('');
    } else {
      setQrError((parsed && parsed.error) || 'Ye data samajh nahi aaya');
    }
  }

  const listening = phase === 'listening';
  const sending = phase === 'sending';
  const sentQr = phase === 'sent' && (sentKind === 'qr' || sentKind === 'qr-sealed');

  return (
    <main className="pm-relay-page">
      <header className="pm-live-head">
        <a href="/" aria-label="PathMate home"><img src="/logo.png" alt="PathMate" /></a>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>Web Relay — bina app, madad pohchayein</div>
          <div style={{ color: '#9FB3CC', fontSize: 13 }}>Koi app install nahi, koi login nahi — sirf ye page</div>
        </div>
      </header>

      <div className="pm-relay-wrap">
        {qr && qr.kind === 'sealed' && (
          <section className="pm-relay-card" aria-label="Band packet">
            <h2>Band packet mil gaya — family ko bhejein</h2>
            <p>
              Ye ek <strong>band (encrypted) packet</strong> hai: is ke andar sender ki
              location hai, magar woh is page par <strong>nahi khulti aur nahi dikhai
              deti</strong> — packet band haalat mein hi seedha family ko jayega.
              Browser khud bakhud kuch nahi bhej sakta — aap ko ek tap karna hoga.
            </p>
            <p>
              <strong>Der na karein:</strong> ye packet banne ke <strong>2 ghantay</strong> baad
              expire ho jata hai, phir family tak nahi pohch sakega.
            </p>
            <button type="button" className="pm-relay-big" onClick={sendQr} disabled={sending || sentQr}>
              {sentQr ? 'Bhej diya gaya ✓' : sending && sentKind !== 'web-sound' ? 'Bhej rahe hain…' : 'Family ko bhejein'}
            </button>
          </section>
        )}
        {qr && qr.kind !== 'sealed' && (
          <section className={'pm-relay-card' + (qr.sos ? ' sos' : '')} aria-label="QR location">
            <h2>{qr.sos ? 'SOS — ye location family ko bhejein' : 'QR se location mil gayi'}</h2>
            <p>
              Sender ki location parh li gayi hai
              {qr.battery != null ? ' · Battery ' + qr.battery + '%' : ''}
              {qr.code ? ' · Family code ' + qr.code.slice(0, 2) + '••' + qr.code.slice(-2) : ''}.
              Browser khud bakhud kuch nahi bhej sakta — aap ko ek tap karna hoga, phir
              location family ke live link par lag jayegi aur unhein email bhi jayegi.
            </p>
            {!qr.code && (
              <label className="pm-relay-label">
                Family code (sender se poochein)
                <input
                  className="pm-relay-input"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  placeholder="ABC234"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={6}
                />
              </label>
            )}
            <button type="button" className="pm-relay-big" onClick={sendQr} disabled={sending || sentQr}>
              {sentQr ? 'Bhej diya gaya ✓' : sending && sentKind !== 'web-sound' ? 'Bhej rahe hain…' : 'Family ko bhejein'}
            </button>
            <p className="pm-relay-note">
              <a
                href={'https://www.google.com/maps/search/?api=1&query=' + qr.lat + ',' + qr.lng}
                target="_blank" rel="noopener noreferrer"
              >
                Map par location kholein
              </a>
            </p>
          </section>
        )}
        {qrError && (
          <section className="pm-relay-card warn" role="alert">
            <h2>QR/link parha nahi gaya</h2>
            <p>{qrError}</p>
          </section>
        )}

        <section className="pm-relay-card" aria-label="Awaz se location">
          <h2>Awaz sun kar location bhejein</h2>
          <p>
            Qareeb kharay shakhs ke PathMate phone se Sound Beacon baj raha ho to
            button dabayein — ye page mic se woh 18–19 kHz awaz sun kar location
            parhega aur family ko bhej dega. Range sirf <strong>1–3 meter</strong> hai:
            phone qareeb rakhein, volume full, jagah khamosh ho to behtar hai.
            Mic sirf isi packet ko sunta hai, recording save nahi hoti.
          </p>
          {!listening ? (
            <button type="button" className="pm-relay-big" onClick={startListening} disabled={sending}>
              Location sun kar bhejein
            </button>
          ) : (
            <>
              <div className="pm-relay-level" aria-hidden="true">
                <div style={{ width: Math.round(level * 100) + '%' }} />
              </div>
              <p className="pm-relay-note">
                {level > 0.02 ? 'Awaz mil rahi hai — phone waisa hi qareeb rakhein…' : 'Awaz ka intezaar hai — doosray phone par Sound Beacon chalaye rakhein…'}
              </p>
              <button
                type="button"
                className="pm-relay-big alt"
                onClick={() => { stopListening(); setPhase('idle'); setMessage('Sunna band kar diya.'); }}
              >
                Sunna band karein
              </button>
            </>
          )}
        </section>

        {message && (
          <section
            className={'pm-relay-card' + (phase === 'error' ? ' warn' : phase === 'sent' ? ' ok' : '')}
            role={phase === 'error' ? 'alert' : 'status'}
          >
            <p style={{ margin: 0 }}>{message}</p>
            {result && result.liveUrl && (
              <p className="pm-relay-note">
                Family ka live link: <a href={result.liveUrl}>{result.liveUrl}</a>
                {result.email === 'sent' ? ' · Family ko email bhi bhej di gayi hai.' : ''}
                {result.email === 'throttled' ? ' · Email pichli dafa ja chuki hai, is liye is dafa sirf live link update hua hai.' : ''}
                {result.email === 'failed' ? ' · Email nahi ja saki, magar live link par location lag gayi hai.' : ''}
              </p>
            )}
          </section>
        )}

        <details className="pm-relay-card">
          <summary style={{ fontWeight: 800, cursor: 'pointer' }}>QR text haath se likhein / paste karein</summary>
          <p>Camera se QR scan karke text ya poora link mila ho to yahan paste karein (2.… band packet, 1.… khula data, PATHMATE|… ya PM-… wala code).</p>
          <textarea
            className="pm-relay-input"
            rows={3}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            placeholder="2.… ya 1.ABC234.2491801.6708512.73.0.…"
          />
          <button type="button" className="pm-relay-big alt" onClick={applyPaste} disabled={!paste.trim()}>
            Ye data parhein
          </button>
        </details>

        <p className="pm-relay-foot">
          Imaandari se: awaz wala aur khula (1.… wala) QR data encrypted nahi
          hota — qareeb khara koi receiver woh location parh sakta hai. Band
          (2.… wala) packet encrypted hota hai aur is page par location nahi
          khulti. Ye feature mushkil ghari mein family tak madad pohchane ke
          liye hai. <Link href="/">PathMate home</Link>
        </p>
      </div>
    </main>
  );
}
