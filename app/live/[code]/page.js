'use client';
import { useEffect, useRef, useState } from 'react';

// PUBLIC live location page — koi login nahi, koi app nahi.
// Jo bhi /live/CODE khole, live location map par dikhti hai.
export default function LivePage({ params }) {
  const code = String(params.code || '').toUpperCase();
  const mapHost = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [ago, setAgo] = useState('');

  useEffect(() => {
    let stop = false;
    async function poll() {
      try {
        const r = await fetch('/api/live/' + code, { cache: 'no-store' });
        const d = await r.json();
        if (stop) return;
        if (!r.ok || !d.ok) { setError(d.error || 'Ye live link nahi mila'); return; }
        setError('');
        setData(d);
      } catch {
        if (!stop) setError('Internet check karein — live location load nahi ho rahi');
      }
    }
    poll();
    const t = setInterval(poll, 5000); // har 5 second real-time update
    return () => { stop = true; clearInterval(t); };
  }, [code]);

  useEffect(() => {
    const t = setInterval(() => {
      const u = data && data.location && data.location.updatedAt;
      if (!u) { setAgo(''); return; }
      const s = Math.max(0, Math.round((Date.now() - new Date(u).getTime()) / 1000));
      setAgo(s < 60 ? s + ' second pehle' : Math.round(s / 60) + ' minute pehle');
    }, 1000);
    return () => clearInterval(t);
  }, [data]);

  useEffect(() => {
    const loc = data && data.location;
    if (!loc || typeof loc.lat !== 'number') return;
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
          center: [loc.lng, loc.lat],
          zoom: 15,
        });
        mapRef.current.addControl(new window.maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
        const el = document.createElement('div');
        el.innerHTML = '<div style="width:52px;height:52px;border-radius:50%;background:#FFC400;border:3px solid #fff;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#0A1628;font-size:20px;box-shadow:0 4px 18px rgba(0,0,0,.45)">P</div>';
        markerRef.current = new window.maplibregl.Marker({ element: el }).setLngLat([loc.lng, loc.lat]).addTo(mapRef.current);
      } else {
        markerRef.current.setLngLat([loc.lng, loc.lat]);
        mapRef.current.easeTo({ center: [loc.lng, loc.lat], duration: 800 });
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

  const loc = data && data.location;
  return (
    <main style={{ minHeight: '100dvh', background: '#0A1628', color: '#fff', fontFamily: "-apple-system,'Segoe UI',Roboto,Arial,sans-serif", display: 'flex', flexDirection: 'column' }}>
      <header style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <img src="/logo.png" alt="PathMate" style={{ height: 38 }} />
        <div>
          <div style={{ fontWeight: 800, fontSize: 18 }}>Live Location</div>
          <div style={{ color: '#9FB3CC', fontSize: 13 }}>Code {code} · bina login, sab ke liye khula</div>
        </div>
        <span style={{ marginLeft: 'auto', background: error||(data&&data.journey&&data.journey.status==='sos') ? '#FF5252' : '#2ECC71', color: '#0A1628', fontWeight: 800, borderRadius: 999, padding: '6px 14px', fontSize: 13 }}>
          {error ? 'BAND' : (data&&data.journey&&data.journey.status==='sos' ? 'SOS' : (data&&data.journey&&data.journey.status==='reached' ? 'POHNCH GAYA' : 'LIVE'))}
        </span>
      </header>

      <div ref={mapHost} style={{ flex: 1, minHeight: 380, position: 'relative' }}>
        {!loc && !error && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9FB3CC', padding: 24, textAlign: 'center' }}>
            Location ka intezaar hai — jese hi tracking se update aayega, map yahan dikhega…
          </div>
        )}
        {error && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#FFC400', marginBottom: 8 }}>Live link band hai</div>
              <div style={{ color: '#9FB3CC' }}>{error}</div>
            </div>
          </div>
        )}
      </div>

      <section style={{ padding: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 12 }}>
        {[
          ['Kaun', (data && data.name) || '—'],
          ['Aakhri update', ago || '—'],
          ['Battery', loc && loc.battery >= 0 ? loc.battery + '%' : '—'],
          ['ETA', loc && loc.etaMinutes != null ? loc.etaMinutes + ' minute' : '—'],
          ['Mode', loc ? ({ walk: 'Paidal', bike: 'Bike', car: 'Gaari' }[loc.mode] || loc.mode || '—') : '—'],
          ['Manzil', (loc && loc.destination) || '—'],
        ].map(([k, v]) => (
          <div key={k} style={{ background: '#0F2242', border: '1px solid #1E3A66', borderRadius: 14, padding: 14 }}>
            <div style={{ color: '#9FB3CC', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{k}</div>
            <div style={{ fontWeight: 800, fontSize: 18, marginTop: 4 }}>{v}</div>
          </div>
        ))}
      </section>
      <footer style={{ padding: '0 20px 22px', color: '#6E84A6', fontSize: 13 }}>
        PathMate — Light at night. Shade by day. Family always with you.
        {data && data.expiresAt ? ' Ye link ' + new Date(data.expiresAt).toLocaleString() + ' tak valid hai.' : ''}
      </footer>
    </main>
  );
}
