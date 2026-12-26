// PathMate map engine v23: MapLibre GL JS (native rotation/pinch, GeoJSON
// route lines GPU par map ke saath render hoti hain — pinch/rotate par
// route se uth hi nahi sakti, jo Leaflet+leaflet-rotate mein device par
// baar baar ho raha tha).
// Ye file app ke maujooda L.* / map.* calls ko MapLibre par adapt karti hai
// taake UI/features (sheets/auth/SMS/waves/BLE/navigation logic) untouched rahein.
(function(){
'use strict';
var seq=0;
function ll(a){return [a[1],a[0]]} // [lat,lng] -> [lng,lat]
function coordsGeoJSON(coords){
  return {type:'Feature',geometry:{type:'LineString',
    coordinates:(coords||[]).filter(function(c){return c&&isFinite(c[0])&&isFinite(c[1])}).map(ll)},
    properties:{}};
}
function webglOk(){
  try{
    var c=document.createElement('canvas');
    return !!(window.WebGLRenderingContext&&(c.getContext('webgl2')||c.getContext('webgl')||c.getContext('experimental-webgl')));
  }catch(e){return false}
}

// ---------- Pin / cluster images (canvas, koi font/glyph server nahi) ----------
var PIN_BG={light:'#FFC400',dark:'#26324A',shade:'#2ECC71',sabeel:'#2E9BFF',crowd:'#ffffff',danger:'#FF5252'};
function pinImage(type){
  var s=72,c=document.createElement('canvas');c.width=s;c.height=s;
  var x=c.getContext('2d'),cx=s/2,cy=s/2;
  x.beginPath();x.arc(cx,cy,30,0,7);x.fillStyle=PIN_BG[type]||'#FFC400';x.fill();
  x.lineWidth=5;x.strokeStyle='rgba(255,255,255,.92)';x.stroke();
  x.fillStyle=(type==='dark')?'#C7D6EC':(type==='shade'?'#0B3D22':(type==='sabeel'||type==='danger')?'#fff':'#10182B');
  x.strokeStyle=x.fillStyle;
  if(type==='dark'){x.beginPath();x.arc(cx+3,cy,15,0,7);x.fill();
    x.globalCompositeOperation='destination-out';x.beginPath();x.arc(cx+11,cy-6,13,0,7);x.fill();
    x.globalCompositeOperation='source-over';}
  else if(type==='shade'){x.beginPath();x.arc(cx,cy-6,14,0,7);x.fill();x.fillRect(cx-2.5,cy+4,5,17);}
  else if(type==='sabeel'){x.beginPath();x.moveTo(cx,cy-19);
    x.bezierCurveTo(cx+13,cy-2,cx+14,cy+5,cx+14,cy+9);x.arc(cx,cy+9,14,0,Math.PI);
    x.bezierCurveTo(cx-14,cy+5,cx-13,cy-2,cx,cy-19);x.fill();}
  else if(type==='crowd'){x.beginPath();x.arc(cx-8,cy-7,8,0,7);x.arc(cx+11,cy-4,6.5,0,7);x.fill();
    x.beginPath();x.arc(cx-8,cy+17,13,Math.PI,0);x.arc(cx+12,cy+17,10,Math.PI,0);x.fill();}
  else if(type==='danger'){x.beginPath();x.moveTo(cx,cy-18);x.lineTo(cx+18,cy+15);x.lineTo(cx-18,cy+15);x.closePath();x.fill();
    x.fillStyle='#FF5252';x.fillRect(cx-2,cy-4,4,11);x.beginPath();x.arc(cx,cy+11,2.6,0,7);x.fill();}
  else{x.beginPath();x.arc(cx,cy-4,14,0,7);x.fill();x.fillRect(cx-7,cy+11,14,4);x.fillRect(cx-7,cy+17,14,4);}
  return x.getImageData(0,0,s,s);
}
function clusterImage(n){
  var s=84,c=document.createElement('canvas');c.width=s;c.height=s;
  var x=c.getContext('2d');
  x.beginPath();x.arc(s/2,s/2,36,0,7);x.fillStyle='rgba(10,24,46,.94)';x.fill();
  x.lineWidth=5;x.strokeStyle='#FFC400';x.stroke();
  x.fillStyle='#fff';x.font='800 '+(n>=10?30:34)+'px sans-serif';
  x.textAlign='center';x.textBaseline='middle';x.fillText(String(n),s/2,s/2+1);
  return x.getImageData(0,0,s,s);
}

// ---------- Map wrapper ----------
function PMMap(containerId,opts){
  this._handlers={};this._pending=[];this._ready=false;this._dead=false;
  this.touchGestures={zoom:true,rotate:true};
  var el=document.getElementById(containerId);
  this._container=el;
  if(typeof maplibregl==='undefined'||!webglOk()){
    this._dead=true;
    if(el)el.innerHTML='<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;'
      +'text-align:center;padding:28px;color:#C7D6EC;background:#0B1B33;font-size:15px;line-height:1.55">'
      +'<div><b style="color:#FFC400;font-size:17px">Map is phone par nahi khul saka</b><br>'
      +'Is phone ke browser mein WebGL support nahi hai, is liye map render nahi ho sakta. '
      +'Baaki features (search, family tracking, SMS, radio) phir bhi kaam karenge. '
      +'Doosre phone par try karein ya phone restart karke dekhein.</div></div>';
    this._ml=null;
    var self=this;
    ['dragging','touchZoom','touchRotate','doubleClickZoom','scrollWheelZoom','keyboard'].forEach(function(h){
      self[h]={enable:function(){},disable:function(){}};
    });
    return;
  }
  var style={version:8,
    sources:{
      // v23: CARTO hata diya (bina API key watermark tiles aa rahe thay).
      // Roadmap Google mt0-3 lyrs=m hai — bina key, fetch-verified asal map.
      // Night dark look tiles se nahi, neeche base layer ke raster paint se.
      base:{type:'raster',tileSize:256,maxzoom:20,
        tiles:['https://mt0.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
               'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
               'https://mt2.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
               'https://mt3.google.com/vt/lyrs=m&x={x}&y={y}&z={z}'],
        attribution:'Map data &copy; Google'},
      traffic:{type:'raster',tileSize:256,maxzoom:20,
        tiles:['https://mt0.google.com/vt/lyrs=m,traffic&x={x}&y={y}&z={z}',
               'https://mt1.google.com/vt/lyrs=m,traffic&x={x}&y={y}&z={z}',
               'https://mt2.google.com/vt/lyrs=m,traffic&x={x}&y={y}&z={z}',
               'https://mt3.google.com/vt/lyrs=m,traffic&x={x}&y={y}&z={z}'],
        attribution:'Map data &copy; Google'},
      pins:{type:'geojson',cluster:true,clusterMaxZoom:14,clusterRadius:52,
        data:{type:'FeatureCollection',features:[]}}
    },
    layers:[
      {id:'base',type:'raster',source:'base'},
      {id:'traffic',type:'raster',source:'traffic',
        layout:{visibility:'none'},paint:{'raster-opacity':0.85}},
      {id:'pins-cluster',type:'symbol',source:'pins',filter:['has','point_count'],
        layout:{'icon-image':['step',['get','point_count'],'cluster-2',3,'cluster-3',4,'cluster-4',5,'cluster-5',
          6,'cluster-6',8,'cluster-8',10,'cluster-10',15,'cluster-15',20,'cluster-20',30,'cluster-30'],
          'icon-size':['interpolate',['linear'],['zoom'],10,0.55,14,0.72,16,0.85],
          'icon-allow-overlap':true}},
      {id:'pins-point',type:'symbol',source:'pins',filter:['!',['has','point_count']],
        layout:{'icon-image':['concat','pin-',['get','type']],
          'icon-size':['interpolate',['linear'],['zoom'],12,0.42,14,0.5,15,0.58,16,0.68,18,0.8],
          'icon-allow-overlap':true}}
    ]};
  var ml=new maplibregl.Map({container:containerId,style:style,
    center:[67.0625,24.9165],zoom:13,minZoom:3,maxZoom:20,
    attributionControl:{compact:true},dragRotate:true,touchPitch:false,
    pitchWithRotate:false,fadeDuration:0});
  this._ml=ml;
  ml.touchZoomRotate.enable();
  ml.dragPan.enable();
  var self2=this;var baseErrors=0,baseFellBack=false;
  ml.on('error',function(e){
    // v42: Google tiles fail hon to OSM fallback, map blank nahi.
    if(e&&e.sourceId==='base'&&!baseFellBack&&++baseErrors>=3){
      baseFellBack=true;var src=ml.getSource('base');
      if(src&&src.setTiles)src.setTiles(['https://tile.openstreetmap.org/{z}/{x}/{y}.png']);
      if(typeof window.toast==='function')
        window.toast('Google map tiles load nahi hue — doosre map par switch kar diya');
    }
  });
  ml.on('load',function(){
    Object.keys(PIN_BG).forEach(function(t){
      try{if(!ml.hasImage('pin-'+t))ml.addImage('pin-'+t,pinImage(t),{pixelRatio:2})}catch(e){}
    });
    [2,3,4,5,6,8,10,15,20,30].forEach(function(n){
      try{if(!ml.hasImage('cluster-'+n))ml.addImage('cluster-'+n,clusterImage(n),{pixelRatio:2})}catch(e){}
    });
    self2._ready=true;
    var q=self2._pending;self2._pending=[];
    q.forEach(function(f){try{f()}catch(e){console.error(e)}});
    self2._fire('load');
  });
  // pin / cluster tap
  ml.on('click','pins-cluster',function(e){
    var f=e.features&&e.features[0];if(!f)return;
    var src=ml.getSource('pins');
    src.getClusterExpansionZoom(f.properties.cluster_id,function(err,z){
      if(!err)ml.easeTo({center:f.geometry.coordinates,zoom:Math.min(17,z+0.5),duration:500});
    });
  });
  ml.on('click','pins-point',function(e){
    var f=e.features&&e.features[0];if(!f)return;
    new maplibregl.Popup({closeButton:false,offset:18})
      .setLngLat(f.geometry.coordinates)
      .setHTML('<b>'+String(f.properties.label||'').replace(/</g,'&lt;')+'</b>').addTo(ml);
  });
  ['dragstart','zoomstart','zoomend','moveend','rotate'].forEach(function(ev){
    ml.on(ev,function(){self2._fire(ev)});
  });
  ml.on('click',function(e){
    // pin/cluster par tap destination na banaye
    try{
      var feats=ml.queryRenderedFeatures(e.point,{layers:['pins-cluster','pins-point']});
      if(feats&&feats.length)return;
    }catch(err){}
    self2._fire('click',{latlng:{lat:e.lngLat.lat,lng:e.lngLat.lng}});
  });
  function handler(name,impl){return{enable:function(){try{impl(true)}catch(e){}},
    disable:function(){try{impl(false)}catch(e){}}}}
  this.dragging=handler('dragging',function(on){on?ml.dragPan.enable():ml.dragPan.disable()});
  this.touchZoom=handler('touchZoom',function(on){on?ml.touchZoomRotate.enable():ml.touchZoomRotate.disable()});
  this.touchRotate=this.touchZoom;
  this.doubleClickZoom=handler('dc',function(on){on?ml.doubleClickZoom.enable():ml.doubleClickZoom.disable()});
  this.scrollWheelZoom=handler('sw',function(on){on?ml.scrollZoom.enable():ml.scrollZoom.disable()});
  this.keyboard=handler('kb',function(on){on?ml.keyboard.enable():ml.keyboard.disable()});
}
PMMap.prototype._fire=function(ev,arg){
  (this._handlers[ev]||[]).slice().forEach(function(f){try{f(arg)}catch(e){console.error(e)}});
};
PMMap.prototype.on=function(evs,fn){
  var self=this;
  String(evs).split(/\s+/).forEach(function(ev){
    (self._handlers[ev]=self._handlers[ev]||[]).push(fn);
  });
  return this;
};
PMMap.prototype._whenReady=function(fn){
  if(this._dead)return;
  if(this._ready)fn();else this._pending.push(fn);
};
PMMap.prototype.setView=function(latlng,zoom,opts){
  if(!this._ml)return this;
  var c=ll(latlng),z=(zoom==null?this._ml.getZoom():zoom);
  if(opts&&opts.animate)this._ml.easeTo({center:c,zoom:z,duration:((opts.duration||0.6)*1000)});
  else this._ml.jumpTo({center:c,zoom:z});
  return this;
};
PMMap.prototype.fitBounds=function(bounds,opts){
  if(!this._ml||!bounds)return this;
  var p=(opts&&opts.padding&&opts.padding[0])||40;
  this._ml.fitBounds([[bounds.minLng,bounds.minLat],[bounds.maxLng,bounds.maxLat]],
    {padding:p,duration:600,maxZoom:17});
  return this;
};
PMMap.prototype.getZoom=function(){return this._ml?this._ml.getZoom():13};
PMMap.prototype.setZoom=function(z){if(this._ml)this._ml.easeTo({zoom:z,duration:300});return this};
// Leaflet-rotate semantics barkarar: app bearing=-heading bhejta hai.
// MapLibre bearing = woh direction jo upar hai, is liye sign ulta karo.
PMMap.prototype.getBearing=function(){return this._ml?-this._ml.getBearing():0};
PMMap.prototype.setBearing=function(b){if(this._ml)this._ml.setBearing(-b);return this};
PMMap.prototype.invalidateSize=function(){if(this._ml)this._ml.resize();return this};
PMMap.prototype.getContainer=function(){return this._container};
PMMap.prototype.hasLayer=function(layer){return !!(layer&&layer._added)};
PMMap.prototype.removeLayer=function(layer){if(layer&&layer._removeFrom)this._whenReady(function(){layer._removeFrom()});return this};
// Pins: MapLibre native cluster source
PMMap.prototype.setPins=function(pins,visible){
  var self=this;
  this._whenReady(function(){
    var src=self._ml.getSource('pins');if(!src)return;
    var feats=visible?(pins||[]).filter(function(p){return isFinite(p.lat)&&isFinite(p.lng)}).map(function(p){
      return {type:'Feature',geometry:{type:'Point',coordinates:[p.lng,p.lat]},
        properties:{type:p.type||'light',label:p.label||''}};
    }):[];
    src.setData({type:'FeatureCollection',features:feats});
  });
};
PMMap.prototype.setBaseTiles=function(tiles,paint){
  var self=this;
  this._whenReady(function(){
    var src=self._ml.getSource('base');if(src&&src.setTiles)src.setTiles(tiles);
    if(paint)self._applyBasePaint(paint);
  });
};
// Sirf base raster layer ka paint — route/pin layers alag hain, mutasir nahi.
PMMap.prototype._applyPaint=function(layerId,paint){
  if(!this._ml||!this._ml.getLayer(layerId))return;
  var self=this;
  Object.keys(paint||{}).forEach(function(k){
    try{self._ml.setPaintProperty(layerId,k,paint[k])}catch(e){}
  });
};
PMMap.prototype._applyBasePaint=function(paint){this._applyPaint('base',paint)};
PMMap.prototype.setBasePaint=function(paint){
  var self=this;
  this._whenReady(function(){self._applyBasePaint(paint)});
};
PMMap.prototype.setTrafficPaint=function(paint){
  var self=this;
  this._whenReady(function(){self._applyPaint('traffic',paint)});
};
PMMap.prototype.setTraffic=function(on,tiles,paint){
  var self=this;
  this._whenReady(function(){
    if(tiles){var src=self._ml.getSource('traffic');if(src&&src.setTiles)src.setTiles(tiles)}
    if(paint)self._applyPaint('traffic',paint);
    if(self._ml.getLayer('traffic'))
      self._ml.setLayoutProperty('traffic','visibility',on?'visible':'none');
  });
};

// ---------- Marker (HTML, heading arrow / dest pin / family pin / labels) ----------
function PMMarker(latlng,opts){
  opts=opts||{};
  this._latlng=latlng;this._opts=opts;this._added=false;this._map=null;
  this._popupHtml=null;this._tooltip=null;this._clickFns=[];
  var icon=opts.icon||{};
  var size=icon.iconSize||[30,30],anchor=icon.iconAnchor||[size[0]/2,size[1]/2];
  var el=document.createElement('div');
  el.style.width=size[0]+'px';el.style.height=size[1]+'px';
  el.style.position='relative';
  if(opts.interactive===false)el.style.pointerEvents='none';
  el.innerHTML=icon.html||'';
  this._el=el;this._offset=[size[0]/2-anchor[0],size[1]/2-anchor[1]];
  var self=this;
  el.addEventListener('click',function(ev){
    self._clickFns.forEach(function(f){try{f(ev)}catch(e){}});
    if(self._popupHtml&&self._map&&self._map._ml){
      new maplibregl.Popup({closeButton:false,offset:16})
        .setLngLat(ll(self._latlng)).setHTML(self._popupHtml).addTo(self._map._ml);
    }
  });
}
PMMarker.prototype.addTo=function(target){
  if(target&&target._isGroup){target.addLayer(this);return this}
  this._map=target;
  if(target&&target._ml){
    this._mlMarker=new maplibregl.Marker({element:this._el,offset:this._offset,
      rotationAlignment:'viewport',pitchAlignment:'viewport'})
      .setLngLat(ll(this._latlng)).addTo(target._ml);
    this._added=true;
    if(this._tooltip)this._renderTooltip();
  }
  return this;
};
PMMarker.prototype._removeFrom=function(){
  if(this._mlMarker){this._mlMarker.remove();this._mlMarker=null}
  this._added=false;
};
PMMarker.prototype.setLatLng=function(latlng){
  this._latlng=latlng;
  if(this._mlMarker)this._mlMarker.setLngLat(ll(latlng));
  return this;
};
PMMarker.prototype.setIcon=function(icon){
  var size=icon.iconSize||[30,30],anchor=icon.iconAnchor||[size[0]/2,size[1]/2];
  this._el.style.width=size[0]+'px';this._el.style.height=size[1]+'px';
  // tooltip label bachao, baaki icon badlo
  var tip=this._el.querySelector('.pm-tip');
  this._el.innerHTML=icon.html||'';
  if(tip)this._el.appendChild(tip);
  this._offset=[size[0]/2-anchor[0],size[1]/2-anchor[1]];
  if(this._mlMarker)this._mlMarker.setOffset(this._offset);
  return this;
};
PMMarker.prototype.bindTooltip=function(html,opts){
  this._tooltip={html:html,opts:opts||{}};
  if(this._added)this._renderTooltip();
  return this;
};
PMMarker.prototype._renderTooltip=function(){
  var old=this._el.querySelector('.pm-tip');if(old)old.remove();
  var o=this._tooltip.opts,dir=o.direction||'top';
  var d=document.createElement('div');
  d.className='pm-tip '+(o.className||'route-label');
  d.innerHTML=this._tooltip.html;
  d.style.position='absolute';d.style.left='50%';d.style.transform='translateX(-50%)';
  d.style.pointerEvents='none';d.style.zIndex='5';
  if(dir==='bottom')d.style.top='calc(100% + 4px)';else d.style.bottom='calc(100% + 4px)';
  this._el.appendChild(d);
};
PMMarker.prototype.bindPopup=function(html){this._popupHtml=html;return this};
PMMarker.prototype.openPopup=function(){
  if(this._popupHtml&&this._map&&this._map._ml)
    new maplibregl.Popup({closeButton:false,offset:16})
      .setLngLat(ll(this._latlng)).setHTML(this._popupHtml).addTo(this._map._ml);
  return this;
};
PMMarker.prototype.on=function(ev,fn){if(ev==='click')this._clickFns.push(fn);return this};

// ---------- Polyline: GeoJSON source+layer (hamesha sadak par chipki) ----------
function PMPolyline(coords,opts){
  opts=opts||{};
  this._coords=coords||[];this._opts=opts;this._added=false;this._map=null;
  this._id='pm-line-'+(++seq);
}
PMPolyline.prototype.addTo=function(map){
  this._map=map;var self=this;
  map._whenReady(function(){
    var ml=map._ml;if(!ml||ml.getLayer(self._id))return;
    var o=self._opts;
    var paint={'line-color':o.color||'#FFC400',
      'line-width':o.weight||5,
      'line-opacity':(o.opacity==null?1:o.opacity)};
    if(o.dashArray){
      var parts=String(o.dashArray).split(/\s+/).map(Number);
      var w=o.weight||5;
      paint['line-dasharray']=parts.map(function(p){return Math.max(0.1,p/w)});
    }
    ml.addSource(self._id,{type:'geojson',data:coordsGeoJSON(self._coords)});
    ml.addLayer({id:self._id,type:'line',source:self._id,
      layout:{'line-cap':'round','line-join':'round'},paint:paint});
    self._added=true;
  });
  // style load se pehle bhi added mana jaye taake remove/update queue ho
  this._added=true;
  return this;
};
PMPolyline.prototype.setLatLngs=function(coords){
  this._coords=coords||[];var self=this;
  if(this._map)this._map._whenReady(function(){
    var src=self._map._ml.getSource(self._id);
    if(src)src.setData(coordsGeoJSON(self._coords));
  });
  return this;
};
PMPolyline.prototype._removeFrom=function(){
  this._added=false;
  if(!this._map||!this._map._ml)return;
  var ml=this._map._ml;
  try{if(ml.getLayer(this._id))ml.removeLayer(this._id)}catch(e){}
  try{if(ml.getSource(this._id))ml.removeSource(this._id)}catch(e){}
};

// ---------- LayerGroup (pins ke liye; asal pins cluster source se) ----------
function PMLayerGroup(){this._isGroup=true;this._layers=[];this._added=false;this._map=null}
PMLayerGroup.prototype.addLayer=function(l){
  this._layers.push(l);
  if(this._map)l.addTo(this._map);
  return this;
};
PMLayerGroup.prototype.addTo=function(map){
  this._map=map;this._added=true;
  var self=this;
  this._layers.forEach(function(l){l.addTo(self._map)});
  return this;
};
PMLayerGroup.prototype._removeFrom=function(){
  this._layers.forEach(function(l){if(l._removeFrom)l._removeFrom()});
  this._added=false;
};

// ---------- TileLayer: base/traffic raster source update ----------
function PMTileLayer(url,opts){
  this._url=url;this._opts=opts||{};this._added=false;this._map=null;
  this._isTraffic=/traffic/.test(url);
}
PMTileLayer.prototype._tiles=function(){
  var subs=this._opts.subdomains||['0'];
  var url=this._url;
  if(url.indexOf('{s}')>=0)return subs.map(function(s){return url.replace('{s}',s)});
  return [url];
};
PMTileLayer.prototype.addTo=function(map){
  this._map=map;this._added=true;
  if(this._isTraffic)map.setTraffic(true,this._tiles(),this._opts.paint);
  else map.setBaseTiles(this._tiles(),this._opts.paint);
  return this;
};
PMTileLayer.prototype._removeFrom=function(){
  this._added=false;
  if(this._map&&this._isTraffic)this._map.setTraffic(false);
  // base layer remove = agli base layer usi source ko update karegi
};
PMTileLayer.prototype.bringToBack=function(){return this};
PMTileLayer.prototype.bringToFront=function(){return this};

window.L={
  map:function(id,opts){return new PMMap(id,opts)},
  marker:function(latlng,opts){return new PMMarker(latlng,opts)},
  divIcon:function(opts){return opts||{}},
  polyline:function(coords,opts){return new PMPolyline(coords,opts)},
  layerGroup:function(){return new PMLayerGroup()},
  tileLayer:function(url,opts){return new PMTileLayer(url,opts)},
  svg:function(){return null},
  latLngBounds:function(coords){
    var b={minLat:90,maxLat:-90,minLng:180,maxLng:-180};
    (coords||[]).forEach(function(c){
      if(!c)return;
      b.minLat=Math.min(b.minLat,c[0]);b.maxLat=Math.max(b.maxLat,c[0]);
      b.minLng=Math.min(b.minLng,c[1]);b.maxLng=Math.max(b.maxLng,c[1]);
    });
    return b;
  }
};
window.PMMapEngine={name:'MapLibre GL JS 4.7.1',coordsGeoJSON:coordsGeoJSON,webglOk:webglOk};
})();
