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

  // ---- Permission pehle samjhao, phir mango ----
  // Browser ka achanak prompt log "Block" kar dete hain. Pehle apni
  // zuban mein wajah batao, user khud "Allow karein" dabaye tab hi
  // asal browser permission mangi jati hai. "Abhi nahi" par 30 second
  // tak dobara tang nahi karte.
  var permSnooze = {};
  function explainPermission(kind, title, body, allowLabel, onAllow, onDecline) {
    if (document.getElementById('pm-perm-banner')) return;
    var wrap = document.createElement('div');
    wrap.id = 'pm-perm-banner';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', title);
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:flex-end;justify-content:center;background:rgba(4,10,22,.66);padding:18px;box-sizing:border-box';
    var card = document.createElement('div');
    card.style.cssText = 'background:#0D1E38;border:1px solid #2A4A7F;border-radius:18px;padding:22px;max-width:440px;width:100%;box-sizing:border-box;font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#EDF2FA;box-shadow:0 24px 60px rgba(0,0,0,.5)';
    var h = document.createElement('div');
    h.textContent = title;
    h.style.cssText = 'font-size:19px;font-weight:800;line-height:1.35;margin-bottom:10px';
    var b = document.createElement('div');
    b.textContent = body;
    b.style.cssText = 'color:#B9CBE6;font-size:15px;line-height:1.65;margin-bottom:20px';
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap';
    var allow = document.createElement('button');
    allow.type = 'button';
    allow.textContent = allowLabel;
    allow.style.cssText = 'flex:1 1 160px;min-height:52px;background:#FFC400;color:#10182B;border:0;border-radius:12px;font-weight:800;font-size:15.5px;cursor:pointer;font-family:inherit';
    var later = document.createElement('button');
    later.type = 'button';
    later.textContent = 'Abhi nahi';
    later.style.cssText = 'flex:1 1 120px;min-height:52px;background:transparent;color:#FFC400;border:1.5px solid #FFC400;border-radius:12px;font-weight:800;font-size:15.5px;cursor:pointer;font-family:inherit';
    allow.onclick = function () { wrap.remove(); onAllow(); };
    later.onclick = function () {
      permSnooze[kind] = Date.now();
      wrap.remove();
      if (onDecline) onDecline();
    };
    row.appendChild(allow);
    row.appendChild(later);
    card.appendChild(h);
    card.appendChild(b);
    card.appendChild(row);
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    allow.focus();
  }
  function permSnoozed(kind) {
    return permSnooze[kind] && Date.now() - permSnooze[kind] < 30000;
  }
  // Permission ki haalat: granted par seedha shuru, denied par settings
  // ki hidayat, prompt par pehle explainer. API na ho to session mein
  // ek dafa explainer, phir seedha.
  function withPermission(kind, title, body, allowLabel, begin, onDecline, deniedMsg) {
    var flag = 'pm_perm_' + kind;
    function explain() {
      if (permSnoozed(kind)) { if (onDecline) onDecline(); return; }
      explainPermission(kind, title, body, allowLabel, function () {
        try { sessionStorage.setItem(flag, '1'); } catch (e) {}
        begin();
      }, onDecline);
    }
    var queried = false;
    if (navigator.permissions && navigator.permissions.query) {
      try {
        queried = true;
        navigator.permissions.query({ name: kind }).then(function (st) {
        if (st.state === 'granted') begin();
        else if (st.state === 'denied') { toastSafe(deniedMsg); if (onDecline) onDecline(); }
        else explain();
        }).catch(function () {
          var seen = false;
          try { seen = sessionStorage.getItem(flag) === '1'; } catch (e) {}
          if (seen) begin(); else explain();
        });
      } catch (e) { queried = false; }
    }
    if (!queried) {
      var seen2 = false;
      try { seen2 = sessionStorage.getItem(flag) === '1'; } catch (e) {}
      if (seen2) begin(); else explain();
    }
  }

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
      function begin() {
        if (gpsWatch != null) return;
        gpsWatch = navigator.geolocation.watchPosition(
          function (p) {
            if (window.onGps) window.onGps(p.coords.latitude, p.coords.longitude, p.coords.accuracy || 20, p.coords.heading || -1, p.coords.speed || 0);
          },
          function (err) {
            if (err && err.code === 1) toastSafe('Location band hai — browser settings mein is site ke liye Location allow karein, phir map aapko follow karega');
            else if (err && err.code === 3) toastSafe('GPS signal slow hai — khuli jagah par kharay hon, location khud aa jayegi');
            else toastSafe('Location abhi nahi mil rahi — GPS on karke dobara try karein');
          },
          { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 }
        );
      }
      withPermission(
        'geolocation',
        'Location kyun chahiye?',
        'PathMate aap ki location se mehfooz rasta banata hai aur map ko aap ke saath chalata hai. Location sirf tab family ko jati hai jab aap khud tracking on karein — rasta dekhne se kahin share nahi hoti.',
        'Location allow karein',
        begin,
        function () { toastSafe('Theek hai — bina location ke rasta nahi banega. Jab chahiye ho, route dobara mangwayein'); },
        'Location band hai — browser settings mein is site ke liye Location allow karein'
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

    // ---- Voice navigation: Web Speech API (v30 fix) ----
    // Chrome bugs: voices async load hoti hain (getVoices pehle khali),
    // lambi utterance par synthesis pause ho jati hai (resume interval),
    // cancel()+speak() foran karne se kabhi khamoshi. Queue tartib se.
    _voicesReady: false,
    _speakQueue: [],
    _speaking: false,
    _pickVoice: function () {
      var voices = [];
      try { voices = speechSynthesis.getVoices() || []; } catch (e) {}
      return voices.find(function (v) { return v.lang && v.lang.toLowerCase() === 'en-us'; })
        || voices.find(function (v) { return v.lang && v.lang.toLowerCase() === 'en-gb'; })
        || voices.find(function (v) { return v.lang && v.lang.toLowerCase().indexOf('en') === 0; })
        || null;
    },
    _drainSpeak: function () {
      var self = window.Android;
      if (self._speaking || !self._speakQueue.length) return;
      if (!('speechSynthesis' in window)) { self._speakQueue = []; return; }
      var text = self._speakQueue.shift();
      self._speaking = true;
      try {
        var u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US'; u.rate = 0.95; u.volume = 1;
        var en = self._pickVoice();
        if (en) { u.voice = en; u.lang = en.lang; }
        var resumeTimer = setInterval(function () {
          try { if (speechSynthesis.paused) speechSynthesis.resume(); } catch (e) {}
        }, 5000);
        var done = function () {
          clearInterval(resumeTimer);
          self._speaking = false;
          self._drainSpeak();
        };
        u.onend = done; u.onerror = done;
        speechSynthesis.resume();
        speechSynthesis.speak(u);
      } catch (e) { self._speaking = false; self._drainSpeak(); }
    },
    speak: function (text) {
      if (!text) return;
      if (!('speechSynthesis' in window)) { toastSafe('Is browser mein voice nahi hai'); return; }
      var self = window.Android;
      if (self._speakQueue.length >= 4) self._speakQueue.shift();
      self._speakQueue.push(String(text));
      // Voices abhi load nahi huin to onvoiceschanged par drain hoga,
      // lekin pehli utterance default voice se bhi bol do (khamoshi se behtar)
      self._drainSpeak();
    },
    testVoice: function () {
      try { localStorage.setItem('pm_voice_nav', '1'); } catch (e) {}
      window.Android.stopSpeak();
      window.Android.speak('PathMate voice navigation is working. In two hundred meters, turn right.');
      var en = window.Android._pickVoice();
      return JSON.stringify({ ready: !!en, langMissing: !en, volume: 1, maxVolume: 1, enabled: true, web: true });
    },
    stopSpeak: function () {
      window.Android._speakQueue = [];
      window.Android._speaking = false;
      try { speechSynthesis.cancel(); } catch (e) {}
    },
    setVoiceEnabled: function (on) { try { localStorage.setItem('pm_voice_nav', on ? '1' : '0'); } catch (e) {} },
    getVoiceEnabled: function () { try { return localStorage.getItem('pm_voice_nav') !== '0'; } catch (e) { return true; } },
    startVoice: function () {
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { if (window.__voiceCb) window.__voiceCb('', 'Is browser mein voice search nahi hai — naam likh kar search karein', true); return; }
      withPermission(
        'microphone',
        'Mic kyun chahiye?',
        'Mic sirf jagah ka naam sunne ke liye hai — maslan "Dolmen Mall". Awaaz record ya save nahi hoti, sirf naam search box mein likha jata hai.',
        'Mic allow karein',
        function () { window.Android._beginVoice(SR); },
        function () { if (window.__voiceCb) window.__voiceCb('', 'Mic band rakha hai — jagah ka naam likh kar search karein', true); },
        'Mic band hai — browser settings mein is site ke liye Microphone allow karein'
      );
    },
    _beginVoice: function (SR) {
      toastSafe('Sun rahe hain… jagah ka naam bolein, maslan: Dolmen Mall');
      var rec = new SR();
      rec.lang = 'ur-PK'; rec.interimResults = true; rec.maxAlternatives = 3;
      rec.onresult = function (e) {
        var r = e.results[e.results.length - 1];
        if (window.__voiceCb) window.__voiceCb(r[0].transcript, null, !!r.isFinal);
      };
      rec.onerror = function (e) {
        var msg = 'Awaz samajh nahi aayi — qareeb se dobara bolein';
        if (e && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) msg = 'Mic permission nahi mili — browser settings se microphone allow karein';
        else if (e && e.error === 'network') msg = 'Voice search ke liye internet chahiye — net on karke dobara try karein';
        else if (e && e.error === 'no-speech') msg = 'Koi awaaz nahi suni — mic dabaa kar foran bolein';
        else if (e && e.error === 'language-not-supported' && rec.lang !== 'en-US') {
          rec.lang = 'en-US'; try { rec.start(); return; } catch (err) {}
        }
        if (window.__voiceCb) window.__voiceCb('', msg, true);
      };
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
