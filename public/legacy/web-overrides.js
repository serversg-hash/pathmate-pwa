// PathMate PWA — REST API wiring (Next.js backend + MongoDB).
// Android UI ke auth/report/family functions yahan asal API se judte hain.
// Nayi functionality: public live link — viewer ko app/login ki zaroorat nahi,
// woh /live/CODE website par live location dekhta hai.
(function () {
  function token() { return localStorage.getItem('pm_token') || ''; }
  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (token()) opts.headers.Authorization = 'Bearer ' + token();
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: 'Server jawab nahi de raha' }; })
        .then(function (d) { if (!r.ok && d.ok !== true) throw new Error(d.error || 'Request fail'); return d; });
    });
  }
  function saveSession(d) {
    if (d.token) localStorage.setItem('pm_token', d.token);
    if (d.user) localStorage.setItem('pm_user', JSON.stringify(d.user));
  }

  // ---------- Auth (async API versions) ----------
  window.doLogin = function () {
    var em = document.getElementById('li-email').value.trim();
    var pw = document.getElementById('li-pass').value;
    if (!em || !pw) { toast('Email aur password likhein'); return; }
    toast('Login ho raha hai…');
    api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: em, password: pw }) })
      .then(function (d) { saveSession(d); toast('Welcome to PathMate! Session 5 din valid hai.'); enterApp(); })
      .catch(function (e) { toast(e.message); });
  };
  window.doSignup = function () {
    var name = document.getElementById('su-name').value.trim();
    var em = document.getElementById('su-email').value.trim();
    var ph = document.getElementById('su-phone').value.trim();
    var pw = document.getElementById('su-pass').value;
    var pw2 = document.getElementById('su-pass2').value;
    if (!name || em.indexOf('@') < 0 || !ph || !pw) { toast('Saari details sahi likhein'); return; }
    if (pw !== pw2) { toast('Password match nahi ho raha'); return; }
    if (!document.getElementById('su-consent').checked) { toast('Consent checkbox par tick karein'); return; }
    if (ph.indexOf('+') !== 0) ph = '+92' + ph.replace(/^0/, '');
    toast('OTP bhej rahe hain…');
    api('/api/auth/signup', { method: 'POST', body: JSON.stringify({ name: name, email: em, phone: ph, password: pw }) })
      .then(function (d) { window.onSignupResult(true, d.message || 'OTP email par bhej diya hai', em); })
      .catch(function (e) { toast(e.message); });
  };
  window.resendOtp = function () {
    if (!window.pendingEmail && typeof pendingEmail === 'undefined') return;
    var em = typeof pendingEmail !== 'undefined' ? pendingEmail : window.pendingEmail;
    toast('OTP dobara bhej rahe hain…');
    api('/api/auth/resend-otp', { method: 'POST', body: JSON.stringify({ email: em }) })
      .then(function (d) { toast(d.message); startOtpTimer(); })
      .catch(function (e) { toast(e.message); });
  };
  window.doVerifyOtp = function () {
    var code = '';
    document.querySelectorAll('#otp-boxes input').forEach(function (i) { code += i.value; });
    if (code.length < 6) { toast('6-digit code likhein'); return; }
    var em = typeof pendingEmail !== 'undefined' ? pendingEmail : window.pendingEmail;
    api('/api/auth/verify-otp', { method: 'POST', body: JSON.stringify({ email: em, code: code }) })
      .then(function (d) { saveSession(d); toast('Email verify ho gayi! Welcome to PathMate'); enterApp(); })
      .catch(function (e) { toast(e.message); });
  };
  window.doForgot = function () {
    var em = document.getElementById('fp-email').value.trim();
    if (em.indexOf('@') < 0) { toast('Sahi email likhein'); return; }
    pendingEmail = em;
    toast('Reset code bhej rahe hain…');
    api('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email: em }) })
      .then(function (d) { window.onForgotResult(true, d.message); })
      .catch(function (e) { toast(e.message); });
  };
  window.doReset = function () {
    api('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email: pendingEmail, code: document.getElementById('fp-otp').value.trim(), newPassword: document.getElementById('fp-newpass').value }),
    })
      .then(function () { toast('Password reset ho gaya! Ab login karein'); show('scr-login'); })
      .catch(function (e) { toast(e.message); });
  };

  // ---------- Report pins: backend se ----------
  window.loadPins = function () {
    api('/api/reports')
      .then(function (d) {
        pins = d.pins || [];
        window.__pmPinsCache = JSON.stringify(pins);
        renderPins();
        var pc = document.getElementById('pin-count');
        if (pc) pc.textContent = pins.length + ' safe pins map par';
      })
      .catch(function () { pins = []; renderPins(); });
  };
  window.__pmAddPin = function (type, label, lat, lng) {
    api('/api/reports', { method: 'POST', body: JSON.stringify({ type: type, label: label, lat: lat, lng: lng }) })
      .then(function () { window.loadPins(); })
      .catch(function (e) { toast(e.message); });
  };
  window.__pmSaveTrusted = function (n) {
    api('/api/profile', { method: 'PATCH', body: JSON.stringify({ trusted: n }) }).catch(function () {});
  };

  // ---------- PUBLIC LIVE LINK (nayi functionality) ----------
  // Tracking ON -> backend share session banta hai -> /live/CODE public link.
  // Viewer bina app, bina login website par live location dekhta hai.
  var shareCode = localStorage.getItem('pm_share_code') || '';
  var shareTimer = null;

  // Ek hi code har jagah: screen par dikhne wala family code hi public
  // link ka code hai. shareCode set ho to waveCode/display usi par sync.
  function syncFamilyCode(code) {
    if (!code) return;
    shareCode = code;
    try {
      localStorage.setItem('pm_share_code', code);
      localStorage.setItem('pm_wave_code', code);
    } catch (e) {}
    try { waveCode = code; } catch (e) {}
    var el = document.getElementById('wave-code');
    if (el) el.textContent = code;
  }
  function publicLinkBox() {
    var card = document.getElementById('waves-card');
    if (!card) return null;
    var box = document.getElementById('pm-public-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'pm-public-box';
      box.className = 'pm-public-link-box';
      // Code wali row ke foran baad, Join row se pehle — full-width section.
      // (Pehle ye .waves-code flex row ke andar ghus jata tha, is liye
      // right side par overlap/float karta tha.)
      var join = card.querySelector('.waves-join');
      if (join) card.insertBefore(box, join);
      else card.appendChild(box);
    }
    return box;
  }
  function renderPublicBox() {
    var box = publicLinkBox();
    if (!box) return;
    if (!shareCode) {
      box.innerHTML = '<div class="t">Public Live Link</div>' +
        '<div class="u">Tracking ON karein — ek public link banega. Ghar walay bina app, bina login website par aapki live location dekh sakenge.</div>';
      return;
    }
    syncFamilyCode(shareCode);
    var url = location.origin + '/live/' + shareCode;
    box.innerHTML = '<div class="t">Public Live Link — bina login chalega</div>' +
      '<div class="u" title="' + url + '">' + url + '</div>' +
      '<div class="row"><button onclick="__pmCopyLiveLink()">Link Copy</button>' +
      '<button class="alt" onclick="__pmShareLiveLink()">Share</button></div>';
  }
  window.__pmCopyLiveLink = function () {
    navigator.clipboard.writeText(location.origin + '/live/' + shareCode);
    toast('Public live link copy ho gaya');
  };
  window.__pmShareLiveLink = function () {
    var url = location.origin + '/live/' + shareCode;
    var text = 'Meri live location PathMate par dekhein (bina login): ' + url;
    if (navigator.share) navigator.share({ title: 'PathMate Live', text: text, url: url }).catch(function () {});
    else { navigator.clipboard.writeText(text); toast('Share text copy ho gaya'); }
  };

  function pushLocation() {
    if (!shareCode || typeof myPos === 'undefined' || !myPos) return;
    var eta = null;
    try {
      if (typeof routes !== 'undefined' && routes && routes.length && routes[selectedRoute]) eta = Math.round(routes[selectedRoute].dur / 60);
    } catch (e) {}
    api('/api/family/location', {
      method: 'POST',
      body: JSON.stringify({
        code: shareCode, lat: myPos.lat, lng: myPos.lng,
        battery: window.Android ? Android.getBattery() : -1,
        etaMinutes: eta, mode: typeof transport !== 'undefined' ? transport : 'walk',
        destination: (typeof dest !== 'undefined' && dest && dest.name) || '',
      }),
    }).catch(function () {});
  }

  window.__pmStartWebTracking = function () {
    renderPublicBox();
    var begin = function () {
      pushLocation();
      clearInterval(shareTimer);
      shareTimer = setInterval(pushLocation, 10000); // har 10 second live update
      renderPublicBox();
      toast('Public live link tayyar hai — ghar walon ko bhejein, login ki zaroorat nahi');
    };
    // Screen wala family code hi backend ko bhejo taake public link ka
    // code wohi ho jo user ko dikh raha hai (mismatch khatam).
    var wanted = shareCode || (typeof waveCode !== 'undefined' ? waveCode : '');
    api('/api/family/share', { method: 'POST', body: JSON.stringify({ hours: 24, code: wanted }) })
      .then(function (d) {
        syncFamilyCode(d.code);
        begin();
      })
      .catch(function (e) {
        if (shareCode) { begin(); return; }
        toast(e.message);
      });
  };
  window.__pmStopWebTracking = function () {
    clearInterval(shareTimer);
    shareTimer = null;
  };

  // Family code share bhi ab public link deta hai
  var origShareWave = window.shareWaveCode;
  window.shareWaveCode = function () {
    if (shareCode) { window.__pmShareLiveLink(); return; }
    if (origShareWave) origShareWave();
    toast('Tracking ON karein to public live link bhi ban jayega');
  };

  // ---------- Boot ----------
  window.__pmBoot = function (initialScreen) {
    renderPublicBox();
    // wavesInit (600ms) purana waveCode display kar sakta hai — us ke baad
    // dobara sync taake screen code = public link code rahe.
    setTimeout(renderPublicBox, 900);
    if (token()) {
      api('/api/auth/me')
        .then(function (d) {
          saveSession(d);
          if (initialScreen === 'profile') { enterApp(); navTo('profile'); }
          else enterApp();
        })
        .catch(function () {
          localStorage.removeItem('pm_token');
          show(initialScreen === 'signup' ? 'scr-signup' : 'scr-login');
        });
    } else {
      show(initialScreen === 'signup' ? 'scr-signup' : 'scr-login');
    }
  };
})();
