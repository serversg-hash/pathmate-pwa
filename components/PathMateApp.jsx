'use client';
import { useEffect, useRef, useState } from 'react';

// Android app wali exact UI (sheets, map, routes, navigation, family mode)
// Next.js shell mein load hoti hai. Native bridge ki jagah web-bridge.js
// (geolocation, speech, battery) aur web-overrides.js (REST API auth,
// reports, public live share) kaam karte hain.
const SCRIPTS = [
  '/legacy/maplibre-gl.js',
  '/legacy/map-engine.js',
  '/legacy/mqtt.min.js',
  '/legacy/web-bridge.js',
  '/legacy/ui.js',
  '/legacy/web-overrides.js',
  '/legacy/offline-map.js',
];

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-pm="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.dataset.pm = src;
    s.onload = resolve;
    s.onerror = reject;
    document.body.appendChild(s);
  });
}

export default function PathMateApp({ initialScreen }) {
  const hostRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const html = await fetch('/legacy/ui-body.html').then((r) => {
          if (!r.ok) throw new Error('UI load fail: ' + r.status);
          return r.text();
        });
        if (cancelled || !hostRef.current) return;
        hostRef.current.innerHTML = html;
        for (const src of SCRIPTS) await loadScript(src);
        if (cancelled) return;
        if (window.__pmBoot) window.__pmBoot(initialScreen || '');
        setReady(true);
      } catch (e) {
        console.error(e);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [initialScreen]);

  return (
    <main>
      {!ready && (
        <div className="pm-loading" role="status" aria-live="polite">
          <img src="/logo.png" alt="PathMate" />
          {!failed && <div className="pm-spinner" aria-hidden="true" />}
          <div>{failed ? 'App load nahi ho saka — internet check karein' : 'PathMate load ho raha hai…'}</div>
          {failed && (
            <>
              <button type="button" className="pm-retry" onClick={() => window.location.reload()}>
                Dobara try karein
              </button>
              <a href="/" style={{ color: '#FFC400', fontWeight: 700 }}>PathMate home par wapas jayein</a>
            </>
          )}
        </div>
      )}
      <div ref={hostRef} style={{ display: ready ? 'block' : 'none', height: '100dvh' }} />
    </main>
  );
}
