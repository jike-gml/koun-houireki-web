// 表示済みのカードを背面に残し、新しい日を手前に重ねる。
export function createDayTransition(stage            ,deck            ,date            ) {
 let stop                =null;
 function cancel(){stop?.();stop=null;}
 function run(direction       ,update         ){
  cancel();
  if(!direction||typeof deck.cloneNode!=='function'||typeof deck.animate!=='function'||
     typeof date.animate!=='function'||!date.parentElement||
     matchMedia('(prefers-reduced-motion: reduce)').matches){update();return;}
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
  const animations            =[];
  let done=false;
  const cleanup=()=>{
   if(done)return;done=true;
   for(const a of animations){a.onfinish=null;a.oncancel=null;a.cancel();}
   back.remove();oldDate.remove();delete stage.dataset.transitioning;
   if(stop===cleanup)stop=null;
  };
  stop=cleanup;
  const timing                         ={duration:300,easing:'cubic-bezier(.22, 1, .36, 1)',fill:'both'};
  try{
   animations.push(back.animate([{transform:'scale(1)',opacity:1},{transform:'scale(.96)',opacity:.7}],timing));
   const incoming=deck.animate([{transform:'translateX('+(direction>0?100:-100)+'%)'},{transform:'translateX(0)'}],timing);
   animations.push(incoming,date.animate([{opacity:0},{opacity:1}],{duration:230,easing:'ease-out',fill:'both'}),
    oldDate.animate([{opacity:1},{opacity:0}],{duration:150,easing:'ease-out',fill:'both'}));
   incoming.onfinish=cleanup;incoming.oncancel=cleanup;
  }catch{cleanup();}
 }
 return {run,cancel};
}
