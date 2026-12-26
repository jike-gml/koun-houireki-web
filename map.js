import {bearingDistance,directionAt,coordinates,directions,directionBounds} from './engine.js';
                                                
                                   
const limit=85.05112878;
const clamp=(n       ,a       ,b       )=>Math.max(a,Math.min(b,n));
const mod=(n       ,m       )=>((n%m)+m)%m;
// 画面外のホームからも表示領域の全ての角まで届く描画半径。
export function mapCoverageRadius(q                    ,w       ,h       ){
 return Math.hypot(Math.max(Math.abs(q.x),Math.abs(q.x-w)),Math.max(Math.abs(q.y),Math.abs(q.y-h)))*2+1;
}
export function pinchView(center      ,zoom       ,startMid                    ,endMid                    ,ratio       ,width       ,height       ){
 const next=clamp(zoom+Math.log2(Math.max(ratio,1e-9)),5,18),scale=2**(next-zoom);
 const c=project(center,zoom);
 const anchor={x:c.x+startMid.x-width/2,y:c.y+startMid.y-height/2};
 return {zoom:next,center:unproject(anchor.x*scale-endMid.x+width/2,anchor.y*scale-endMid.y+height/2,next)};
}
export function project(p      ,z       )                    {
 const size=256*2**z,lat=clamp(p.lat,-limit,limit)*Math.PI/180;
 return {x:(p.lon+180)/360*size,y:(1-Math.asinh(Math.tan(lat))/Math.PI)/2*size};
}
export function unproject(x       ,y       ,z       )      {
 const size=256*2**z;
 return {lon:mod(x/size*360,360)-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*clamp(y,0,size)/size)))*180/Math.PI};
}
export function initializeMap(getHome                    ,setHome                ,getResult                ,onCancel         ){
 const el=(id       )=>{const e=document.getElementById(id);if(!e)throw Error('地図要素がありません');return e;};
 const button=(id       )=>el(id)                     ;
 const input=(id       )=>el(id)                    ;
 const panel=el('map-panel'),slot=el('radar-map-slot'),homeSlot=el('home-map-slot'),dialog=el('home-dialog')                     ;
 const view=el('map-viewport'),tiles=el('map-tiles'),overlay=el('map-overlay'),status=el('map-status');
 const ns='http://www.w3.org/2000/svg';
 const svg=(tag       ,attrs                      )=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const consentKey='koun-houireki-map-consent-v1';
 let storedConsent=false;
 try{storedConsent=localStorage.getItem(consentKey)==='yes';}catch{}
 let visible=false,editing=false,consent=storedConsent,layer                     ='pale',zoom=12;
 let center      ={lat:35.68,lon:139.76},destination           =null,candidate           =null;
 let selecting=false;
 const layerPopup=el('map-layer-popup'),layerMenu=button('map-layer-menu');
 function closeLayers(restoreFocus=false){
  layerPopup.hidden=true;layerMenu.setAttribute('aria-expanded','false');
  if(restoreFocus)layerMenu.focus();
 }
 layerMenu.onclick=()=>{
  if(!layerPopup.hidden){closeLayers(true);return;}
  layerPopup.hidden=false;layerMenu.setAttribute('aria-expanded','true');button('layer-'+layer).focus();
 };
 button('map-layer-close').onclick=()=>closeLayers(true);
 layerPopup.addEventListener('keydown',e=>{if((e                 ).key==='Escape'){e.preventDefault();closeLayers(true);}});
 document.addEventListener?.('pointerdown',e=>{
  if(!layerPopup.hidden&&!(e.target                )?.closest?.('.map-layer-popup, #map-layer-menu'))closeLayers();
 });
 function selectionUI(){
  button('destination-select').textContent=selecting?'指定をキャンセル':destination?'目的地を変更':'目的地を指定';
  button('destination-select').setAttribute('aria-pressed',String(selecting));
  button('destination-clear').hidden=!destination;
  el('map-destination-guide').hidden=!selecting;
  el('destination-hint').hidden=true;
  view.setAttribute('data-destination-selecting',String(selecting));
  el('destination-hint').textContent=selecting?'地図を押して目的地を選んでください。':destination?'星印が現在の目的地です。':'目的地を指定すると星印で表示します。';
  view.setAttribute('data-selecting',String(selecting||editing));
 }
 const pointers=new Map                            ();
 let drag                                                                     =null;
 let pinch                                                                        =null;
 let gpsRequest=0,locationRequest=0,currentPoint           =null;
 const nodes=new Map                         ();
 const clearTiles=()=>{tiles.replaceChildren();nodes.clear();};
 function screen(p      ,w       ,h       ){
  const c=project(center,zoom),q=project(p,zoom),size=256*2**zoom;
  return {x:w/2+mod(q.x-c.x+size/2,size)-size/2,y:h/2+q.y-c.y};
 }
 function draw(){
  if((!visible&&!editing)||!consent)return;
  const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;
  const tileZoom=Math.round(zoom),scale=2**(zoom-tileZoom);
  const c=project(center,tileZoom),left=c.x-w/(2*scale),top=c.y-h/(2*scale),n=2**tileZoom,used=new Set        ();
  for(let y=Math.floor(top/256);y<=Math.floor((top+h/scale)/256);y++){
   if(y<0||y>=n)continue;
   for(let x=Math.floor(left/256);x<=Math.floor((left+w/scale)/256);x++){
    const key=layer+'/'+tileZoom+'/'+x+'/'+y;used.add(key);let img=nodes.get(key);
    if(!img){
     img=document.createElement('img');img.alt='';img.draggable=false;img.referrerPolicy='strict-origin-when-cross-origin';
     img.onerror=()=>{status.textContent='地図を読み込めません。通信をご確認ください。';};
     const ext=layer==='photo'?'jpg':'png',kind=layer==='photo'?'seamlessphoto':layer;
     img.src='https://cyberjapandata.gsi.go.jp/xyz/'+kind+'/'+tileZoom+'/'+mod(x,n)+'/'+y+'.'+ext;
     nodes.set(key,img);tiles.append(img);
    }
    img.style.left=((x*256-left)*scale)+'px';img.style.top=((y*256-top)*scale)+'px';
    img.style.width=img.style.height=(256*scale)+'px';
   }
  }
  for(const [k,img] of nodes)if(!used.has(k)){img.remove();nodes.delete(k);}
  overlay.replaceChildren();overlay.setAttribute('viewBox','0 0 '+w+' '+h);
  const home=editing?candidate:getHome(),r=getResult();
  if(home){
   const q=screen(home,w,h);
   if(r&&!editing){
    // ホームが画面外にあっても、全ての画面端まで方位色を届かせる。
    const bounds=directionBounds;
    const radius=mapCoverageRadius(q,w,h);
    const xy=(a       )=>[q.x+radius*Math.sin(a*Math.PI/180),q.y-radius*Math.cos(a*Math.PI/180)];
    for(let i=0;i<8;i++){
     const d=directions[i],fill=d in r.caution?'url(#koun-glass-warn)':d in r.conditional?'url(#koun-glass-conditional)':d in r.good?'url(#koun-glass-good)':'';
     if(!fill)continue;
     overlay.append(svg('path',{d:'M '+q.x+' '+q.y+' L '+xy(bounds[i]).join(' ')+' A '+radius+' '+radius+' 0 0 1 '+xy(bounds[i+1]).join(' ')+' Z',fill,'fill-opacity':'.8',class:'map-direction-fill'}));
    }
   }
   overlay.append(svg('circle',{cx:String(q.x),cy:String(q.y),r:'9',fill:'#285b97',stroke:'white','stroke-width':'2'}));
  }
  if(destination&&!editing){
   const q=screen(destination,w,h);
   const points=Array.from({length:10},(_,i)=>{
    const a=(i*36-90)*Math.PI/180,r=i%2?6:15;
    return (q.x+r*Math.cos(a)).toFixed(2)+','+(q.y+r*Math.sin(a)).toFixed(2);
   }).join(' ');
   overlay.append(svg('polygon',{points,fill:'#ffd05c',stroke:'#593b00','stroke-width':'2','stroke-linejoin':'round'}));
  }
  if(currentPoint&&!editing){
   const q=screen(currentPoint,w,h);
   overlay.append(svg('circle',{cx:String(q.x),cy:String(q.y),r:'7',fill:'#087fbd',stroke:'white','stroke-width':'2'}));
  }
  button('map-minus').disabled=zoom<=5;button('map-plus').disabled=zoom>=18;
  button('map-home').disabled=!getHome();
  button('destination-clear').disabled=!destination;selectionUI();
  const perPixel=40075016.686*Math.cos(center.lat*Math.PI/180)/(256*2**zoom);
  const ideal=70*perPixel,power=10**Math.floor(Math.log10(ideal));
  const meters=[1,2,5,10].map(n=>n*power).filter(n=>n<=ideal).at(-1)||power;
  el('map-scale-label').textContent=meters>=1000?(meters/1000)+' km':Math.round(meters)+' m';
  el('map-scale-bar').style.width=(meters/perPixel)+'px';
  for(const l of ['pale','std','photo'])button('layer-'+l).setAttribute('aria-pressed',String(layer===l));
  const resultBox=el('destination-result');
  resultBox.hidden=!destination||!home||editing;
  const setText=(id       ,value       )=>{const e=el(id);if(e.textContent!==value)e.textContent=value;};
  if(editing){
   button('home-confirm').disabled=!candidate;
   if(candidate){input('home-edit-lat').value=String(candidate.lat);input('home-edit-lon').value=String(candidate.lon);}
  }else if(destination&&home){
   try{
    const p=bearingDistance(home,destination),d=directionAt(p.bearing);
    const verdict=r?(d in r.caution?'注意方位':d in r.conditional?'条件付き':d in r.good?'吉方位':'該当なし'):'判定未設定';
    const kind=r?(d in r.caution?'caution':d in r.conditional?'conditional':d in r.good?'good':'neutral'):'neutral';
    resultBox.setAttribute('data-verdict',kind);
    setText('destination-verdict','★ 目的地　'+verdict);
    setText('destination-bearing',d+'（'+p.bearing.toFixed(1)+'°）・直線約'+p.km.toFixed(2)+' km');
    setText('destination-basis',r?'判定基準：'+r.date+' '+r.primary+'盤':'生年月日を設定してください。');
   }catch{
    resultBox.setAttribute('data-verdict','neutral');
    setText('destination-verdict','★ 目的地　判定不可');
    setText('destination-bearing','ホームと目的地が近すぎるか、座標を確認できません。');
    setText('destination-basis','');
   }
  }
 }
 function display(){
  panel.hidden=false;el('map-consent').hidden=consent;el('map-content').hidden=!consent;
  if(consent)draw();
 }
 function reset(){
  destination=null;selecting=false;currentPoint=null;locationRequest++;el('map-location-status').textContent='';status.textContent='';
  layer='pale';zoom=12;center=getHome()||{lat:35.68,lon:139.76};clearTiles();
 }
 function openHome(){
  closeLayers();editing=true;gpsRequest++;selecting=false;candidate=getHome()||null;center=candidate||{lat:35.68,lon:139.76};zoom=12;layer='pale';clearTiles();
  homeSlot.append(panel);display();
  el('home-dialog-title').textContent=getHome()?'ホームを変更':'ホームを登録';
  el('home-gps-status').textContent='地図を押してホームの位置を選び、保存してください。現在地も利用できます。';
  input('home-edit-lat').value=candidate?String(candidate.lat):'';input('home-edit-lon').value=candidate?String(candidate.lon):'';
  button('home-confirm').disabled=!candidate;dialog.showModal();draw();
 }
 function finishHome(saved=false){
  gpsRequest++;editing=false;slot.append(panel);
  if(saved)reset();
  if(visible)display();else panel.hidden=true;
 }
 button('home-cancel').onclick=()=>{dialog.close();finishHome();if(!getHome())onCancel();};
 dialog.addEventListener('cancel',e=>{e.preventDefault();button('home-cancel').click();});
 button('home-confirm').onclick=()=>{
  if(!candidate)return;const p=candidate;
  try{setHome(p);dialog.close();finishHome(true);if(visible){center=p;display();}}
  catch(e){el('home-gps-status').textContent=String(e);}
 };
 // 一時的な取得失敗では精度を緩めて一度だけ再試行する。
 function locateOnce(ok                 ,fail                      ,valid            ){
  navigator.geolocation.getCurrentPosition(p=>{if(valid())ok(p);},err=>{
   if(!valid())return;
   if(err.code===2||err.code===3){
    navigator.geolocation.getCurrentPosition(p=>{if(valid())ok(p);},e=>{if(valid())fail(e);},
     {enableHighAccuracy:false,timeout:12000,maximumAge:60000});
   }else fail(err);
  },{enableHighAccuracy:true,timeout:10000,maximumAge:0});
 }
 function locationUnavailable(){
  return !globalThis.isSecureContext||!navigator.geolocation;
 }
 function locationError(err                         ){
  const local=typeof location!=='undefined'&&['file:','content:'].includes(location.protocol);
  if(local)return 'ファイルを直接開いた画面では位置情報を取得できない場合があります。HTTPSで配信した画面をChromeで開くか、地図で選んでください。';
  if(err.code===1)return '位置情報の許可がありません。Chromeのサイト設定と端末の位置情報を確認するか、地図で選んでください。';
  if(err.code===3)return '現在地の取得が時間内に完了しませんでした。位置情報を確認して再試行するか、地図で選んでください。';
  return '端末から現在地を取得できませんでした。位置情報を確認するか、地図で選んでください。';
 }
 button('home-gps').onclick=()=>{
  const msg=el('home-gps-status');
  if(locationUnavailable()){
   msg.textContent='現在地取得にはHTTPS配信と位置情報の許可が必要です。ファイルを直接開いている場合は地図でホームを選んでください。';return;
  }
  const request=++gpsRequest;
  msg.textContent='現在地を取得しています。';
  locateOnce(p=>{
   if(!coordinates(p.coords.latitude,p.coords.longitude)||Math.abs(p.coords.latitude)>limit){msg.textContent='現在地を地図に表示できません。';return;}
   candidate={lat:p.coords.latitude,lon:p.coords.longitude};center=candidate;zoom=15;
   input('home-edit-lat').value=String(candidate.lat);input('home-edit-lon').value=String(candidate.lon);
   button('home-confirm').disabled=false;msg.textContent='精度 約'+Math.round(p.coords.accuracy)+' m。位置を確認して保存してください。';draw();
  },err=>{msg.textContent=locationError(err);},()=>editing&&request===gpsRequest);
 };
 button('home-coordinate').onclick=()=>{
  const lat=input('home-edit-lat').value,lon=input('home-edit-lon').value;
  if(!lat||!lon||!coordinates(Number(lat),Number(lon))||Math.abs(Number(lat))>limit){el('home-gps-status').textContent='緯度・経度を確認してください。';return;}
  candidate={lat:Number(lat),lon:Number(lon)};center=candidate;button('home-confirm').disabled=false;draw();
 };
 button('map-start').onclick=()=>{
  consent=true;
  try{localStorage.setItem(consentKey,'yes');}
  catch{status.textContent='同意を端末に保存できませんでした。この画面では地図を表示できます。';}
  display();
 };
 button('map-consent-reset').onclick=()=>{
  let removed=true;
  try{localStorage.removeItem(consentKey);}catch{removed=false;}
  consent=false;destination=null;selecting=false;currentPoint=null;closeLayers();clearTiles();
  status.textContent=removed?'地図の通信同意を解除しました。':'この画面の通信同意を解除しました。保存済みの同意はブラウザの保存設定を確認してください。';display();
 };
 for(const l of ['pale','std','photo']         )button('layer-'+l).onclick=()=>{layer=l;clearTiles();draw();closeLayers(true);};
 button('map-plus').onclick=()=>{zoom=clamp(Math.round(zoom)+1,5,18);draw();};
 button('map-minus').onclick=()=>{zoom=clamp(Math.round(zoom)-1,5,18);draw();};
 button('map-home').onclick=()=>{const p=getHome();if(p){center=p;draw();}};
 button('map-locate').onclick=()=>{
  const msg=el('map-location-status'),request=++locationRequest;
  if(locationUnavailable()){msg.textContent='現在地表示にはHTTPS配信と位置情報の許可が必要です。';return;}
  msg.textContent='現在地を取得しています。';
  locateOnce(p=>{
   const q={lat:p.coords.latitude,lon:p.coords.longitude};
   if(!coordinates(q.lat,q.lon)||Math.abs(q.lat)>limit){msg.textContent='現在地を地図に表示できません。';return;}
   currentPoint=q;center=q;draw();msg.textContent='現在地を表示しました。ホームは変更していません。';
  },err=>{msg.textContent=locationError(err);},()=>request===locationRequest&&visible&&!editing);
 };
 button('map-edit-home').onclick=()=>openHome();
 button('destination-select').onclick=()=>{
  selecting=!selecting;draw();
  if(selecting){view.scrollIntoView({block:'nearest'});view.focus({preventScroll:true});}
 };
 button('destination-clear').onclick=()=>{destination=null;selecting=false;draw();};
 const localPoint=(p             )=>{
  const r=view.getBoundingClientRect();return {x:p.clientX-r.left,y:p.clientY-r.top};
 };
 const midpoint=(a                    ,b                    )=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
 const separation=(a                    ,b                    )=>Math.hypot(a.x-b.x,a.y-b.y);
 view.addEventListener('pointerdown',e=>{
  const p=e                ;
  if(p.button!==0||(p.target                )?.closest?.('button, .map-layer-popup')||pointers.size>=2)return;
  pointers.set(p.pointerId,localPoint(p));view.setPointerCapture(p.pointerId);
  const c=project(center,zoom);
  if(pointers.size===1){drag={id:p.pointerId,x:p.clientX,y:p.clientY,cx:c.x,cy:c.y,moved:false};return;}
  const [a,b]=[...pointers.values()];
  pinch={center:{...center},zoom,mid:midpoint(a,b),distance:Math.max(1,separation(a,b))};
  if(drag)drag.moved=true;
 });
 view.addEventListener('pointermove',e=>{
  const p=e                ;if(!pointers.has(p.pointerId))return;
  pointers.set(p.pointerId,localPoint(p));
  if(pinch&&pointers.size===2){
   const [a,b]=[...pointers.values()];
   const next=pinchView(pinch.center,pinch.zoom,pinch.mid,midpoint(a,b),
    separation(a,b)/pinch.distance,view.clientWidth,view.clientHeight);
   zoom=next.zoom;center=next.center;draw();return;
  }
  if(!drag||drag.id!==p.pointerId)return;
  const dx=p.clientX-drag.x,dy=p.clientY-drag.y;
  if(Math.hypot(dx,dy)>5){drag.moved=true;center=unproject(drag.cx-dx,drag.cy-dy,zoom);draw();}
 });
 const finish=(e      ,cancel=false)=>{
  const p=e                ;if(!pointers.has(p.pointerId))return;
  const wasPinch=!!pinch;pointers.delete(p.pointerId);
  if(wasPinch){
   pinch=null;drag=null;
   if(pointers.size===1){
    const [id,xy]=[...pointers.entries()][0],r=view.getBoundingClientRect(),c=project(center,zoom);
    drag={id,x:xy.x+r.left,y:xy.y+r.top,cx:c.x,cy:c.y,moved:true};
   }
   return;
  }
  if(!drag||drag.id!==p.pointerId)return;
  const d=drag;drag=null;
  if(!cancel&&!d.moved&&Math.hypot(p.clientX-d.x,p.clientY-d.y)<=5){
   const r=view.getBoundingClientRect(),q=unproject(d.cx+p.clientX-r.left-view.clientWidth/2,d.cy+p.clientY-r.top-view.clientHeight/2,zoom);
   if(editing){gpsRequest++;candidate=q;el('home-gps-status').textContent='位置を選びました。確認して保存してください。';}
   else if(selecting){destination=q;selecting=false;}
   draw();
  }
 };
 view.addEventListener('pointerup',e=>finish(e));view.addEventListener('pointercancel',e=>finish(e,true));view.addEventListener('lostpointercapture',e=>finish(e,true));
 view.addEventListener('keydown',e=>{
  const k=e                 ;if(k.target!==view)return;
  const delta                               ={ArrowLeft:[-40,0],ArrowRight:[40,0],ArrowUp:[0,-40],ArrowDown:[0,40]};
  if(k.key in delta){k.preventDefault();const [dx,dy]=delta[k.key],c=project(center,zoom);center=unproject(c.x+dx,c.y+dy,zoom);draw();}
  else if((k.key==='Enter'||k.key===' ')&&(editing||selecting)){
   k.preventDefault();if(editing){gpsRequest++;candidate={...center};el('home-gps-status').textContent='位置を選びました。確認して保存してください。';}
   else{destination={...center};selecting=false;}draw();
  }
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(draw).observe(view);
 function sync(show        ){
  const was=visible;visible=show;
  if(!show&&was){destination=null;closeLayers();}
  if(show&&!was){reset();display();if(!getHome()&&!editing)openHome();}
 }
 return {refresh:draw,sync,openHome};
}
