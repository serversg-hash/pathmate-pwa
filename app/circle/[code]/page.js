'use client';
import { useEffect, useRef, useState } from 'react';

// FAMILY CIRCLE LIVE BOARD — ek link, sab members ek map par.
// Koi login nahi, koi app nahi: /circle/CODE kholo, poori family live.
const COLORS = ['#FFC400', '#2ECC71', '#4DA3FF', '#FF8A5C', '#C792FF', '#FF5C8A', '#3ED6C5', '#FFD84D'];

function agoText(sec) {
  if (sec == null) return '—';
  if (sec < 60) return sec + ' second pehle';
  if (sec < 3600) return Math.round(sec / 60) + ' minute pehle';
  return Math.round(sec / 3600) + ' ghanta pehle';
}

function statusOf(m) {
  if (m.journey && m.journey.status === 'sos') return { label: 'SOS', cls: 'sos' };
  if (m.journey && m.journey.status === 'reached') return { label: 'POHNCH GAYA', cls: 'reached' };
  if (!m.location) return { label: 'INTEZAAR', cls: 'wait' };
  return { label: 'LIVE', cls: '' };
}

export default function CirclePage({ params }) {
  const code = String(params.code || '').toUpperCase();
  const mapHost = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const fittedRef = useRef(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let stop = false;
    async function poll() {
      try {
        const r = await fetch('/api/family/board?code=' + code, { cache: 'no-store' });
        const d = await r.json();
        if (stop) return;
        if (!r.ok || !d.ok) { setError(d.error || 'Ye Family Circle nahi mila'); return; }
        setError('');
        setData(d);
      } catch {
        if (!stop) setError('Internet check karein — board load nahi ho raha');
      }
    }
    poll();
    const t = setInterval(poll, 5000); // har 5 second sab members refresh
    return () => { stop = true; clearInterval(t); };
  }, [code]);

  useEffect(() => {
    const members = (data && data.members) || [];
    const placed = members.filter((m) => m.location && typeof m.location.lat === 'number');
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
      placed.forEach((m, i) => {
        const key = m.shareCode || m.name;
        seen.add(key);
        const sos = m.journey && m.journey.status === 'sos';
        const color = sos ? '#FF5252' : COLORS[members.indexOf(m) % COLORS.length];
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
        if (dot) { dot.style.background = color; dot.textContent = (m.name || 'P').trim().charAt(0).toUpperCase(); }
        if (nameEl) nameEl.textContent = sos ? m.name + ' · SOS' : m.name;
      });
      Object.keys(markersRef.current).forEach((key) => {
        if (!seen.has(key)) { markersRef.current[key].remove(); delete markersRef.current[key]; }
      });
      // Pehli dafa sab ko ek frame mein lao; baad mein user ka zoom kharab na karo
      if (!fittedRef.current && placed.length) {
        fittedRef.current = true;
        if (placed.length === 1) {
          mapRef.current.easeTo({ center: [placed[0].location.lng, placed[0].location.lat], zoom: 15, duration: 600 });
        } else {
          const bounds = new window.maplibregl.LngLatBounds();
          placed.forEach((m) => bounds.extend([m.location.lng, m.location.lat]));
          mapRef.current.fitBounds(bounds, { padding: 70, maxZoom: 16, duration: 600 });
        }
      }
    }
    if (window.maplibregl) draw();
    else {
      const s = document.createElement('script');
      s.src = '/legacy/maplibre-gl.js';
      s.onload = draw;
      document.body.appendChild(s);
    }
  }, [data]);

  const members = (data && data.members) || [];
  const anySos = members.some((m) => m.journey && m.journey.status === 'sos');
  const liveCount = members.filter((m) => m.location).length;

  return (
    <main className="pm-live-page">
      <header className="pm-live-head">
        <img src="/logo.png" alt="PathMate" />
        <div>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{(data && data.name) || 'Family Circle'} — Live Board</div>
          <div style={{ color: '#9FB3CC', fontSize: 13 }}>
            Code {code} · bina login, ek link par poori family
            {data ? ` · ${liveCount}/${members.length} live` : ''}
          </div>
        </div>
        <span style={{ marginLeft: 'auto', background: error || anySos ? '#FF5252' : '#2ECC71', color: error || anySos ? '#fff' : '#0A1628', fontWeight: 800, borderRadius: 999, padding: '6px 14px', fontSize: 13 }}>
          {error ? 'BAND' : anySos ? 'SOS' : 'LIVE'}
        </span>
      </header>

      <div ref={mapHost} className="pm-live-map">
        {!liveCount && !error && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9FB3CC', padding: 24, textAlign: 'center' }}>
            Members ki location ka intezaar hai — jese hi koi tracking on karega, woh yahan map par aa jayega…
          </div>
        )}
        {error && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#FFC400', marginBottom: 8 }}>Family Circle band hai</div>
              <div style={{ color: '#9FB3CC' }}>{error}</div>
            </div>
          </div>
        )}
      </div>

      {data && members.length === 0 && (
        <p className="pm-circle-empty">Abhi is circle mein koi member nahi. Family ko code {code} bhejein — woh app se join karein, phir sab yahan ek map par dikhenge.</p>
      )}

      <section className="pm-circle-members">
        {members.map((m, i) => {
          const st = statusOf(m);
          const loc = m.location;
          return (
            <article key={(m.shareCode || m.name) + i} className={'pm-circle-card' + (st.cls === 'sos' ? ' sos' : '')}>
              <div className="who">
                <span className="pm-circle-avatar" style={{ background: st.cls === 'sos' ? '#FF5252' : COLORS[i % COLORS.length] }}>
                  {(m.name || 'P').trim().charAt(0).toUpperCase()}
                </span>
                <div>
                  <div className="name">{m.name}</div>
                  <div className="sub">{loc ? 'Aakhri update ' + agoText(m.staleSeconds) : 'Location abhi nahi aayi'}</div>
                </div>
                <span className={'pm-circle-status ' + st.cls}>{st.label}</span>
              </div>
              <div className="pm-circle-rows">
                <div><span>Battery</span><strong>{loc && loc.battery >= 0 ? loc.battery + '%' : '—'}</strong></div>
                <div><span>ETA</span><strong>{loc && loc.etaMinutes != null ? loc.etaMinutes + ' minute' : '—'}</strong></div>
                <div><span>Mode</span><strong>{loc ? ({ walk: 'Paidal', bike: 'Bike', car: 'Gaari' }[loc.mode] || loc.mode || '—') : '—'}</strong></div>
                <div><span>Manzil</span><strong>{(loc && loc.destination) || (m.journey && m.journey.destination) || '—'}</strong></div>
              </div>
            </article>
          );
        })}
      </section>

      <footer className="pm-live-foot">
        PathMate — Light at night. Shade by day. Family always with you.
        {data && data.expiresAt ? ' Ye board ' + new Date(data.expiresAt).toLocaleString() + ' tak valid hai.' : ''}
        {' '}Link jiske paas hoga woh board dekh sakega — sirf family ko bhejein.
      </footer>
    </main>
  );
}
