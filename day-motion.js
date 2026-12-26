// 地図の位置と操作領域を保ち、日付に応じた内容だけをフェードする。
export function createContentFade(targets              ) {
 const active            =[];
 function cancel(){for(const animation of active)animation.cancel();active.length=0;}
 function run(update         ){
  cancel();
  update();
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(const target of targets()){
   if(typeof target.animate!=='function')continue;
   const animation=target.animate([{opacity:0},{opacity:1}],{duration:800,easing:'ease-out'});
   active.push(animation);
  }
 }
 return {run,cancel};
}

// 表示済みのカードを背面に残し、新しい日を手前に重ねる。
export function createDayTransition(stage            ,deck            ,date            ) {
 let stop                =null;
 function cancel(){stop?.();stop=null;}
 function prepare(direction       ,update         ,interactive        ,restore          ){
  cancel();
  if(!direction||typeof deck.cloneNode!=='function'||typeof deck.animate!=='function'||
     typeof date.animate!=='function'||!date.parentElement||
     matchMedia('(prefers-reduced-motion: reduce)').matches)return null;
  const rect=stage.getBoundingClientRect();
  const viewport=stage.ownerDocument?.documentElement.clientWidth||globalThis.innerWidth||rect.right;
  const offset=viewport-rect.left;
  const back=deck.cloneNode(true)               ;
  // SVG の参照先も複製し、表示中の方位盤と ID が衝突しないようにする。
  const nodes=[back,...Array.from(back.querySelectorAll('*'))];
  const ids=new Map               ();
  for(const node of nodes)if(node.id)ids.set(node.id,'previous-day-'+node.id);
  for(const node of nodes){
   if(node.id){node.setAttribute('data-motion-id',node.id);node.id=ids.get(node.id) ;}
   for(const attr of Array.from(node.attributes)){
    let value=attr.value.replace(/url\(#([^)]*)\)/g,(all,id)=>ids.has(id)?'url(#'+ids.get(id)+')':all);
    if((attr.name==='href'||attr.name==='xlink:href')&&value.startsWith('#')&&ids.has(value.slice(1)))value='#'+ids.get(value.slice(1));
    if(value!==attr.value)node.setAttribute(attr.name,value);
   }
  }
  back.classList.add('daily-deck-back');back.setAttribute('aria-hidden','true');back.inert=true;
  const oldDate=date.cloneNode(false)               ;
  oldDate.removeAttribute('id');oldDate.classList.add('date-fade-ghost');
  oldDate.setAttribute('aria-hidden','true');oldDate.textContent=date.textContent;
  const dateParent=date.parentElement;
  update();
  stage.append(back);dateParent.append(oldDate);
  stage.dataset.transitioning='true';
  if(direction<0)stage.dataset.motionDirection='past';
  const animations            =[];
  let done=false,keep=!interactive,frame=0,progress=0,settling=false;
  const cleanup=()=>{
   if(done)return;done=true;
   if(frame)cancelAnimationFrame(frame);
   for(const a of animations){a.onfinish=null;a.oncancel=null;a.cancel();}
   back.remove();oldDate.remove();delete stage.dataset.transitioning;delete stage.dataset.motionDirection;
   if(stop===cleanup)stop=null;
   if(!keep)restore?.();
  };
  stop=cleanup;
  const timing                         =interactive
   ?{duration:1000,easing:'linear',fill:'both'}
   :{duration:800,easing:'cubic-bezier(.25,.7,.25,1)',fill:'both'};
  try{
   // 背面のカードは下へ4px沈み、手前に出るときに元の位置へ戻る。
   let incoming          ;
   if(direction<0){
    animations.push(deck.animate([{transform:'translateY(4px) scale(.96)',filter:'brightness(.85)'},{transform:'scale(1)',filter:'brightness(1)'}],timing));
    incoming=back.animate([{transform:'translateX(0)'},{transform:'translateX('+offset+'px)'}],timing);
   }else{
    animations.push(back.animate([{transform:'scale(1)',filter:'brightness(1)'},{transform:'translateY(4px) scale(.96)',filter:'brightness(.85)'}],timing));
    incoming=deck.animate([{transform:'translateX('+offset+'px)',opacity:1},{transform:'translateX(0)',opacity:1}],timing);
   }
   animations.push(incoming,date.animate([{opacity:0},{opacity:1}],timing),
    oldDate.animate([{opacity:1},{opacity:0}],timing));
   if(!interactive){
    incoming.onfinish=cleanup;incoming.oncancel=cleanup;
   }else{
    for(const a of animations){a.pause();a.currentTime=0;}
   }
  }catch{cleanup();return null;}
  return {
   move(distance       ){
    if(done||settling)return;
    progress=Math.max(0,Math.min(1,distance/Math.abs(offset)));
    for(const a of animations)a.currentTime=progress*1000;
   },
   finish(commit        ){
    if(done||settling)return;
    settling=true;keep=commit;
    const from=progress,to=commit?1:0;
    const duration=Math.max(100,Math.min(380,Math.abs(to-from)*380));
    const start=performance.now();
    const tick=(now       )=>{
     if(done)return;
     const t=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-t,3);
     const p=from+(to-from)*ease;
     for(const a of animations)a.currentTime=p*1000;
     if(t<1)frame=requestAnimationFrame(tick);else cleanup();
    };
    frame=requestAnimationFrame(tick);
   },
   cancel:cleanup
  };
 }
 function run(direction       ,update         ){
  let updated=false;
  if(!prepare(direction,()=>{updated=true;update();},false)&&!updated)update();
 }
 function beginDrag(direction       ,update         ,restore         ){
  return prepare(direction,update,true,restore);
 }
 return {run,beginDrag,cancel};
}
