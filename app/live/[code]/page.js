'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// PUBLIC live location page — koi login nahi, koi app nahi.
// Jo bhi /live/CODE khole, live location map par dikhti hai.
// States saaf alag hain: loading / live / intezaar / expired / band / net-error.
// Expired ya band link par polling ruk jati hai — jhooti "LIVE" kabhi nahi.
export default function LivePage({ params }) {
  const code = String(params.code || '').toUpperCase();
  const mapHost = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [data, setData] = useState(null);
  const [phase, setPhase] = useState('loading'); // loading|live|expired|closed|error
  const [error, setError] = useState('');
  const [ago, setAgo] = useState('');
  const [follow, setFollow] = useState(true);
  const [copied, setCopied] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let stop = false;
    let timer = null;
    let delay = 5000;
    async function poll() {
      if (document.visibilityState === 'hidden') { timer = setTimeout(poll, 5000); return; }
      try {
        const r = await fetch('/api/live/' + code, { cache: 'no-store' });
        const d = await r.json().catch(() => ({}));
        if (stop) return;
        if (!r.ok || !d.ok) {
          if (r.status === 410) { setPhase('expired'); setError(d.error || 'Ye live link expire ho gaya hai'); return; }
          if (r.status === 404 || r.status === 400) { setPhase('closed'); setError(d.error || 'Ye live link band hai ya code ghalat hai'); return; }
          throw new Error(d.error || 'Server jawab nahi de raha');
        }
        delay = 5000;
        setError('');
        setData(d);
        setPhase('live');
      } catch (e) {
        if (stop) return;
        // Net error par purana data rakho, saaf warning dikhao, backoff karo
        setPhase((p) => (p === 'live' ? 'live' : 'error'));
        setError('Internet check karein — live location refresh nahi ho rahi');
        delay = Math.min(delay * 2, 30000);
      }
      if (!stop) timer = setTimeout(poll, delay);
    }
    poll();
    return () => { stop = true; clearTimeout(timer); };
  }, [code, retryTick]);

  useEffect(() => {
    const t = setInterval(() => {
      const u = data && data.location && data.location.updatedAt;
      if (!u) { setAgo(''); return; }
      const s = Math.max(0, Math.round((Date.now() - new Date(u).getTime()) / 1000));
      setAgo(s < 60 ? s + ' second pehle' : Math.round(s / 60) + ' minute pehle');
    }, 1000);
    return () => clearInterval(t);
  }, [data]);

  const loc = data && data.location;
  const journey = data && data.journey;
  const isSos = (journey && journey.status === 'sos') || !!(loc && loc.sos); // relay SOS bhi
  const isReached = journey && journey.status === 'reached';
  const stale = loc && loc.updatedAt && Date.now() - new Date(loc.updatedAt).getTime() > 120000;

  useEffect(() => {
    if (!loc || typeof loc.lat !== 'number') return;
    function draw() {
      if (!window.maplibregl || !mapHost.current) return;
      const initial = ((data && data.name) || 'P').trim().charAt(0).toUpperCase();
      if (!mapRef.current) {
        mapRef.current = new window.maplibregl.Map({
          container: mapHost.current,
          style: {
            version: 8,
            sources: {
              base: {
                type: 'raster',
                tiles: [0, 1, 2, 3].map((i) => `https://mt${i}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}`),
                tileSize: 256,
                attribution: 'Map data © Google',
              },
            },
            layers: [{ id: 'base', type: 'raster', source: 'base' }],
          },
          center: [loc.lng, loc.lat],
          zoom: 15,
        });
        mapRef.current.addControl(new window.maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
        const el = document.createElement('div');
        el.innerHTML = '<div data-dot style="width:52px;height:52px;border-radius:50%;background:#FFC400;border:3px solid #fff;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#0A1628;font-size:20px;box-shadow:0 4px 18px rgba(0,0,0,.45)"></div>';
        markerRef.current = new window.maplibregl.Marker({ element: el }).setLngLat([loc.lng, loc.lat]).addTo(mapRef.current);
      } else {
        markerRef.current.setLngLat([loc.lng, loc.lat]);
        if (follow) mapRef.current.easeTo({ center: [loc.lng, loc.lat], duration: 800 });
      }
      const dot = markerRef.current.getElement().querySelector('[data-dot]');
      if (dot) {
        dot.textContent = isSos ? '!' : initial;
        dot.style.background = isSos ? '#FF5252' : isReached ? '#2ECC71' : '#FFC400';
        dot.style.color = isSos ? '#fff' : '#0A1628';
      }
    }
    if (window.maplibregl) draw();
    else {
      const s = document.createElement('script');
      s.src = '/legacy/maplibre-gl.js';
      s.onload = draw;
      document.body.appendChild(s);
    }
  }, [data, loc, follow, isSos, isReached]);

  const copyLink = useCallback(() => {
    const url = window.location.origin + '/live/' + code;
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }).catch(() => {});
  }, [code]);

  const terminal = phase === 'expired' || phase === 'closed';
  const badge = terminal
    ? { text: phase === 'expired' ? 'EXPIRE' : 'BAND', bg: '#FF5252', fg: '#fff' }
    : phase === 'loading'
      ? { text: 'LOAD HO RAHA', bg: '#33507F', fg: '#C7D6EC' }
      : isSos
        ? { text: 'SOS', bg: '#FF5252', fg: '#fff' }
        : isReached
          ? { text: 'POHNCH GAYA', bg: '#FFC400', fg: '#0A1628' }
          : stale
            ? { text: 'PURANI LOCATION', bg: '#FF8A5C', fg: '#0A1628' }
            : { text: 'LIVE', bg: '#2ECC71', fg: '#0A1628' };

  return (
    <main className="pm-live-page">
      <header className="pm-live-head">
        <a href="/" aria-label="PathMate home"><img src="/logo.png" alt="PathMate" /></a>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>Live Location{data && data.name ? ' — ' + data.name : ''}</div>
          <div style={{ color: '#9FB3CC', fontSize: 13 }}>Code {code} · bina login, sab ke liye khula</div>
        </div>
        <span style={{ marginLeft: 'auto', background: badge.bg, color: badge.fg, fontWeight: 800, borderRadius: 999, padding: '6px 14px', fontSize: 13, whiteSpace: 'nowrap' }}>
          {badge.text}
        </span>
      </header>

      {isSos && !terminal && (
        <div className="pm-live-banner sos" role="alert">
          SOS — {(data && data.name) || 'Family member'} ko madad chahiye! Neeche wali location par foran rabta karein.
          {journey.sosAt ? ' SOS ' + new Date(journey.sosAt).toLocaleTimeString() + ' par aaya.' : ''}
        </div>
      )}
      {isReached && !terminal && (
        <div className="pm-live-banner reached" role="status">
          Alhamdulillah — {(data && data.name) || 'Family member'} manzil par pohnch gaya hai.
          {journey.reachedAt ? ' ' + new Date(journey.reachedAt).toLocaleTimeString() + ' par.' : ''}
        </div>
      )}
      {error && phase === 'live' && (
        <div className="pm-live-banner warn" role="alert">{error} — aakhri mili location dikh rahi hai.</div>
      )}

      <div ref={mapHost} className="pm-live-map">
        {phase === 'loading' && (
          <div className="pm-live-overlay">
            <div className="pm-spinner" aria-hidden="true" />
            <div>Live location load ho rahi hai…</div>
          </div>
        )}
        {phase === 'live' && !loc && (
          <div className="pm-live-overlay">
            <div>Location ka intezaar hai — jese hi tracking se update aayega, map yahan dikhega…</div>
          </div>
        )}
        {(terminal || phase === 'error') && (
          <div className="pm-live-overlay">
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#FFC400', marginBottom: 8 }}>
                {phase === 'expired' ? 'Ye live link expire ho gaya hai' : phase === 'closed' ? 'Live link band hai' : 'Location load nahi ho rahi'}
              </div>
              <div style={{ color: '#9FB3CC', marginBottom: 16 }}>
                {error}
                {terminal ? ' — jis ne link bheja tha, un se naya link mangwayein.' : ''}
              </div>
              <div className="pm-live-actions" style={{ justifyContent: 'center' }}>
                {phase === 'error' && (
                  <button type="button" className="pm-live-btn" onClick={() => { setPhase('loading'); setRetryTick((t) => t + 1); }}>Dobara try karein</button>
                )}
                <a className="pm-live-btn alt" href="/">PathMate home</a>
                <a className="pm-live-btn alt" href="/app">App kholein</a>
              </div>
            </div>
          </div>
        )}
      </div>

      {phase === 'live' && (
        <div className="pm-live-actions pm-live-actions-row">
          <button type="button" className="pm-live-btn" onClick={copyLink}>{copied ? 'Link copy ho gaya' : 'Link copy karein'}</button>
          <button type="button" className={'pm-live-btn' + (follow ? '' : ' alt')} onClick={() => setFollow((f) => !f)} aria-pressed={follow}>
            {follow ? 'Map follow kar raha hai' : 'Map follow karein'}
          </button>
          {loc && typeof loc.lat === 'number' && (
            <a className="pm-live-btn alt" target="_blank" rel="noopener noreferrer"
              href={'https://www.google.com/maps/search/?api=1&query=' + loc.lat + ',' + loc.lng}>
              Google Maps par kholein
            </a>
          )}
        </div>
      )}

      <section className="pm-live-stats">
        {[
          ['Kaun', (data && data.name) || '—'],
          ['Aakhri update', ago || '—'],
          ['Battery', loc && loc.battery >= 0 ? loc.battery + '%' : '—'],
          ['ETA', loc && loc.etaMinutes != null ? loc.etaMinutes + ' minute' : journey && journey.etaMinutes != null ? journey.etaMinutes + ' minute' : '—'],
          ['Mode', loc ? ({ walk: 'Paidal', bike: 'Bike', car: 'Gaari' }[loc.mode] || loc.mode || '—') : '—'],
          ['Manzil', (loc && loc.destination) || (journey && journey.destination) || '—'],
          ['Source', (loc && ({ 'web-sound': 'Web relay — awaz sun kar bheja gaya', qr: 'Web relay — QR scan karke bheja gaya' }[loc.source])) || (data && data.sourceLabel) || (loc ? (loc.source === 'relay' ? 'Relay phone se aaya' : 'Seedha phone se aaya') : '—')],
        ].map(([k, v]) => (
          <div key={k} style={{ background: '#0F2242', border: '1px solid #1E3A66', borderRadius: 14, padding: 14 }}>
            <div style={{ color: '#9FB3CC', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{k}</div>
            <div style={{ fontWeight: 800, fontSize: 18, marginTop: 4, overflowWrap: 'anywhere' }}>{v}</div>
          </div>
        ))}
      </section>
      <footer className="pm-live-foot">
        PathMate — Light at night. Shade by day. Family always with you.
        {data && data.expiresAt && !terminal ? ' Ye link ' + new Date(data.expiresAt).toLocaleString() + ' tak valid hai.' : ''}
        {' '}Link jiske paas hoga woh location dekh sakega — sirf family ko bhejein.
      </footer>
    </main>
  );
}
