import {bearingDistance,directionAt} from './engine.js';
                                         
                            
const clamp=(n       ,a       ,b       )=>Math.max(a,Math.min(b,n));
export const metersPerUnit=500/36;
export function radarPoint(x       ,y       )                               {
 const dx=x-150,dy=y-150;
 return {bearing:(Math.atan2(dx,-dy)*180/Math.PI+360)%360,meters:Math.hypot(dx,dy)*metersPerUnit};
}
export function zoomAt(pan   ,zoom       ,next       ,anchor   )   {
 const ratio=next/zoom;
 return {x:anchor.x-150-(anchor.x-150-pan.x)*ratio,y:anchor.y-150-(anchor.y-150-pan.y)*ratio};
}
export function initializeRadar(getHome                    ){
 const el=(id       )=>{const e=document.getElementById(id);if(!e)throw Error('レーダー要素がありません');return e;};
 const dial=el('radar-svg'),world=el('radar-world'),marker=el('radar-point'),nav=el('radar-nav');
 const meter=el('radar-meter'),distance=el('radar-meter-distance'),note=el('radar-place');
 let zoom=1,pan   ={x:0,y:0},point        =null;
 const pointers=new Map           ();let moved=false;
 nav.hidden=false;
 const draw=()=>{
  world.setAttribute('transform','translate('+pan.x+' '+pan.y+') translate(150 150) scale('+zoom+') translate(-150 -150)');
  const ideal=500/zoom,power=10**Math.floor(Math.log10(ideal)),scaled=[1,2,5,10].map(n=>n*power);
  const meters=scaled.reduce((a,b)=>Math.abs(b-ideal)<Math.abs(a-ideal)?b:a);
  el('radar-meter-label').textContent=meters>=1000?(meters/1000)+' km':meters+' m';
  meter.style.setProperty('--meter-bar','calc(var(--radar-width) * '+(meters/metersPerUnit*zoom/254)+')');
  if(point){
   marker.setAttribute('transform','translate('+point.x+' '+point.y+')');marker.style.display='';
   const p=radarPoint(point.x,point.y);
   distance.textContent='中心から '+directionAt(p.bearing)+'・'+(p.meters>=1000?(p.meters/1000).toFixed(2)+' km':Math.round(p.meters)+' m');
  }else{marker.style.display='none';distance.textContent='中心からの距離：地点未選択';}
  (el('nav-plus')                     ).disabled=zoom>=8;
  (el('nav-minus')                     ).disabled=zoom<=0.5;
 };
 const coord=(clientX       ,clientY       )   =>{
  const r=dial.getBoundingClientRect();
  return {x:23+(clientX-r.left)*254/r.width,y:23+(clientY-r.top)*254/r.height};
 };
 const changeZoom=(n       ,anchor   ={x:150,y:150})=>{
  const next=clamp(n,0.5,8);pan=zoomAt(pan,zoom,next,anchor);zoom=next;draw();
 };
 const toWorld=(p   )   =>({x:150+(p.x-150-pan.x)/zoom,y:150+(p.y-150-pan.y)/zoom});
 el('nav-plus').onclick=()=>changeZoom(zoom*1.5);
 el('nav-minus').onclick=()=>changeZoom(zoom/1.5);
 el('nav-home').hidden=false;
 el('nav-home').onclick=()=>{zoom=1;pan={x:0,y:0};draw();note.textContent='方位図の中心に戻りました。';};
 el('nav-locate').onclick=()=>{
  const home=getHome();
  if(!home){note.textContent='設定で自宅を保存すると、現在地との方位を確認できます。';return;}
  if(!navigator.geolocation||!globalThis.isSecureContext){note.textContent='現在地の取得には位置情報に対応したHTTPS配信が必要です。';return;}
  navigator.geolocation.getCurrentPosition(pos=>{
   try{
    const p=bearingDistance(home,{lat:pos.coords.latitude,lon:pos.coords.longitude}),a=p.bearing*Math.PI/180,r=p.km*1000/metersPerUnit;
    point={x:150+r*Math.sin(a),y:150-r*Math.cos(a)};
    zoom=clamp(90/Math.max(r,1),0.5,8);pan={x:0,y:0};
    if(r*zoom>115)pan={x:-(point.x-150)*zoom,y:-(point.y-150)*zoom};
    draw();note.textContent='現在地を1回取得しました。位置情報は保存しません。';
   }catch(e){note.textContent=String(e);}
  },()=>{note.textContent='現在地を取得できませんでした。位置情報の許可をご確認ください。';},{enableHighAccuracy:false,timeout:10000,maximumAge:60000});
 };
 dial.addEventListener('pointerdown',e=>{
  const p=e                ;if(p.button!==0)return;
  if(!pointers.size)moved=false;
  pointers.set(p.pointerId,coord(p.clientX,p.clientY));dial.setPointerCapture(p.pointerId);
  if(pointers.size>1)moved=true;
 });
 dial.addEventListener('pointermove',e=>{
  const p=e                ,old=pointers.get(p.pointerId);if(!old)return;
  const now=coord(p.clientX,p.clientY),before=[...pointers.values()];
  pointers.set(p.pointerId,now);const after=[...pointers.values()];
  const dx=now.x-old.x,dy=now.y-old.y;
  if(Math.hypot(dx,dy)>1)moved=true;
  if(pointers.size===1){pan.x+=dx;pan.y+=dy;draw();return;}
  const mid=(v     )=>({x:(v[0].x+v[1].x)/2,y:(v[0].y+v[1].y)/2});
  const dist=(v     )=>Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y);
  const a=mid(before),b=mid(after),d=dist(before);
  if(d>1)changeZoom(zoom*dist(after)/d,a);
  pan.x+=b.x-a.x;pan.y+=b.y-a.y;draw();moved=true;
 });
 const end=(e      ,cancel=false)=>{
  const p=e                ;if(!pointers.has(p.pointerId))return;
  if(!cancel&&!moved&&pointers.size===1){
   const q=toWorld(coord(p.clientX,p.clientY));
   if(Math.hypot(q.x-150,q.y-150)>1){point=q;draw();note.textContent='選択地点の方位と距離を表示しています。';}
  }
  pointers.delete(p.pointerId);
 };
 dial.addEventListener('pointerup',e=>end(e));dial.addEventListener('pointercancel',e=>end(e,true));
 dial.addEventListener('lostpointercapture',e=>end(e,true));
 draw();
 return {refresh:draw};
}
