// PathMate PWA — REST API wiring (Next.js backend + MongoDB).
// Android UI ke auth/report/family functions yahan asal API se judte hain.
// Public live link: viewer ko app/login ki zaroorat nahi, /live/CODE khole.
// Production hardening: har button asal kaam kare ya saaf wajah bataye —
// web par SMS/Radio khud nahi chalta, is liye woh controls band + wajah ke
// saath hain, aur SOS/Reached/Report asal API se juday hain.
(function () {
  function token() { return localStorage.getItem('pm_token') || ''; }
  function $(id) { return document.getElementById(id); }
  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (token()) opts.headers.Authorization = 'Bearer ' + token();
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: 'Server jawab nahi de raha' }; })
        .then(function (d) { if (!r.ok && d.ok !== true) throw new Error(d.error || 'Request fail'); return d; });
    }).catch(function (e) {
      if (e instanceof TypeError) throw new Error('Internet nahi hai — connection check karke dobara try karein');
      throw e;
    });
  }
  function saveSession(d) {
    if (d.token) localStorage.setItem('pm_token', d.token);
    if (d.user) localStorage.setItem('pm_user', JSON.stringify(d.user));
  }
  function validEmail(em) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em); }
  function phoneDigits(v) { return String(v || '').replace(/[^0-9]/g, ''); }
  function validPhone(v) { var d = phoneDigits(v); return d.length >= 10 && d.length <= 15; }
  function normPhone(v) {
    var d = phoneDigits(v);
    if (d.indexOf('92') === 0 && d.length >= 12) return '+' + d;
    return '+92' + d.replace(/^0/, '');
  }
  // Button busy state: double-submit rokta hai, asal loading dikhata hai.
  function busy(btn, label) {
    if (!btn) return function () {};
    var orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = label;
    return function () { btn.disabled = false; btn.innerHTML = orig; };
  }
  function btnByOnclick(fn) {
    return document.querySelector('button[onclick^="' + fn + '"]');
  }

  // ---------- Auth (async API versions, validation + busy state) ----------
  window.doLogin = function () {
    var em = $('li-email').value.trim().toLowerCase();
    var pw = $('li-pass').value;
    if (!validEmail(em)) { toast('Sahi email likhein — maslan naam@email.com'); $('li-email').focus(); return; }
    if (!pw) { toast('Password likhein'); $('li-pass').focus(); return; }
    var done = busy(btnByOnclick('doLogin'), 'Login ho raha hai…');
    api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: em, password: pw }) })
      .then(function (d) { saveSession(d); toast('Welcome to PathMate! Session 5 din valid hai.'); enterApp(); })
      .catch(function (e) { toast(e.message); })
      .then(done);
  };
  window.doSignup = function () {
    var name = $('su-name').value.trim();
    var em = $('su-email').value.trim().toLowerCase();
    var ph = $('su-phone').value.trim();
    var pw = $('su-pass').value;
    var pw2 = $('su-pass2').value;
    if (name.length < 2) { toast('Apna poora naam likhein'); $('su-name').focus(); return; }
    if (!validEmail(em)) { toast('Sahi email likhein — maslan naam@email.com'); $('su-email').focus(); return; }
    if (!validPhone(ph)) { toast('Sahi mobile number likhein — maslan 300 1234567'); $('su-phone').focus(); return; }
    if (pw.length < 6) { toast('Password kam az kam 6 harf ka rakhein'); $('su-pass').focus(); return; }
    if (pw !== pw2) { toast('Password match nahi ho raha — dobara check karein'); $('su-pass2').focus(); return; }
    if (!$('su-consent').checked) { toast('Consent checkbox par tick karein'); return; }
    var done = busy(btnByOnclick('doSignup'), 'OTP bhej rahe hain…');
    api('/api/auth/signup', { method: 'POST', body: JSON.stringify({ name: name, email: em, phone: normPhone(ph), password: pw }) })
      .then(function (d) { window.onSignupResult(true, d.message || 'OTP email par bhej diya hai', em); })
      .catch(function (e) { toast(e.message); })
      .then(done);
  };
  window.resendOtp = function () {
    var em = typeof pendingEmail !== 'undefined' ? pendingEmail : window.pendingEmail;
    if (!em) { toast('Pehle signup karein — email nahi mila'); show('scr-signup'); return; }
    toast('OTP dobara bhej rahe hain…');
    api('/api/auth/resend-otp', { method: 'POST', body: JSON.stringify({ email: em }) })
      .then(function (d) { toast(d.message || 'OTP dobara bhej diya hai'); startOtpTimer(); })
      .catch(function (e) { toast(e.message); });
  };
  window.doVerifyOtp = function () {
    var code = '';
    document.querySelectorAll('#otp-boxes input').forEach(function (i) { code += i.value; });
    if (!/^[0-9]{6}$/.test(code)) { toast('6-digit code poora likhein'); return; }
    var em = typeof pendingEmail !== 'undefined' ? pendingEmail : window.pendingEmail;
    if (!em) { toast('Email nahi mila — signup dobara karein'); show('scr-signup'); return; }
    var done = busy(btnByOnclick('doVerifyOtp'), 'Verify ho raha hai…');
    api('/api/auth/verify-otp', { method: 'POST', body: JSON.stringify({ email: em, code: code }) })
      .then(function (d) { saveSession(d); toast('Email verify ho gayi! Welcome to PathMate'); enterApp(); })
      .catch(function (e) { toast(e.message); })
      .then(done);
  };
  window.doForgot = function () {
    var em = $('fp-email').value.trim().toLowerCase();
    if (!validEmail(em)) { toast('Sahi email likhein — maslan naam@email.com'); $('fp-email').focus(); return; }
    pendingEmail = em;
    var done = busy(btnByOnclick('doForgot'), 'Reset code bhej rahe hain…');
    api('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email: em }) })
      .then(function (d) { window.onForgotResult(true, d.message); var o = $('fp-otp'); if (o) o.focus(); })
      .catch(function (e) { toast(e.message); })
      .then(done);
  };
  window.doReset = function () {
    var code = $('fp-otp').value.trim();
    var pw = $('fp-newpass').value;
    if (!/^[0-9]{6}$/.test(code)) { toast('Email par aaya 6-digit reset code likhein'); $('fp-otp').focus(); return; }
    if (pw.length < 6) { toast('Naya password kam az kam 6 harf ka rakhein'); $('fp-newpass').focus(); return; }
    var done = busy(btnByOnclick('doReset'), 'Password reset ho raha hai…');
    api('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email: pendingEmail, code: code, newPassword: pw }),
    })
      .then(function () { toast('Password reset ho gaya! Ab login karein'); show('scr-login'); })
      .catch(function (e) { toast(e.message); })
      .then(done);
  };

  // Enter key = asal submit (form nahi hai, is liye khud jodna padta hai)
  function enterSubmits(ids, fn) {
    ids.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); fn(); }
      });
    });
  }
  function wireAuthKeys() {
    enterSubmits(['li-email', 'li-pass'], window.doLogin);
    enterSubmits(['su-name', 'su-email', 'su-phone', 'su-pass', 'su-pass2'], window.doSignup);
    enterSubmits(['fp-email'], window.doForgot);
    enterSubmits(['fp-otp', 'fp-newpass'], window.doReset);
    // OTP paste: poora code ek saath chipkayein, boxes khud bhar jayenge
    var boxes = document.querySelectorAll('#otp-boxes input');
    boxes.forEach(function (inp) {
      inp.addEventListener('paste', function (e) {
        e.preventDefault();
        var text = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/[^0-9]/g, '').slice(0, 6);
        boxes.forEach(function (b, i) { b.value = text[i] || ''; });
        if (text.length === 6) window.doVerifyOtp();
        else if (boxes[text.length]) boxes[text.length].focus();
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); window.doVerifyOtp(); }
      });
    });
    var fpOtp = $('fp-otp');
    if (fpOtp) fpOtp.addEventListener('input', function () { fpOtp.value = fpOtp.value.replace(/[^0-9]/g, '').slice(0, 6); });
  }

  // ---------- Profile edit (asal PATCH /api/profile) ----------
  function fillProfileForm() {
    var u = {};
    try { u = JSON.parse(localStorage.getItem('pm_user') || '{}'); } catch (e) {}
    if ($('pf-name')) $('pf-name').value = u.name || '';
    if ($('pf-phone')) $('pf-phone').value = String(u.phone || '').replace('+92', '');
    if ($('pf-trusted')) $('pf-trusted').value = String(u.trusted || u.trustedNumber || '').replace('+92', '');
    if ($('profile-version')) $('profile-version').textContent = 'Web (PWA)';
    if ($('profile-ver-chip')) $('profile-ver-chip').textContent = 'PWA';
  }
  window.__pmSaveProfile = function () {
    var name = $('pf-name').value.trim();
    var phone = $('pf-phone').value.trim();
    var trusted = $('pf-trusted').value.trim();
    if (name.length < 2) { toast('Naam kam az kam 2 harf ka likhein'); $('pf-name').focus(); return; }
    if (phone && !validPhone(phone)) { toast('Sahi phone number likhein — maslan 300 1234567'); $('pf-phone').focus(); return; }
    if (trusted && !validPhone(trusted)) { toast('Trusted contact ka sahi number likhein'); $('pf-trusted').focus(); return; }
    var done = busy($('btn-profile-save'), 'Save ho raha hai…');
    api('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        name: name,
        phone: phone ? normPhone(phone) : '',
        trusted: trusted ? normPhone(trusted) : '',
      }),
    })
      .then(function (d) {
        saveSession(d);
        if (typeof applyUserIdentity === 'function') applyUserIdentity(d.user);
        if (typeof loadProfile === 'function') loadProfile();
        fillProfileForm();
        toast('Profile save ho gaya');
      })
      .catch(function (e) { toast(e.message); })
      .then(done);
  };

  // ---------- Report pins: backend se, success sirf asal save ke baad ----------
  window.loadPins = function () {
    api('/api/reports')
      .then(function (d) {
        pins = d.pins || [];
        window.__pmPinsCache = JSON.stringify(pins);
        renderPins();
        var pc = $('pin-count');
        if (pc) pc.textContent = pins.length + ' safe pins map par';
      })
      .catch(function () { pins = []; renderPins(); });
  };
  window.__pmAddPin = function (type, label, lat, lng) {
    return api('/api/reports', { method: 'POST', body: JSON.stringify({ type: type, label: label, lat: lat, lng: lng }) })
      .then(function (d) { window.loadPins(); return d; });
  };
  // ui.js wala submitReport success pehle hi bol deta tha — web par asal
  // API jawab ke baad hi success, warna saaf error toast.
  window.submitReport = function () {
    if (typeof reportType === 'undefined' || reportType == null) { toast('Pehle category chunein'); return; }
    var pos = (typeof reportPos !== 'undefined' && reportPos) || (typeof myPos !== 'undefined' && myPos ? { lat: myPos.lat, lng: myPos.lng } : null);
    if (!pos) { toast('GPS nahi mila — map par tap karke jagah chunein'); return; }
    var cat = REPORT_CATS[reportType];
    var label = cat[1].replace('<br>', ' ') + ' — user report';
    toast('Report bhej rahe hain…');
    window.__pmAddPin(cat[0], label, pos.lat, pos.lng)
      .then(function () {
        toast('Report save ho gayi — map aur route scoring mein shamil hai');
        reportPos = null;
        if (typeof dest !== 'undefined' && dest && typeof routes !== 'undefined' && routes.length) scoreAndRenderRoutes();
        navTo('home');
      })
      .catch(function (e) { toast('Report save nahi hui: ' + e.message); });
  };
  window.__pmSaveTrusted = function (n) {
    api('/api/profile', { method: 'PATCH', body: JSON.stringify({ trusted: n }) }).catch(function () {});
  };

  // ---------- PUBLIC LIVE LINK ----------
  var shareCode = localStorage.getItem('pm_share_code') || '';
  var shareTimer = null;

  function syncFamilyCode(code) {
    if (!code) return;
    shareCode = code;
    try {
      localStorage.setItem('pm_share_code', code);
      localStorage.setItem('pm_wave_code', code);
    } catch (e) {}
    try { waveCode = code; } catch (e) {}
    var el = $('wave-code');
    if (el) el.textContent = code;
  }
  function publicLinkBox() {
    var card = $('waves-card');
    if (!card) return null;
    var box = $('pm-public-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'pm-public-box';
      box.className = 'pm-public-link-box';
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
    if (!shareCode) { toast('Pehle tracking ON karein — link tab banega'); return; }
    navigator.clipboard.writeText(location.origin + '/live/' + shareCode)
      .then(function () { toast('Public live link copy ho gaya'); })
      .catch(function () { toast('Copy nahi ho saka — link dabaa kar rakhein aur copy karein'); });
  };
  window.__pmShareLiveLink = function () {
    if (!shareCode) { toast('Pehle tracking ON karein — link tab banega'); return; }
    var url = location.origin + '/live/' + shareCode;
    var text = 'Meri live location PathMate par dekhein (bina login): ' + url;
    if (navigator.share) navigator.share({ title: 'PathMate Live', text: text, url: url }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('Share text copy ho gaya'); });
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
      shareTimer = setInterval(pushLocation, 10000);
      renderPublicBox();
      toast('Public live link tayyar hai — ghar walon ko bhejein, login ki zaroorat nahi');
    };
    var wanted = shareCode || (typeof waveCode !== 'undefined' ? waveCode : '');
    api('/api/family/share', { method: 'POST', body: JSON.stringify({ hours: 24, code: wanted }) })
      .then(function (d) { syncFamilyCode(d.code); begin(); })
      .catch(function (e) {
        if (shareCode) { begin(); return; }
        toast(e.message);
      });
  };
  window.__pmStopWebTracking = function () {
    clearInterval(shareTimer);
    shareTimer = null;
  };

  var origShareWave = window.shareWaveCode;
  window.shareWaveCode = function () {
    if (shareCode) { window.__pmShareLiveLink(); return; }
    if (origShareWave) origShareWave();
    toast('Tracking ON karein to public live link bhi ban jayega');
  };

  // ---------- Web honesty: SMS / Radio / SOS / Reached asal raastay ----------
  // Web browser khud SMS nahi bhej sakta aur Bluetooth radio packet bhi
  // nahi — woh controls band + wajah ke saath. SOS aur Reached asal API
  // se live link / Family Circle board par dikhte hain.
  var sosOnWeb = false;
  function webHonesty() {
    var smsCard = $('sms-card');
    if (smsCard) smsCard.style.display = 'none';
    ['radio-broadcast-btn', 'radio-scan-btn', 'radio-relay-btn'].forEach(function (id) {
      var b = $(id);
      if (b) { b.disabled = true; b.title = 'Radio Packet Mode sirf Android app mein hai'; }
    });
    var radioState = $('radio-state');
    if (radioState) { radioState.textContent = 'Web par nahi — Android app mein hai'; radioState.style.color = '#FFC400'; }
    var radioBt = $('radio-bt');
    if (radioBt) radioBt.textContent = 'Web browser Bluetooth packet nahi bhej sakta';
    var smsBtn = $('btn-sms-now');
    if (smsBtn) smsBtn.textContent = 'SMS app se location bhejein';
    var channel = $('channel-line');
    if (channel) channel.textContent = 'Channel: public live link + internet waves (web par SMS/Radio nahi chalta)';
  }

  // "SMS bhejein" web par: SMS composer khulta hai, location + live link
  // pehle se likha hota hai — bhejna user ke haath mein, fake sent nahi.
  window.sendLocationSms = function () {
    var num = typeof trustedValue === 'function' ? trustedValue() : '';
    if (!num) { toast('Pehle ghar walay ka number likhein'); return; }
    if (typeof myPos === 'undefined' || !myPos) { toast('GPS abhi nahi mila — location aane dein'); return; }
    var text = (typeof locationText === 'function' ? locationText() : 'PATHMATE location: ' + myPos.lat + ',' + myPos.lng)
      + (shareCode ? '\nLive link (bina login): ' + location.origin + '/live/' + shareCode : '');
    Android.openSmsComposer(num, text);
    toast('SMS app khul raha hai — wahan se bhejein');
  };
  window.retrySmsNow = function () { window.sendLocationSms(true); };

  // Reached: asal API — live link aur circle board par POHNCH GAYA dikhega.
  window.sendReached = function () {
    var done = busy($('btn-reached'), 'Khabar bhej rahe hain…');
    api('/api/journey/reached', {
      method: 'POST',
      body: JSON.stringify({
        shareCode: shareCode,
        lat: typeof myPos !== 'undefined' && myPos ? myPos.lat : undefined,
        lng: typeof myPos !== 'undefined' && myPos ? myPos.lng : undefined,
      }),
    })
      .then(function () {
        toast('Manzil aa gayi — live link par family ko khabar mil gayi');
        if ($('way-title')) $('way-title').textContent = 'Ghar pohnch gaye';
        if ($('way-sub')) $('way-sub').textContent = 'Mehfooz safar mukammal ho gaya';
        if ($('fam-progress')) $('fam-progress').style.width = '100%';
        if (typeof trackingOn !== 'undefined' && trackingOn && typeof toggleTracking === 'function') toggleTracking();
      })
      .catch(function (e) {
        toast(e.message.indexOf('journey') >= 0
          ? 'Active journey nahi mili — pehle navigation/tracking shuru karein, phir reached bhejein'
          : e.message);
      })
      .then(done);
  };

  // SOS: asal API — live link/board par laal SOS banner. Band karna bhi
  // asal hai (journey end), sirf button ka rang nahi badalta.
  window.toggleSos = function () {
    var btn = $('sos-btn');
    if (!sosOnWeb) {
      var done = busy(btn, 'SOS bhej rahe hain…');
      api('/api/journey/sos', {
        method: 'POST',
        body: JSON.stringify({
          shareCode: shareCode,
          destination: (typeof dest !== 'undefined' && dest && dest.name) || '',
          lat: typeof myPos !== 'undefined' && myPos ? myPos.lat : undefined,
          lng: typeof myPos !== 'undefined' && myPos ? myPos.lng : undefined,
          battery: window.Android ? Android.getBattery() : -1,
        }),
      })
        .then(function () {
          sosOnWeb = true;
          try { sosOn = true; } catch (e) {}
          if (btn) { btn.className = 'sos-btn on'; btn.innerHTML = 'SOS ON hai — band karne ke liye dabayein'; }
          toast(shareCode
            ? 'SOS ON — live link aur Family Circle board par laal warning ja rahi hai'
            : 'SOS record ho gaya — tracking ON karein taake family live link par SOS dekh sake');
        })
        .catch(function (e) { toast('SOS nahi gaya: ' + e.message); })
        .then(done);
    } else {
      var done2 = busy(btn, 'SOS band ho raha hai…');
      api('/api/journey/end', { method: 'POST', body: JSON.stringify({}) })
        .then(function () {
          sosOnWeb = false;
          try { sosOn = false; } catch (e) {}
          if (btn) { btn.className = 'sos-btn'; btn.innerHTML = 'SOS — Madad chahiye'; }
          toast('SOS band kar diya');
        })
        .catch(function (e) { toast('SOS band nahi ho saka: ' + e.message); })
        .then(done2);
    }
  };

  // Tracking ON ke text web ke hisaab se sachay rakho (SMS ka jhoota waada nahi)
  var origToggleTracking = window.toggleTracking;
  if (typeof origToggleTracking === 'function') {
    window.toggleTracking = function (forceOn) {
      origToggleTracking(forceOn);
      if (typeof trackingOn !== 'undefined' && trackingOn) {
        if ($('way-sub')) $('way-sub').textContent = 'Live link aur internet waves se location ja rahi hai';
      }
    };
  }

  // Profile khulte hi form asal user data se bharo
  var origNavTo = window.navTo;
  if (typeof origNavTo === 'function') {
    window.navTo = function (tab) {
      origNavTo(tab);
      if (tab === 'profile') fillProfileForm();
      if (tab === 'track') webHonesty();
    };
  }

  // ---------- Boot ----------
  window.__pmBoot = function (initialScreen) {
    wireAuthKeys();
    webHonesty();
    renderPublicBox();
    setTimeout(function () { renderPublicBox(); webHonesty(); }, 900);
    if (token()) {
      api('/api/auth/me')
        .then(function (d) {
          saveSession(d);
          if (initialScreen === 'profile') { enterApp(); window.navTo('profile'); }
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
