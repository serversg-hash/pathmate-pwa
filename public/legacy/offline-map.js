// PathMate offline map (web/PWA): Karachi ki roadmap tiles pehle se download
// karke service worker ki tile cache mein rakhta hai, taake net band ho to
// map ke chunk ghayab na hon.
//
// Tile source wahi hai jo web app map mein use karta hai (map-engine.js):
// Google mt0-3 /vt?lyrs=m. Sirf roadmap (lyrs=m) prefetch hoti hai —
// satellite/hybrid/traffic jo dekha jaye woh SW khud cache kar leta hai.
// Cache ka naam aur canonical key sw.js se milti julti rakhein (sync lazmi).
(function () {
  'use strict';

  var TILE_CACHE = 'pathmate-tiles-v1'; // sw.js: TILE_CACHE
  // Karachi bbox — wahi jo ui.js geocode viewbox mein use hota hai.
  var BBOX = { south: 24.75, west: 66.95, north: 25.05, east: 67.35 };
  var MIN_ZOOM = 12;
  var WANTED_MAX_ZOOM = 16;
  // Is se zyada tiles ek download mein nahi: data bhi, waqt bhi, quota bhi.
  // Karachi z12-16 = 6,132 tiles (bohat zyada) -> plan khud z12-15 par aa
  // jata hai = 1,618 tiles. z16+ par SW parent tile crop karke deta hai.
  var MAX_PLAN_TILES = 2500;
  var AVG_TILE_BYTES = 18 * 1024; // roadmap tile ka takreeban size
  var CONCURRENCY = 4;

  // ---------- Tile math (slippy map) ----------
  function lngToTileX(lng, z) {
    return Math.floor(((lng + 180) / 360) * Math.pow(2, z));
  }
  function latToTileY(lat, z) {
    var rad = (lat * Math.PI) / 180;
    return Math.floor(
      ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z)
    );
  }
  function tileRange(z) {
    return {
      z: z,
      xMin: lngToTileX(BBOX.west, z),
      xMax: lngToTileX(BBOX.east, z),
      yMin: latToTileY(BBOX.north, z),
      yMax: latToTileY(BBOX.south, z),
    };
  }
  function rangeCount(r) {
    return (r.xMax - r.xMin + 1) * (r.yMax - r.yMin + 1);
  }
  // Plan pehle banta hai, tile count UI mein download se pehle dikhta hai.
  function buildPlan() {
    var maxZoom = WANTED_MAX_ZOOM;
    var perZoom = [];
    var total = 0;
    while (maxZoom >= MIN_ZOOM) {
      perZoom = [];
      total = 0;
      for (var z = MIN_ZOOM; z <= maxZoom; z++) {
        var c = rangeCount(tileRange(z));
        perZoom.push({ z: z, count: c });
        total += c;
      }
      if (total <= MAX_PLAN_TILES) break;
      maxZoom--;
    }
    var wantedTotal = 0;
    for (var wz = MIN_ZOOM; wz <= WANTED_MAX_ZOOM; wz++) wantedTotal += rangeCount(tileRange(wz));
    return {
      minZoom: MIN_ZOOM,
      maxZoom: maxZoom,
      wantedMaxZoom: WANTED_MAX_ZOOM,
      perZoom: perZoom,
      total: total,
      wantedTotal: wantedTotal,
      approxBytes: total * AVG_TILE_BYTES,
    };
  }
  function planTiles(plan) {
    var tiles = [];
    for (var z = plan.minZoom; z <= plan.maxZoom; z++) {
      var r = tileRange(z);
      for (var x = r.xMin; x <= r.xMax; x++) {
        for (var y = r.yMin; y <= r.yMax; y++) tiles.push({ x: x, y: y, z: z });
      }
    }
    return tiles;
  }
  // sw.js tileKey() jaisi canonical key: subdomain hamesha mt0.
  function canonicalKey(t) {
    return 'https://mt0.google.com/vt?lyrs=m&x=' + t.x + '&y=' + t.y + '&z=' + t.z;
  }
  function fetchUrl(t) {
    // Asal request chaar subdomains par baant dein; SW canonical key par
    // cache karega, is liye baad mein kisi bhi subdomain se hit milega.
    return 'https://mt' + ((t.x + t.y) % 4) + '.google.com/vt?lyrs=m&x=' + t.x + '&y=' + t.y + '&z=' + t.z;
  }
  function fmtBytes(n) {
    if (!n) return '0 MB';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }
  function fmtNum(n) {
    return Number(n).toLocaleString('en-US');
  }

  // Node test hook — browser mein module nahi hota.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      BBOX: BBOX, buildPlan: buildPlan, planTiles: planTiles,
      canonicalKey: canonicalKey, tileRange: tileRange, rangeCount: rangeCount,
      TILE_CACHE: TILE_CACHE, MAX_PLAN_TILES: MAX_PLAN_TILES,
    };
    return;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var plan = buildPlan();
  var downloading = false;
  var abortCtl = null;
  var cachedPlanCount = null; // plan ki kitni tiles cache mein hain
  var totalCached = null; // poori tile cache ki entries

  function $(id) { return document.getElementById(id); }
  function toast(msg) {
    if (typeof window.toast === 'function') window.toast(msg);
  }

  function planText() {
    var per = plan.perZoom.map(function (p) { return 'z' + p.z + ': ' + fmtNum(p.count); }).join(' · ');
    var text =
      'Karachi zoom ' + plan.minZoom + '–' + plan.maxZoom + ' · kul ' + fmtNum(plan.total) +
      ' tiles (' + per + ') · takreeban ' + fmtBytes(plan.approxBytes) + ' data.';
    if (plan.maxZoom < plan.wantedMaxZoom) {
      text +=
        ' Zoom ' + plan.wantedMaxZoom + ' shamil karne se ' + fmtNum(plan.wantedTotal) +
        ' tiles banti hain — bohat zyada, is liye plan zoom ' + plan.maxZoom +
        ' tak hai. Us se zyada zoom par cached tile ka hissa bara karke dikhega (thoda dhundla).';
    }
    return text;
  }

  function renderStatus(extra) {
    var planEl = $('pm-offline-plan');
    if (planEl) planEl.textContent = planText();
    var statusEl = $('pm-offline-status');
    if (statusEl) {
      var base;
      if (!('caches' in window)) {
        base = 'Is browser mein Cache API nahi hai — offline map download nahi ho sakta.';
      } else if (cachedPlanCount == null) {
        base = 'Cache check ho raha hai…';
      } else if (cachedPlanCount >= plan.total) {
        base = 'Karachi offline map tayyar hai: ' + fmtNum(cachedPlanCount) + '/' + fmtNum(plan.total) +
          ' tiles cache mein hain. Net band ho tab bhi map chalega.';
      } else if (cachedPlanCount > 0) {
        base = 'Adhoora download: ' + fmtNum(cachedPlanCount) + '/' + fmtNum(plan.total) +
          ' tiles cache mein hain. Dobara download dabayein — sirf baaki tiles aayengi.';
      } else {
        base = 'Abhi koi offline tile download nahi hui. Net band ho to jo map pehle dekha tha sirf wohi hissa cache se chalega, baaki jagah OFFLINE placeholder aayega.';
      }
      if (totalCached != null && cachedPlanCount != null) {
        base += ' Poori tile cache: ' + fmtNum(totalCached) + ' tiles, takreeban ' +
          fmtBytes(totalCached * AVG_TILE_BYTES) + ' (cap 3,500 tiles / ~96 MB, purani khud saaf hoti hain).';
      }
      statusEl.textContent = extra ? base + ' ' + extra : base;
    }
    renderBadge();
  }

  function renderBadge() {
    var badge = $('pm-offline-badge');
    if (!badge) return;
    var online = navigator.onLine;
    if (online) {
      badge.style.display = 'none';
      return;
    }
    badge.style.display = 'block';
    badge.textContent = cachedPlanCount
      ? 'Offline — cached map chal raha hai (' + fmtNum(cachedPlanCount) + ' Karachi tiles)'
      : 'Offline — map cache khaali hai, Profile se offline map download karein';
  }

  function refreshStats() {
    if (!('caches' in window)) { renderStatus(); return Promise.resolve(); }
    return caches.open(TILE_CACHE).then(function (cache) {
      return cache.keys();
    }).then(function (keys) {
      totalCached = keys.length;
      var have = {};
      keys.forEach(function (k) { have[k.url] = true; });
      var tiles = planTiles(plan);
      var n = 0;
      tiles.forEach(function (t) { if (have[canonicalKey(t)]) n++; });
      cachedPlanCount = n;
      renderStatus();
    }).catch(function () { renderStatus(); });
  }

  function ensureServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return Promise.reject(new Error('Is browser mein service worker nahi hai — offline map nahi chalega.'));
    }
    if (navigator.serviceWorker.controller) return Promise.resolve();
    // Pehli visit par SW register hota hai magar page ko control nahi karta;
    // us haal mein tile fetch SW se guzregi hi nahi aur cache khaali rahega.
    // Controller milne ka intezar karein, na mile to saaf bata dein.
    return navigator.serviceWorker.ready.then(function () {
      if (navigator.serviceWorker.controller) return;
      return new Promise(function (resolve, reject) {
        var timer = setTimeout(function () {
          reject(new Error('Offline system abhi tayyar nahi — page ek dafa reload karke phir download karein.'));
        }, 4000);
        navigator.serviceWorker.addEventListener('controllerchange', function onChange() {
          clearTimeout(timer);
          navigator.serviceWorker.removeEventListener('controllerchange', onChange);
          resolve();
        });
      });
    });
  }

  function setProgress(done, total, failed) {
    var wrap = $('pm-offline-progress-wrap');
    var bar = $('pm-offline-progress-bar');
    var label = $('pm-offline-progress-label');
    if (wrap) wrap.style.display = total > 0 ? 'block' : 'none';
    var pct = total > 0 ? Math.round((done / total) * 100) : 0;
    if (bar) bar.style.width = pct + '%';
    if (label) {
      label.textContent = fmtNum(done) + ' / ' + fmtNum(total) + ' tiles (' + pct + '%)' +
        (failed ? ' · ' + fmtNum(failed) + ' fail' : '');
    }
  }

  function setButtons() {
    var dl = $('pm-offline-download');
    var cancel = $('pm-offline-cancel');
    var clear = $('pm-offline-clear');
    if (dl) {
      dl.disabled = downloading;
      dl.textContent = downloading
        ? 'Download ho raha hai…'
        : 'Offline map download karein (Karachi)';
    }
    if (cancel) cancel.style.display = downloading ? '' : 'none';
    if (clear) clear.disabled = downloading;
  }

  window.pmOfflineDownload = function () {
    if (downloading) return;
    if (!navigator.onLine) {
      toast('Net band hai — offline map download ke liye pehle internet on karein');
      renderStatus('Download net ke baghair nahi ho sakta.');
      return;
    }
    downloading = true;
    abortCtl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    setButtons();
    ensureServiceWorker()
      .then(function () {
        // Browser quota dabao mein cache ura sakta hai; persistent storage
        // mangne se download kiya map zyada mehfooz rehta hai (best-effort).
        if (navigator.storage && navigator.storage.persist) {
          return navigator.storage.persist().catch(function () {});
        }
      })
      .then(function () { return caches.open(TILE_CACHE); })
      .then(function (cache) { return cache.keys(); })
      .then(function (keys) {
        var have = {};
        keys.forEach(function (k) { have[k.url] = true; });
        var missing = planTiles(plan).filter(function (t) { return !have[canonicalKey(t)]; });
        var total = missing.length;
        var done = 0;
        var failed = 0;
        var idx = 0;
        setProgress(0, total, 0);
        if (total === 0) {
          toast('Karachi offline map pehle se poora download hai');
          return null;
        }
        toast(fmtNum(total) + ' tiles download ho rahi hain — WiFi par behtar hai');
        function worker() {
          if (idx >= missing.length) return Promise.resolve();
          var t = missing[idx++];
          var opts = { mode: 'no-cors', credentials: 'omit' };
          if (abortCtl) opts.signal = abortCtl.signal;
          // Fetch SW se guzregi: SW canonical key par cache karega. Opaque
          // response mein success/fail nazar nahi aata, is liye aakhir mein
          // cache gin kar asal tadaad batate hain (neeche refreshStats).
          return fetch(fetchUrl(t), opts)
            .catch(function () { failed++; })
            .then(function () {
              done++;
              if (done % 10 === 0 || done === total) setProgress(done, total, failed);
              if (abortCtl && abortCtl.signal.aborted) return;
              return worker();
            });
        }
        var workers = [];
        for (var i = 0; i < CONCURRENCY; i++) workers.push(worker());
        return Promise.all(workers).then(function () {
          return { done: done, total: total, failed: failed };
        });
      })
      .then(function (result) {
        downloading = false;
        setButtons();
        return refreshStats().then(function () {
          if (!result) { setProgress(0, 0, 0); return; }
          var cancelled = abortCtl && abortCtl.signal.aborted;
          if (cancelled) {
            toast('Download ruk gaya — jitni tiles aa gayin woh cache mein mehfooz hain');
            renderStatus('Download roka gaya tha; dobara dabane se baaki tiles aayengi.');
          } else if (cachedPlanCount >= plan.total) {
            toast('Karachi offline map tayyar hai — net band ho tab bhi map chalega');
          } else {
            toast('Download khatam, magar kuch tiles nahi aayen — dobara try karein');
            renderStatus('Kuch tiles fail huin; dobara download dabane se sirf wohi dobara aayengi.');
          }
          setProgress(0, 0, 0);
          // SW ko size/entry cap ki safai ka keh dein.
          if (navigator.serviceWorker.controller) {
            navigator.serviceWorker.controller.postMessage({ type: 'PM_TILE_TRIM' });
          }
        });
      })
      .catch(function (err) {
        downloading = false;
        setButtons();
        setProgress(0, 0, 0);
        toast(err && err.message ? err.message : 'Offline download fail ho gaya');
        renderStatus(err && err.message ? err.message : '');
      });
  };

  window.pmOfflineCancel = function () {
    if (abortCtl) abortCtl.abort();
  };

  window.pmOfflineClear = function () {
    if (downloading) return;
    if (!('caches' in window)) return;
    if (!window.confirm('Offline map cache saaf kar dein? Download ki hui saari tiles ur jayengi, net band ho to map nahi chalega.')) return;
    caches.delete(TILE_CACHE).then(function () {
      cachedPlanCount = 0;
      totalCached = 0;
      renderStatus('Cache saaf ho gayi.');
      toast('Offline map cache saaf ho gayi');
    }).catch(function () {
      toast('Cache saaf nahi ho saki');
    });
  };

  window.pmOfflineRefresh = refreshStats;
  // ui.js updateNet() yahan khabar deta hai; browser events bhi sunte hain.
  window.pmOfflineNetChanged = function () {
    renderBadge();
    if (!navigator.onLine) refreshStats();
  };
  window.addEventListener('online', window.pmOfflineNetChanged);
  window.addEventListener('offline', window.pmOfflineNetChanged);

  renderStatus();
  refreshStats();
})();
