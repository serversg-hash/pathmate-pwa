'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// FAMILY CIRCLE LIVE BOARD — ek link, sab members ek map par.
// Koi login nahi, koi app nahi: /circle/CODE kholo, poori family live.
// States: loading / live / empty / expired / band / net-error (purana data +
// warning). Expired/band par polling rukti hai. Member card tap = map wahan.
const COLORS = ['#FFC400', '#2ECC71', '#4DA3FF', '#FF8A5C', '#C792FF', '#FF5C8A', '#3ED6C5', '#FFD84D'];

function agoText(sec) {
  if (sec == null) return '—';
  if (sec < 60) return sec + ' second pehle';
  if (sec < 3600) return Math.round(sec / 60) + ' minute pehle';
  return Math.round(sec / 3600) + ' ghanta pehle';
}

function statusOf(m) {
  if ((m.journey && m.journey.status === 'sos') || (m.location && m.location.sos)) return { label: 'SOS', cls: 'sos' };
  if (m.journey && m.journey.status === 'reached') return { label: 'POHNCH GAYA', cls: 'reached' };
  if (!m.location) return { label: 'INTEZAAR', cls: 'wait' };
  if (m.staleSeconds != null && m.staleSeconds > 120) return { label: 'PURANI', cls: 'wait' };
  return { label: 'LIVE', cls: '' };
}

