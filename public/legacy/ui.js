
// ---------- v36 Dark/Light theme ----------
function pmTheme(){return document.documentElement.dataset.theme==='light'?'light':'dark'}
function pmApplyTheme(t){
  document.documentElement.dataset.theme=t;
  try{localStorage.setItem('pm_theme',t)}catch(e){}
  document.querySelectorAll('img[src="/logo.png"],img[src="/logo-light.png"]').forEach(function(i){i.src=(t==='light'?'/logo-light.png':'/logo.png')});
  document.querySelectorAll('.pm-theme-btn').forEach(function(b){b.textContent=(t==='light'?'\u263E Dark':'\u2600 Light')});
  if(typeof applyMapPaint==='function')applyMapPaint();
}
function pmToggleTheme(){var t=pmTheme()==='light'?'dark':'light';pmApplyTheme(t);toast(t==='light'?'Light theme on':'Dark theme on')}
(function(){try{var t=localStorage.getItem('pm_theme');if(t!=='light'&&t!=='dark'){t=(window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark'}document.documentElement.dataset.theme=t}catch(e){}})();
document.addEventListener('DOMContentLoaded',function(){pmApplyTheme(pmTheme())});

// ---------- State ----------
var map=null,myPos=null,gpsMarker=null,destMarker=null,famMarker=null;
var pinLayers=[],pinGroup=null,routeLayers=[],routeLabels=[],routes=[],selectedRoute=-1,dest=null,destName='';
var mode='night',transport=(function(){try{return localStorage.getItem('pm_transport')||'walk'}catch(e){return 'walk'}})(),pins=[]
var MODES={
 walk:{label:'Paidal',en:'Walk',profile:'foot',speedKmh:5,gmode:'walking',wDist:.40,wComfort:.35,wCrowd:.25},
 bike:{label:'Bike',en:'Motorbike',profile:'bike',speedKmh:26,gmode:'driving',wDist:.30,wComfort:.50,wCrowd:.20},
 car:{label:'Gaari',en:'Car',profile:'driving',speedKmh:0,gmode:'driving',wDist:.55,wComfort:.30,wCrowd:.15}
};
function modeDur(rt){var m=MODES[transport];return m.speedKmh?rt.distance/(m.speedKmh*1000/3600):(rt.osrmDuration||rt.duration)}
function setTransport(t,silent){
  if(!MODES[t])t='walk';transport=t;
  try{localStorage.setItem('pm_transport',t)}catch(e){}
  ['home','routes'].forEach(function(pre){['walk','bike','car'].forEach(function(m){
    var b=document.getElementById('tm-'+pre+'-'+m);if(b)b.className=(m===t?'on':'');});});
  if(!silent)toast(MODES[t].label+' mode: '+(t==='walk'?'roshni/chaon + rush sab se ahem':t==='bike'?'roshni + khatra (gutter/taarein) sab se ahem':'waqt/distance sab se ahem'));
  if(dest&&!silent)fetchRoutes();
}
var famBattery=null;
var trackingOn=false,pendingEmail='',otpCountdown=null,reportPos=null,reportType=null;
var destLocked=false,journeyOn=false;
function $(id){return document.getElementById(id)}
function toast(s){var t=$('toast');t.textContent=s;t.style.display='block';clearTimeout(t._h);t._h=setTimeout(function(){t.style.display='none'},3800)}
function show(id){document.querySelectorAll('.screen').forEach(function(e){e.classList.remove('active')});$(id).classList.add('active')}
function escHtml(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function toggleEye(id,btn){var i=$(id);i.type=(i.type==='password')?'text':'password'}

// ---------- Native HTTP (search/routing) ----------
// WebView fetch() from file:// fails at Nominatim (CORS + browser UA).
// All HTTP goes through Android.httpGet (HttpURLConnection, proper UA).
window.__httpCb={};var __cbSeq=0;
function httpGetJson(url,onOk,onErr){
  var id='cb'+(++__cbSeq);
  var done=false;
  var timer=setTimeout(function(){if(!done){done=true;delete window.__httpCb[id];onErr('timeout')}},20000);
  window.__httpCb[id]=function(body,err){
    if(done)return;done=true;clearTimeout(timer);delete window.__httpCb[id];
    if(err||!body){onErr(err||'empty');return}
    var parsed;try{parsed=JSON.parse(body)}catch(e){onErr('parse');return}try{onOk(parsed)}catch(e2){onErr('render: '+e2.message)}
  };
  try{Android.httpGet(url,id)}catch(e){clearTimeout(timer);onErr('bridge')}
}

// ---------- Auth ----------
function doLogin(){
  var em=$('li-email').value.trim(),pw=$('li-pass').value;
  if(!em||!pw){toast('Email aur password likhein');return}
  var r=JSON.parse(Android.login(em,pw));
  if(r.ok){toast('Welcome to PathMate! Session 5 din valid hai.');enterApp()}
  else toast(r.error||'Login failed — email/password check karein');
}
function changeReportPlace(){
  reportPos=null;
  $('report-loc-t').textContent='Map par tap karke jagah chunein';
  $('report-loc').textContent='Sheet neeche kar ke map par woh jagah tap karein jahan report karna hai';
  var sh=$('sheet-report');if(sh)sh.classList.add('collapsed');
  toast('Map par report wali jagah tap karein');
}
function safeStreetsInfo(){
  var light=0,dark=0,shade=0,danger=0;
  (pins||[]).forEach(function(p){if(p.type==='light')light++;else if(p.type==='dark')dark++;else if(p.type==='shade')shade++;else if(p.type==='danger')danger++});
  toast('Map par asal pins: roshni '+light+', andhera '+dark+', chaon '+shade+', khatra '+danger+' — route inhi se score hota hai');
  if(map&&myPos)map.setView([myPos.lat,myPos.lng],15);
}
// ---------- User identity: ek hi source (v17) ----------
// Pehle avatar sirf profile screen kholne par name se banta tha, is liye
// first login/session-restore par topbar mein default 'P' dikhta tha.
// Ab enterApp() (login, OTP verify, session restore) foran profile load
// karke topbar + profile avatar dono update karta hai.
var currentUser={name:'',email:'',phone:''};
function userInitial(){
  var src=(currentUser.name||'').trim()||(currentUser.email||'').trim();
  return src?src.charAt(0).toUpperCase():'P';
}
function applyUserIdentity(prof){
  if(prof){
    if(prof.name)currentUser.name=prof.name;
    if(prof.email)currentUser.email=prof.email;
    if(prof.phone)currentUser.phone=prof.phone;
  }
  var ch=userInitial();
  var top=$('avatar-initial');if(top)top.textContent=ch;
  var pav=$('profile-av');if(pav)pav.textContent=ch;
  return ch;
}
function refreshUserIdentity(){
  var prof=null;
  try{prof=JSON.parse(Android.getProfile())}catch(e){}
  applyUserIdentity(prof);
  return prof;
}
function doSignup(){
  var name=$('su-name').value.trim(),em=$('su-email').value.trim(),ph=$('su-phone').value.trim(),
      pw=$('su-pass').value,pw2=$('su-pass2').value;
  if(!name||em.indexOf('@')<0||!ph||!pw){toast('Saari details sahi likhein');return}
  if(pw!==pw2){toast('Password match nahi ho raha');return}
  if(!$('su-consent').checked){toast('Consent checkbox par tick karein');return}
  if(ph.indexOf('+')!==0)ph='+92'+ph.replace(/^0/,'');
  toast('OTP bhej rahe hain…');
  Android.signup(name,em,ph,pw);
}
window.onSignupResult=function(ok,msg,email){
  if(ok){pendingEmail=email;$('otp-email').textContent=email;applyUserIdentity({name:$('su-name').value.trim(),email:email});show('scr-otp');startOtpTimer();toast(msg)}
  else toast(msg);
};
function startOtpTimer(){
  var s=60;clearInterval(otpCountdown);
  function tick(){
    $('otp-timer').innerHTML=s>0
      ? '&#9201; Code dobara bhejein <b>0:'+('0'+s).slice(-2)+'</b>'
      : '<a class="link" onclick="resendOtp()">Code dobara bhejein</a>';
    if(s--<=0)clearInterval(otpCountdown);
  }
  tick();otpCountdown=setInterval(tick,1000);
}
function resendOtp(){if(pendingEmail){toast('OTP dobara bhej rahe hain…');Android.resendOtp(pendingEmail);startOtpTimer()}}
function doVerifyOtp(){
  var code='';document.querySelectorAll('#otp-boxes input').forEach(function(i){code+=i.value});
  if(code.length<6){toast('6-digit code likhein');return}
  var r=JSON.parse(Android.verifyOtp(pendingEmail,code));
  if(r.ok){toast('Email verify ho gayi! Welcome to PathMate');enterApp()}
  else toast(r.error||'Code ghalat hai ya expire ho gaya');
}
function doForgot(){
  var em=$('fp-email').value.trim();
  if(em.indexOf('@')<0){toast('Sahi email likhein');return}
  pendingEmail=em;toast('Reset code bhej rahe hain…');Android.forgot(em);
}
window.onForgotResult=function(ok,msg){toast(msg);if(ok)$('fp-step2').style.display='block'};
function doReset(){
  var r=JSON.parse(Android.resetPassword(pendingEmail,$('fp-otp').value.trim(),$('fp-newpass').value));
  if(r.ok){toast('Password reset ho gaya! Ab login karein');show('scr-login')}
  else toast(r.error||'Code ghalat hai');
}
function askLogout(){$('logout-modal').style.display='flex'}
function closeLogout(){$('logout-modal').style.display='none';ensureMapInteractive()}
function confirmLogout(){closeLogout();Android.logout();currentUser={name:'',email:'',phone:''};applyUserIdentity(null);show('scr-login');toast('Logout ho gaya — phir milenge!')}
document.querySelectorAll('#otp-boxes input').forEach(function(inp,i,arr){
  inp.addEventListener('input',function(){
    inp.value=inp.value.replace(/[^0-9]/g,'');
    if(inp.value&&i<5)arr[i+1].focus();
  });
  inp.addEventListener('keydown',function(e){
    if(e.key==='Backspace'&&!inp.value&&i>0)arr[i-1].focus();
  });
});


// ---------- Voice search (v7 native SpeechRecognizer) ----------
var _voiceListening=false;
function startVoiceSearch(){
  if(_voiceListening){toast('Sun rahe hain… jagah ka naam bolein');return}
  try{
    _voiceListening=true;
    var b=$('mic-btn');if(b)b.classList.add('listening');
    $('search').placeholder='Sun rahe hain… bolein';
    Android.startVoice();
  }catch(e){
    _voiceListening=false;
    var b2=$('mic-btn');if(b2)b2.classList.remove('listening');
    $('search').placeholder='Kahan jana hai?';
    toast('Voice search shuru nahi ho saka — naam likh kar search karein');
  }
}
window.__voiceCb=function(text,error,isFinal){
  if(text){
    $('search').value=text;
    if(isFinal===false)return;
  }
  _voiceListening=false;
  var b=$('mic-btn');if(b)b.classList.remove('listening');
  $('search').placeholder='Kahan jana hai?';
  if(error){toast(error);return}
  if(text){toast('Suna: '+text);doSearch()}
};

// ---------- Profile (v7) ----------
function loadProfile(){
  var prof=refreshUserIdentity()||{version:'25.0.0'};
  var name=currentUser.name||'PathMate User';
  $('profile-name').textContent=name;
  $('profile-email').textContent=currentUser.email||'—';
  $('profile-phone').textContent=currentUser.phone||'';
  $('profile-transport').textContent=MODES[transport].label;
  $('profile-daynight').textContent=(mode==='night'?'Night Safe':'Day Shade');
  var trusted=prof.trusted||'';
  try{if(!trusted)trusted=Android.getTrusted()||''}catch(e){}
  $('profile-trusted').textContent=trusted||'set nahi hai';
  $('profile-version').textContent=prof.version||'25.0.0';
  $('profile-ver-chip').textContent='v'+(prof.version||'25.0.0');
  if(typeof updateVoiceToggleUI==='function')updateVoiceToggleUI();
}

// ---------- App / Map ----------
function enterApp(){
  refreshUserIdentity();
  show('scr-app');
  var h=new Date().getHours();
  setMode((h>=19||h<6)?'night':'day',true);
  if(!map)initMap();
  setTimeout(function(){if(map)map.invalidateSize()},300);
  loadPins();
  Android.startGps();
  updateNet();
  updateBattery(Android.getBattery(),false);
  navTo('home');
}
var PIN_SVG={
  light:'<svg width="18" height="18" viewBox="0 0 24 24" fill="#10182B"><path d="M9 21h6v-1.5H9zM12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2h5c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/></svg>',
  dark:'<svg width="18" height="18" viewBox="0 0 24 24" fill="#C7D6EC"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>',
  shade:'<svg width="18" height="18" viewBox="0 0 24 24" fill="#0B3D22"><circle cx="12" cy="9" r="6"/><path d="M11 13h2v8h-2z"/></svg>',
  sabeel:'<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/></svg>',
  crowd:'<svg width="18" height="18" viewBox="0 0 24 24" fill="#10182B"><circle cx="9" cy="9" r="3.4"/><circle cx="17" cy="10" r="2.8"/><path d="M2.5 20c.8-3.6 3.4-5.4 6.5-5.4s5.7 1.8 6.5 5.4zM15.5 15c2.9.2 5 1.9 5.8 5h-4.4c-.3-2-1-3.7-1.4-5z"/></svg>',
  danger:'<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M12 3L22 20H2z"/><rect x="11" y="10" width="2" height="5" fill="#FF5252"/><circle cx="12" cy="17.6" r="1.2" fill="#FF5252"/></svg>'
};
var PIN_BG={light:'#FFC400',dark:'#26324A',shade:'#2ECC71',sabeel:'#2E9BFF',crowd:'#fff',danger:'#FF5252'};
function ensureMapInteractive(){
  if(!map)return;
  // v22 MapLibre: ek hi native gesture handler — ek ungli pan,
  // do ungli pinch zoom + rotate, double-tap zoom. Sab hamesha ON.
  ['dragging','touchZoom','doubleClickZoom','scrollWheelZoom','keyboard'].forEach(function(h){
    try{if(map[h]&&map[h].enable)map[h].enable()}catch(e){}
  });
}
var routeRenderer=null; // v22: GeoJSON layers, renderer ki zaroorat nahi
// ---------- Map rotation (v16): do ungliyon se ghumao, compass, heading-up ----------
// Plugin bearing = map kitna clockwise ghooma hai. Heading H ko upar rakhne ke liye bearing=-H.
// User marker norotate pane mein hai, is liye arrow ka screen angle = heading + bearing.
var navHeadingUp=true,navHeadingPaused=false,_bearingAnim=null,_progBearing=false;
function mapBearing(){return (map&&typeof map.getBearing==='function')?map.getBearing():0}
function angDiff(a,b){var d=(a-b)%360;if(d>180)d-=360;if(d<-180)d+=360;return d}
function setBearingSmooth(target,dur){
  if(!map||typeof map.setBearing!=='function')return;
  if(_bearingAnim)cancelAnimationFrame(_bearingAnim);
  var start=mapBearing(),diff=angDiff(target,start);
  if(Math.abs(diff)<0.5){_progBearing=true;map.setBearing(target);_progBearing=false;return}
  var t0=null;dur=dur||550;
  function step(ts){
    if(!t0)t0=ts;
    var k=Math.min(1,(ts-t0)/dur),e=1-Math.pow(1-k,3);
    _progBearing=true;map.setBearing(start+diff*e);_progBearing=false;
    if(k<1)_bearingAnim=requestAnimationFrame(step);else _bearingAnim=null;
  }
  _bearingAnim=requestAnimationFrame(step);
}
function updateCompass(){
  var b=mapBearing(),n=$('compass-needle'),btn=$('compass-btn');
  if(n)n.style.transform='rotate('+b+'deg)';
  if(btn){
    btn.classList.toggle('rotated',Math.abs(angDiff(b,0))>2);
    btn.classList.toggle('paused',!!(navOn&&navHeadingUp&&navHeadingPaused));
    btn.title='Bearing '+Math.round((b+360)%360)+' degree — tap: north';
  }
  // arrow screen par sahi direction mein rahe jab map ghoome
  if(navOn&&navHeading!=null){
    var arr=document.querySelector('.nav-me .arr');
    if(arr)arr.style.transform='rotate('+(navHeading+b)+'deg)';
  }
}
function onMapRotate(){
  updateCompass();
  if(navOn&&navHeadingUp&&!navHeadingPaused&&!_progBearing&&navHeading!=null){
    if(Math.abs(angDiff(mapBearing(),-navHeading))>4){
      navHeadingPaused=true;updateCompass();updateHeadingToggle();
      toast('Heading-up ruk gaya — compass dabayein to dobara direction upar ho jayegi');
    }
  }
}
function updateHeadingToggle(){
  var b=$('nav-heading-toggle');if(!b)return;
  if(navHeadingUp&&navHeadingPaused){b.textContent='Heading-up (ruka)';b.className='north'}
  else if(navHeadingUp){b.textContent='Heading-up';b.className=''}
  else{b.textContent='North-up';b.className='north'}
}
window.toggleHeadingUp=function(ev){
  if(ev){ev.stopPropagation();ev.preventDefault()}
  navHeadingUp=!navHeadingUp;navHeadingPaused=false;updateHeadingToggle();updateCompass();
  if(navHeadingUp){
    if(navHeading!=null)setBearingSmooth(-navHeading,600);
    toast('Heading-up: jis taraf ja rahe hain wohi upar dikhega');
  }else{
    setBearingSmooth(0,600);
    toast('North-up: shumaal hamesha upar rahega');
  }
};
window.compassTap=function(ev){
  if(ev){ev.stopPropagation();ev.preventDefault()}
  if(!map||typeof map.setBearing!=='function'){toast('Map rotation is phone par available nahi');return}
  if(navOn&&navHeadingUp&&navHeadingPaused){
    navHeadingPaused=false;navFollow=true;
    var rc=$('nav-recenter');if(rc)rc.style.display='none';
    if(navHeading!=null)setBearingSmooth(-navHeading,600);
    updateHeadingToggle();updateCompass();
    toast('Heading-up dobara ON');
    return;
  }
  if(navOn){navHeadingUp=false;navHeadingPaused=false;updateHeadingToggle()}
  setBearingSmooth(0,600);
  toast('Map north ki taraf seedha ho gaya');
};
function resetBearingNorth(){
  navHeadingUp=true;navHeadingPaused=false;updateHeadingToggle();
  setBearingSmooth(0,450);
}
function initMap(){
  // v22: MapLibre GL — native rotation/pinch, route GeoJSON layers.
  map=L.map('map',{});
  map.setView([24.9165,67.0625],13);
  map.on('rotate',onMapRotate);
  // Do ungliyon wala gesture shuru hote hi follow camera ruk jaye taake
  // GPS pan gesture se na lare; ek ungli drag pan pehle jaisa.
  var _gestureEndTimer=null;
  map.getContainer().addEventListener('touchstart',function(ev){
    if(ev.touches&&ev.touches.length>=2){
      window._userGesturing=true;
      if(_bearingAnim)cancelAnimationFrame(_bearingAnim);
      if(navOn&&navFollow){navFollow=false;var b=$('nav-recenter');if(b)b.style.display='block'}
    }
  },{passive:true});
  function _gestureEnd(ev){
    if(!ev.touches||ev.touches.length<2){
      if(_gestureEndTimer)clearTimeout(_gestureEndTimer);
      _gestureEndTimer=setTimeout(function(){window._userGesturing=false},350);
    }
  }
  map.getContainer().addEventListener('touchend',_gestureEnd,{passive:true});
  map.getContainer().addEventListener('touchcancel',_gestureEnd,{passive:true});
  setBaseLayer('roadmap');
  ensureMapInteractive();
  map.on('dragstart',function(){
    if(navOn&&navFollow){navFollow=false;var b=$('nav-recenter');if(b)b.style.display='block'}
  });
  map.on('zoomstart',function(){
    if(navOn&&navFollow&&!window._navProgMove){navFollow=false;var b=$('nav-recenter');if(b)b.style.display='block'}
  });
  map.on('click',function(e){
    if($('sheet-report').style.display!=='none'){
      reportPos=e.latlng;
      $('report-loc-t').textContent='Map par chuni hui jagah';
      $('report-loc').textContent='Lat '+e.latlng.lat.toFixed(5)+', Long '+e.latlng.lng.toFixed(5);
      toast('Report ki jagah set ho gayi');
      return;
    }
    if(navOn)return;
    if(destLocked){toast('Manzil lock hai — badalne ke liye pehle Unlock dabayein');return}
    setDestination(e.latlng.lat,e.latlng.lng,'Map par chuni hui jagah');
  });
}
function loadPins(){
  try{pins=JSON.parse(Android.getPins())}catch(e){pins=[]}
  renderPins();
  var pc=$('pin-count');if(pc)pc.textContent=pins.length+' safe pins map par';
}
// Pins MapLibre native cluster source se: door se cluster gol ginti ke saath,
// paas se asal pin icon; cluster tap = zoom, pin tap = label popup.
function renderPins(){
  if(!map||typeof map.setPins!=='function')return;
  map.setPins(pins,!navOn); // navigation mein sirf route + hum
}
window.onGps=function(lat,lng,acc,bearing,speed){
  myPos={lat:lat,lng:lng};
  $('gps-chip').textContent='GPS live (±'+Math.round(acc)+'m)';
  if($('sheet-report').style.display!=='none'&&!reportPos){
    $('report-loc').textContent='Lat '+lat.toFixed(5)+', Long '+lng.toFixed(5)+' (±'+Math.round(acc)+'m accuracy)';
  }
  if(!map)return;
  if(!gpsMarker){
    gpsMarker=L.marker([lat,lng],{interactive:false,icon:L.divIcon({className:'',html:'<div class="gps-dot"></div>',iconSize:[22,22],iconAnchor:[11,11]})}).addTo(map)
      .bindTooltip('You',{permanent:true,direction:'bottom',offset:[0,12],className:'route-label'});
    map.setView([lat,lng],15);
  }else if(!navOn)gpsMarker.setLatLng([lat,lng]);
  if(navOn)updateNavigation(lat,lng,bearing,speed);
};
function centerOnMe(){
  if(myPos&&map)map.setView([myPos.lat,myPos.lng],16);
  else toast('GPS abhi nahi mila — location permission allow karein');
}
function focusSearch(){navTo('home');setTimeout(function(){$('search').focus()},250)}
function updateNet(){
  var on=Android.isOnline();
  $('net-chip').innerHTML=on?'&#9729; Online <span class="live-dot"></span>':'&#9729; Offline — cached map <span class="live-dot"></span>';
  if(typeof window.pmOfflineNetChanged==='function')window.pmOfflineNetChanged();
  $('sms-mode-chip').style.display=(!on||trackingOn)?'block':'block';
  $('sms-mode-chip').innerHTML=on
    ? 'SMS mode ready: data off ho<br>tab bhi tracking chalegi &#9889;'
    : 'SMS mode: data off,<br>tracking still on &#9889;';
}
window.onNetChange=function(){updateNet();wavesChannelUpdate()};
function updateBattery(pct,isFamily){
  if(pct==null||pct<0)return;
  $('bat-pct').textContent=pct+'%';
  $('bat-bar').style.width=pct+'%';
  $('bat-label').textContent=(isFamily?'family member ki battery':'aapki battery')+' — '+pct+'% remaining';
}
function setMode(m,silent){
  mode=m;
  ['tg-night','tg-night2'].forEach(function(id){$(id).className=(m==='night'?'on':'')});
  ['tg-day','tg-day2'].forEach(function(id){$(id).className=(m==='day'?'on':'')});
  $('tg-night-check').style.display=(m==='night')?'inline':'none';
  $('tg-day-check').style.display=(m==='day')?'inline':'none';
  $('mode-label').textContent=(m==='night'?'Night Safe':'Day Shade');
  $('mode-icon').innerHTML=(m==='night'?'&#9790;':'&#9728;');
  $('mode-chip').innerHTML=(m==='night'?'&#9790; Night Mode':'&#9728; Day Mode');
  if(typeof applyMapPaint==='function')applyMapPaint();
  if(dest&&routes.length)scoreAndRenderRoutes();
  if(!silent)toast(m==='night'?'Night mode: roshan + thori rush wali galiyan':'Day mode: chaon + thori rush wali galiyan');
}


// ---------- Google Maps (bina API key): tiles + search embed ----------
var baseLayer=null,trafficLayer=null,trafficOn=false,baseKind='roadmap';
var gPlace=null;
function googleTileUrl(lyrs){return 'https://mt{s}.google.com/vt/lyrs='+lyrs+'&x={x}&y={y}&z={z}'}
// v23 raster paint: day = normal/light, night = dark (sirf base layer).
// Values asal Karachi tile par simulate karke chuni hain — night mein
// background gehra grey, labels kaale aur saaf parhne ke qabil rehte hain.
function basePaintFor(kind){
  if(mode!=='night'||pmTheme()==='light')return {'raster-brightness-min':0,'raster-brightness-max':1,
    'raster-saturation':0,'raster-contrast':0,'raster-hue-rotate':0,'raster-opacity':1};
  if(kind==='roadmap')return {'raster-brightness-min':0,'raster-brightness-max':0.42,
    'raster-saturation':-0.25,'raster-contrast':0.18,'raster-hue-rotate':12,'raster-opacity':1};
  return {'raster-brightness-min':0,'raster-brightness-max':0.72,
    'raster-saturation':-0.1,'raster-contrast':0.05,'raster-hue-rotate':0,'raster-opacity':1};
}
function trafficPaint(){
  var p=basePaintFor('roadmap');p['raster-opacity']=0.85;return p;
}
function applyMapPaint(){
  if(!map)return;
  if(map.setBasePaint)map.setBasePaint(basePaintFor(baseKind));
  if(trafficOn&&map.setTrafficPaint)map.setTrafficPaint(trafficPaint());
  var lbl=$('layer-roadmap-label');
  if(lbl)lbl.textContent=(mode==='night'?'Map (Night)':'Map (Day)');
}
function setBaseLayer(kind){
  baseKind=kind;
  if(baseLayer)map.removeLayer(baseLayer);
  // Roadmap bhi Google lyrs=m (bina API key, fetch-verified); dark look
  // tiles se nahi, basePaintFor() ke raster paint se aata hai.
  var lyrs={roadmap:'m',satellite:'s',hybrid:'y'}[kind]||'m';
  baseLayer=L.tileLayer(googleTileUrl(lyrs),
    {maxZoom:20,subdomains:['0','1','2','3'],paint:basePaintFor(kind)}).addTo(map);
  ['roadmap','satellite','hybrid'].forEach(function(k){
    var el=$('layer-'+k);if(el)el.className='layer-opt'+(k===kind?' on':'');
  });
  $('layer-panel').style.display='none';
}
function toggleTraffic(){
  trafficOn=!trafficOn;
  if(trafficOn){
    trafficLayer=L.tileLayer(googleTileUrl('m,traffic'),{maxZoom:20,subdomains:['0','1','2','3'],opacity:.85,paint:trafficPaint()}).addTo(map);
    toast('Google traffic layer ON');
  }else{
    if(trafficLayer)map.removeLayer(trafficLayer);trafficLayer=null;
    toast('Traffic layer OFF');
  }
  $('traffic-state').textContent=trafficOn?'ON':'OFF';
  $('layer-traffic').className='layer-opt'+(trafficOn?' on':'');
}
function toggleLayerPanel(){
  var p=$('layer-panel');
  p.style.display=(p.style.display==='block')?'none':'block';
}
function mapZoom(d){if(map)map.setZoom(map.getZoom()+d)}
function googlePlace(query,lat,lng,name,expand){
  gPlace={query:query,lat:lat,lng:lng,name:name||query};
  $('g-title').textContent=gPlace.name;
  $('g-sub').textContent='Google Map preview — results upar hain, jagah wahan se chunein';
  $('g-preview').style.display='block';
  if(expand)expandSheet('sheet-home');
  setGooglePreview(!!expand);
}
function setGooglePreview(open){
  $('g-body').style.display=open?'block':'none';
  $('g-toggle').textContent=open?'Preview band karein':'Preview kholein';
  if(open&&gPlace){
    var src='https://maps.google.com/maps?q='+encodeURIComponent(gPlace.query)+'&z=15&output=embed';
    if($('g-frame').getAttribute('data-src')!==src){$('g-frame').src=src;$('g-frame').setAttribute('data-src',src)}
  }
}
function toggleGooglePreview(){setGooglePreview($('g-body').style.display==='none')}
function closeGoogleSheet(){$('g-preview').style.display='none';setGooglePreview(false);$('g-frame').src='about:blank';$('g-frame').removeAttribute('data-src')}
function googleRouteHere(){
  if(!gPlace)return;
  var p=gPlace;closeGoogleSheet();
  if(p.lat!=null){setDestination(p.lat,p.lng,p.name,true);setDestLocked(true,true);return}
  geocodeAndRoute(p.query);
}
function openInGoogle(){
  if(!gPlace)return;
  Android.openUrl('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(gPlace.query));
}
function sharePlace(){
  if(!gPlace)return;
  Android.shareText('PathMate: '+gPlace.name+'\nhttps://www.google.com/maps/search/?api=1&query='+encodeURIComponent(gPlace.query));
}
function openGoogleNav(){
  if(!dest){toast('Pehle manzil chunein');return}
  var o=myPos?('&origin='+myPos.lat+','+myPos.lng):'';
  Android.openUrl('https://www.google.com/maps/dir/?api=1'+o+'&destination='+dest.lat+','+dest.lng+'&travelmode='+MODES[transport].gmode);
}
function shareTrip(){
  var link,txt;
  if(dest){
    link='https://www.google.com/maps/dir/?api=1&destination='+dest.lat+','+dest.lng+'&travelmode='+MODES[transport].gmode;
    txt='PathMate trip ('+MODES[transport].label+'): main '+destName+' ja raha/rahi hun. Route: '+link;
  }else if(myPos){
    link='https://www.google.com/maps/search/?api=1&query='+myPos.lat+','+myPos.lng;
    txt='PathMate live location: '+link;
  }else{toast('GPS location abhi nahi mili');return}
  Android.shareText(txt);
}
function geocodeAndRoute(q){
  var url='https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=pk'
    +'&viewbox=66.95,25.05,67.35,24.75&q='+encodeURIComponent(q+' Karachi');
  httpGetJson(url,function(list){
    if(list&&list.length){setDestination(parseFloat(list[0].lat),parseFloat(list[0].lon),list[0].display_name.split(',')[0],true);setDestLocked(true,true)}
    else toast('Route ke liye jagah nahi mili — Google sheet se jagah confirm karein ya map par tap karein');
  },function(){toast('Route nahi ban saka — net check karein')});
}

// ---------- Search v5: results FIRST, Google preview collapsible below ----------
// v4 bug: Google embed sheet (z-index 900 overlay) covered the results list,
// so results rendered behind it and user never saw them. Now results render
// first in the home sheet; Google preview is a collapsed panel underneath.
var _searchSeq=0,_searchTimer=null;
function searchUrls(q){
  var base='https://nominatim.openstreetmap.org/search?format=json&limit=6&countrycodes=pk';
  return [
    base+'&viewbox=66.95,25.05,67.35,24.75&bounded=1&q='+encodeURIComponent(q+' Karachi'),
    base+'&viewbox=66.95,25.05,67.35,24.75&q='+encodeURIComponent(q+' Karachi'),
    base+'&q='+encodeURIComponent(q)
  ];
}
function renderResults(list,q){
  window._results=list;
  var head='<div class="search-head"><span class="t">'+list.length+' jagah mili — manzil chunein</span>'
    +'<button class="g-preview-btn" onclick="toggleGooglePreview()">Google Map preview</button></div>';
  $('search-results').innerHTML=head+list.map(function(it,i){
    var parts=String(it.display_name||'').split(',');
    return '<div class="result-item" onclick="pickResult('+i+')">'
      +'<svg width="24" height="24" viewBox="0 0 24 24" style="flex:0 0 24px;margin-top:2px"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" fill="#FFC400"/><circle cx="12" cy="10" r="2.8" fill="#10182B"/></svg>'
      +'<div><div class="rt">'+escHtml(parts[0])+'</div><div class="rs">'+escHtml(parts.slice(1,4).join(','))+'</div></div></div>';
  }).join('');
}
function runSearch(q,seq,attempt){
  var urls=searchUrls(q);
  httpGetJson(urls[attempt],function(list){
    if(seq!==_searchSeq)return;
    if(list&&list.length){renderResults(list,q);return}
    if(attempt<urls.length-1){runSearch(q,seq,attempt+1);return}
    $('search-results').innerHTML='<div class="search-head"><span class="t">Koi result nahi mila</span>'
      +'<button class="g-preview-btn" onclick="toggleGooglePreview()">Google Map preview</button></div>'
      +'<p class="muted">&ldquo;'+escHtml(q)+'&rdquo; nahi mila — doosra naam try karein, Google preview dekhein, ya map par tap karke manzil chunein.</p>';
  },function(err){
    if(seq!==_searchSeq)return;
    if(attempt<urls.length-1){runSearch(q,seq,attempt+1);return}
    $('search-results').innerHTML='<p class="muted">Search nahi ho saka ('+escHtml(err)+') — net check karke dobara try karein, ya map par tap karein.</p>';
    toast('Search fail ho gaya — dobara try karein');
  });
}
function doSearch(){
  try{
    var q=$('search').value.trim();
    if(!q){toast('Jagah ka naam likhein, maslan: Dolmen Mall');return}
    expandSheet('sheet-home');
    if(!Android.isOnline()){
      $('search-results').innerHTML='<p class="muted">Internet nahi hai — search ke liye net chahiye. Map par tap karke manzil chun sakte hain.</p>';
      toast('Offline hain — map par tap karke manzil chunein');
      return;
    }
    var seq=++_searchSeq;
    $('search-results').innerHTML='<div class="spinner"></div><p class="muted" style="text-align:center">&ldquo;'+escHtml(q)+'&rdquo; dhoondh rahe hain&hellip;</p>';
    googlePlace(q+' Karachi',null,null,q,false);
    runSearch(q,seq,0);
  }catch(e){console.error(e);toast('Search nahi ho saka — dobara try karein')}
}
window.pickResult=function(i){
  try{
    var it=window._results[i];if(!it)return;
    $('search-results').innerHTML='';
    $('search').value=String(it.display_name||'').split(',')[0];
    gPlace={query:it.display_name,lat:parseFloat(it.lat),lng:parseFloat(it.lon),name:String(it.display_name||'').split(',')[0]};
    closeGoogleSheet();
    setDestination(parseFloat(it.lat),parseFloat(it.lon),gPlace.name,true);setDestLocked(true,true);
  }catch(e){console.error(e);toast('Jagah select nahi ho saki — dobara try karein')}
};
$('search').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();doSearch()}});
$('search').addEventListener('input',function(){
  var q=$('search').value.trim();
  clearTimeout(_searchTimer);
  if(q.length<3){if(!q)$('search-results').innerHTML='';return}
  _searchTimer=setTimeout(function(){doSearch()},500);
});

;

// ---------- Routing (OSRM via native bridge + PathMate scoring) ----------
function setDestLocked(v,silent){
  destLocked=!!v;
  var chip=$('dest-lock-chip'),btn=$('dest-lock-btn'),hint=$('dest-lock-hint');
  if(chip)chip.className='lock-chip'+(destLocked?' on':'');var _mc=$('dest-lock-chip-mini');if(_mc)_mc.className='lock-chip'+(destLocked?' on':'');
  if(btn){btn.textContent=destLocked?'Unlock / Change':'Lock karein';btn.className='lock-btn'+(destLocked?' locked':'')}
  if(hint)hint.textContent=destLocked?'Map tap se manzil nahi badlegi':'Route select karte hi manzil lock ho jayegi';
  if(destLocked&&!silent)toast('Manzil lock ho gayi — ghalti se tap honay par route nahi badlega');
}
window.toggleDestLock=function(){
  if(destLocked){clearJourney('unlock');return}
  if(!dest){toast('Pehle manzil chunein, phir lock karein');return}
  setDestLocked(true);
};
function setDestination(lat,lng,name,force){
  if(destLocked&&!force){toast('Manzil lock hai — badalne ke liye pehle Unlock dabayein');return}
  dest={lat:lat,lng:lng};destName=name;
  if(destMarker)map.removeLayer(destMarker);
  destMarker=L.marker([lat,lng],{interactive:false,icon:L.divIcon({className:'',html:'<div class="dest-pin"><i></i></div>',iconSize:[46,46],iconAnchor:[23,42]})}).addTo(map)
    .bindTooltip(escHtml(name),{permanent:true,direction:'top',offset:[0,-44],className:'route-label'});
  $('fromto-dest').textContent=name;var _sum=$('fromto-summary-dest');if(_sum)_sum.textContent=name;
  fetchRoutes();
}
function osrmUrl(points,alternatives){
  var coords=points.map(function(p){return p.lng+','+p.lat}).join(';');
  return 'https://router.project-osrm.org/route/v1/'+MODES[transport].profile+'/'+coords
    +'?overview=full&geometries=geojson&steps=true'+(alternatives?'&alternatives=3':'');
}
function toRoute(rt){
  var steps=[];
  (rt.legs||[]).forEach(function(leg){(leg.steps||[]).forEach(function(st){
    if(st.maneuver&&st.maneuver.location)steps.push({name:st.name||'',type:st.maneuver.type||'',
      modifier:st.maneuver.modifier||'',lat:st.maneuver.location[1],lng:st.maneuver.location[0],
      distance:st.distance||0});
  })});
  return {distance:rt.distance,osrmDuration:rt.duration,duration:rt.duration,steps:steps,
    coords:rt.geometry.coordinates.map(function(c){return [c[1],c[0]]})};
}
function fetchRoutes(){
  if(!myPos){
    navTo('routes');
    $('routes-list').innerHTML='<p class="muted">Aapki asal GPS location abhi nahi mili, is liye route nahi ban sakta. Location permission allow karein aur khuli jagah par kharay hon, phir dobara try karein.</p>';
    $('btn-start-nav').style.display='none';$('route-actions').style.display='none';
    try{Android.startGps()}catch(e){}
    toast('GPS location nahi mili — permission check karein');
    return;
  }
  var start=myPos;
  navTo('routes');
  $('routes-list').innerHTML='<p class="muted">Asal sadkon par rastay bana rahe hain&hellip;</p>';
  $('btn-start-nav').style.display='none';$('route-actions').style.display='none';
  if(!Android.isOnline()){offlineRoutes();return}
  httpGetJson(osrmUrl([start,dest],true),function(data){
    if(!data.routes||!data.routes.length){
      $('routes-list').innerHTML='<p class="muted">Is jagah tak rasta nahi mila — doosri jagah try karein.</p>';return;
    }
    routes=data.routes.map(toRoute);
    if(routes.length>=3){scoreAndRenderRoutes();return}
    var midLat=(start.lat+dest.lat)/2,midLng=(start.lng+dest.lng)/2;
    var dLat=dest.lat-start.lat,dLng=dest.lng-start.lng;
    var vias=[
      {lat:midLat+dLng*0.35,lng:midLng-dLat*0.35},
      {lat:midLat-dLng*0.35,lng:midLng+dLat*0.35},
      {lat:midLat+dLng*0.18,lng:midLng-dLat*0.18}
    ];
    var pending=vias.length;
    vias.forEach(function(v){
      httpGetJson(osrmUrl([start,v,dest],false),function(d){
        if(d&&d.routes&&d.routes.length){
          var cand=toRoute(d.routes[0]);
          var dup=routes.some(function(r){return Math.abs(r.distance-cand.distance)<80});
          if(!dup)routes.push(cand);
        }
        if(--pending===0)scoreAndRenderRoutes();
      },function(){if(--pending===0)scoreAndRenderRoutes()});
    });
  },function(err){offlineRoutes()});
}
function offlineRoutes(){
  var cached=null;
  try{cached=Android.getCachedRoute(dest.lat,dest.lng)}catch(e){}
  if(cached){routes=JSON.parse(cached);scoreAndRenderRoutes();toast('Offline — saved route dikha rahe hain')}
  else $('routes-list').innerHTML='<p class="muted">Internet nahi hai aur is manzil ka saved route bhi nahi. Net aane par dobara try karein.</p>';
}
function distToSegment(p,a,b){
  var kx=111320*Math.cos(p[0]*Math.PI/180),ky=110540;
  var px=p[1]*kx,py=p[0]*ky,ax=a[1]*kx,ay=a[0]*ky,bx=b[1]*kx,by=b[0]*ky;
  var dx=bx-ax,dy=by-ay,len2=dx*dx+dy*dy;
  var t=len2?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/len2)):0;
  var cx=ax+t*dx,cy=ay+t*dy;
  return Math.sqrt((px-cx)*(px-cx)+(py-cy)*(py-cy));
}
function pinsNearRoute(coords,type,radius){
  var n=0;
  pins.forEach(function(p){
    if(p.type!==type)return;
    for(var i=0;i<coords.length-1;i++){
      if(distToSegment([p.lat,p.lng],coords[i],coords[i+1])<radius){n++;return}
    }
  });
  return n;
}
function scoreRoute(rt,shortest){
  var distScore=shortest/rt.distance;
  var comfort,detail={};
  var dangerW=transport==='bike'?0.30:(transport==='car'?0.14:0.18);
  if(mode==='night'){
    var light=pinsNearRoute(rt.coords,'light',220),dark=pinsNearRoute(rt.coords,'dark',220),
        danger=pinsNearRoute(rt.coords,'danger',220);
    comfort=Math.max(0,Math.min(1,0.55+0.16*light-0.22*dark-dangerW*danger));
    detail={light:light,dark:dark,danger:danger};
  }else{
    var shade=pinsNearRoute(rt.coords,'shade',220),sabeel=pinsNearRoute(rt.coords,'sabeel',300),
        danger2=pinsNearRoute(rt.coords,'danger',220);
    var shadeW=transport==='walk'?0.20:(transport==='bike'?0.08:0.04);
    comfort=Math.max(0,Math.min(1,0.45+shadeW*shade+0.12*sabeel-dangerW*danger2));
    detail={shade:shade,sabeel:sabeel,danger:danger2};
  }
  var crowdN=pinsNearRoute(rt.coords,'crowd',300);
  var crowdScore=crowdN===0?0.35:(crowdN<=2?1:0.75);
  var mw=MODES[transport];var score=Math.round(100*(mw.wDist*distScore+mw.wComfort*comfort+mw.wCrowd*crowdScore));
  return {score:score,detail:detail,crowd:crowdN};
}
function scoreAndRenderRoutes(){
  if(!routes.length)return;
  var shortest=Math.min.apply(null,routes.map(function(r){return r.distance}));
  routes.forEach(function(rt){rt.duration=modeDur(rt);var s=scoreRoute(rt,shortest);rt.score=s.score;rt.detail=s.detail;rt.crowd=s.crowd});
  var byDist=routes.slice().sort(function(a,b){return a.distance-b.distance});
  var shortRt=byDist[0];
  var eligible=routes.filter(function(r){return r.distance<=shortest*1.20});
  var rec=eligible.slice().sort(function(a,b){return b.score-a.score})[0]||shortRt;
  var safest=routes.slice().sort(function(a,b){return b.score-a.score})[0];
  var ordered=[];
  function push(rt,kind){if(rt&&ordered.indexOf(rt)<0){rt.kind=kind;ordered.push(rt)}}
  push(shortRt,'shortest');push(rec,'recommended');push(safest,'safest');
  routes.forEach(function(rt){if(ordered.indexOf(rt)<0){rt.kind='alt';ordered.push(rt)}});
  window._ordered=ordered;
  selectedRoute=ordered.indexOf(rec);
  drawRoutes(ordered);
  renderRouteCards(ordered,shortRt);
  try{Android.cacheRoute(dest.lat,dest.lng,JSON.stringify(routes))}catch(e){}
  $('eta-card-t').textContent='ETA '+fmtDur(rec.duration);
  $('eta-card-s').textContent=MODES[transport].label+' \u00b7 recommended route';
}
function drawRoutes(ordered){
  routeLayers.forEach(function(l){map.removeLayer(l)});routeLayers=[];
  routeLabels.forEach(function(l){map.removeLayer(l)});routeLabels=[];
  var colors={shortest:'#FF5252',recommended:'#FFC400',safest:'#FFFFFF',alt:'#7FA6D9'};
  var names={shortest:'Shortest',recommended:'Recommended',safest:'Safest',alt:'Alt'};
  ordered.forEach(function(rt,i){
    if(i===selectedRoute)return;
    routeLayers.push(L.polyline(rt.coords,{interactive:false,color:colors[rt.kind],weight:5,opacity:.8,
      dashArray:rt.kind==='shortest'?'8 8':(rt.kind==='safest'?'2 9':null)}).addTo(map));
  });
  var sel=ordered[selectedRoute];
  if(sel){
    routeLayers.push(L.polyline(sel.coords,{interactive:false,color:colors[sel.kind],weight:11,opacity:.28}).addTo(map));
    routeLayers.push(L.polyline(sel.coords,{interactive:false,color:colors[sel.kind],weight:6,opacity:1}).addTo(map));
  }
  // Labels sirf selected route ke (Alt/Safest overlap + clutter khatam);
  // manzil aur You ke label apne markers par hain.
  if(sel&&sel.coords.length){
    var mid=sel.coords[Math.floor(sel.coords.length/2)];
    var cls='route-label'+(sel.kind==='recommended'?' rec':(sel.kind==='shortest'?' short':''));
    routeLabels.push(L.marker(mid,{icon:L.divIcon({className:'',html:'<div class="'+cls+'">'+names[sel.kind]+'</div>',iconSize:[110,28],iconAnchor:[55,30]}),interactive:false}).addTo(map));
  }
  var all=[];ordered.forEach(function(rt){all=all.concat(rt.coords)});
  if(all.length)map.fitBounds(L.latLngBounds(all),{padding:[40,40]});
}
function fmtDist(m){return m<1000?Math.round(m)+' m':(m/1000).toFixed(1)+' km'}
function fmtDur(s){var m=Math.round(s/60);return m<60?m+' min':Math.floor(m/60)+' ghante '+(m%60)+' min'}
function routeIcon(kind){
  if(kind==='recommended')return '<svg width="34" height="34" viewBox="0 0 24 24" fill="#FFC400"><path d="M12 2l2.4 7.2H22l-6.2 4.5 2.4 7.3L12 16.5 5.8 21l2.4-7.3L2 9.2h7.6z"/></svg>';
  if(kind==='safest')return '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>';
  return '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#FF5252" stroke-width="2"><circle cx="6" cy="19" r="2.6"/><circle cx="18" cy="5" r="2.6"/><path d="M8 17.5C13 15 9 10 15.5 7" stroke-dasharray="3 3"/></svg>';
}
function renderRouteCards(ordered,shortRt){
  var names={shortest:'Shortest',recommended:'PathMate Recommended',safest:'Safest',alt:'Doosra Rasta'};
  $('routes-list').innerHTML=ordered.map(function(rt,i){
    var feats=[];
    if(mode==='night'){
      if(rt.detail.light)feats.push('<span class="feat">Fully lit &bull; '+rt.detail.light+'</span>');
      if(rt.detail.dark)feats.push('<span class="feat bad">'+rt.detail.dark+' dark street'+(rt.detail.dark>1?'s':'')+'</span>');
      if(!rt.detail.light&&!rt.detail.dark)feats.push('<span class="feat">Low light</span>');
    }else{
      if(rt.detail.shade)feats.push('<span class="feat">Chaon &bull; '+rt.detail.shade+'</span>');
      else feats.push('<span class="feat bad">Seedhi dhoop</span>');
      if(rt.detail.sabeel)feats.push('<span class="feat">Sabeel &bull; '+rt.detail.sabeel+'</span>');
    }
    if(rt.detail.danger)feats.push('<span class="feat bad">'+rt.detail.danger+' khatra report</span>');
    feats.push('<span class="feat">'+(rt.crowd>0?'Some crowd':'Fewer people')+'</span>');
    var chip='';
    if(rt.kind==='shortest'){
      var w=(mode==='night'&&rt.detail.dark>0)?('Warning: '+rt.detail.dark+' dark streets')
        :(mode==='day'&&rt.detail.shade===0)?'Warning: chaon nahi hai'
        :(rt.detail.danger>0)?'Warning: khatra report hai':'Sab se chota';
      chip='<span class="warn-chip">&#9888; '+w+'</span>';
    }else if(rt.kind==='recommended'){
      chip='<span class="best-chip">&#9733; BEST FOR YOU</span>'
        +'<span class="score-circle"><span class="n">'+rt.score+'</span><span class="l">Score</span></span>';
    }else if(rt.kind==='safest'){
      chip='<span class="safe-chip">'+(mode==='night'?'Maximum light':'Maximum shade')+'</span>';
    }
    return '<div class="route-card '+rt.kind+(i===selectedRoute?' sel':'')+'" onclick="selectRoute('+i+')">'
      +'<div class="route-top"><div class="route-ic">'+routeIcon(rt.kind)+'</div>'
      +'<div><div class="route-name">'+names[rt.kind]+'</div>'
      +'<div class="route-time">'+fmtDur(rt.duration)+' <span>&bull; '+fmtDist(rt.distance)+' &nbsp;|&nbsp; '+MODES[transport].label+'</span></div></div>'
      +chip+'</div>'
      +'<div class="feat-row">'+feats.join('')+'</div>'
      +'<div class="radio">'+(i===selectedRoute?'&#10003;':'')+'</div></div>';
  }).join('')
  +'<p class="muted small">'+MODES[transport].label+' score = Distance '+Math.round(MODES[transport].wDist*100)+'% + '+(mode==='night'?'Roshni':'Chaon')+(transport==='bike'?' + Khatra':'')+' '+Math.round(MODES[transport].wComfort*100)+'% + Rush '+Math.round(MODES[transport].wCrowd*100)+'%. Recommended rasta chotay se 20% se zyada lamba kabhi nahi.</p>';
  $('btn-start-nav').style.display='flex';$('route-actions').style.display='flex';
}
window.selectRoute=function(i){selectedRoute=i;drawRoutes(window._ordered);renderRouteCards(window._ordered,window._ordered[0]);setDestLocked(true,true)};
// Safar khatam = route poori tarah saaf (v15): End / arrival / Unlock / Wapas home
// sab yahin se guzarte hain taake koi purana rasta map par na reh jaye.
function clearJourney(reason,opts){
  opts=opts||{};
  var had=!!(dest||routes.length||navOn||journeyOn||routeLayers.length||destMarker);
  if(map){
    routeLayers.forEach(function(l){map.removeLayer(l)});
    routeLabels.forEach(function(l){map.removeLayer(l)});
    [navDoneLine,navAheadGlow,navAheadLine].forEach(function(l){if(l)map.removeLayer(l)});
    if(destMarker)map.removeLayer(destMarker);
  }
  routeLayers=[];routeLabels=[];routes=[];window._ordered=[];destMarker=null;
  selectedRoute=-1;dest=null;destName='';journeyOn=false;
  navOn=false;navRoute=null;navCum=[];navTotal=0;navSteps=[];
  navOffCount=0;navRerouting=false;navArrived=false;navFollow=false;
  navLastAlong=0;navLastReroute=0;navHeading=null;
  navSpokenKeys={};stopSpeakNav();
  resetBearingNorth();
  navDoneLine=navAheadGlow=navAheadLine=null;
  setDestLocked(false,true);
  document.body.classList.remove('nav-on','nav-bars-hidden','routes-open','map-full');
  try{Android.setKeepScreenOn(false)}catch(e){}
  var arr=$('nav-arrival');if(arr)arr.className='';
  var rc=$('nav-recenter');if(rc)rc.style.display='none';
  var fd=$('fromto-dest');if(fd)fd.textContent='Manzil';
  var fs=$('fromto-summary-dest');if(fs)fs.textContent='Manzil';
  var ft=$('fromto');if(ft)ft.classList.remove('mini');
  var rl=$('routes-list');if(rl)rl.innerHTML='<p class="muted">Manzil chunein — rastay yahan aayenge.</p>';
  var bn=$('btn-start-nav');if(bn)bn.style.display='none';
  var ra=$('route-actions');if(ra)ra.style.display='none';
  var et=$('eta-card-t');if(et)et.textContent='ETA';
  var es=$('eta-card-s');if(es)es.textContent='manzil chunein';
  var fp=$('fam-progress');if(fp)fp.style.width='0%';
  var sr=$('search-results');if(sr)sr.innerHTML='';
  try{closeGoogleSheet()}catch(e){}
  // pins wapas, apna marker aam dot, map poori tarah free
  loadPins();
  if(gpsMarker&&myPos&&typeof L!=='undefined')
    gpsMarker.setIcon(L.divIcon({className:'',html:'<div class="gps-dot"></div>',iconSize:[22,22],iconAnchor:[11,11]})).setLatLng([myPos.lat,myPos.lng]);
  ensureMapInteractive();
  navTo('home');
  setTimeout(function(){if(map){map.invalidateSize();ensureMapInteractive()}},150);
  if(had&&!opts.silent)toast('Safar khatam, rasta saaf kar diya');
  return had;
}
function closeRoutes(){clearJourney('close')}
function startJourney(){
  var rt=(window._ordered||[])[selectedRoute];
  if(!rt||!dest){toast('Pehle route chunein');return}
  journeyOn=true;setDestLocked(true,true);
  var eta=new Date(Date.now()+rt.duration*1000);
  var etaStr=eta.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  toast('Safar shuru! Manzil '+destName+', ETA '+etaStr);
  $('fam-eta').innerHTML='reaching home <b>'+etaStr+'</b>';
  $('fam-eta-n').textContent=fmtDur(rt.duration);
  $('fam-progress').style.width='0%';
  var num=trustedValue();
  if(num&&myPos){
    Android.sendSms(num,'PATHMATE SAFAR ('+MODES[transport].label+'): Main '+destName+' ke liye nikal gaya/gayi hun. ETA '+etaStr+'. Location: '+myPos.lat.toFixed(5)+','+myPos.lng.toFixed(5));
    toast('Ghar walay ko ETA SMS bhej rahe hain…');
  }
  if(!trackingOn&&num&&$('track-consent').checked)toggleTracking(true);
  enterNavigation(rt);
}

// ---------- Voice navigation (v24): upar wali hidayat awaaz mein bhi ----------
// Native Android TextToSpeech (ur-PK, fallback en-US). Default ON, persist.
var voiceNavOn=(function(){
  try{
    var v=localStorage.getItem('pm_voice_nav');
    if(v!==null)return v!=='0';
    if(window.Android&&Android.getVoiceEnabled)return !!Android.getVoiceEnabled();
  }catch(e){}
  return true;
})();
var navSpokenKeys={};
try{if(window.Android&&Android.setVoiceEnabled)Android.setVoiceEnabled(voiceNavOn)}catch(e){}
function updateVoiceToggleUI(){
  var b=$('nav-voice-toggle');
  if(b){b.className=voiceNavOn?'':'off';b.title=voiceNavOn?'Voice navigation ON — band karne ke liye dabayein':'Voice navigation OFF — on karne ke liye dabayein'}
  var pb=$('profile-voice-toggle');
  if(pb){pb.textContent=voiceNavOn?'ON':'OFF';pb.className='profile-voice-btn'+(voiceNavOn?'':' off')}
}
window.toggleVoiceNav=function(ev){
  if(ev){ev.stopPropagation();ev.preventDefault()}
  voiceNavOn=!voiceNavOn;
  try{localStorage.setItem('pm_voice_nav',voiceNavOn?'1':'0')}catch(e){}
  try{if(window.Android&&Android.setVoiceEnabled)Android.setVoiceEnabled(voiceNavOn)}catch(e){}
  if(!voiceNavOn){try{Android.stopSpeak()}catch(e){}}
  updateVoiceToggleUI();
  toast(voiceNavOn?'Voice navigation ON':'Voice navigation band');
  if(voiceNavOn)speakNav('Voice navigation is on',null,true);
};
// English number words for spoken navigation directions.
var EN_ONES=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
var EN_TENS=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function numWords(n){
  n=Math.round(n);
  if(n<0)return 'minus '+numWords(-n);
  if(n<20)return EN_ONES[n];
  if(n<100)return EN_TENS[Math.floor(n/10)]+(n%10?' '+EN_ONES[n%10]:'');
  if(n<1000){var h=Math.floor(n/100),r=n%100;return EN_ONES[h]+' hundred'+(r?' '+numWords(r):'')}
  var t=Math.floor(n/1000),r2=n%1000;
  return numWords(t)+' thousand'+(r2?' '+numWords(r2):'');
}
function distWords(m){
  if(m<950){
    var r=m>=100?Math.round(m/10)*10:Math.round(m/5)*5;
    if(r<5)r=5;
    return numWords(r)+' meters';
  }
  var km=m/1000,whole=Math.floor(km),dec=Math.round((km-whole)*10);
  if(dec===10){whole++;dec=0}
  return numWords(whole)+(dec?' point '+EN_ONES[dec]:'')+' kilometers';
}
function speakNav(text,key,force){
  if(!voiceNavOn&&!force)return;
  if(key){
    if(navSpokenKeys[key])return; // ek hi hidayat bar bar nahi
    navSpokenKeys[key]=1;
  }
  try{if(window.Android&&Android.speak)Android.speak(text)}catch(e){}
}
function stopSpeakNav(){try{if(window.Android&&Android.stopSpeak)Android.stopSpeak()}catch(e){}}
window.testVoiceNav=function(ev){
  if(ev){ev.stopPropagation();ev.preventDefault()}
  // Test hamesha bolega — toggle OFF tha to ON ho jayega (native taraf bhi)
  voiceNavOn=true;
  try{localStorage.setItem('pm_voice_nav','1')}catch(e){}
  updateVoiceToggleUI();
  var status=null;
  try{if(window.Android&&Android.testVoice)status=Android.testVoice()}catch(e){}
  if(status){
    try{var st=JSON.parse(status);
      if(st.langMissing)toast('English voice data missing hai — Settings se download karein');
      else if(st.volume===0)toast('Media volume band tha — barha diya hai, test line sunen');
      else toast('Voice test: English line boli ja rahi hai…');
    }catch(e){toast('Voice test: English line boli ja rahi hai…')}
  }else{
    // Purana bridge / web fallback
    try{if(window.Android&&Android.setVoiceEnabled)Android.setVoiceEnabled(true)}catch(e){}
    speakNav('PathMate voice navigation is working. In two hundred meters, turn right.',null,true);
    toast('Voice test: English line boli ja rahi hai…');
  }
};

updateVoiceToggleUI();

// ---------- Navigation mode (v14): sirf route + hum, camera follow ----------
var navOn=false,navRoute=null,navCum=[],navTotal=0,navSteps=[],navFollow=true,
    navOffCount=0,navRerouting=false,navArrived=false,navDoneLine=null,navAheadLine=null,
    navAheadGlow=null,navLastAlong=0,navLastReroute=0,navHeading=null;
function havM(a,b){
  var R=6371000,dLa=(b[0]-a[0])*Math.PI/180,dLn=(b[1]-a[1])*Math.PI/180;
  var h=Math.sin(dLa/2)*Math.sin(dLa/2)+Math.cos(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.sin(dLn/2)*Math.sin(dLn/2);
  return 2*R*Math.asin(Math.sqrt(h));
}
function cumDistances(coords){
  var cum=[0];
  for(var i=1;i<coords.length;i++)cum.push(cum[i-1]+havM(coords[i-1],coords[i]));
  return cum;
}
// Route polyline par projection: kitna safar ho gaya, route se kitni door, snapped point
function projectOnRoute(coords,cum,pos){
  var best={distAlong:0,distToRoute:1e12,snapped:coords[0],segIdx:0};
  var kx=111320*Math.cos(pos[0]*Math.PI/180),ky=110540;
  var px=pos[1]*kx,py=pos[0]*ky;
  for(var i=0;i<coords.length-1;i++){
    var a=coords[i],b=coords[i+1];
    var ax=a[1]*kx,ay=a[0]*ky,bx=b[1]*kx,by=b[0]*ky;
    var dx=bx-ax,dy=by-ay,len2=dx*dx+dy*dy;
    var t=len2?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/len2)):0;
    var cx=ax+t*dx,cy=ay+t*dy;
    var d=Math.sqrt((px-cx)*(px-cx)+(py-cy)*(py-cy));
    if(d<best.distToRoute){
      best={distAlong:cum[i]+t*(cum[i+1]-cum[i]),distToRoute:d,
        snapped:[cy/ky,cx/kx],segIdx:i};
    }
  }
  return best;
}
function bearingDeg(a,b){
  var dLn=(b[1]-a[1])*Math.PI/180,la1=a[0]*Math.PI/180,la2=b[0]*Math.PI/180;
  var y=Math.sin(dLn)*Math.cos(la2);
  var x=Math.cos(la1)*Math.sin(la2)-Math.sin(la1)*Math.cos(la2)*Math.cos(dLn);
  return (Math.atan2(y,x)*180/Math.PI+360)%360;
}
function navMeIcon(heading){
  var rot=(heading==null?0:heading)+mapBearing();
  return L.divIcon({className:'',iconSize:[44,44],iconAnchor:[22,22],
    html:'<div class="nav-me"><svg class="arr" width="26" height="26" viewBox="0 0 24 24" style="transform:rotate('+rot+'deg)"><path d="M12 2l6 17-6-4-6 4z" fill="#FFC400" stroke="#10182B" stroke-width="1.4"/></svg></div>'});
}
function prepareNavRoute(rt){
  navRoute=rt;
  navCum=cumDistances(rt.coords);
  navTotal=navCum[navCum.length-1]||rt.distance||0;
  navSteps=(rt.steps||[]).map(function(st){
    var pr=projectOnRoute(rt.coords,navCum,[st.lat,st.lng]);
    return {name:st.name,type:st.type,modifier:st.modifier,along:pr.distAlong};
  }).sort(function(a,b){return a.along-b.along});
  navLastAlong=0;navOffCount=0;
  navSpokenKeys={};
}
var _pendingNavLines=null;
function redrawPendingNavLines(){
  if(_pendingNavLines&&navOn){
    var p=_pendingNavLines;_pendingNavLines=null;
    drawNavLines(p[0],p[1],p[2]);
  }
}
function drawNavLines(along,snapped,segIdx){
  if(!map||!navRoute)return;
  // v22: GeoJSON layers GPU par map ke saath render hoti hain — pinch/
  // rotate/pan par line sadak se uth hi nahi sakti, koi guard nahi chahiye.
  var coords=navRoute.coords;
  var done=coords.slice(0,segIdx+1);done.push(snapped);
  var ahead=[snapped].concat(coords.slice(segIdx+1));
  if(navDoneLine&&map.hasLayer(navDoneLine))navDoneLine.setLatLngs(done);
  else navDoneLine=L.polyline(done,{interactive:false,color:'#8A97AC',weight:6,opacity:.75}).addTo(map);
  if(navAheadGlow&&map.hasLayer(navAheadGlow))navAheadGlow.setLatLngs(ahead);
  else navAheadGlow=L.polyline(ahead,{interactive:false,color:'#FFC400',weight:13,opacity:.30}).addTo(map);
  if(navAheadLine&&map.hasLayer(navAheadLine))navAheadLine.setLatLngs(ahead);
  else navAheadLine=L.polyline(ahead,{interactive:false,color:'#FFC400',weight:7,opacity:1}).addTo(map);
}
function instrText(st){
  if(!st)return 'Rasta follow karein';
  var road=st.name?(' — '+st.name):'';
  var m=st.modifier||'';
  if(st.type==='arrive')return 'Manzil aa gayi'+road;
  if(st.type==='depart')return 'Safar shuru karein'+road;
  if(m==='left')return 'Baayein mudein'+road;
  if(m==='right')return 'Daayein mudein'+road;
  if(m==='slight left')return 'Halka baayein rakhein'+road;
  if(m==='slight right')return 'Halka daayein rakhein'+road;
  if(m==='sharp left')return 'Tez baayein mudein'+road;
  if(m==='sharp right')return 'Tez daayein mudein'+road;
  if(m==='uturn')return 'U-turn lein'+road;
  if(st.type==='roundabout'||st.type==='rotary')return 'Gol chakkar se niklein'+road;
  if(st.type==='merge')return 'Main road par mil jayein'+road;
  if(st.type==='fork')return (m.indexOf('left')>=0?'Baayein wala rasta lein':'Daayein wala rasta lein')+road;
  return 'Seedha chalte rahein'+road;
}

function spokenInstrText(st){
  if(!st)return 'Follow the route';
  var road=st.name?(' onto '+st.name):'';
  var m=st.modifier||'';
  if(st.type==='arrive')return 'You have arrived';
  if(st.type==='depart')return 'Start your journey'+road;
  if(m==='left')return 'Turn left'+road;
  if(m==='right')return 'Turn right'+road;
  if(m==='slight left')return 'Keep slightly left'+road;
  if(m==='slight right')return 'Keep slightly right'+road;
  if(m==='sharp left')return 'Make a sharp left turn'+road;
  if(m==='sharp right')return 'Make a sharp right turn'+road;
  if(m==='uturn')return 'Make a U-turn'+road;
  if(st.type==='roundabout'||st.type==='rotary')return 'Exit the roundabout'+road;
  if(st.type==='merge')return 'Merge onto the main road'+road;
  if(st.type==='fork')return (m.indexOf('left')>=0?'Keep left at the fork':'Keep right at the fork')+road;
  return 'Continue straight'+road;
}
function arrowRot(st){
  if(!st)return 0;
  var m=st.modifier||'';
  if(m==='left')return -90;if(m==='right')return 90;
  if(m==='slight left')return -45;if(m==='slight right')return 45;
  if(m==='sharp left')return -135;if(m==='sharp right')return 135;
  if(m==='uturn')return 180;
  return 0;
}
function enterNavigation(rt){
  if(!map||!rt||!rt.coords||rt.coords.length<2)return;
  navOn=true;navArrived=false;navFollow=true;navRerouting=false;
  navHeadingUp=true;navHeadingPaused=false;updateHeadingToggle();updateCompass();
  prepareNavRoute(rt);
  document.body.classList.add('nav-on');
  document.body.classList.remove('nav-bars-hidden','map-full');
  // sirf route + hum: baaki layers chhupao
  routeLayers.forEach(function(l){map.removeLayer(l)});routeLayers=[];
  routeLabels.forEach(function(l){map.removeLayer(l)});routeLabels=[];
  renderPins(); // navOn=true hai, pins cluster source se chhup jayenge
  $('nav-arrival').className='';
  $('nav-mode-chip').textContent=MODES[transport].label;
  $('nav-recenter').style.display='none';
  try{Android.setKeepScreenOn(true)}catch(e){}
  try{Android.startGps()}catch(e){}
  var start=myPos?[myPos.lat,myPos.lng]:rt.coords[0];
  var pr=projectOnRoute(rt.coords,navCum,start);
  drawNavLines(pr.distAlong,pr.snapped,pr.segIdx);
  if(gpsMarker)gpsMarker.setIcon(navMeIcon(navHeading)).setLatLng(start);
  setTimeout(function(){
    if(map){map.invalidateSize();window._navProgMove=true;map.setView(start,16,{animate:true});setTimeout(function(){window._navProgMove=false},700)}
    updateNavigation(start[0],start[1],null,null);
  },120);
  updateVoiceToggleUI();
  toast('Navigation ON — map aapko follow karega');
  speakNav('Navigation started. Your destination is '+distWords(navTotal)+' away.','start');
}
function updateNavigation(lat,lng,bearing,speed){
  if(!navOn||!navRoute||!map)return;
  var pos=[lat,lng];
  var pr=projectOnRoute(navRoute.coords,navCum,pos);
  // heading: GPS bearing, warna route ki direction
  var heading=null;
  if(bearing!=null&&bearing>=0&&speed!=null&&speed>0.7)heading=bearing;
  else{
    var nxt=navRoute.coords[Math.min(pr.segIdx+1,navRoute.coords.length-1)];
    if(nxt)heading=bearingDeg(pr.snapped,nxt);
  }
  navHeading=heading;
  if(gpsMarker)gpsMarker.setIcon(navMeIcon(heading)).setLatLng(pos);
  if(navHeadingUp&&!navHeadingPaused&&heading!=null&&Math.abs(angDiff(mapBearing(),-heading))>3)
    setBearingSmooth(-heading,650);
  drawNavLines(pr.distAlong,pr.snapped,pr.segIdx);
  navLastAlong=pr.distAlong;
  var remain=Math.max(0,navTotal-pr.distAlong);
  var m=MODES[transport];
  var remainSec=m.speedKmh?remain/(m.speedKmh*1000/3600)
    :(navTotal>0?(navRoute.duration||0)*remain/navTotal:0);
  var eta=new Date(Date.now()+remainSec*1000);
  $('nav-remain').textContent=fmtDist(remain)+' baaki';
  $('nav-eta').textContent='ETA '+eta.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+' \u00b7 '+fmtDur(remainSec);
  // next instruction
  var next=null,nextIdx=-1;
  for(var i=0;i<navSteps.length;i++){if(navSteps[i].along>pr.distAlong+12){next=navSteps[i];nextIdx=i;break}}
  if(next){
    $('nav-instr').textContent=instrText(next);
    $('nav-instr-sub').textContent=fmtDist(Math.max(0,next.along-pr.distAlong))+' baad \u00b7 '+destName;
    $('nav-arrow-svg').style.transform='rotate('+arrowRot(next)+'deg)';
    // voice: mor se 200m aur 50m pehle hidayat bolo (dedupe step+bucket)
    var distNext=next.along-pr.distAlong;
    if(!navArrived&&next.type!=='depart'&&next.type!=='arrive'){
      var spoken=spokenInstrText(next);
      if(distNext<=70)speakNav('In '+distWords(distNext)+', '+spoken.charAt(0).toLowerCase()+spoken.slice(1),'step'+nextIdx+'-50');
      else if(distNext<=220)speakNav('In '+distWords(distNext)+', '+spoken.charAt(0).toLowerCase()+spoken.slice(1),'step'+nextIdx+'-200');
    }
  }else{
    $('nav-instr').textContent='Manzil qareeb hai';
    $('nav-instr-sub').textContent=destName+' \u00b7 '+fmtDist(remain)+' baaki';
    $('nav-arrow-svg').style.transform='rotate(0deg)';
  }
  // family progress
  if(navTotal>0)$('fam-progress').style.width=Math.min(100,Math.round(pr.distAlong/navTotal*100))+'%';
  // camera follow (zoom hua wa, user center se thora neeche taake aage ka rasta dikhe)
  if(navFollow&&!navArrived&&!window._userGesturing){
    var z=map.getZoom();if(z<15||z>17)z=16;
    window._navProgMove=true;
    map.setView(pos,z,{animate:true,duration:.6});
    setTimeout(function(){window._navProgMove=false},700);
  }
  // arrival
  var distDest=dest?havM(pos,[dest.lat,dest.lng]):remain;
  if(!navArrived&&(distDest<40||remain<35)){
    navArrived=true;
    $('nav-arrival-s').textContent=destName+' pohnch gaye hain. Ghar walay ko bata dein?';
    $('nav-arrival').className='show';
    toast('Manzil aa gayi');
    speakNav('You have arrived at your destination.','arrival');
    return;
  }
  // off-route: route se >60m door, 3 updates lagatar
  if(pr.distToRoute>60&&!navArrived){
    navOffCount++;
    if(navOffCount>=3&&!navRerouting&&Date.now()-navLastReroute>15000)rerouteNavigation(pos);
  }else navOffCount=0;
}
function rerouteNavigation(pos){
  if(!dest)return;
  navRerouting=true;navLastReroute=Date.now();navOffCount=0;
  toast('Raste se hat gaye — naya rasta bana rahe hain…');
  httpGetJson(osrmUrl([{lat:pos[0],lng:pos[1]},dest],false),function(data){
    navRerouting=false;
    if(!navOn)return;
    if(data&&data.routes&&data.routes.length){
      var rt=toRoute(data.routes[0]);rt.duration=modeDur(rt);rt.kind='recommended';
      prepareNavRoute(rt);
      var pr=projectOnRoute(rt.coords,navCum,pos);
      drawNavLines(pr.distAlong,pr.snapped,pr.segIdx);
      toast('Rasta dobara banaya — naye raste par chalein');
      speakNav('Route recalculated. Please follow the new route.',null);
      updateNavigation(pos[0],pos[1],null,null);
    }else{toast('Naya rasta nahi mila — net check karein');speakNav('Could not find a new route. Please check your internet connection.',null)}
  },function(){navRerouting=false;if(navOn){toast('Naya rasta nahi mila — net check karein');speakNav('Could not find a new route. Please check your internet connection.',null)}});
}
window.toggleNavBars=function(ev){
  if(ev&&ev.target&&(ev.target.id==='nav-end'||ev.target.id==='nav-recenter'))return;
  if(!navOn)return;
  document.body.classList.toggle('nav-bars-hidden');
  setTimeout(function(){if(map)map.invalidateSize()},80);
};
window.navRecenter=function(ev){
  if(ev){ev.stopPropagation();ev.preventDefault()}
  navFollow=true;navHeadingPaused=false;updateHeadingToggle();updateCompass();
  if(navHeadingUp&&navHeading!=null)setBearingSmooth(-navHeading,600);
  $('nav-recenter').style.display='none';
  if(myPos&&map){window._navProgMove=true;map.setView([myPos.lat,myPos.lng],16,{animate:true});setTimeout(function(){window._navProgMove=false},700)}
};
window.navArrivedSend=function(ev){
  if(ev)ev.stopPropagation();
  sendReached();
};
window.endNavigation=function(ev,silent){
  if(ev){ev.stopPropagation();ev.preventDefault()}
  clearJourney('end',{silent:!!silent});
};

;

// ---------- Family tracking ----------
function renderTrustedSaved(){
  var saved='';try{saved=Android.getTrusted()||''}catch(e){}
  var box=$('trusted-saved');if(!box)return;
  if(saved){
    box.innerHTML='<div class="trusted-row" onclick="useSavedTrusted()"><div class="av">G</div><div><div class="n">Ghar wala</div><div class="r">'+escHtml(saved)+'</div></div><span class="chev">&#8250;</span></div>';
  }else{
    box.innerHTML='<p class="muted small">Abhi koi trusted contact save nahi hai. Neeche ghar walay ka number likhein — tracking ON karte hi wohi number save ho jayega aur location usi ko jayegi.</p>';
  }
}
function useSavedTrusted(){
  var saved='';try{saved=Android.getTrusted()||''}catch(e){}
  if(saved){$('trusted').value=saved.replace('+92','');toast('Save shuda number lag gaya: '+saved)}
}
function trustedValue(){
  var v=$('trusted').value.trim().replace(/[\s-]/g,'');
  if(!v)return '';
  if(v.indexOf('+')!==0)v='+92'+v.replace(/^0/,'');
  return v;
}
function toggleTracking(forceOn){
  if(!trackingOn||forceOn){
    var num=trustedValue();
    if(!num){toast('Pehle ghar walay ka number likhein');navTo('track');return}
    if(!$('track-consent').checked){toast('Consent checkbox par tick karein');navTo('track');return}
    trackingOn=true;
    Android.saveTrusted(num);
    Android.startTracking(num);
    $('btn-track').innerHTML='Tracking OFF karein <span class="arr">&#8594;</span>';
    $('track-state').textContent='ON';$('track-state').style.color='var(--green)';
    $('way-title').textContent='On the way home';
    $('way-sub').textContent='Har 5 minute mein location SMS ja raha hai';
    toast('Tracking ON — internet waves se live + har 5 minute SMS backup');wavesStartPublish();
    if(radioBroadcastWanted){try{Android.setRadioCodes(waveCode,waveJoinCode);Android.setRadioBroadcast(true)}catch(e){}}
  }else{
    trackingOn=false;
    Android.stopTracking();
    $('btn-track').innerHTML='Tracking ON karein <span class="arr">&#8594;</span>';
    $('track-state').textContent='OFF';$('track-state').style.color='var(--muted)';
    $('way-sub').textContent='Tracking on karein, ghar walay be-fikar rahenge';
    toast('Tracking band kar di');wavesStopPublish();
    if(!sosOn){try{Android.setRadioBroadcast(false)}catch(e){}}
  }
  updateNet();
}
function sendLocationSms(manual){
  var num=trustedValue();
  if(!num){toast('Pehle ghar walay ka number likhein');return}
  if(!myPos){toast('GPS abhi nahi mila');return}
  $('last-sent').textContent='Location SMS bhej rahe hain…';
  Android.sendLocationSms(num);
  if(manual)toast('Location SMS bhej rahe hain — result yahin dikhega');
}
function sendReached(){
  var num=trustedValue();
  if(!num){toast('Pehle ghar walay ka number likhein');return}
  Android.sendSms(num,'PATHMATE: Main ghar pohnch gaya/gayi hun. Alhamdulillah, mehfooz hun.');
  toast('Ghar pohnchnay ka SMS bhej rahe hain…');
  $('way-title').textContent='Ghar pohnch gaye';
  $('way-sub').textContent='Mehfooz safar mukammal ho gaya';
  $('fam-progress').style.width='100%';
  if(trackingOn)toggleTracking();
  clearJourney('arrived');
}
window.onFamilySms=function(lat,lng,battery,from){
  famBattery=battery;
  if(map){
    if(famMarker)map.removeLayer(famMarker);
    famMarker=L.marker([lat,lng],{icon:L.divIcon({className:'',html:'<div class="fam-pin"><span>F</span></div>',iconSize:[52,52],iconAnchor:[26,48]})}).addTo(map)
      .bindPopup('<b>Family member</b><br>Battery '+battery+'%<br>'+new Date().toLocaleTimeString()).openPopup();
    map.setView([lat,lng],15);
  }
  var t=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  $('fam-name').textContent='Family';
  $('fam-eta').innerHTML='location SMS se mili <b>'+t+'</b>';
  $('fam-updated').textContent='Location updated';
  $('fam-updated-s').textContent=t+' par SMS se';
  $('way-title').textContent='On the way home';
  $('way-sub').textContent='Family safely on the way hai — SMS se location mili';
  updateBattery(battery,true);
  toast('Family location SMS se mil gayi (BAT'+battery+'%)');
};
window.onTrackingSent=function(timeStr){
  $('last-sent').textContent='Aakhri location SMS: '+timeStr;
};
// ---------- SMS reliability (v8) ----------
function locationText(){
  if(!myPos)return 'PATHMATE: meri location abhi GPS se nahi mili.';
  var t=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',hour12:false});
  return 'PATHMATE '+myPos.lat.toFixed(5)+','+myPos.lng.toFixed(5)+' '+t
    +'\nMeri location: https://maps.google.com/?q='+myPos.lat.toFixed(5)+','+myPos.lng.toFixed(5);
}
function refreshSmsInfo(){
  var info={permission:false,sims:[],selectedSubId:-1,lastStatus:'',lastTime:'',paused:false};
  try{info=JSON.parse(Android.getSmsInfo())}catch(e){}
  $('sms-perm').textContent=info.permission?'Allow hai ✓':'Allow nahi hai — tap karke allow karein';
  $('sms-perm').style.color=info.permission?'#3ddc84':'#ff7b72';
  $('sms-perm').onclick=info.permission?null:function(){Android.requestSmsPermission()};
  var sel=$('sms-sim');var cur=String(info.selectedSubId);
  sel.innerHTML='<option value="-1">Default SIM (phone ki setting)</option>'
    +(info.sims||[]).map(function(x){return '<option value="'+x.id+'">'+x.label+'</option>'}).join('');
  sel.value=cur;
  var chosen=(info.sims||[]).filter(function(x){return String(x.id)===cur})[0];
  $('sms-sim-label').textContent=chosen?chosen.label:((info.sims&&info.sims.length>1)?'Default SIM':'Ek hi SIM');
  if(info.lastStatus)setSmsLast(info.lastStatus,info.lastTime,info.paused?'bad':'');
  $('sms-fallback').style.display=(info.paused||info.failStreak>0)?'block':'none';
}
function setSmsLast(txt,time,cls){
  var el=$('sms-last');el.textContent=txt+(time?' ('+time+')':'');el.className='v '+(cls||'');
}
window.pickSim=function(v){
  try{Android.setSim(parseInt(v,10))}catch(e){}
  toast('SIM select ho gayi — ab location SMS bhej kar check karein');
  refreshSmsInfo();
};
window.onSmsPermission=function(granted){
  toast(granted?'SMS permission mil gayi':'SMS permission nahi mili — SMS nahi ja sakega');
  refreshSmsInfo();
};
window.onSmsStatus=function(status,reason,time,failStreak,paused){
  if(status==='sending'){setSmsLast('Bhej rahe hain…',time,'wait');return}
  if(status==='sent'||status==='delivered'){
    setSmsLast((status==='delivered'?'Deliver ho gaya ✓':'Bheja gaya ✓'),time,'ok');
    $('last-sent').textContent='Aakhri location SMS: '+time+' — '+(status==='delivered'?'pohnch gaya':'bhej diya');
    $('sms-fallback').style.display='none';
    toast(status==='delivered'?'SMS ghar walay tak pohnch gaya':'SMS bhej diya gaya');
    return;
  }
  if(status==='ready'){setSmsLast('Dobara try kar sakte hain',time,'wait');return}
  setSmsLast('Fail: '+reason,time,'bad');
  $('last-sent').textContent='SMS fail ('+time+')';
  $('sms-fallback').style.display='block';
  if(paused){
    toast('SMS baar baar fail ho raha hai — auto SMS rok diya. Balance/package check karein ya neeche wala tareeqa use karein');
    $('way-sub').textContent='Auto SMS ruka hua hai — SMS fail ho raha tha. Neeche se WhatsApp/SMS app se bhejein';
  }else{
    toast('SMS fail: '+reason);
  }
  refreshSmsInfo();wavesChannelUpdate(status);
};
window.fallbackSmsApp=function(){
  var num=trustedValue();if(!num){toast('Pehle ghar walay ka number likhein');return}
  Android.openSmsComposer(num,locationText());
};
window.fallbackWhatsApp=function(){
  var num=trustedValue();if(!num){toast('Pehle ghar walay ka number likhein');return}
  Android.openWhatsApp(num,locationText());
};
window.fallbackCopy=function(){Android.copyText(locationText())};
window.retrySmsNow=function(){
  try{Android.retrySms()}catch(e){}
  $('sms-fallback').style.display='none';
  sendLocationSms(true);
};

// ---------- Report ----------
var REPORT_CATS=[
  ['dark','Streetlight<br>broken','<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#FFC400" stroke-width="2"><path d="M7 21V5a2 2 0 0 1 2-2h6"/><path d="M13 3h5l-1.2 3.4H14z" fill="#FFC400"/><path d="M4 21h6"/></svg>'],
  ['dark','Dark spot','<svg width="42" height="42" viewBox="0 0 24 24" fill="#FFC400"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>'],
  ['shade','Shade point','<svg width="42" height="42" viewBox="0 0 24 24" fill="#FFC400"><circle cx="12" cy="9" r="6.5"/><path d="M11 13.5h2V21h-2z"/></svg>'],
  ['sabeel','Sabeel water','<svg width="42" height="42" viewBox="0 0 24 24" fill="#FFC400"><path d="M12 3s5.5 6 5.5 10a5.5 5.5 0 0 1-11 0C6.5 9 12 3 12 3z"/><path d="M4 20.5c2.5-1.8 5-1.8 8 0s5.5 1.8 8 0" fill="none" stroke="#FFC400" stroke-width="2"/></svg>'],
  ['crowd','Crowd level','<svg width="42" height="42" viewBox="0 0 24 24" fill="#FFC400"><circle cx="9" cy="9" r="3.6"/><circle cx="17.5" cy="10" r="3"/><path d="M2.5 20.5c.8-3.8 3.4-5.7 6.5-5.7s5.7 1.9 6.5 5.7zM15.8 15.2c3 .2 5.2 2 6 5.3h-4.6c-.3-2.1-.8-3.9-1.4-5.3z"/></svg>'],
  ['danger','Open gutter<br>danger','<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#FFC400" stroke-width="2"><path d="M12 4L21 18H3z"/><path d="M12 10v4"/><circle cx="12" cy="16.4" r=".6" fill="#FFC400"/><ellipse cx="12" cy="21" rx="7" ry="1.6"/></svg>']
];
function buildReportGrid(){
  $('report-grid').innerHTML=REPORT_CATS.map(function(c,i){
    return '<div class="tile" id="tile-'+i+'" onclick="pickReport('+i+')"><span class="radio2"></span>'
      +'<div class="ic">'+c[2]+'</div><div class="lb">'+c[1]+'</div></div>';
  }).join('');
  if(reportType!=null)pickReport(reportType,true);
}
window.pickReport=function(i,silent){
  reportType=i;
  REPORT_CATS.forEach(function(c,j){
    var t=$('tile-'+j);if(!t)return;
    t.className='tile'+(j===i?' sel':'');
    t.querySelector('.radio2').innerHTML=(j===i?'&#10003;':'');
  });
  $('report-summary').style.display='flex';
  $('report-summary-t').innerHTML=REPORT_CATS[i][1].replace('<br>',' ');
};
function submitReport(){
  if(reportType==null){toast('Pehle category chunein');return}
  var pos=reportPos||(myPos?{lat:myPos.lat,lng:myPos.lng}:null);
  if(!pos){toast('GPS nahi mila — map par tap karke jagah chunein');return}
  var cat=REPORT_CATS[reportType];
  var label=cat[1].replace('<br>',' ')+' — user report';
  Android.addPin(cat[0],label,pos.lat,pos.lng);
  loadPins();
  toast('Report save ho gayi — map aur route scoring mein shamil hai');
  reportPos=null;
  if(dest&&routes.length)scoreAndRenderRoutes();
  navTo('home');
}


// ---------- Collapsible sheets (poora map view) ----------
function fitRouteToMap(){
  try{
    if(!map||typeof L==='undefined')return;
    var ordered=window._ordered||[];
    var sel=ordered[selectedRoute];
    var coords=(sel&&sel.coords&&sel.coords.length)?sel.coords:[];
    if(!coords.length)ordered.forEach(function(rt){coords=coords.concat(rt.coords||[])});
    if(coords.length)map.fitBounds(L.latLngBounds(coords),{padding:[28,28]});
  }catch(e){console.error(e)}
}
function refreshMapSize(fitRoute){
  [60,240,460].forEach(function(ms){
    setTimeout(function(){
      if(map){map.invalidateSize();if(fitRoute)fitRouteToMap()}
    },ms)
  })
}
function syncSheetButtons(el){
  if(!el)return;
  var collapsed=el.classList.contains('collapsed');
  el.querySelectorAll('.sheet-min-btn').forEach(function(b){
    b.innerHTML=collapsed?'&#8963; Expand':'&#8964; Minimize';
  });
  var hint=el.querySelector('.grab-hint');
  if(hint)hint.innerHTML='<span class="grab-chev">&#8964;</span> '+(collapsed?'Tap / upar swipe — sheet kholein':'Neeche swipe / tap — poora map');
}
function setSheetCollapsed(id,collapsed){
  var el=$(id);if(!el)return false;
  el.classList.toggle('collapsed',!!collapsed);
  if(collapsed)el.scrollTop=0;
  syncSheetButtons(el);
  refreshMapSize(collapsed&&id==='sheet-routes');
  return el.classList.contains('collapsed');
}
function toggleSheet(id,ev){
  if(ev){ev.preventDefault();ev.stopPropagation()}
  var el=$(id);if(!el)return;
  setSheetCollapsed(id,!el.classList.contains('collapsed'));
}
function collapseSheet(id){setSheetCollapsed(id,true)}
function expandSheet(id){setSheetCollapsed(id,false)}
function toggleFromTo(ev){
  if(ev){ev.preventDefault();ev.stopPropagation()}
  var card=$('fromto');if(!card)return;
  var mini=card.classList.toggle('mini');
  var dest=$('fromto-dest'),sum=$('fromto-summary-dest');
  if(dest&&sum)sum.textContent=dest.textContent;
  var chip=$('dest-lock-chip'),miniChip=$('dest-lock-chip-mini');
  if(chip&&miniChip)miniChip.classList.toggle('on',chip.classList.contains('on'));
  refreshMapSize(mini);
}
function toggleMapFull(){
  var full=document.body.classList.toggle('map-full');
  if(full){
    ['sheet-home','sheet-routes','sheet-track','sheet-report','sheet-profile','sheet-features'].forEach(function(id){
      var el=$(id);if(el){el.classList.add('collapsed');syncSheetButtons(el)}
    });
    toast('Poora map — band karne ke liye upar wala button dabayein');
  }else{
    var cur=document.querySelector('.sheet:not([style*="none"])');
    if(cur){cur.classList.remove('collapsed');syncSheetButtons(cur)}
  }
  refreshMapSize(full);
}
(function initGrabHandles(){
  document.querySelectorAll('.grab-wrap').forEach(function(h){
    var startY=null,startT=0,handled=false;
    h.addEventListener('touchstart',function(e){
      if(e.target.closest&&e.target.closest('.sheet-min-btn'))return;
      startY=e.touches[0].clientY;startT=Date.now();handled=false;
    },{passive:true});
    h.addEventListener('touchmove',function(e){
      if(startY==null||handled)return;
      var dy=e.touches[0].clientY-startY;
      if(Math.abs(dy)>24){
        handled=true;
        if(dy>0)collapseSheet(h.getAttribute('data-sheet'));
        else expandSheet(h.getAttribute('data-sheet'));
      }
    },{passive:true});
    h.addEventListener('touchend',function(e){
      if(startY==null)return;
      var dy=(e.changedTouches&&e.changedTouches[0]?e.changedTouches[0].clientY:startY)-startY;
      startY=null;
      if(handled){handled=false;return}
      if(Math.abs(dy)>24){
        if(dy>0)collapseSheet(h.getAttribute('data-sheet'));
        else expandSheet(h.getAttribute('data-sheet'));
      }else if(Date.now()-startT<600){
        toggleSheet(h.getAttribute('data-sheet'));
      }
      handled=true;
      setTimeout(function(){handled=false},350);
    },{passive:true});
    h.addEventListener('click',function(e){
      if(e.target.closest&&e.target.closest('.sheet-min-btn'))return;
      if(handled)return;
      toggleSheet(h.getAttribute('data-sheet'));
    });
  });
  document.querySelectorAll('.sheet').forEach(syncSheetButtons);
})();
var _errToastAt=0;
window.onerror=function(msg,src,line){
  console.error('PathMate error:',msg,src,line);
  var now=Date.now();
  if(now-_errToastAt>6000){_errToastAt=now;try{toast('Kuch garbar ho gayi — dobara try karein')}catch(e){}}
  return true;
};

// ---------- Nav ----------
function navTo(tab){
  ['home','routes','track','report','profile','features'].forEach(function(t){
    $('sheet-'+t).style.display=(t===tab)?'block':'none';
  });
  if(tab==='profile')loadProfile();
  ['home','track','report','profile','features'].forEach(function(t){
    $('nav-'+t).className=(t===tab)?'on':'';
  });
  document.body.classList.toggle('routes-open',tab==='routes');
  expandSheet('sheet-'+tab);
  $('fromto').style.display=(tab==='routes')?'block':'none';
  $('map-chips').style.display=(tab==='routes')?'none':'flex';
  if(tab==='report'){
    buildReportGrid();
    if(myPos&&!reportPos)$('report-loc').textContent='Lat '+myPos.lat.toFixed(5)+', Long '+myPos.lng.toFixed(5);
  }
  if(tab==='track'){
    var saved=Android.getTrusted();
    if(saved&&!$('trusted').value)$('trusted').value=saved.replace('+92','');
    renderTrustedSaved();
    updateBattery(famBattery!=null?famBattery:Android.getBattery(),famBattery!=null);
    refreshSmsInfo();
  }
  setTimeout(function(){if(map)map.invalidateSize()},200);
}

// ---------- Responsive: orientation/resize par map theek karo ----------
var _resizeTimer=null;
function onViewportChange(){
  clearTimeout(_resizeTimer);
  _resizeTimer=setTimeout(function(){if(map)map.invalidateSize()},180);
}
window.addEventListener('resize',onViewportChange);
window.addEventListener('orientationchange',onViewportChange);
if(window.visualViewport)window.visualViewport.addEventListener('resize',onViewportChange);

// ---------- Boot ----------
(function(){
  var h=new Date().getHours();
  mode=(h>=19||h<6)?'night':'day';setTransport(transport,true);
  if(Android.hasSession())enterApp();
  else show('scr-login');
  setTimeout(function(){var sp=$('splash');if(sp){sp.classList.add('hide');setTimeout(function(){sp.style.display='none'},500)}},900);
})();

;

// ---------- Live Waves: MQTT real-time backup channel (v9) ----------
// SMS fail ho to location internet waves (MQTT) se live travel karti hai.
var WAVES_BROKERS=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'];
var waveClient=null,waveConnected=false,waveBrokerIdx=0,wavePubTimer=null,wavePublishing=false;
var waveCode=(function(){try{return localStorage.getItem('pm_wave_code')||''}catch(e){return ''}})();
var waveJoinCode=(function(){try{return localStorage.getItem('pm_wave_join')||''}catch(e){return ''}})();
var smsLastOk=null,lastWaveRx=0,lastWaveTx=0;
function genWaveCode(){
  var chars='ABCDEFGHJKMNPQRSTUVWXYZ23456789',c='';
  for(var i=0;i<6;i++)c+=chars[Math.floor(Math.random()*chars.length)];
  return c;
}
function waveTopic(code){return 'pathmate/'+code+'/location'}
function wavesInit(){
  if(!waveCode){waveCode=genWaveCode();try{localStorage.setItem('pm_wave_code',waveCode)}catch(e){}}
  $('wave-code').textContent=waveCode;
  if(waveJoinCode)$('wave-join').value=waveJoinCode;
  wavesConnect();
  wavesChannelUpdate();
}
function wavesConnect(){
  if(typeof mqtt==='undefined'){$('wave-state').textContent='Library nahi mili';return}
  try{if(waveClient)waveClient.end(true)}catch(e){}
  waveConnected=false;wavesUi();
  var url=WAVES_BROKERS[waveBrokerIdx%WAVES_BROKERS.length];
  try{
    waveClient=mqtt.connect(url,{clientId:'pathmate-'+Math.random().toString(16).slice(2,10),
      clean:true,connectTimeout:9000,reconnectPeriod:6000,keepalive:45});
  }catch(e){waveBrokerIdx++;setTimeout(wavesConnect,4000);return}
  waveClient.on('connect',function(){
    waveConnected=true;wavesUi();wavesChannelUpdate();
    if(waveJoinCode)waveClient.subscribe(waveTopic(waveJoinCode),{qos:0});
    if(wavePublishing)wavesPublishOnce();
  });
  waveClient.on('message',function(topic,payload){
    try{
      var d=JSON.parse(payload.toString());
      if(d&&typeof d.lat==='number'&&typeof d.lng==='number')onFamilyWave(d);
    }catch(e){}
  });
  var down=function(){
    if(waveConnected){waveConnected=false;wavesUi();wavesChannelUpdate()}
  };
  waveClient.on('offline',down);
  waveClient.on('close',down);
  waveClient.on('error',function(){
    down();
    // doosra broker try karo agar pehla jawab na de
    if(!waveConnected){waveBrokerIdx++;try{waveClient.end(true)}catch(e){}setTimeout(wavesConnect,5000)}
  });
}
function wavesUi(){
  $('wave-dot').className='wave-dot'+(waveConnected?' on':'');
  $('wave-state').textContent=waveConnected?'Connected — live hai':'Band hai / net nahi';
  $('wave-state').style.color=waveConnected?'#3ddc84':'#ff7b72';
}
function wavesChannelUpdate(smsStatus){
  var radioTxt=(typeof radioInfo!=='undefined'&&radioInfo&&(radioInfo.advertising||radioInfo.scanning))
    ? ' + <span style="color:#3ddc84">Radio Packet (Bluetooth) ON</span>' : '';
  if(smsStatus==='sent'||smsStatus==='delivered')smsLastOk=true;
  else if(smsStatus&&smsStatus!=='sending'&&smsStatus!=='ready')smsLastOk=false;
  var el=$('channel-line');if(!el)return;
  var online=false;try{online=Android.isOnline()}catch(e){}
  if(trackingOn&&waveConnected&&online){
    el.innerHTML='Channel: <span style="color:#3ddc84">Internet waves se LIVE hai</span> + SMS backup har 5 minute'+radioTxt;
  }else if(trackingOn&&!online){
    el.innerHTML='Channel: <span style="color:var(--yellow)">SMS mode</span> — data off hai, waves band hain, SMS se location jayegi'+radioTxt;
  }else if(trackingOn&&smsLastOk===false&&waveConnected){
    el.innerHTML='Channel: SMS fail hai lekin <span style="color:#3ddc84">internet waves se live hai</span>';
  }else if(trackingOn&&smsLastOk===false&&!waveConnected){
    el.innerHTML='Channel: <span style="color:#ff7b72">Net/SMS band hain</span> — '+(radioTxt?'Radio Packet Bluetooth se location ja rahi hai':'balance/net check karein, Radio Packet Mode ON karein ya WhatsApp fallback use karein');
  }else if(waveConnected){
    el.innerHTML='Channel: Waves connected hain — tracking ON karte hi live location jayegi';
  }else{
    el.innerHTML='Channel: SMS ready hai — waves ke liye internet chahiye';
  }
}
function wavesPayload(){
  var name='Family';
  try{var prof=JSON.parse(Android.getProfile()||'{}');if(prof.name)name=prof.name}catch(e){}
  var eta=null;
  try{if(typeof routes!=='undefined'&&routes&&routes.length&&typeof selectedRoute!=='undefined'&&routes[selectedRoute])eta=Math.round(routes[selectedRoute].dur/60)}catch(e){}
  return JSON.stringify({lat:+myPos.lat.toFixed(5),lng:+myPos.lng.toFixed(5),
    bat:(function(){try{return Android.getBattery()}catch(e){return -1}})(),
    time:new Date().toISOString(),name:name,mode:transport,eta:eta});
}
function wavesPublishOnce(){
  if(!wavePublishing||!myPos)return;
  if(waveClient&&waveConnected){
    waveClient.publish(waveTopic(waveCode),wavesPayload(),{qos:0,retain:true});
    lastWaveTx=Date.now();
    $('last-sent').textContent='Live waves se location ja rahi hai (har 30 second) + SMS backup';
  }
}
function wavesStartPublish(){
  wavePublishing=true;
  if(!waveClient||!waveConnected)wavesConnect();
  wavesPublishOnce();
  clearInterval(wavePubTimer);
  wavePubTimer=setInterval(wavesPublishOnce,30000);
  wavesChannelUpdate();
}
function wavesStopPublish(){
  wavePublishing=false;
  clearInterval(wavePubTimer);wavePubTimer=null;
  wavesChannelUpdate();
}
window.copyWaveCode=function(){Android.copyText(waveCode);toast('Family code copy ho gaya: '+waveCode)};
window.shareWaveCode=function(){
  Android.shareText('PathMate Live Waves family code: '+waveCode+'\nPathMate app kholein, GharWala Mode mein ye code Join karein — meri live location map par dikhegi.');
};
window.joinWaveCode=function(){
  var c=$('wave-join').value.trim().toUpperCase();
  if(c.length!==6){toast('6 harf wala family code likhein');return}
  waveJoinCode=c;try{localStorage.setItem('pm_wave_join',c)}catch(e){}
  try{Android.setRadioCodes(waveCode,waveJoinCode)}catch(e){}
  if(waveClient&&waveConnected){
    waveClient.subscribe(waveTopic(c),{qos:0});
    toast('Join ho gaya — family ki live location ka intezaar hai');
  }else{wavesConnect();toast('Waves connect ho rahi hain — code save ho gaya hai')}
};
function onFamilyWave(d){
  lastWaveRx=Date.now();
  famBattery=(typeof d.bat==='number'&&d.bat>=0)?d.bat:famBattery;
  if(map){
    if(famMarker)map.removeLayer(famMarker);
    famMarker=L.marker([d.lat,d.lng],{icon:L.divIcon({className:'',html:'<div class="fam-pin"><span>F</span></div>',iconSize:[52,52],iconAnchor:[26,48]})}).addTo(map)
      .bindPopup('<b>'+(d.name||'Family')+'</b><br>Live (internet waves)<br>Battery '+(d.bat>=0?d.bat+'%':'--')+'<br>'+new Date().toLocaleTimeString());
    map.setView([d.lat,d.lng],15);
  }
  var t=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  $('fam-name').textContent=d.name||'Family';
  $('fam-eta').innerHTML='Live (internet waves) <b>'+t+'</b>'+(d.eta?' &bull; ETA '+d.eta+' min':'');
  if(d.eta){$('fam-eta-n').textContent=d.eta+'m'}
  $('fam-updated').textContent='Location updated';
  $('fam-updated-s').textContent=t+' par — Live (internet)';
  $('way-title').textContent='On the way home';
  $('way-sub').textContent='Family live hai — internet waves se location aa rahi hai';
  if(famBattery!=null)updateBattery(famBattery,true);
}
setTimeout(wavesInit,600);

// ---------- Radio Packet Mode: BLE advertisements (v10) ----------
// Net + SMS dono band hon to location Bluetooth radio packets mein travel karti hai.
var radioInfo=null,sosOn=false;
var radioBroadcastWanted=(function(){try{return localStorage.getItem('pm_radio_broadcast')!=='0'}catch(e){return true}})();
var radioScanWanted=(function(){try{return localStorage.getItem('pm_radio_scan')!=='0'}catch(e){return true}})();
var radioRelayWanted=(function(){try{return localStorage.getItem('pm_radio_relay')!=='0'}catch(e){return true}})();
function radioUi(){
  var info=radioInfo||{};
  var active=!!(info.advertising||info.scanning);
  $('radio-dot').className='radio-dot'+(active?' on':'');
  $('radio-state').textContent=info.advertising&&info.scanning?'Broadcast + Scan ON'
    :info.advertising?'Broadcast ON hai':info.scanning?'Scan ON hai':'Band hai';
  $('radio-state').style.color=active?'#3ddc84':'#ff7b72';
  $('radio-bt').textContent=!info.bleSupported?'Is phone par Bluetooth LE nahi hai'
    :!info.bluetoothOn?'Bluetooth BAND hai — ON karein'
    :!info.advertiserSupported?'ON hai (broadcast supported nahi, receive ho sakta hai)'
    :'ON hai ✓ pairing ki zaroorat nahi';
  if(info.lastPacket)$('radio-last').textContent=info.lastPacket;
  var bb=$('radio-broadcast-btn'),sb=$('radio-scan-btn'),rb=$('radio-relay-btn');
  bb.className=radioBroadcastWanted?'on':'';bb.innerHTML='Broadcast<br>'+(info.advertising?'ON — ja raha hai':radioBroadcastWanted?'ON':'OFF');
  sb.className=radioScanWanted?'on':'';sb.innerHTML='Scan<br>'+(info.scanning?'ON — sun raha hai':radioScanWanted?'ON':'OFF');
  rb.className=radioRelayWanted?'on':'';rb.innerHTML='Mesh Relay<br>'+(radioRelayWanted?'ON':'OFF');
  if(info.lastError&&radioErrorShown!==info.lastError){radioErrorShown=info.lastError;toast(info.lastError)}
  wavesChannelUpdate();
}
var radioErrorShown='';
function radioRefresh(){
  try{radioInfo=JSON.parse(Android.getRadioInfo()||'{}')}catch(e){radioInfo={}}
  radioUi();
}
window.onRadioStatus=function(json){
  try{radioInfo=JSON.parse(json)}catch(e){return}
  radioUi();
};
window.onRadioPermission=function(granted){
  toast(granted?'Bluetooth permission mil gayi — Radio Packet Mode chal raha hai'
    :'Bluetooth permission nahi mili — Radio Packet Mode nahi chal sakega');
  radioRefresh();
};
window.toggleRadioBroadcast=function(){
  radioBroadcastWanted=!radioBroadcastWanted;
  try{localStorage.setItem('pm_radio_broadcast',radioBroadcastWanted?'1':'0')}catch(e){}
  try{Android.setRadioCodes(waveCode,waveJoinCode);Android.setRadioBroadcast(radioBroadcastWanted)}catch(e){}
  toast(radioBroadcastWanted?'Radio broadcast ON — Bluetooth ON rakhein, pairing nahi chahiye':'Radio broadcast band kar diya');
  setTimeout(radioRefresh,600);radioUi();
};
window.toggleRadioScan=function(){
  radioScanWanted=!radioScanWanted;
  try{localStorage.setItem('pm_radio_scan',radioScanWanted?'1':'0')}catch(e){}
  try{Android.setRadioCodes(waveCode,waveJoinCode);Android.setRadioScan(radioScanWanted)}catch(e){}
  toast(radioScanWanted?'Radio scan ON — aas-paas ke PathMate packets sun rahe hain':'Radio scan band kar diya');
  setTimeout(radioRefresh,600);radioUi();
};
window.toggleRadioRelay=function(){
  radioRelayWanted=!radioRelayWanted;
  try{localStorage.setItem('pm_radio_relay',radioRelayWanted?'1':'0')}catch(e){}
  try{Android.setRadioRelay(radioRelayWanted)}catch(e){}
  toast(radioRelayWanted?'Mesh Relay ON — doosron ke packets aagay bheje jayenge (max 3 hops)':'Mesh Relay band kar diya');
  radioUi();
};
window.toggleSos=function(){
  sosOn=!sosOn;
  $('sos-btn').className='sos-btn'+(sosOn?' on':'');
  $('sos-btn').innerHTML=sosOn?'SOS ON hai — band karne ke liye dabayein':'SOS — Madad chahiye';
  try{Android.setRadioCodes(waveCode,waveJoinCode);Android.radioSos(sosOn)}catch(e){}
  if(sosOn){
    radioBroadcastWanted=true;radioScanWanted=true;radioUi();
    if(myPos&&waveClient&&waveConnected){
      try{waveClient.publish(waveTopic(waveCode),JSON.stringify({lat:+myPos.lat.toFixed(5),lng:+myPos.lng.toFixed(5),
        bat:(function(){try{return Android.getBattery()}catch(e){return -1}})(),
        time:new Date().toISOString(),name:'SOS',mode:transport,eta:null,sos:true}),{qos:0,retain:true})}catch(e){}
    }
    var num=trustedValue();
    if(num&&myPos){
      Android.sendSms(num,'PATHMATE SOS! Mujhe madad chahiye. Meri location: '
        +myPos.lat.toFixed(5)+','+myPos.lng.toFixed(5)
        +' https://maps.google.com/?q='+myPos.lat.toFixed(5)+','+myPos.lng.toFixed(5));
    }
    toast('SOS ON — radio packet + waves + SMS se madad ka signal ja raha hai');
  }else{
    toast('SOS band kar diya');
  }
  setTimeout(radioRefresh,600);
};
window.onRadioPacket=function(json){
  var d;try{d=JSON.parse(json)}catch(e){return}
  if(d.isOwn&&!d.sos)return;
  var label=d.sos?'SOS — Radio packet (Bluetooth)':'Radio packet (Bluetooth)';
  $('radio-last').textContent=(d.sos?'SOS packet':'Location packet')+' — takreeban '+d.distance+'m door, hop '+d.hop+', battery '+d.battery+'% ('+d.time+')';
  if(map){
    if(famMarker)map.removeLayer(famMarker);
    famMarker=L.marker([d.lat,d.lng],{icon:L.divIcon({className:'',html:'<div class="fam-pin"><span>'+(d.sos?'!':'F')+'</span></div>',iconSize:[52,52],iconAnchor:[26,48]})}).addTo(map)
      .bindPopup('<b>'+label+'</b><br>Takreeban '+d.distance+'m door (hop '+d.hop+')<br>Battery '+d.battery+'%<br>'+d.time);
    map.setView([d.lat,d.lng],16);
  }
  var t=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  $('fam-name').textContent=d.sos?'SOS — Family':'Family';
  $('fam-eta').innerHTML=label+' <b>'+t+'</b> &bull; ~'+d.distance+'m door';
  $('fam-updated').textContent='Location updated';
  $('fam-updated-s').textContent=t+' par — Radio packet (Bluetooth), hop '+d.hop;
  $('way-title').textContent=d.sos?'SOS signal mila hai':'On the way home';
  $('way-sub').textContent=d.sos?'Qareeb se SOS radio packet mila — takreeban '+d.distance+'m door'
    :'Family qareeb hai — Bluetooth radio packet se location mili (net/SMS ke baghair)';
  famBattery=d.battery;updateBattery(d.battery,true);
  toast(d.sos?'SOS radio packet mila — takreeban '+d.distance+'m door!'
    :'Radio packet mila — family takreeban '+d.distance+'m door hai');
  radioRefresh();
};
setTimeout(function(){
  try{Android.setRadioCodes(waveCode,waveJoinCode);Android.setRadioRelay(radioRelayWanted)}catch(e){}
  radioRefresh();
  // Scan khud shuru karo agar permission pehle se mili hui hai (prompt launch par nahi)
  try{
    var info=JSON.parse(Android.getRadioInfo()||'{}');
    if(radioScanWanted&&info.permission&&info.bluetoothOn)Android.setRadioScan(true);
  }catch(e){}
  setTimeout(radioRefresh,900);
},900);
// ---------- v31 Features / Khasusiyat ----------
var FEAT_ICONS={
 route:'<path d="M6 19c6 0 6-12 12-12"/><circle cx="6" cy="19" r="2.4"/><path d="M18 3v6M18 3l4 2-4 2"/>',
 modes:'<circle cx="5.5" cy="16.5" r="3.2"/><circle cx="18.5" cy="16.5" r="3.2"/><path d="M5.5 16.5L10 9h4l4.5 7.5"/>',
 voice:'<path d="M11 5L6.5 9H3v6h3.5L11 19z"/><path d="M14.5 9.5a4 4 0 0 1 0 5M17 7a7.5 7.5 0 0 1 0 10"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
 pin:'<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.6"/>',
 lux:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2"/>',
 mood:'<path d="M3 12h3l2.5-6 4 12 3-8 1.5 2H21"/>',
 haven:'<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M9.5 20v-5h5v5"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
 family:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1.2-3.4 3.8-5 6.5-5s5.3 1.6 6.5 5M16 5.2a3.5 3.5 0 0 1 0 6.1"/>',
 link:'<path d="M10 14a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 10a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
 waves:'<path d="M2 12c2.5-3 5-3 7.5 0S14.5 15 17 12s3.5-2.4 5-1"/><path d="M2 17c2.5-3 5-3 7.5 0S14.5 20 17 17"/>',
 sms:'<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/>',
 ble:'<path d="M7 8l10 8-5 4V4l5 4L7 16"/>',
 sound:'<path d="M11 5L6.5 9H3v6h3.5L11 19z"/><path d="M15 9a4.5 4.5 0 0 1 0 6M18 6a9 9 0 0 1 0 12"/>',
 wifi:'<path d="M2.5 9a15 15 0 0 1 19 0M5.5 12.5a10 10 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.4" r="1.3" fill="currentColor"/>',
 qr:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M13.5 13.5h3v3h-3zM20.5 17.5v3h-3"/>',
 rakshak:'<path d="M12 3l7 3v5c0 5-3.2 8.4-7 10-3.8-1.6-7-5-7-10V6z"/><path d="M12 8v4l2.5 2.5"/>',
 fall:'<path d="M4 4l5 5M20 4l-5 5"/><circle cx="12" cy="14" r="4"/><path d="M12 21v-3"/>',
 sos:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.8v.4"/>'
};
var FEATURES=[
 ['route','Mehfooz Rasta — Night / Day','Raat ko roshni+bheer wala, din mein chaon wala rasta. Score: faasla 40, roshni/chaon 35, bheer 25.','Home tab — Night/Day button','home',null],
 ['modes','Paidal · Bike · Gaari','Har sawari ka apna ETA aur scoring. Teen route: Shortest, Recommended, Safest — manzil lock ho jati hai.','Home tab — sawari wale button','home',null],
 ['voice','Voice Navigation (English)','Mor se pehle awaz: "In two hundred meters, turn right." Profile se test bhi hota hai.','Profile tab — Voice test','profile','profile-voice-test'],
 ['mic','Voice Search','Bol kar manzil dhoondein, likhna nahi padta.','Home tab — search mein mic','home','search'],
 ['pin','Report Pins','Andhera, chaon, khatra — pin lagayein, route scoring mein foran shamil.','Explore tab — Report karein','report','report-grid'],
 ['lux','Andhera Naapo','Light sensor se asal lux naap kar andhera report karein — andaza nahi, sensor data.','Explore tab — Andhera Naapo card','report','andhera-card'],
 ['mood','Gali ka Mood — Sannata Score','Mic sirf awaz ka level naapta hai (recording nahi) + roshni + pins = gali kitni sunsaan hai.','Explore tab — Gali ka Mood card','report','gali-card'],
 ['haven','Mehfooz Dukan — Safe Haven','Masjid, chai dhaba, petrol pump, hospital — ek tap se wahan tak mehfooz rasta.','Home tab — Safe Haven list','home','haven-list'],
 ['compass','Bina Map ke Teer','Net/map na ho to compass ka bara teer manzil ki simt dikhata hai.','Home tab — Bina Map ke Teer button','home',null,'openTeer()'],
 ['family','GharWala Mode — Family Tracking','Live location, ETA, battery — ghar walay be-fikar. Trusted contact par SMS bhi.','Trips tab — GharWala Mode','track',null],
 ['link','Public Live Link + Family Circle','Bina app, bina login browser mein live location. Circle board par sab ghar walay ek map par.','Trips tab — Public Live Link card','track','public-link-card'],
 ['waves','Live Waves — Internet Channel','Net ho to har 30 second mein live location family code se.','Trips tab — Live Waves card','track','waves-card'],
 ['sms','SMS Backup','Net band ho to har 5 minute mein SMS se location. WhatsApp fallback bhi hai.','Trips tab — SMS card','track','sms-card'],
 ['ble','Bluetooth Radio Packet (10–30 m)','Net/SMS band ho to sirf Bluetooth ON — packet hawa mein, seedha 10–30 m tak, mesh relay 3 hops tak.','Trips tab — Radio Packet card','track','radio-card'],
 ['sound','Sound Beacon — Awaz se Location (1–3 m)','18–19 kHz awaz mein location speaker se doosre phone ke mic tak, sirf 1–3 m. Bina net, bina SIM.','Trips tab — Sound Beacon card','track','sound-card'],
 ['wifi','WiFi Direct Peer','Bina router, do phone seedha WiFi se jud kar location share karte hain.','Trips tab — WiFi Direct card','track','wifi-card'],
 ['qr','QR Location','Screen par QR dikhao, doosra phone scan kare — offline location pin lag jayega.','Trips tab — QR Location card','track','qr-card'],
 ['rakshak','Rakshak Mode — Guardian Timer','Waqt par jawab na mile to khud SOS sab channels se. App band ho tab bhi alarm bajta hai.','Trips tab — Rakshak Mode card','track','rakshak-card'],
 ['fall','Girna Detection','Phone gire ya zor ka jhatka lage to 10 second countdown, phir auto SOS.','Trips tab — Girna Detection card','track','fall-card'],
 ['sos','SOS — Ek Tap Madad','Radio + internet waves + SMS, teeno se ek saath madad ka signal.','Trips tab — Radio card mein SOS button','track','sos-btn']
];
function buildFeatures(){
  var g=$('feat-grid');if(!g||g.children.length)return;
  g.innerHTML=FEATURES.map(function(f,i){
    return '<div class="feat-card"><div class="fhead"><div class="fic"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="#FFC400" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+FEAT_ICONS[f[0]]+'</svg></div>'
      +'<div class="ft">'+f[1]+'</div></div><p class="fs">'+f[2]+'</p>'
      +'<div class="fwhere">Kahan milega: '+f[3]+'</div>'
      +'<button onclick="tryFeature('+i+')">Abhi try karein &#8594;</button></div>';
  }).join('');
}
function tryFeature(i){
  var f=FEATURES[i];if(!f)return;
  // Kuch features sirf Android App mein hain (sensor/Bluetooth/QR waghera) —
  // PWA mein unka card hi nahi. Chup-chaap kuch na karne ki jagah saaf wajah.
  var actionFn=f[6]?String(f[6]).replace(/\(.*$/,''):'';
  if((f[6]&&typeof window[actionFn]!=='function')||(f[5]&&!$(f[5]))){
    toast(f[1]+' sirf Android App mein hai — website par nahi chalta. APK homepage se download karein');
    return;
  }
  navTo(f[4]);
  setTimeout(function(){
    if(f[6]){
      try{eval(f[6])}catch(e){toast(f[1]+' sirf Android App mein hai')}
      return;
    }
    if(!f[5])return;
    var el=$(f[5]);if(!el)return;
    // Card web par chhupa ho (maslan SMS card) to khaali scroll ki jagah wajah
    if(el.offsetParent===null&&getComputedStyle(el).display==='none'){
      toast(f[1]+' sirf Android App mein hai — website par nahi chalta. APK homepage se download karein');
      return;
    }
    el.scrollIntoView({behavior:'smooth',block:'center'});
    el.classList.add('feat-flash');
    setTimeout(function(){el.classList.remove('feat-flash')},2600);
  },420);
}
function waveCodeNow(){var el=$('wave-code');var c=el?el.textContent.trim():'';
  return /^[A-Z0-9]{6}$/.test(c)?c:''}
function refreshPublicLinks(){
  var c=waveCodeNow();
  var l=$('public-live-url'),ci=$('public-circle-url');
  if(l)l.textContent=c?('pathmate-pwa.vercel.app/live/'+c):'code banne par yahan aayega';
  if(ci)ci.textContent=c?('pathmate-pwa.vercel.app/circle/'+c):'code banne par yahan aayega';
}
function sharePublicLink(kind){
  var c=waveCodeNow();
  if(!c){toast('Pehle Tracking ON karein — code bante hi link tayyar hoga');return}
  var url='https://pathmate-pwa.vercel.app/'+kind+'/'+c;
  var txt=kind==='circle'
    ?'PathMate Family Circle — sab ghar walon ki live location ek map par: '+url
    :'PathMate live location — bina app, bina login yahan dekhein: '+url;
  try{Android.shareText(txt)}catch(e){toast(url)}
}
function copyPublicLink(kind){var c=waveCodeNow();if(!c){toast('Pehle Tracking ON karein — code bante hi link tayyar hoga');return}
  var url='https://pathmate-pwa.vercel.app/'+kind+'/'+c;
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(url).then(function(){toast('Link copy ho gaya')},function(){toast(url)})}
  else{try{Android.copyText(url);toast('Link copy ho gaya')}catch(e){toast(url)}}}
setInterval(refreshPublicLinks,3000);refreshPublicLinks();
buildFeatures();
