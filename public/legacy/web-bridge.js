// PathMate PWA — Android native bridge ka web version.
// UI wohi hai jo Android app mein hai; yahan har Android.* call ka
// browser equivalent hai (geolocation, speechSynthesis, battery API).
(function () {
  var gpsWatch = null;
  var batteryPct = -1;
  if (navigator.getBattery) {
    navigator.getBattery().then(function (b) {
      var upd = function () { batteryPct = Math.round(b.level * 100); };
      upd(); b.addEventListener('levelchange', upd);
    }).catch(function () {});
  }
  function toastSafe(m) { if (window.toast) window.toast(m); }

  window.Android = {
    // ---- session / profile (localStorage, asal user web-overrides API se lata hai) ----
    hasSession: function () { return !!localStorage.getItem('pm_token'); },
    getProfile: function () {
      try { return localStorage.getItem('pm_user') || '{}'; } catch (e) { return '{}'; }
    },
    logout: function () {
      localStorage.removeItem('pm_token');
      localStorage.removeItem('pm_user');
    },
    getTrusted: function () {
      try { return (JSON.parse(localStorage.getItem('pm_user') || '{}').trusted) || ''; } catch (e) { return ''; }
    },
    saveTrusted: function (n) {
      try {
        var u = JSON.parse(localStorage.getItem('pm_user') || '{}');
        u.trusted = n; localStorage.setItem('pm_user', JSON.stringify(u));
      } catch (e) {}
      if (window.__pmSaveTrusted) window.__pmSaveTrusted(n);
    },

    // ---- GPS: browser geolocation -> window.onGps (Android jaisa callback) ----
    startGps: function () {
      if (!navigator.geolocation) { toastSafe('Is browser mein GPS nahi hai'); return; }
      if (gpsWatch != null) return;
      gpsWatch = navigator.geolocation.watchPosition(
        function (p) {
          if (window.onGps) window.onGps(p.coords.latitude, p.coords.longitude, p.coords.accuracy || 20, p.coords.heading || -1, p.coords.speed || 0);
        },
        function () { toastSafe('Location permission allow karein taake map aapko follow kare'); },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 }
      );
    },

    // ---- HTTP: fetch (CORS ke saath, OSRM/Nominatim waghera) ----
    httpGet: function (url, cbId) {
      fetch(url, { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.text(); })
        .then(function (t) { if (window.__httpCb && window.__httpCb[cbId]) window.__httpCb[cbId](t, null); })
        .catch(function (e) { if (window.__httpCb && window.__httpCb[cbId]) window.__httpCb[cbId](null, String(e)); });
    },

    isOnline: function () { return navigator.onLine; },
    getBattery: function () { return batteryPct; },

    // ---- Voice navigation: Web Speech API ----
    speak: function (text) {
      try {
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US'; u.rate = 0.95;
        var voices = speechSynthesis.getVoices();
        var en = voices.find(function (v) { return v.lang && v.lang.toLowerCase() === 'en-us'; })
          || voices.find(function (v) { return v.lang && v.lang.toLowerCase() === 'en-gb'; })
          || voices.find(function (v) { return v.lang && v.lang.toLowerCase().indexOf('en') === 0; });
        if (en) { u.voice = en; u.lang = en.lang; }
        speechSynthesis.speak(u);
      } catch (e) {}
    },
    stopSpeak: function () { try { speechSynthesis.cancel(); } catch (e) {} },
    setVoiceEnabled: function (on) { try { localStorage.setItem('pm_voice_nav', on ? '1' : '0'); } catch (e) {} },
    getVoiceEnabled: function () { try { return localStorage.getItem('pm_voice_nav') !== '0'; } catch (e) { return true; } },
    startVoice: function () {
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { if (window.__voiceCb) window.__voiceCb('', 'Is browser mein voice search nahi hai — naam likh kar search karein', true); return; }
      var rec = new SR();
      rec.lang = 'ur-PK'; rec.interimResults = false;
      rec.onresult = function (e) { if (window.__voiceCb) window.__voiceCb(e.results[0][0].transcript, null, true); };
      rec.onerror = function () { if (window.__voiceCb) window.__voiceCb('', 'Awaz samajh nahi aayi — dobara bolein', true); };
      rec.start();
    },

    // ---- Share / copy / links ----
    copyText: function (t) {
      if (navigator.clipboard) navigator.clipboard.writeText(t).catch(function () {});
    },
    shareText: function (t) {
      if (navigator.share) navigator.share({ text: t }).catch(function () {});
      else if (navigator.clipboard) { navigator.clipboard.writeText(t); toastSafe('Share text copy ho gaya'); }
    },
    openUrl: function (u) { window.open(u, '_blank', 'noopener'); },
    openWhatsApp: function (number, text) {
      var n = String(number || '').replace(/[^0-9]/g, '');
      window.open('https://wa.me/' + n + '?text=' + encodeURIComponent(text || ''), '_blank', 'noopener');
    },
    openSmsComposer: function (number, text) {
      window.location.href = 'sms:' + number + '?&body=' + encodeURIComponent(text || '');
    },

    // ---- Web par SMS/Radio nahi hota — saaf batao, fake success kabhi nahi ----
    sendSms: function () { if (window.onSmsStatus) window.onSmsStatus('failed', 'Web par SMS nahi jata — public live link share karein', '', 0, false); },
    sendLocationSms: function () { if (window.onSmsStatus) window.onSmsStatus('failed', 'Web par SMS nahi jata — public live link share karein', '', 0, false); },
    retrySms: function () {},
    requestSmsPermission: function () { if (window.onSmsPermission) window.onSmsPermission(false); },
    getSmsInfo: function () { return JSON.stringify({ web: true, sms: false }); },
    setSim: function () {},
    getRadioInfo: function () { return JSON.stringify({ web: true, advertising: false, scanning: false }); },
    setRadioBroadcast: function () { toastSafe('Radio Packet Mode sirf Android app mein hai — web par public live link use karein'); },
    setRadioScan: function () {},
    setRadioRelay: function () {},
    setRadioCodes: function () {},
    radioSos: function () { toastSafe('SOS radio sirf Android app mein hai — web par live link share karein'); },

    // ---- Tracking: web par location backend share session ko jati hai ----
    startTracking: function () { if (window.__pmStartWebTracking) window.__pmStartWebTracking(); },
    stopTracking: function () { if (window.__pmStopWebTracking) window.__pmStopWebTracking(); },
    setKeepScreenOn: function (on) {
      if (on && navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () {});
    },

    // ---- Pins/cache: asal data API se web-overrides lata hai ----
    getPins: function () { return window.__pmPinsCache || '[]'; },
    addPin: function (type, label, lat, lng) { if (window.__pmAddPin) window.__pmAddPin(type, label, lat, lng); },
    cacheRoute: function (json) { try { localStorage.setItem('pm_cached_route', json); } catch (e) {} },
    getCachedRoute: function () { try { return localStorage.getItem('pm_cached_route') || ''; } catch (e) { return ''; } },

    // Auth asal mein web-overrides ke async API functions karte hain.
    login: function () { return JSON.stringify({ ok: false, error: 'Web login load ho raha hai' }); },
    signup: function () {},
    verifyOtp: function () { return JSON.stringify({ ok: false, error: 'Web verify load ho raha hai' }); },
    resendOtp: function () {},
    forgot: function () {},
    resetPassword: function () { return JSON.stringify({ ok: false, error: 'Web reset load ho raha hai' }); },
  };

  window.addEventListener('online', function () { if (window.onNetChange) window.onNetChange(); });
  window.addEventListener('offline', function () { if (window.onNetChange) window.onNetChange(); });
})();