export default function CirclePage({ params }) {
  const code = String(params.code || '').toUpperCase();
  const mapHost = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const fittedRef = useRef(false);
  const [data, setData] = useState(null);
  const [phase, setPhase] = useState('loading'); // loading|live|expired|closed|error
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState(null);
  const [copied, setCopied] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let stop = false;
    let timer = null;
    let delay = 5000;
    async function poll() {
      if (document.visibilityState === 'hidden') { timer = setTimeout(poll, 5000); return; }
      try {
        const r = await fetch('/api/family/board?code=' + code, { cache: 'no-store' });
        const d = await r.json().catch(() => ({}));
        if (stop) return;
        if (!r.ok || !d.ok) {
          if (r.status === 410) { setPhase('expired'); setError(d.error || 'Ye Family Circle expire ho gaya hai'); return; }
          if (r.status === 404 || r.status === 400) { setPhase('closed'); setError(d.error || 'Ye Family Circle band hai ya code ghalat hai'); return; }
          throw new Error(d.error || 'Server jawab nahi de raha');
        }
        delay = 5000;
        setError('');
        setData(d);
        setPhase('live');
        setLastSync(new Date());
      } catch (e) {
        if (stop) return;
        setPhase((p) => (p === 'live' ? 'live' : 'error'));
        setError('Internet check karein — board refresh nahi ho raha');
        delay = Math.min(delay * 2, 30000);
      }
      if (!stop) timer = setTimeout(poll, delay);
    }
    poll();
    return () => { stop = true; clearTimeout(timer); };
  }, [code, retryTick]);

  const members = (data && data.members) || [];
  const placed = members.filter((m) => m.location && typeof m.location.lat === 'number');

  const fitAll = useCallback(() => {
    if (!mapRef.current || !window.maplibregl || !placed.length) return;
    if (placed.length === 1) {
      mapRef.current.easeTo({ center: [placed[0].location.lng, placed[0].location.lat], zoom: 15, duration: 600 });
    } else {
      const bounds = new window.maplibregl.LngLatBounds();
      placed.forEach((m) => bounds.extend([m.location.lng, m.location.lat]));
      mapRef.current.fitBounds(bounds, { padding: 70, maxZoom: 16, duration: 600 });
    }
  }, [placed]);

  useEffect(() => {
    if (!placed.length) return;
    function draw() {
      if (!window.maplibregl || !mapHost.current) return;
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
          center: [placed[0].location.lng, placed[0].location.lat],
          zoom: 14,
        });
        mapRef.current.addControl(new window.maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
      }
      const seen = new Set();
      placed.forEach((m) => {
        const key = m.shareCode || m.name;
        seen.add(key);
        const sos = m.journey && m.journey.status === 'sos';
        const reached = m.journey && m.journey.status === 'reached';
        const color = sos ? '#FF5252' : reached ? '#2ECC71' : COLORS[members.indexOf(m) % COLORS.length];
        if (!markersRef.current[key]) {
          const el = document.createElement('div');
          el.innerHTML =
            '<div style="display:flex;flex-direction:column;align-items:center;gap:2px">' +
            '<div data-dot style="width:46px;height:46px;border-radius:50%;border:3px solid #fff;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#0A1628;font-size:18px;box-shadow:0 4px 18px rgba(0,0,0,.45)"></div>' +
            '<div data-name style="background:rgba(10,22,40,.88);color:#EDF2FA;font-size:11px;font-weight:700;border-radius:999px;padding:2px 9px;white-space:nowrap"></div></div>';
          markersRef.current[key] = new window.maplibregl.Marker({ element: el })
            .setLngLat([m.location.lng, m.location.lat])
            .addTo(mapRef.current);
        }
        const marker = markersRef.current[key];
        marker.setLngLat([m.location.lng, m.location.lat]);
        const el = marker.getElement();
        const dot = el.querySelector('[data-dot]');
        const nameEl = el.querySelector('[data-name]');
        if (dot) { dot.style.background = color; dot.style.color = sos ? '#fff' : '#0A1628'; dot.textContent = sos ? '!' : (m.name || 'P').trim().charAt(0).toUpperCase(); }
        if (nameEl) nameEl.textContent = sos ? m.name + ' · SOS' : reached ? m.name + ' · Pohnch gaya' : m.name;
      });
      Object.keys(markersRef.current).forEach((key) => {
        if (!seen.has(key)) { markersRef.current[key].remove(); delete markersRef.current[key]; }
      });
      if (!fittedRef.current && placed.length) {
        fittedRef.current = true;
        fitAll();
      }
    }
    if (window.maplibregl) draw();
    else {
      const s = document.createElement('script');
      s.src = '/legacy/maplibre-gl.js';
      s.onload = draw;
      document.body.appendChild(s);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const isMemberSos = (m) => (m.journey && m.journey.status === 'sos') || !!(m.location && m.location.sos);
  const anySos = members.some(isMemberSos); // relay SOS bhi
  const liveCount = placed.length;
  const terminal = phase === 'expired' || phase === 'closed';
  const badge = terminal
    ? { text: phase === 'expired' ? 'EXPIRE' : 'BAND', bg: '#FF5252', fg: '#fff' }
    : phase === 'loading'
      ? { text: 'LOAD HO RAHA', bg: '#33507F', fg: '#C7D6EC' }
      : anySos
        ? { text: 'SOS', bg: '#FF5252', fg: '#fff' }
        : { text: 'LIVE', bg: '#2ECC71', fg: '#0A1628' };

  function copyLink() {
    const url = window.location.origin + '/circle/' + code;
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }).catch(() => {});
  }
  function focusMember(m) {
    if (!mapRef.current || !m.location) return;
    mapRef.current.easeTo({ center: [m.location.lng, m.location.lat], zoom: Math.max(mapRef.current.getZoom(), 15), duration: 700 });
    if (mapHost.current) mapHost.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <main className="pm-live-page">
      <header className="pm-live-head">
        <a href="/" aria-label="PathMate home"><img src="/logo.png" alt="PathMate" /></a>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{(data && data.name) || 'Family Circle'} — Live Board</div>
          <div style={{ color: '#9FB3CC', fontSize: 13 }}>
            Code {code} · bina login, ek link par poori family
            {phase === 'live' ? ` · ${liveCount}/${members.length} live` : ''}
            {lastSync && phase === 'live' ? ' · refresh ' + lastSync.toLocaleTimeString() : ''}
          </div>
        </div>
        <span style={{ marginLeft: 'auto', background: badge.bg, color: badge.fg, fontWeight: 800, borderRadius: 999, padding: '6px 14px', fontSize: 13, whiteSpace: 'nowrap' }}>
          {badge.text}
        </span>
      </header>

      {anySos && !terminal && (
        <div className="pm-live-banner sos" role="alert">
          SOS — {members.filter(isMemberSos).map((m) => m.name).join(', ')} ko madad chahiye! Map par laal nishan wali jagah par foran rabta karein.
        </div>
      )}
      {error && phase === 'live' && (
        <div className="pm-live-banner warn" role="alert">{error} — aakhri mila board dikh raha hai.</div>
      )}

      <div ref={mapHost} className="pm-live-map">
        {phase === 'loading' && (
          <div className="pm-live-overlay">
            <div className="pm-spinner" aria-hidden="true" />
            <div>Family Circle load ho raha hai…</div>
          </div>
        )}
        {phase === 'live' && !liveCount && (
          <div className="pm-live-overlay">
            <div>Members ki location ka intezaar hai — jese hi koi tracking on karega, woh yahan map par aa jayega…</div>
          </div>
        )}
        {(terminal || phase === 'error') && (
          <div className="pm-live-overlay">
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#FFC400', marginBottom: 8 }}>
                {phase === 'expired' ? 'Ye Family Circle expire ho gaya hai' : phase === 'closed' ? 'Family Circle band hai' : 'Board load nahi ho raha'}
              </div>
              <div style={{ color: '#9FB3CC', marginBottom: 16 }}>
                {error}
                {terminal ? ' — jis ne link bheja tha, un se naya circle link mangwayein.' : ''}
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
          <button type="button" className="pm-live-btn" onClick={copyLink}>{copied ? 'Link copy ho gaya' : 'Board link copy karein'}</button>
          <button type="button" className="pm-live-btn alt" onClick={fitAll} disabled={!liveCount}>Sab ko map par dikhayein</button>
        </div>
      )}

      {phase === 'live' && members.length === 0 && (
        <p className="pm-circle-empty">Abhi is circle mein koi member nahi. Family ko code {code} bhejein — woh app se join karein, phir sab yahan ek map par dikhenge.</p>
      )}

      <section className="pm-circle-members">
        {members.map((m, i) => {
          const st = statusOf(m);
          const loc = m.location;
          return (
            <article
              key={(m.shareCode || m.name) + i}
              className={'pm-circle-card' + (st.cls === 'sos' ? ' sos' : '') + (loc ? ' tappable' : '')}
              onClick={() => focusMember(m)}
              role={loc ? 'button' : undefined}
              tabIndex={loc ? 0 : undefined}
              onKeyDown={loc ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); focusMember(m); } } : undefined}
              title={loc ? m.name + ' ko map par dikhayein' : undefined}
            >
              <div className="who">
                <span className="pm-circle-avatar" style={{ background: st.cls === 'sos' ? '#FF5252' : COLORS[i % COLORS.length] }}>
                  {(m.name || 'P').trim().charAt(0).toUpperCase()}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="name">{m.name}</div>
                  <div className="sub">{loc ? 'Aakhri update ' + agoText(m.staleSeconds) + (m.sourceLabel ? ' · ' + m.sourceLabel : '') : 'Location abhi nahi aayi'}</div>
                </div>
                <span className={'pm-circle-status ' + st.cls}>{st.label}</span>
              </div>
              <div className="pm-circle-rows">
                <div><span>Battery</span><strong>{loc && loc.battery >= 0 ? loc.battery + '%' : '—'}</strong></div>
                <div><span>ETA</span><strong>{loc && loc.etaMinutes != null ? loc.etaMinutes + ' minute' : '—'}</strong></div>
                <div><span>Mode</span><strong>{loc ? ({ walk: 'Paidal', bike: 'Bike', car: 'Gaari' }[loc.mode] || loc.mode || '—') : '—'}</strong></div>
                <div><span>Manzil</span><strong>{(loc && loc.destination) || (m.journey && m.journey.destination) || '—'}</strong></div>
              </div>
              {loc && <div className="pm-circle-tap">Map par dikhayein ›</div>}
            </article>
          );
        })}
      </section>

      <footer className="pm-live-foot">
        PathMate — Light at night. Shade by day. Family always with you.
        {data && data.expiresAt && !terminal ? ' Ye board ' + new Date(data.expiresAt).toLocaleString() + ' tak valid hai.' : ''}
        {' '}Link jiske paas hoga woh board dekh sakega — sirf family ko bhejein.
      </footer>
    </main>
  );
}
