import {seasonalInfo,twelveAction,seasonalAdvice,purposes,calendarMarkers,markerMeaning,recommendedActionIndex} from './seasonal.js';
import {initializeRadar} from './radar.js';
import {createDayTransition,createContentFade,createChangedContentFade,createNavigationMotion} from './day-motion.js';
import {initializeMap} from './map.js';
import {buildHomeReading,SUPPORTED_DATE_MIN,SUPPORTED_DATE_MAX,formatSupportedDate,cardIds,validateCardLayout,validateFavorites,validateFavoriteDock,favoriteKey,restoreProfile,directions,directionBounds,labels,stars,ordinal,parseBirthInput,shift,jstDate,jstMinute,needsSide,birthStar,evaluateDay,evaluateLongOuting,evaluateHour,hourSegments,hourRecommendations,coordinates} from './engine.js';
                                                                                                            

const $=(id       )            =>{const el=document.getElementById(id);if(!el)throw Error('画面要素がありません');return el;};
const input=(id       )                 =>$(id)                    ;
const btn=(id       )                  =>$(id)                     ;
const dlg=$('settings-sheet')                     ;
const text=(id       ,value       )=>{$(id).textContent=value;};
const key='koun-houireki-profile-v1';
const defaults        ={birth:'',side:'',theme:'system'};
function validateProfile(v        )         {
 if(!v||typeof v!=='object')throw Error('形式が無効です');
 const p=v           ;
 if(!['system','light','dark'].includes(p.theme)||!['','before','after'].includes(p.side)||typeof p.birth!=='string')throw Error('設定が無効です');
 if(p.birth){ordinal(p.birth);birthStar(p.birth,p.side);if(p.birth>jstDate())throw Error('未来の生年月日は設定できません');}
 if(p.cardOrder!==undefined&&!['omen-first','action-first'].includes(p.cardOrder))throw Error('表示順が無効です');
 if(p.cardLayout!==undefined)validateCardLayout(p.cardLayout);
 if(p.home&&(!coordinates(p.home.lat,p.home.lon)))throw Error('自宅座標が無効です');
 return {birth:p.birth,side:p.side,theme:p.theme,...(p.cardLayout?{cardLayout:validateCardLayout(p.cardLayout)}:{}),...(p.cardOrder?{cardOrder:p.cardOrder}:{}),...(p.home?{home:{lat:p.home.lat,lon:p.home.lon}}:{}),
  ...(p.favorites!==undefined?{favorites:validateFavorites(p.favorites)}:{}),
  ...(p.favoriteDock!==undefined?{favoriteDock:validateFavoriteDock(p.favoriteDock)}:{})};
}
let profile        ={...defaults};
const storageNotice=$('storage-notice');
function storageMessage(message       ){
 storageNotice.textContent=message;storageNotice.hidden=!message;
}
try{
 const saved=localStorage.getItem(key);
 if(saved){
  const restored=restoreProfile(JSON.parse(saved),jstDate());
  profile=restored.profile;
  if(restored.repaired){
   storageMessage('一部の設定を読み込めませんでした。読み込めたホームと設定を使用しています。設定画面で内容を確認してください。');
  }else if(JSON.stringify(profile)!==saved){
   // 旧版の不要な項目を除去する。破損した記録は自動上書きしない。
   try{localStorage.setItem(key,JSON.stringify(profile));}
   catch{storageMessage('旧設定の整理を保存できませんでした。読み込んだ設定を使用します。');}
  }
 }
}catch{
 storageMessage('端末の保存設定を読み込めませんでした。ブラウザの保存設定を確認してください。');
}
function save(p        ){
 const checked=validateProfile(p);
 try{localStorage.setItem(key,JSON.stringify(checked));}
 catch{storageMessage('端末に設定を保存できませんでした。ブラウザの保存設定を確認してください。');throw Error('端末への保存に失敗しました');}
 storageMessage('');
 profile=checked;applyCardOrder();theme();render();
}
function theme(){
 const t=profile.theme;
 document.documentElement.dataset.theme=t==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t;
 const themeMeta=document.querySelector?.('meta[name="theme-color"]');
 themeMeta?.setAttribute('content',document.documentElement.dataset.theme==='light'?'#ffffff':'#101b28');
 for(const x of ['system','light','dark'])btn('theme-'+x).setAttribute('aria-pressed',String(t===x));
 text('theme-menu-value',({system:'システムに合わせる',light:'ホワイト',dark:'ダーク'})[t]);
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change',theme);
let date=jstDate(),screen                   ='daily',mode                       ='month',radar=false,filter=0,selected            =null,period=date.slice(0,7),weekStart=date;
                                                       
let hoursStart=date,selectedHour                =null,hourChoice                =null;
let longOutingStart=date;
let longOutingSelected=date;
let mapController                                      =null;
let radarController                                        =null;
// 操作時だけ再生し、再操作では前の動きを止める。
const activeMotion=new WeakMap                       ();
function enterMotion(el            ,direction=0,stationary=false,vertical=4,duration=270,scale=!!vertical){
 if(typeof el.animate!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 activeMotion.get(el)?.cancel();
 const frames=stationary?[{opacity:.65},{opacity:1}]:[
  {opacity:.65,transform:'translate3d('+(direction*12)+'px, '+vertical+'px, 0)'+(scale?' scale(.99)':'')},
  {opacity:1,transform:'translate3d(0, 0, 0)'+(scale?' scale(1)':'')}
 ];
 const animation=el.animate(frames,{duration,easing:'cubic-bezier(.22, 1, .36, 1)'});
 activeMotion.set(el,animation);
 animation.onfinish=()=>{if(activeMotion.get(el)===animation)activeMotion.delete(el);};
}
const min=SUPPORTED_DATE_MIN,max=SUPPORTED_DATE_MAX;
const supportYears=min.slice(0,4)+'〜'+max.slice(0,4);
const inRange=(d       )=>d>=min&&d<=max;
function result(d       )             {
 if(!profile.birth||!inRange(d))return null;
 try{return evaluateDay(profile.birth,profile.side,d);}catch{return null;}
}
function fiveStars(n){return '★'.repeat(n)+'☆'.repeat(5-n);}
const fmt=(d       )=>{const [y,m,n]=d.split('-').map(Number);return y+'年'+m+'月'+n+'日（'+'日月火水木金土'[new Date(ordinal(d)*86400000).getUTCDay()]+'）';};
function dateRange(a       ,b       )        {
 const [y,m,d]=a.split('-').map(Number),[yy,mm,dd]=b.split('-').map(Number);
 return y+'年'+m+'月'+d+'日〜'+(yy!==y?yy+'年':'')+(yy!==y||mm!==m?mm+'月':'')+dd+'日';
}
const list=(v       )=>directions.filter(d=>d in v).join('・')||'なし';
const ns='http://www.w3.org/2000/svg';
function svg(tag       ,attrs                      )            {
 const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;
}
const angles=directionBounds;
function wedge(cx       ,cy       ,r       ,i       )       {
 const a=angles[i]*Math.PI/180,b=angles[i+1]*Math.PI/180;
 return 'M'+cx+' '+cy+' L'+(cx+r*Math.sin(a))+' '+(cy-r*Math.cos(a))+' A'+r+' '+r+' 0 0 1 '+(cx+r*Math.sin(b))+' '+(cy-r*Math.cos(b))+' Z';
}
// 小さい方位盤も日別・時盤の判定結果をそのまま使う。
function mini(r            )           {
 const el=svg('svg',{viewBox:'5 0 98 108',class:'mini-compass',focusable:'false',role:'img',
  'aria-label':r?'簡易八方盤。吉方位 '+list(r.good)+'、条件付き '+list(r.conditional)+'、注意方位 '+list(r.caution):'簡易八方盤。未設定'});
 const vertices=Array.from({length:8},(_,i)=>22.5+i*45);
 const point=(a       ,rad       )=>{const t=a*Math.PI/180;return (54+rad*Math.sin(t)).toFixed(2)+','+(61-rad*Math.cos(t)).toFixed(2);};
 const edge=(a       )=>point(a,45*Math.cos(Math.PI/8)/Math.cos((a-Math.round(a/45)*45)*Math.PI/180));
 const bounds=directionBounds;
 const outline=vertices.map(a=>point(a,45)).join(' ');
 el.append(svg('polygon',{class:'mini-face',points:outline}));
 if(r)for(let i=0;i<8;i++){
  const d=directions[i],kind=d in r.caution?'warn':d in r.conditional?'conditional':d in r.good?'good':'';
  if(!kind)continue;
  const a=bounds[i],b=bounds[i+1],inner=vertices.flatMap(v=>[v-360,v]).filter(v=>v>a&&v<b);
  el.append(svg('polygon',{class:'mini-'+kind,points:['54,61',edge(a),...inner.map(v=>point(v,45)),edge(b)].join(' ')}));
 }
 for(const a of bounds.slice(0,8)){const [x,y]=edge(a).split(',');el.append(svg('line',{class:'mini-guide',x1:'54',y1:'61',x2:x,y2:y}));}
 el.append(svg('polygon',{class:'mini-rim',points:outline}),svg('circle',{class:'mini-home-bg',cx:'54',cy:'61',r:'13'}),
  svg('path',{class:'mini-home',d:'M45 60L54 52L63 60M47 59V68H61V59M52 68V63H56V68'}));
 const north=svg('text',{x:'54',y:'14','text-anchor':'middle','aria-hidden':'true'});north.textContent='北';el.append(north);
 return el;
}
function ways(container            ,r            ){
 container.replaceChildren();
 if(!r)return;
 const good=list(r.good),caution=list(r.caution);
 if(good!=='なし'){const g=document.createElement('span');g.className='good';g.textContent='◎ 吉方：'+good;container.append(g);}
 if(list(r.conditional)!=='なし'){const c=document.createElement('span');c.className='conditional';c.textContent='△ 条件付き：'+list(r.conditional);container.append(c);}
 if(caution!=='なし'){const c=document.createElement('span');c.className='warn';c.textContent='△ 注意：'+caution;container.append(c);}
}
function bestDirection(r       )                {
 return directions.filter(d=>d in r.good).sort((a,b)=>(r.good[b]||0)-(r.good[a]||0))[0]||null;
}
function dailyCopy(r       )        {
 const d=bestDirection(r);
 if(!d){
  const c=directions.find(x=>x in r.conditional);
  return c?c+'は'+r.primary+'盤で好相性ですが、'+r.conditional[c] .join('・')+'が重なります。方位を優先せず、予定と予算を整理する日に。':
   r.primary+'盤の相性と注意条件を照合した結果、推奨候補はありません。急がない予定は別の日も比べましょう。';
 }
 const detail=r.details[d],last=detail.relations.length-1,relation=detail.relations[last];
 const phrases                      ={生気:'進めたいことの準備を一つ整える目安に。',比和:'予定の組み立てや確認を丁寧に進める目安に。',退気:'無理のない範囲で、必要なことを一つずつ整理する目安に。'};
 const support=r.score===5?'日盤の総合評価は上位です。':'';
 return d+'が'+r.primary+'盤の'+relation+'に当たる候補です。'+support+phrases[relation];
}
function renderReason(r            ){
 const root=$('reason');root.replaceChildren();
 if(!r){root.textContent='生年月日を設定してください。';return;}
 const names=r.centers.length===1?['日']:['年','月','日','時'];
 const header=document.createElement('p');header.className='reason-summary';
 header.textContent='本命星 '+stars[r.honmei]+' ／ '+r.centers.map((n,i)=>names[i]+'盤 '+stars[n]).join('・');
 const list=document.createElement('div');list.className='reason-grid';root.append(header,list);
 for(const d of directions){
  const x=r.details[d],row=document.createElement('div');row.className='reason-row';
  const name=document.createElement('strong');name.className='reason-direction';name.textContent=d;
  const value=document.createElement('div');value.className='reason-value';
  const relation=document.createElement('div');
  relation.textContent=x.relations.map((v,i)=>names[i]+'盤 '+v).join('・');
  value.append(relation);
  const why=x.reasons.flat();
  if(why.length){const cautions=document.createElement('div');cautions.className='reason-notes';cautions.textContent=why.join('・');value.append(cautions);}
  row.append(name,value);list.append(row);
 }
}
// 方位の境界は着色の有無にかかわらず表示する。
function drawDirectionGuides(){
 const main=$('guides'),radar=$('radar-guides');
 main.replaceChildren();radar.replaceChildren();
 for(const angle of directionBounds.slice(0,8)){
  const a=angle*Math.PI/180;
  // 正八角形の外周と境界線の交点。
  const r=70*Math.cos(Math.PI/8)/Math.cos((angle-Math.round(angle/45)*45)*Math.PI/180);
  main.append(svg('line',{x1:'120',y1:'102',x2:String(120+r*Math.sin(a)),y2:String(102-r*Math.cos(a))}));
  radar.append(svg('line',{x1:'150',y1:'150',x2:String(150+180*Math.sin(a)),y2:String(150-180*Math.cos(a))}));
 }
}
function draw(r            ){
 drawDirectionGuides();
 const good=r?list(r.good):'未設定',warn=r?list(r.caution):'未設定';
 text('best','吉方位：'+good);text('care','注意：'+warn);
 text('radar-best','吉方位：'+good);text('radar-warn','注意：'+warn);
 for(const id of ['conditional','radar-conditional-label']){
  $(id).hidden=!r||list(r.conditional)==='なし';text(id,'条件付き：'+(r?list(r.conditional):'なし'));
 }
 text('radar-stars',r?fiveStars(r.score)+' '+labels[r.score]:'');
 for(const id of ['wedge','caution-wedge','conditional-wedge','radar-good','radar-caution','radar-conditional'])$(id).setAttribute('d','');
 const glow=String(!!r&&Object.keys(r.good).length>0);
 $('wedge').setAttribute('data-fortune-glow',glow);
 $('radar-good').setAttribute('data-fortune-glow',glow);
 if(r){
  const paths=(cx       ,cy       ,rad       ,group       )=>directions.map((d,i)=>d in group?wedge(cx,cy,rad,i):'').join(' ');
  $('wedge').setAttribute('d',paths(120,102,120,r.good));
  $('caution-wedge').setAttribute('d',paths(120,102,120,r.caution));
  $('radar-good').setAttribute('d',paths(150,150,180,r.good));
  $('radar-caution').setAttribute('d',paths(150,150,180,r.caution));
  $('conditional-wedge').setAttribute('d',paths(120,102,120,r.conditional));
  $('radar-conditional').setAttribute('d',paths(150,150,180,r.conditional));
 }
 for(let i=0;i<8;i++){
  const d=directions[i],el=$('d'+i);
  el.classList.toggle('good',!!r&&d in r.good);el.classList.toggle('warn',!!r&&d in r.caution);el.classList.toggle('conditional',!!r&&d in r.conditional);
 }
}
function setScreen(s                   ){
 const previous=screen;
 if(s!=='daily'){dayTransition.cancel();radarFade.cancel();cardFade.cancel();navMotion.reset();}
 screen=s;selected=null;if(s==='calendar'){period=date.slice(0,7);weekStart=date;hoursStart=date;hourChoice=null;}
 render();
 if(previous!==s){
  activeMotion.get($(previous))?.cancel();
  if(typeof window!=='undefined')window.scrollTo?.({top:0,behavior:'instant'});
  enterMotion($(s),s==='calendar'?1:-1,false,0,800,false);
 }
}
function openDay(d       ){
 if(!inRange(d))return;
 const fromCalendar=screen==='calendar';
 selectedHour=null;date=d;
 if(fromCalendar)radar=false;
 setScreen('daily');
}
const dayTransition=createDayTransition($('daily-deck-stage'),$('daily-deck'),$('date'));
const navMotion=createNavigationMotion($('bottom-nav'));
const cardFade=createChangedContentFade($('daily-cards'));
function openHomeDay(d){
 const before=cardFade.capture();
 openDay(d);
 cardFade.play(before);
}
// 地図、カードの枠、操作ボタンにはアニメーションを適用しない。
const radarFade=createContentFade(()=>[
 'date','today-label','daily-markers','radar-best','radar-warn','radar-conditional-label',
 'map-overlay','radar-good','radar-caution','radar-conditional',
 'count','stamp','omen-clock','action-recommend','action','twelve-label',
 'season-label','season-advice','direction-memo','long-outing-range',
 'long-outing-selected-date','long-outing-selected-info','long-outing-evidence',
 'week-card-range','week-card-list'
].map($));
function navigateDaily(d       ){
 dayTransition.cancel();radarFade.cancel();
 if(!inRange(d)||d===date)return;
 if(screen==='daily'&&!editLayout)navMotion.pulse();
 const direction=d>date?1:-1;
 if(screen==='daily'&&!editLayout&&radar)radarFade.run(()=>openHomeDay(d));
 else if(screen==='daily'&&!editLayout)dayTransition.run(direction,()=>openHomeDay(d));
 else openDay(d);
}
function changeDay(n       ){dayTransition.cancel();navigateDaily(shift(date,n));}
function today(){
 dayTransition.cancel();radarFade.cancel();
 const d=jstDate();
 if(screen==='daily'&&date!==d){navigateDaily(d);return;}
 selectedHour=null;date=d;setScreen('daily');
}
function renderDaily(){
 $('swipe-guide').hidden=radar;
 let r=result(date);
 if(selectedHour&&profile.birth){try{r=evaluateHour(profile.birth,profile.side,date,selectedHour.minute);}catch{r=null;}}
 $('main-hour-panel').hidden=!selectedHour;
 if(selectedHour){
  text('main-hour-when',fmt(date)+' '+selectedHour.minute+'〜'+selectedHour.end+' 日本時間');
  text('main-hour-rating',r?fiveStars(r.score)+' '+labels[r.score]:'未設定');
  text('main-hour-copy',r?'吉方位：'+list(r.good)+' ／ 条件付き：'+list(r.conditional)+' ／ 注意方位：'+list(r.caution):'生年月日を設定してください。');
 }
 updateFavoriteControls();
 const actualToday=jstDate(),isToday=date===actualToday,stamp=$('today-label');
 text('date',fmt(date));stamp.hidden=false;stamp.className=isToday?'today-tag':'today-date';
 stamp.textContent=isToday?'今日':'今日：'+fmt(actualToday);
 (stamp                     ).disabled=isToday;
 if(isToday)stamp.removeAttribute('aria-label');
 else stamp.setAttribute('aria-label',fmt(actualToday)+' 今日に戻る');
 text('main-method-label',selectedHour?'時盤':'日盤');
 $('daily-rating').hidden=radar;
 const level=$('level');level.className='rating lv'+(r?.score||1);
 if(r){
  const starsEl=document.createElement('span'),word=document.createElement('span');
  starsEl.className='rating-stars';starsEl.textContent=fiveStars(r.score);starsEl.setAttribute('aria-hidden','true');
  word.className='rating-word';word.textContent=labels[r.score];word.setAttribute('aria-hidden','true');
  level.replaceChildren(starsEl,word);level.setAttribute('role','img');level.setAttribute('aria-label','金運 星'+r.score+'つ、'+labels[r.score]);
 }else{level.textContent='生年月日を設定してください';level.removeAttribute('role');level.removeAttribute('aria-label');}
 const markers=calendarMarkers(date);
 text('daily-markers',markers.join(' ・ '));
 btn('prev').disabled=date<=min;btn('next').disabled=date>=max;
 draw(r);
 const reading=$('reading');
 if(r){
  reading.replaceChildren(...buildHomeReading(r).map(part=>{
   if(!part.kind){const plain=document.createElement('span');plain.textContent=part.text;return plain;}
   const emphasis=document.createElement('strong');emphasis.className='reading-'+part.kind;emphasis.textContent=part.text;return emphasis;
  }));
 }else text('reading',inRange(date)?'設定から生年月日を登録すると、日別の方位を確認できます。':'対応期間は'+supportYears+'年です。');
 renderReason(r);
 let next            =null;
 if(result(date))for(let n=1;n<=366;n++){const d=shift(date,n);if(d>max)break;const candidate=result(d);if(candidate&&candidate.score>=4){next=candidate;break;}}
 $('count').hidden=!next;
 if(next){text('count','あと'+(ordinal(next.date)-ordinal(date))+'日');text('stamp',fmt(next.date));text('omen-clock','吉方位：'+list(next.good));}
 else{text('stamp',r?'対応期間内に☆4以上の候補はありません。':'生年月日設定後に表示します。');text('omen-clock','');}
 $('daily-pair').hidden=radar;$('radar').hidden=!radar;
 if(radar){mapController?.refresh();radarController?.refresh();}
 renderActionCopy(r);renderExtraCards(r);
 for(const [id,on] of [['mode-compass',!radar],['mode-radar',radar]]         )btn(id).setAttribute('aria-pressed',String(on));
}
let actionIndex=0,actionResult            =null;
const actionNames=['稼ぐ','貯める','使う','くじ'];
let actionDate='';
// 同じ評価でも目的と日付に応じて行動の候補を選ぶ。
const actionCopies=[
 [
  ['進行中の仕事と期限を整理する。','急がない案件は必要な資料をそろえる。','次の連絡に必要な確認事項をまとめる。'],
  ['固定費を一つ確認する。','今月の引き落とし予定を確認する。','生活費と予備費の残りを整理する。'],
  ['予定外の買い物は必要性を確認する。','急がない購入は予算を見直す。','手元の物で足りるか確認する。']
 ],
 [
  ['次の作業を一つ決める。','仕事の優先順位を整理する。','進行中の案件の確認事項をまとめる。'],
  ['今月の支出を一つ振り返る。','使っていない契約を確認する。','積立予定と生活費を照らし合わせる。'],
  ['買う前に予算と使用頻度を比べる。','必要な買い物を一覧にする。','価格を確認し、購入の優先順位を決める。']
 ],
 [
  ['学びや仕事の準備を一つ進める。','提案に必要な資料を整理する。','作業の手順を一つ整える。'],
  ['使っていない契約を確認する。','家計の項目を一つ分類する。','今月の予算と実績を見比べる。'],
  ['必要な買い物の優先順位を決める。','候補の使い勝手を比較する。','予算内で選べるものを整理する。']
 ],
 [
  ['見積もりや提案の準備を一つ進める。','連絡を取る相手と要点を整理する。','進めたい案件の次の手順を決める。'],
  ['予算を確認し、余った分の使い道を考える。','積立予定と生活費のバランスを確認する。','支出の予定を見直して余裕を確かめる。'],
  ['必要な物を予算内で比較する。','使用頻度と価格を照らし合わせる。','購入候補の条件を整理して選ぶ。']
 ],
 [
  ['商談の準備を進め、提案の要点を一つまとめる。','副業の提案を見直し、次の連絡内容を整える。','見積もりの条件を整理し、確認事項をまとめる。'],
  ['積立予定と生活費のバランスを確認する。','今月の余裕資金と予定支出を整理する。','貯蓄の目標に向けて予算を確認する。'],
  ['必要な買い物を比較し、予算内で選ぶ。','購入条件を整理し、使う頻度と価格を比べる。','予定していた購入を予算と照らし合わせる。']
 ]
];
function renderActionCopy(r            ){
 actionResult=r;
 text('action-title','開運行動');
 const season=seasonalInfo(date,selectedHour?.minute??'12:00');
 const recommended=season?recommendedActionIndex(season.直):1;
 if(actionDate!==date){
  actionDate=date;actionIndex=recommended;
  Array.from($('actions').children).forEach((x,i)=>x.setAttribute('aria-pressed',String(i===actionIndex)));
 }
 text('action-recommend-label','今日のおすすめ｜'+actionNames[recommended]);
 text('action-recommend',season?twelveAction(season.直,recommended)+'。':'予定と予算を確認しましょう。');
 text('twelve-label',season?'十二直・'+season.直+'を行動例の参考にしています。':'対象期間外です。');
 text('season-label',season?'二十四節気・'+season.name:'対象期間外です。');
 const advice=$('season-advice');advice.replaceChildren();
 if(season)purposes.forEach((purpose,i)=>{
  const item=document.createElement('li');item.textContent='・'+purpose+'：'+seasonalAdvice(season.name,i);advice.append(item);
 });
 if(actionIndex===3){
  const good=r?directions.filter(d=>d in r.good):[];
  const caution=r?directions.filter(d=>d in r.caution):[];
  text('action',!r?'生年月日を設定すると方位を表示します。':
   (good.length?'吉方位：'+good.join('・')+'。売り場などの方角を確認する目安にできます。':'吉方位の候補はありません。')+
   (caution.length?' 注意：'+caution.join('・')+'。':'')+'購入する場合は娯楽予算内で。');
 }else{
  const variants=r?actionCopies[r.score-1][actionIndex]:null;
  text('action',variants?variants[(ordinal(date)+(selectedHour?Number(selectedHour.minute.slice(0,2)):0))%variants.length]:
   season?twelveAction(season.直,actionIndex)+'。':'生年月日を設定すると、運勢に合わせた行動を表示します。');
 }
}
function renderActions(){
 $('actions').replaceChildren();
 actionNames.forEach((a,i)=>{
  const b=document.createElement('button');b.textContent=a;b.type='button';
  b.setAttribute('aria-pressed',String(i===actionIndex));
 b.onclick=()=>{
  if(actionIndex===i)return;
  actionIndex=i;Array.from($('actions').children).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  renderActionCopy(actionResult);enterMotion($('action'));
 };
  $('actions').append(b);
 });renderActionCopy(result(date));
}
function calendarPreview(){
 updateFavoriteControls();
 const r=selected?result(selected):null;
 $('month-empty').hidden=!!selected;$('month-open').hidden=!selected;
 btn('month-open').disabled=!!r&&Object.keys(r.good).length===0;
 if(!selected)return;
 text('month-info-date',fmt(selected));text('month-info-rating',r?fiveStars(r.score)+' '+labels[r.score]:'未設定');
 $('month-info-rating').className='fortune-score lv'+(r?.score||1);
 ways($('month-info-ways'),r);
 text('month-info-copy',(r?dailyCopy(r):'生年月日を設定してください。')+(calendarMarkers(selected).length?'　暦注：'+calendarMarkers(selected).map(n=>n+'（'+markerMeaning(n)+'）').join('・'):''));
 $('month-mini-compass').replaceChildren(...(r?[mini(r)]:[]));
}
function renderCalendar(){
 if(mode!=='hours')stopHourMotion();
 if(mode==='week'){weekStart=weekStart<min?min:weekStart>shift(max,-6)?shift(max,-6):weekStart;period=weekStart.slice(0,7);}
 $('calendar').dataset.mode=mode;
 const [y,m]=period.split('-').map(Number);
 text('calendar-period',y+'年'+m+'月');text('calendar-today-text','今日：'+fmt(jstDate()));
 $('calendar-days').hidden=mode==='hours';$('calendar-hours').hidden=mode!=='hours';
 for(const x of ['month','week','hours'])btn('mode-'+x).setAttribute('aria-pressed',String(mode===x));
 if(mode==='hours'){renderHours();return;}
 $('grid').hidden=mode==='week';$('week-list').hidden=mode!=='week';
 $('legend').hidden=mode!=='month';$('month-preview').hidden=mode!=='month';
 for(const x of ['month','week'])btn('mode-'+x).setAttribute('aria-pressed',String(mode===x));
 const grid=$('grid');grid.replaceChildren();
 for(const d of ['月','火','水','木','金','土','日']){const s=document.createElement('span');s.className='dow';s.textContent=d;grid.append(s);}
 const first=period+'-01',offset=(new Date(ordinal(first)*86400000).getUTCDay()+6)%7;
 for(let i=0;i<offset;i++)grid.append(document.createElement('span'));
 const nextMonth=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
 const length=ordinal(nextMonth)-ordinal(first);
 for(let i=0;i<length;i++){
  const d=shift(first,i),r=result(d),match=!filter||r?.score===filter;
  const b=document.createElement('button');b.className='cell';b.type='button';
  b.dataset.fortuneFive=String(match&&r?.score===5);
  b.setAttribute('aria-pressed',String(selected===d));if(d===jstDate())b.setAttribute('aria-current','date');
  const day=document.createElement('span');day.className='cell-date';day.textContent=(i+1)+'日';b.append(day);
  const hasGood=!!r&&Object.keys(r.good).length>0;
  const mark=document.createElement('span');mark.className='badge lv'+(r?.score||1);mark.textContent=r?(r.score===1&&!hasGood?'ー':'☆'+r.score):'—';if(r?.score===1&&!hasGood)mark.setAttribute('aria-label','星1 平穏、吉方位なし');
  const dir=document.createElement('span');dir.className='dir';dir.textContent=r&&hasGood?(directions.find(d=>d in r.good)||''):'';
  if(!match){mark.style.visibility='hidden';dir.style.visibility='hidden';}
  const tags=calendarMarkers(d);
  if(tags.length&&match){const tag=document.createElement('span');tag.className='calendar-marker';tag.textContent='吉日'+tags.length;b.append(mark,dir,tag);b.setAttribute('aria-label',fmt(d)+' 吉日'+tags.length+'：'+tags.join('・'));}
  if(!tags.length||!match)b.append(mark,dir);b.disabled=!match;b.onclick=()=>{selected=d;renderCalendar();};grid.append(b);
 }
 const legend=$('legend');legend.replaceChildren();
 for(let i=0;i<=5;i++){
  const b=document.createElement('button');b.type='button';b.className='fortune-filter'+(i?'':' fortune-filter-all');
  const badge=document.createElement('span');badge.className='badge'+(i?' lv'+i:'');badge.textContent=i?'☆'+i+labels[i]:'全部';
  badge.setAttribute('aria-hidden','true');b.append(badge);b.setAttribute('aria-label',i?'星'+i+' '+labels[i]+'の日を表示':'全部の日を表示');
  b.setAttribute('aria-pressed',String(filter===i));b.onclick=()=>{filter=i;selected=null;renderCalendar();($('legend').children[i]               ).focus({preventScroll:true});};legend.append(b);
 }
 calendarPreview();
 if(mode==='week'){
  const start=weekStart;text('calendar-period',dateRange(start,shift(start,6)>max?max:shift(start,6)));
  $('week-list').replaceChildren();
  for(let i=0;i<7;i++){
   const d=shift(start,i);if(!inRange(d))continue;const r=result(d);
   const b=document.createElement('button');b.type='button';b.className='week-entry';
   b.dataset.strongFortune=String(!!r&&r.score>=4);b.dataset.fortuneFive=String(r?.score===5);b.setAttribute('aria-label',fmt(d)+' '+(r?'星'+r.score+' '+labels[r.score]+' 吉方位 '+list(r.good)+' 条件付き '+list(r.conditional)+' 注意方位 '+list(r.caution):'未設定')+'。メイン画面を開く');
   if(d===jstDate())b.setAttribute('aria-current','date');
   const left=document.createElement('span'),day=document.createElement('strong'),weekday=document.createElement('small');
   left.className='week-date';day.textContent=Number(d.slice(8))+'日';
   weekday.textContent='日月火水木金土'[new Date(ordinal(d)*86400000).getUTCDay()]+'曜';left.append(day,weekday);
   if(d===jstDate()){const today=document.createElement('span');today.className='today-tag';today.textContent='今日';left.append(today);}
   left.append(mini(r));
   const info=document.createElement('span'),score=document.createElement('strong'),directionsEl=document.createElement('span'),
    reading=document.createElement('span'),link=document.createElement('span');
   info.className='week-info';score.className='week-score badge lv'+(r?.score||1);
   score.textContent=r?fiveStars(r.score)+' '+labels[r.score]:'未設定';
   directionsEl.className='cal-day-ways';ways(directionsEl,r);
   reading.className='week-copy';reading.textContent=(r?dailyCopy(r):'生年月日を設定してください。')+(calendarMarkers(d).length?'　暦注：'+calendarMarkers(d).map(n=>n+'（'+markerMeaning(n)+'）').join('・'):'');
   link.className='week-link';link.textContent='大きく表示 〉';info.append(score,directionsEl,reading,link);b.append(left,info);
   b.onclick=()=>openDay(d);$('week-list').append(b);
  }
 }
}
// 5日分の左右に1日ずつ置き、移動中も表の内容を保つ。
let hourStep=0,hourAnimating=false,hourMotion=0,ignoreHourClickUntil=0;
const hourView=$('hour-scroll');
function positionHourTrack(){
 const width=hourView.clientWidth;if(!width)return;
 const fixed=Math.max(44,Math.min(64,width*.15));
 hourStep=(width-fixed)/5;
 $('hour-time-col').style.width=fixed+'px';
 $('hour-table').style.width=(width+2*hourStep)+'px';
 hourView.scrollLeft=hourStep;
}
function stopHourMotion(){
 hourMotion++;hourAnimating=false;
}
function hourMove(n       ){
 if(hourAnimating)return;
 const d=shift(hoursStart,n);
 if(!inRange(d)||!inRange(shift(d,4))){positionHourTrack();return;}
 const complete=()=>{
  hoursStart=d;hourChoice=null;
  renderHours(true,n>0?shift(d,4):d);
 };
 const target=hourStep*(1+n),from=hourView.scrollLeft||0;
 if(!hourStep||typeof requestAnimationFrame!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches){complete();return;}
 hourAnimating=true;const motion=++hourMotion;let start            =null;
 const frame=(time       )=>{
  if(motion!==hourMotion)return;
  if(start===null)start=time;
  const t=Math.min(1,(time-start)/185);
  hourView.scrollLeft=from+(target-from)*(1-Math.pow(1-t,3));
  if(t<1)requestAnimationFrame(frame);
  else{hourAnimating=false;if(screen==='calendar'&&mode==='hours')complete();}
 };
 requestAnimationFrame(frame);
}
function renderHourRecommendations(days         ){
 const listEl=$('hour-recommendation-list');listEl.replaceChildren();
 let candidates                                       =[];
 try{if(profile.birth)candidates=hourRecommendations(profile.birth,profile.side,days);}catch{}
 text('hour-recommendation-note',!profile.birth?'生年月日を設定すると候補を表示します。':
  candidates.length?'各日から上位の時間帯を1件ずつ表示します。':'この5日間に吉方位の候補はありません。');
 for(const c of candidates){
  const b=document.createElement('button');b.type='button';b.className='hour-recommendation';
  const when=document.createElement('span'),score=document.createElement('strong'),waysEl=document.createElement('span');
  when.className='recommendation-when';when.textContent=fmt(c.date)+' '+c.minute+'〜'+c.end;
  score.className='fortune-score s'+c.score;score.textContent='☆'+c.score;
  waysEl.className='recommendation-ways';waysEl.textContent='吉 '+c.directions.join('・')+
   (c.caution.length?' ／ 注意 '+c.caution.join('・'):'');
  b.append(when,score,waysEl);
  b.onclick=()=>{date=c.date;selectedHour={date:c.date,minute:c.minute,end:c.end};setScreen('daily');};
  const row=document.createElement('div');row.className='hour-recommendation-row';
  const star=document.createElement('button');star.type='button';star.className='favorite-small';
  setFavoriteButton(star,{date:c.date,minute:c.minute,end:c.end});
  star.textContent='♡';
  star.onclick=()=>toggleFavorite({date:c.date,minute:c.minute,end:c.end});
  row.append(b,star);listEl.append(row);
 }
}
function renderHours(keepScroll=false,entered            =null){
 if(hoursStart<min)hoursStart=min;
 if(!inRange(shift(hoursStart,4)))hoursStart=shift(max,-4);
 const days=Array.from({length:5},(_,i)=>shift(hoursStart,i));
 const track=[shift(hoursStart,-1),...days,shift(hoursStart,5)];
 renderHourRecommendations(days);
 const scrollTop=keepScroll?hourView.scrollTop:0;
 text('hours-period',dateRange(days[0],days[4]));
 const head=$('hour-head'),body=$('hour-body');head.replaceChildren();body.replaceChildren();
 const hr=document.createElement('tr'),corner=document.createElement('th');corner.textContent='時間';hr.append(corner);
 for(const d of track){
  const h=document.createElement('th');h.scope='col';
  if(inRange(d)){
   const number=document.createElement('span'),weekday=document.createElement('small');
   number.className='hour-date-number';number.textContent=Number(d.slice(8))+'日';
   weekday.className='hour-day-caption';weekday.textContent='日月火水木金土'[new Date(ordinal(d)*86400000).getUTCDay()]+'曜';
   h.append(number,weekday);h.setAttribute('aria-label',fmt(d));
   if(d===jstDate())h.setAttribute('aria-current','date');
   if(d===entered)h.className='entered-date';
  }
  if(!days.includes(d))h.setAttribute('aria-hidden','true');
  hr.append(h);
 }
 head.append(hr);
 const slots=[[0,60],...Array.from({length:11},(_,i)=>[60+i*120,180+i*120]),[1380,1440]];
 const clock=(n       )=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 for(const [start,end] of slots){
  const row=document.createElement('tr'),label=document.createElement('th');label.scope='row';label.textContent=clock(start).slice(0,2)+'–'+clock(end).slice(0,2);row.append(label);
  for(const d of track){
   const cell=document.createElement('td');
   if(!days.includes(d))cell.setAttribute('aria-hidden','true');
   if(!inRange(d)){row.append(cell);continue;}
   const cuts=hourSegments(d,start,end);
   for(let j=0;j<cuts.length-1;j++){
    const minute=cuts[j],until=cuts[j+1];
    let r            =null;try{if(profile.birth)r=evaluateHour(profile.birth,profile.side,d,minute);}catch{}
    const b=document.createElement('button');b.type='button';b.dataset.fortuneFive=String(r?.score===5);
    const score=document.createElement('span');score.className='hour-level s'+(r?.score||1);score.textContent=r?(r.score===1?'-':'☆'+r.score):'—';b.classList.toggle('hour-quiet',!!r&&r.score===1);b.append(score);
    const dir=document.createElement('span');dir.className='hour-dir';dir.textContent=r&&r.score>1?(directions.find(d=>r .good[d]===r .score)||''):'';b.append(dir);
    b.setAttribute('aria-label',fmt(d)+' '+minute+'〜'+until+' '+(r?(r.score===1?'平穏':'☆'+r.score)+' 吉 '+list(r.good)+' 注意 '+list(r.caution):'未設定'));
    b.setAttribute('aria-pressed',String(hourChoice?.date===d&&hourChoice.minute===minute));
    if(!days.includes(d))b.tabIndex=-1;
    b.onclick=()=>{if(!days.includes(d)||Date.now()<ignoreHourClickUntil)return;hourChoice={date:d,minute,end:until};renderHours(true);};cell.append(b);
   }
   row.append(cell);
  }
  body.append(row);
 }
 const open=btn('hour-open');open.hidden=!hourChoice;
 $('hour-mini-compass').replaceChildren();
 if(hourChoice){
  const c=hourChoice;let r            =null;
  try{if(profile.birth)r=evaluateHour(profile.birth,profile.side,c.date,c.minute);}catch{}
  text('hour-detail-when',fmt(c.date)+' '+c.minute+'〜'+c.end);
  text('hour-detail-rating',r?fiveStars(r.score)+' '+labels[r.score]:'未設定');
  if(r)ways($('hour-detail-copy'),r);else text('hour-detail-copy','生年月日を設定してください。');
  if(r)$('hour-mini-compass').append(mini(r));
 }
 updateFavoriteControls();positionHourTrack();hourView.scrollTop=scrollTop;
}
btn('hour-open').onclick=()=>{
 if(!hourChoice)return;
 const c=hourChoice;date=c.date;selectedHour={...c};setScreen('daily');
};
function movePeriod(n       ){
 const previous=mode==='week'?weekStart:period;
 if(mode==='week'){const d=shift(weekStart,n);if(inRange(d)&&d<=shift(max,-6)){weekStart=d;period=d.slice(0,7);}}
 else{const [y,m]=period.split('-').map(Number);const d=new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,10);if(inRange(d))period=d.slice(0,7);}
 selected=null;renderCalendar();
 if(previous!==(mode==='week'?weekStart:period))enterMotion($('calendar-days'),n,false,0);
}
function render(){
 if(screen!=='calendar')stopHourMotion();
 const cal=screen==='calendar';
 $('daily').hidden=cal;$('calendar').hidden=!cal;$('header-modes').hidden=cal;$('calendar-help-open').hidden=!cal;
 btn('today').setAttribute('aria-pressed',String(!cal));btn('cal').setAttribute('aria-pressed',String(cal));
 mapController?.sync(!cal&&radar);
 if(cal)renderCalendar();else renderDaily();
 updateFavoriteControls();
}
// 日付矢印は押下直後から短く色を残す。
const arrowFlashTimers=new WeakMap                                           ();
function flashDateArrow(el            ){
 const previous=arrowFlashTimers.get(el);if(previous!==undefined)clearTimeout(previous);
 el.classList.toggle('tap-flash',true);
 arrowFlashTimers.set(el,setTimeout(()=>{el.classList.toggle('tap-flash',false);arrowFlashTimers.delete(el);},180));
}
for(const [id,step] of [['prev',-1],['next',1]]         )btn(id).onclick=()=>{
 flashDateArrow($(id));changeDay(step);
};
btn('today-label').onclick=()=>{if(date!==jstDate())today();};
btn('today').onclick=today;btn('title-today').onclick=today;btn('cal').onclick=()=>setScreen('calendar');
for(const [id,v] of [['mode-compass',false],['mode-radar',true]]         )btn(id).onclick=()=>{
 if(radar===v)return;
 dayTransition.cancel();radarFade.cancel();
 radar=v;render();enterMotion($(v?'radar':'daily-pair'));
};
function toggleCompass(){
 const on=$('daily-pair').classList.toggle('expanded');
 enterMotion($('daily-pair'));
 btn('zoom-compass').textContent=on?'元の表示':'方位図を拡大';
 btn('zoom-compass').setAttribute('aria-pressed',String(on));
 $('compass-home-toggle').setAttribute('aria-pressed',String(on));
}
btn('zoom-compass').onclick=toggleCompass;
$('compass-home-toggle').onclick=toggleCompass;
$('compass-home-toggle').onkeydown=e=>{
 if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleCompass();}
};
for(const m of ['month','week','hours']         )btn('mode-'+m).onclick=()=>{
 const previous=mode;stopHourMotion();mode=m;selected=null;renderCalendar();
 if(previous!==m)enterMotion($(m==='hours'?'calendar-hours':'calendar-days'),0,false,0);
};
btn('month-open').onclick=()=>{const r=selected?result(selected):null;if(selected&&r&&Object.keys(r.good).length)openDay(selected);};
const swipe=(el            ,fn                 ,ignore                                    )=>{
 let touch                         =null,ignoreUntil=0;
 el.addEventListener('touchstart',e=>{
  touch=e.touches.length===1&&!ignore?.(e.target)?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;
 },{passive:true});
 el.addEventListener('touchend',e=>{
  if(!touch)return;
  const dx=e.changedTouches[0].clientX-touch.x,dy=e.changedTouches[0].clientY-touch.y;touch=null;
  if(Math.abs(dx)>45&&Math.abs(dx)>1.5*Math.abs(dy)){ignoreUntil=Date.now()+400;fn(dx<0?1:-1);}
 },{passive:true});
 el.addEventListener('touchcancel',()=>{touch=null;});
 el.addEventListener('click',e=>{if(Date.now()<ignoreUntil){e.preventDefault();e.stopPropagation();}},true);
};
swipe($('card-longOuting'),n=>{
 const next=shift(longOutingStart,n*5);
 if(next<outingMin){longOutingStart=outingMin;return;}
 longOutingStart=next>outingMax?shift(outingMax,-4):next;
 longOutingSelected=longOutingStart;
 renderLongOuting();enterMotion($('long-outing-grid'),n);
});
// 横方向だけ指に追従させ、縦スクロールとピンチ操作を残す。
let hourTouch                                                       =null;
hourView.addEventListener('touchstart',e=>{
 if(e.touches.length!==1||hourAnimating||!hourStep){hourTouch=null;return;}
 hourTouch={x:e.touches[0].clientX,y:e.touches[0].clientY,left:hourView.scrollLeft,axis:null};
},{passive:true});
hourView.addEventListener('touchmove',e=>{
 if(!hourTouch||e.touches.length!==1)return;
 const dx=e.touches[0].clientX-hourTouch.x,dy=e.touches[0].clientY-hourTouch.y;
 if(!hourTouch.axis&&Math.max(Math.abs(dx),Math.abs(dy))>7)hourTouch.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
 if(hourTouch.axis==='x'){
  const canMove=dx<0?shift(hoursStart,5)<=max:hoursStart>min;
  hourView.scrollLeft=canMove?hourStep+Math.max(-hourStep,Math.min(hourStep,-dx*.85)):hourStep;
 }
},{passive:true});
hourView.addEventListener('touchend',e=>{
 if(!hourTouch)return;
 const t=hourTouch;hourTouch=null;
 const dx=e.changedTouches[0].clientX-t.x,dy=e.changedTouches[0].clientY-t.y;
 if(t.axis==='x'){
  ignoreHourClickUntil=Date.now()+380;
  if(Math.abs(dx)>42&&Math.abs(dx)>1.35*Math.abs(dy))hourMove(dx<0?1:-1);
  else positionHourTrack();
 }
},{passive:true});
hourView.addEventListener('touchcancel',()=>{hourTouch=null;if(!hourAnimating)positionHourTrack();});
hourView.addEventListener('click',e=>{if(Date.now()<ignoreHourClickUntil){e.preventDefault();e.stopPropagation();} },true);
if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if(!hourAnimating&&!hourTouch)positionHourTrack();}).observe(hourView);
for(const id of ['calendar-period','hours-period'])$(id).addEventListener('keydown',e=>{
 if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
 e.preventDefault();const n=e.key==='ArrowLeft'?-1:1;
 if(mode==='hours')hourMove(n);else movePeriod(n);
});
swipe($('hours-period'),hourMove);
swipe($('calendar-days'),movePeriod);
// 横方向と判定した後だけ、カードを指の移動距離に合わせて動かす。
function bindDailySwipe(el            ,ignore                                   ){
 let touch                                                                            =null;
 let drag                                           =null,dragDirection=0,ignoreUntil=0;
 // 描画更新で触れた要素が入れ替わっても、指の追跡を続ける。
 const tracking            =typeof document.addEventListener==='function'?document:el;
 function clearDrag(){drag?.cancel();drag=null;dragDirection=0;}
 el.addEventListener('touchstart',e=>{
  if(e.touches.length!==1||ignore(e.target)){touch=null;clearDrag();return;}
  dayTransition.cancel();clearDrag();
  touch={x:e.touches[0].clientX,y:e.touches[0].clientY,time:performance.now(),axis:'pending'};
 },{passive:true});
 tracking.addEventListener('touchmove',event=>{
  const e=event              ;
  if(!touch)return;
  if(e.touches.length!==1){touch=null;clearDrag();return;}
  const dx=e.touches[0].clientX-touch.x,dy=e.touches[0].clientY-touch.y;
  if(touch.axis==='pending'){
   if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
   touch.axis=Math.abs(dx)>Math.abs(dy)*1.2?'horizontal':'vertical';
  }
  if(touch.axis!=='horizontal')return;
  if(screen==='daily'&&!editLayout)navMotion.start();
  if(e.cancelable)e.preventDefault();
  const direction=dx<0?1:dx>0?-1:0;
  if(drag&&direction!==dragDirection)clearDrag();
  if(!drag&&direction&&!editLayout&&screen==='daily'&&!radar){
   const next=shift(date,direction);
   if(inRange(next)){
    const saved={date,selectedHour,actionDate,actionIndex,longOutingStart,longOutingSelected};
    drag=dayTransition.beginDrag(direction,()=>openHomeDay(next),()=>{
     cardFade.cancel();
     date=saved.date;selectedHour=saved.selectedHour;
     actionDate=saved.actionDate;actionIndex=saved.actionIndex;
     longOutingStart=saved.longOutingStart;longOutingSelected=saved.longOutingSelected;
     render();
    });
    if(drag)dragDirection=direction;
   }
  }
  drag?.move(Math.abs(dx));
 },{passive:false});
 tracking.addEventListener('touchend',event=>{
  const e=event              ;
  if(!touch)return;
  const dx=e.changedTouches[0].clientX-touch.x,dy=e.changedTouches[0].clientY-touch.y;
  const elapsed=Math.max(1,performance.now()-touch.time);
  const horizontal=touch.axis==='horizontal'||(touch.axis==='pending'&&Math.abs(dx)>45&&Math.abs(dx)>1.5*Math.abs(dy));
  const distance=Math.abs(dx),direction=dx<0?1:-1;
  const commit=distance>=Math.min(100,(el.ownerDocument.documentElement.clientWidth||400)*.25)||
   (distance>=24&&distance/elapsed>=.45);
  if(horizontal){
   navMotion.stop(380);
   ignoreUntil=Date.now()+400;
   if(drag){drag.move(distance);drag.finish(commit&&direction===dragDirection);drag=null;dragDirection=0;}
   else if(commit)changeDay(direction);
  }else clearDrag();
  touch=null;
 },{passive:true});
 tracking.addEventListener('touchcancel',()=>{if(touch?.axis==='horizontal')navMotion.stop();touch=null;clearDrag();});
 el.addEventListener('click',e=>{if(Date.now()<ignoreUntil){e.preventDefault();e.stopPropagation();}},true);
}
const ignoreDailyControls=(target                 )=>!!editLayout||
 (target instanceof Element&&!!target.closest('#card-longOuting,.card-reorder,.card-remove,.map-panel,.radar-stage,button,input,summary'));
bindDailySwipe($('daily-datebar'),ignoreDailyControls);
bindDailySwipe($('daily-deck-stage'),ignoreDailyControls);
bindDailySwipe($('daily-cards'),ignoreDailyControls);
function panel(name       ){
 $('settings-menu').hidden=!!name;$('settings-back').hidden=!name;
 for(const x of ['theme','birth','home','backup','cards'])$('settings-panel-'+x).hidden=x!==name;
 text('settings-title',name?({cards:'カードの表示',theme:'外観',birth:'生年月日',home:'自宅の位置',backup:'バックアップ・復元'}                         )[name]:'設定');
 if(name==='cards'){const layout=currentLayout();for(const id of cardIds)input('show-'+id).checked=!layout.hidden.includes(id);}
 if(name==='birth'){input('birth-input').value=profile.birth;( $('birth-side')                     ).value=profile.side;text('birth-status','');birthHint();}
 if(name==='home'){input('home-lat').value=profile.home?String(profile.home.lat):'';input('home-lon').value=profile.home?String(profile.home.lon):'';}
 if(dlg.open)enterMotion($(name?'settings-panel-'+name:'settings-menu'));
}
btn('settings-open').onclick=()=>{panel('');dlg.showModal();};
btn('settings-close').onclick=()=>dlg.close();btn('settings-back').onclick=()=>panel('');
for(const x of ['theme','birth','home','backup','cards'])btn('settings-'+x).onclick=()=>panel(x);
dlg.addEventListener('click',e=>{if(e.target===dlg){const b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dlg.close();}});
for(const t of ['system','light','dark']         )btn('theme-'+t).onclick=()=>{try{save({...profile,theme:t});text('theme-status','保存しました');}catch(e){text('theme-status',String(e));}};
function birthHint(){
 const birth=parseBirthInput(input('birth-input').value);
 const need=!!birth&&needsSide(birth);$('birth-side-label').hidden=!need;
 text('birth-help',need?'立春当日の可能性があります。その年の立春より前か後かを選んでください。':'西暦8桁で入力できます。例 19900615');
}
input('birth-input').oninput=()=>{text('birth-status','');birthHint();};
input('birth-input').onblur=()=>{const d=parseBirthInput(input('birth-input').value);if(d)input('birth-input').value=d;};
btn('birth-save').onclick=()=>{
 try{const birth=parseBirthInput(input('birth-input').value);if(!birth)throw Error('生年月日を西暦8桁で入力してください。例 19900615');
  const side=needsSide(birth)?($('birth-side')                     ).value             :'';
  save({...profile,birth,side});text('birth-status','保存しました');dlg.close();
 }catch(e){text('birth-status',String(e));}
};
function readPoint(prefix       )                        {
 const a=input(prefix+'-lat').value,b=input(prefix+'-lon').value;
 if(!a.trim()||!b.trim()||!coordinates(Number(a),Number(b)))throw Error('緯度・経度を正しく入力してください');
 return {lat:Number(a),lon:Number(b)};
}
btn('home-save').onclick=()=>{try{save({...profile,home:readPoint('home')});text('home-status','保存しました');}catch(e){text('home-status',String(e));}};
btn('home-clear').onclick=()=>{try{const {home,...rest}=profile;save(rest);input('home-lat').value='';input('home-lon').value='';text('home-status','削除しました');}catch(e){text('home-status',String(e));}};

btn('backup-export').onclick=()=>{
 const p={...profile};if(!input('backup-home').checked)delete p.home;
 const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='koun-houireki-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 text('backup-status','書き出しを開始しました');
};
btn('backup-restore').onclick=async()=>{
 try{const file=input('backup-file').files?.[0];if(!file||file.size>1000000)throw Error('有効なバックアップを選んでください');
  const p=validateProfile(JSON.parse(await file.text()));
  if(!confirm('現在の設定をバックアップの内容で置き換えますか？'))return;
  save(p);text('backup-status','復元しました');
 }catch(e){text('backup-status',String(e));}
};
btn('calendar-help-open').onclick=()=>{($('calendar-help')                     ).showModal();};
btn('calendar-help-close').onclick=()=>{($('calendar-help')                     ).close();};
$('calendar-help').addEventListener('click',e=>{if(e.target===$('calendar-help')){const b=$('calendar-help').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)($('calendar-help')                     ).close();}});
$('radar-map-toggle').hidden=true;$('radar-point-toggle').hidden=true;
text('radar-place','ドラッグで移動、2本指で拡大縮小できます。地点を押すと方位と距離を表示します。');
text('hour-note','左右にスワイプすると1日ずつ移動します。時盤は日本時間で計算し、節入りの時刻で枠を分けます。');
if(!inRange(date)){date=date<min?min:max;period=date.slice(0,7);weekStart=date;}
radarController=initializeRadar(()=>profile.home);
mapController=initializeMap(()=>profile.home,p=>save({...profile,home:p}),()=>{
 if(selectedHour&&profile.birth){try{return evaluateHour(profile.birth,profile.side,date,selectedHour.minute);}catch{return null;}}
 return result(date);
},()=>{radar=false;render();});
btn('settings-register-home').onclick=()=>{dlg.close();mapController?.openHome();};
// 旧版の2枚の表示順を引き継ぎ、追加カードを末尾に置く。
function currentLayout()            {
 if(profile.cardLayout)return validateCardLayout(profile.cardLayout);
 const order         =profile.cardOrder==='omen-first'?['omen','action','direction','longOuting','week','ranking']:[...cardIds];
 return {order,hidden:['action']};
}
const cardNames                      ={action:'開運行動',omen:'次の吉兆まで',direction:'方位メモ',longOuting:'長期外出方位',week:'今週の吉兆',ranking:'7日間の金運ランキング'};
let editLayout                =null;
function displayLayout()            {return editLayout??currentLayout();}
function applyCardOrder(){
 const cards=$('daily-cards'),layout=displayLayout();
 for(const [i,id] of layout.order.entries()){
  const card=$('card-'+id);card.hidden=layout.hidden.includes(id);
  const ref=cards.children[i]||null;
  if(ref!==card)cards.insertBefore(card,ref);
 }
}
function storeLayout(layout           ){
 try{save({...profile,cardLayout:validateCardLayout(layout)});return true;}
 catch(e){text('cards-status',String(e));return false;}
}
for(const id of cardIds)input('show-'+id).onchange=()=>{
 const layout=currentLayout(),show=input('show-'+id).checked;
 layout.hidden=layout.hidden.filter(x=>x!==id);if(!show)layout.hidden.push(id);
 if(storeLayout(layout))text('cards-status','保存しました');
 else input('show-'+id).checked=!show;
};
function directionMemo(r,date,hour,hasBirth){
 if(!r)return hasBirth?'この日時の方位を判定できません。別の日時を選んでください。':'生年月日を設定すると、吉方位の候補と注意方位を確認できます。';
 const when=fmt(date)+(hour?' '+hour.minute+'〜'+hour.end:'');
 const best=bestDirection(r);
 const notes=[when+'の吉方位の候補は'+(best?list(r.good)+'です。':'ありません。')];
 if(best){
  const relation=r.details[best].relations.at(-1);
  const example={
   生気:'幸運レーダーで、自宅から'+best+'にある店を探してみましょう。買い物の前に予算を決めておくのがおすすめです。',
   比和:'いつもの買い物なら、自宅から'+best+'にある行き慣れた店を候補に。出発前に買い物リストを確認しましょう。',
   退気:'自宅から'+best+'へ出かけるなら、銀行や郵便局など、必要な用事を一度に済ませてみましょう。'
  };
  notes.push(best+'は'+r.primary+'盤で'+reasonLabel(relation)+'です。'+example[relation]);
 }else notes.push(hour?'出発時刻を変えられるなら、5日間の時間帯表で前後の時間を比べてみましょう。':'日程を変えられるなら、週間カレンダーで行きたい方角が吉方になる日を探してみましょう。');
 if(Object.keys(r.conditional).length)notes.push(list(r.conditional)+'は時盤で相性がよくても、年・月・日のいずれかの盤で注意が必要なため、条件付きです。');
 if(Object.keys(r.caution).length)notes.push('注意方位は'+list(r.caution)+'です。');
 return notes.join('');
}
let rankCache=null,rankTimer;
function renderRanking(){
 text('rank-support-end',formatSupportedDate(max));
 clearTimeout(rankTimer);
 if(screen!=='daily'||document.hidden)return;
 const now=jstMinute(),today=now.slice(0,10);
 const days=Array.from({length:7},(_,i)=>shift(today,i)).filter(inRange);
 const listEl=$('rank-list'),note=$('rank-note');
 text('rank-period',days.length?dateRange(days[0],days.at(-1)):'対応期間外');
 if(!profile.birth||!days.length){
  rankCache=null;listEl.replaceChildren();
  note.textContent=profile.birth?'対応期間は'+supportYears+'年です。':'生年月日を設定すると、おすすめの時間帯を表示します。';
  return;
 }
 const key=[profile.birth,profile.side,today].join('/');
 if(!rankCache||rankCache.key!==key||now<rankCache.now||now>=rankCache.next){
  const picks=hourRecommendations(profile.birth,profile.side,days,now);
  const next=hourSegments(today,0,1440).concat(Array.from({length:12},(_,i)=>String(1+i*2).padStart(2,'0')+':00'))
    .filter(t=>t>now.slice(11)).sort()[0];
  rankCache={key,now,next:today+'T'+next,picks};
 }
 const delay=Date.parse(rankCache.next+':00+09:00')-Date.now();
 rankTimer=setTimeout(renderRanking,Math.max(100,delay+50));
 const picks=rankCache.picks;
 note.textContent=picks.length?'':'この期間に残っている吉方位の候補はありません。';
 const signature=JSON.stringify(picks.map(c=>[c,hasFavorite(c),c.date===today&&c.minute<=now.slice(11)]));
 if(listEl.dataset.signature===signature&&listEl.childElementCount===picks.length)return;
 listEl.dataset.signature=signature;listEl.replaceChildren();
 picks.forEach((c,i)=>{
  const f={date:c.date,minute:c.minute,end:c.end};
  const row=document.createElement('div');row.className='rank-row';
  const open=document.createElement('button');open.type='button';open.className='rank-open';
  const medal=svg('svg',{viewBox:'0 0 28 32',width:28,height:32,'aria-hidden':'true'});
  medal.append(svg('path',{d:'M6 18L3 31L10 28L14 32L18 28L25 31L22 18Z',fill:'currentColor'}),svg('circle',{cx:14,cy:13,r:12,fill:'currentColor'}),svg('circle',{cx:14,cy:13,r:10,fill:'none',stroke:'#fff9'}));
  const num=svg('text',{x:14,y:18,'text-anchor':'middle',fill:'#251e14','font-size':14,'font-weight':700});num.textContent=String(i+1);medal.append(num);
  const when=document.createElement('span'),time=document.createElement('small');
  when.className='rank-date';time.className='rank-time';when.textContent=fmt(c.date).replace(/^.*年/,'');time.textContent=c.minute+'〜'+c.end;when.append(time);
  const info=document.createElement('span'),score=document.createElement('strong'),way=document.createElement('button');
  score.className='lv'+c.score;score.textContent=fiveStars(c.score)+' '+labels[c.score];
  way.textContent='吉方位：'+c.directions.join('・');info.append(score);
  way.type='button';way.className='rank-way';way.setAttribute('aria-label',fmt(c.date)+' '+c.minute+'の吉方位を幸運レーダーで確認');
  way.onclick=()=>{dayTransition.cancel();radarFade.cancel();date=f.date;selectedHour=f;radar=true;setScreen('daily');window.scrollTo(0,0);};
  if(c.date===today&&c.minute<=now.slice(11)){
   const live=document.createElement('small');live.className='rank-live';live.textContent='今がチャンス';info.append(live);
  }
  const badge=document.createElement('span');badge.className='rank-medal';badge.append(medal);
  info.className='rank-score';
  const compass=document.createElement('span');compass.className='rank-compass';
  try{compass.append(mini(evaluateHour(profile.birth,profile.side,c.date,c.minute)));}catch{}
  const details=document.createElement('span');details.className='rank-details';details.append(when,info);
  open.append(badge,details);
  open.setAttribute('aria-label',(i+1)+'位 '+fmt(c.date)+' '+time.textContent+' 星'+c.score+'つ '+labels[c.score]+' '+way.textContent+'の詳細');
  open.onclick=()=>{dayTransition.cancel();radarFade.cancel();openFavorite(f);};
  const heart=document.createElement('button');heart.type='button';heart.className='rank-heart';
  setFavoriteButton(heart,f);heart.replaceChildren(svg('svg',{viewBox:'0 0 24 24',class:'heart-icon','aria-hidden':'true',focusable:'false'}));heart.firstElementChild.append(svg('path',{d:'M12 20.5 4.3 13C-.4 8.4 5.9 2.3 10.3 6.6L12 8.3l1.7-1.7c4.4-4.3 10.7 1.8 6 6.4Z'}));
  heart.onclick=()=>toggleFavorite(f);
  row.append(open,way,compass,heart);listEl.append(row);
 });
}
document.addEventListener('visibilitychange',renderRanking);
window.addEventListener('pageshow',renderRanking);

function renderExtraCards(r            ){
 renderRanking();
 text('direction-title','方位メモ');
 const memo=directionMemo(r,date,selectedHour,!!profile.birth);
 const ending=document.createElement('span');
 ending.className='direction-memo-ending';
 ending.textContent=memo.match(/(?:[東西南北]{1,2}です。|.{4})$/u)[0];
 $('direction-memo').replaceChildren(memo.slice(0,-ending.textContent.length),ending);
 const last=shift(date,6)>max?max:shift(date,6);
 text('week-card-range',dateRange(date,last)+' の☆4以上');
 const rows=$('week-card-list');rows.replaceChildren();
 renderLongOuting();
 if(!profile.birth){text('week-card-range','生年月日を設定すると表示します。');return;}
 let found=0;
 for(let i=0;i<7;i++){
  const d=shift(date,i);if(d>max)break;
  const day=result(d);if(!day||day.score<4)continue;
  found++;
  const b=document.createElement('button');b.type='button';b.className='week-card-row';
  b.textContent=fmt(d)+'  ☆'+day.score+' '+labels[day.score]+'  '+list(day.good)+'  ›';
  b.onclick=()=>openDay(d);rows.append(b);
 }
 if(!found)text('week-card-range','この7日間に☆4以上の候補はありません。');
}
const outingMax=SUPPORTED_DATE_MAX;
const outingMin=SUPPORTED_DATE_MIN;
function reasonLabel(relation       )        {
 return ({生気:'生気（後押しが期待される相性）',比和:'比和（同じ性質の相性）',退気:'退気（穏やかな相性）',相剋:'相剋（慎重に見る相性）',五黄:'五黄殺（注意の判定）'}                         )[relation]??relation;
}
let longOutingRenderKey='';
function renderLongOuting(){
 if(longOutingStart<outingMin)longOutingStart=outingMin;
 if(longOutingStart>outingMax)longOutingStart=shift(outingMax,-4);
 const end=shift(longOutingStart,4)>outingMax?outingMax:shift(longOutingStart,4);
 if(longOutingSelected<longOutingStart||longOutingSelected>end)longOutingSelected=longOutingStart;
 const key=[longOutingStart,longOutingSelected,profile.birth,profile.side].join('/');
 if(key===longOutingRenderKey)return;
 longOutingRenderKey=key;
 const grid=$('long-outing-grid');grid.replaceChildren();
 text('long-outing-range',dateRange(longOutingStart,end));
 const results=new Map                    ();
 for(let i=0;i<5;i++){
  const d=shift(longOutingStart,i);if(d>outingMax)break;
  let r            =null;
  if(profile.birth)try{r=evaluateLongOuting(profile.birth,profile.side,d);}catch{r=null;}
  results.set(d,r);
  const cell=document.createElement('button');cell.type='button';cell.className='long-outing-day';
  cell.setAttribute('aria-pressed',String(d===longOutingSelected));
  cell.setAttribute('aria-label',fmt(d)+'の八方盤を選択');
  const heading=document.createElement('span');heading.className='long-outing-day-date';
  const [,m,day]=d.split('-').map(Number);
  heading.textContent=m+'/'+day+'日月火水木金土'[new Date(ordinal(d)*86400000).getUTCDay()];cell.append(heading);
  const board=document.createElement('span');board.className='long-outing-board';board.append(mini(r));cell.append(board);
  cell.onclick=()=>{longOutingSelected=d;renderLongOuting();};
  grid.append(cell);
 }
 const selectedResult=results.get(longOutingSelected)??null;
 text('long-outing-selected-date',fmt(longOutingSelected)+' の判定');
 const selectedInfo=$('long-outing-selected-info');selectedInfo.replaceChildren();
 const appendSelected=(symbol       ,cls       ,dirs            )=>{
  const p=document.createElement('p');p.className=cls;
  p.textContent=dirs.length?symbol+' '+dirs.join('・'):'';
  if(dirs.length)selectedInfo.append(p);
 };
 if(!profile.birth){const p=document.createElement('p');p.className='outing-neutral';p.textContent='生年月日を設定すると判定を表示します。';selectedInfo.append(p);}
 else if(!selectedResult){const p=document.createElement('p');p.className='outing-neutral';p.textContent='判定対象外の日付です。';selectedInfo.append(p);}
 else{
  appendSelected('○','outing-good',directions.filter(x=>x in selectedResult.good));
  appendSelected('△','outing-mixed',directions.filter(x=>x in selectedResult.conditional));
  appendSelected('×','outing-caution',directions.filter(x=>x in selectedResult.caution));
  if(!selectedInfo.childElementCount){const p=document.createElement('p');p.className='outing-neutral';p.textContent='—　該当する方位表示はありません。';selectedInfo.append(p);}
 }
 const evidence=$('long-outing-evidence');evidence.replaceChildren();
 if(!profile.birth){const p=document.createElement('p');p.textContent='生年月日を設定すると、年盤・月盤・日盤の判定内容を表示します。';evidence.append(p);return;}
 const otherDates=[...results].filter(([dateInWindow,r])=>dateInWindow!==longOutingSelected&&r);
 if(!otherDates.length){const p=document.createElement('p');p.textContent='選択日以外に表示できる判定データがありません。';evidence.append(p);return;}
 for(const [dateInWindow,r] of otherDates){
  if(!r)continue;
  const section=document.createElement('section');section.className='outing-evidence-day';
  const title=document.createElement('h3');title.textContent=fmt(dateInWindow);section.append(title);
  for(const d of directions){
   const x=r.details[d],tags         =[];
   x.relations.forEach((v,i)=>tags.push(['年盤','月盤','日盤'][i]+'：'+reasonLabel(v)));
   x.reasons.forEach((entries,i)=>entries.forEach(v=>tags.push(v)));
   const status=d in r.good?'○ 吉':d in r.conditional?'△ 混在':d in r.caution?'× 注意':'—';
   const p=document.createElement('p');p.className=d in r.good?'outing-good':d in r.conditional?'outing-mixed':d in r.caution?'outing-caution':'outing-neutral';
   p.textContent=status+' '+d+'　'+tags.join('／');section.append(p);
  }
  evidence.append(section);
 }
}
function syncCardSteps(){
 const visible=editLayout?editLayout.order.filter(id=>!editLayout.hidden.includes(id)):[];
 for(const id of cardIds){
  const i=visible.indexOf(id),up=btn('step-up-'+id),down=btn('step-down-'+id);
  up.hidden=down.hidden=i<0;
  up.disabled=i<=0;
  down.disabled=i<0||i===visible.length-1;
 }
}
function refreshEditor(){
 syncCardSteps();
 const editing=!!editLayout;
 document.body.classList.toggle('card-editing',editing);
 $('card-edit-guide').hidden=!editing;
 $('edit-cards').hidden=editing;
 for(const id of cardIds){
  $('remove-'+id).hidden=!editing;
  btn('reorder-'+id).setAttribute('aria-label',cardNames[id]+(editing?'を上下に移動':'の差し替えモードを開く'));
 }
 const area=$('card-restore-area'),listEl=$('card-restore-list');listEl.replaceChildren();
 const hidden=editLayout?.hidden??[];area.hidden=hidden.length===0;
 for(const id of hidden){
  const b=document.createElement('button');b.type='button';b.textContent='＋ '+cardNames[id];
  b.onclick=()=>{if(!editLayout)return;editLayout.hidden=editLayout.hidden.filter(x=>x!==id);
   applyCardOrder();refreshEditor();text('card-edit-status',cardNames[id]+'を復元しました');};
  listEl.append(b);
 }
}
function beginEdit(){
 if(editLayout)return;
 dayTransition.cancel();cardFade.cancel();
 editLayout=currentLayout();refreshEditor();
 text('card-edit-status','');
}
function endEdit(){
 editLayout=null;applyCardOrder();refreshEditor();
}
btn('card-edit-cancel').onclick=()=>endEdit();
btn('card-edit-done').onclick=()=>{
 if(!editLayout)return;
 if(storeLayout(editLayout)){endEdit();text('card-announcement','カードの表示を保存しました');}
 else text('card-edit-status','保存できませんでした。端末の保存設定を確認してください。');
};
btn('edit-cards').onclick=beginEdit;
btn('settings-edit-cards').onclick=()=>{dlg.close();setScreen('daily');beginEdit();};
function moveCard(id       ,target       ){
 if(!editLayout)return;
 const layout=editLayout,visible=layout.order.filter(x=>!layout.hidden.includes(x));
 const from=visible.indexOf(id);if(from<0||target<0||target>=visible.length||from===target)return;
 const rest=layout.order.filter(x=>x!==id),others=visible.filter(x=>x!==id);
 const at=target<others.length?rest.indexOf(others[target]):rest.indexOf(others[others.length-1])+1;
 rest.splice(at,0,id);layout.order=rest;applyCardOrder();syncCardSteps();
 text('card-edit-status',cardNames[id]+'を'+(target+1)+'番目に移動しました');
}
for(const id of cardIds)btn('remove-'+id).onclick=()=>{
 if(!editLayout||editLayout.hidden.includes(id))return;
 editLayout.hidden.push(id);applyCardOrder();refreshEditor();
 text('card-edit-status',cardNames[id]+'を非表示にしました。復元欄から戻せます。');
};
$('card-edit-guide').querySelector('p').textContent='↑ ↓ で上下に移動、⠿ でドラッグ、✕ で非表示にできます。';
let dragActive=false;
for(const id of cardIds){
 const handle=btn('reorder-'+id),card=$('card-'+id);
 for(const [key,arrow,delta] of [['up','↑',-1],['down','↓',1]]){
  const step=document.createElement('button');
  step.type='button';step.id='step-'+key+'-'+id;step.className='card-step';step.hidden=true;
  step.textContent=arrow;step.setAttribute('aria-label',cardNames[id]+(delta<0?'を上へ移動':'を下へ移動'));
  step.onclick=()=>{
   if(!editLayout||dragActive||step.disabled)return;
   const visible=editLayout.order.filter(x=>!editLayout.hidden.includes(x));
   moveCard(id,visible.indexOf(id)+delta);
   (step.disabled?handle:step).focus({preventScroll:true});
   handle.scrollIntoView({block:'nearest',inline:'nearest'});
   const overlap=$('card-edit-guide').getBoundingClientRect().bottom+8-handle.getBoundingClientRect().top;
   if(overlap>0)window.scrollBy(0,-overlap);
  };
  handle.before(step);
 }
 let timer                                   =null,startY=0,pointer=-1,active=false,target=-1,suppress=false;
 let marked                 =null;
 const clearMark=()=>{if(marked){marked.classList.remove('drop-before','drop-after');marked=null;}};
 const activate=()=>{beginEdit();active=true;dragActive=true;card.classList.add('card-dragging');};
 const finish=(commit        )=>{
  if(timer!==null){clearTimeout(timer);timer=null;}
  pointer=-1;
  if(active){
   clearMark();card.classList.remove('card-dragging');card.style.transform='';
   dragActive=false;suppress=true;setTimeout(()=>{suppress=false;},500);
   if(commit&&target>=0)moveCard(id,target);
  }
  active=false;
 };
 handle.addEventListener('contextmenu',e=>e.preventDefault());
 handle.addEventListener('pointerdown',e=>{
  if(dragActive||e.button!==0)return;
  pointer=e.pointerId;startY=e.clientY;target=-1;
  handle.setPointerCapture(pointer);
  timer=setTimeout(()=>{timer=null;activate();},350);
 });
 handle.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer)return;
  const dy=e.clientY-startY;
  if(!active){
   if(Math.abs(dy)>10){
    if(timer!==null){clearTimeout(timer);timer=null;}
    if(editLayout)activate();
    else {suppress=true;setTimeout(()=>{suppress=false;},500);return;}
   }else return;
  }
  card.style.transform='translateY('+dy+'px)';
  const layout=displayLayout(),visible=layout.order.filter(x=>!layout.hidden.includes(x));
  const others=visible.filter(x=>x!==id);
  target=others.filter(x=>{const r=$('card-'+x).getBoundingClientRect();return e.clientY>r.top+r.height/2;}).length;
  clearMark();
  if(target!==visible.indexOf(id)&&others.length){
   const before=target<others.length;marked=$('card-'+(before?others[target]:others[others.length-1]));
   marked.classList.add(before?'drop-before':'drop-after');
  }
  if(e.clientY<55)window.scrollBy(0,-12);else if(e.clientY>window.innerHeight-70)window.scrollBy(0,12);
 });
 handle.addEventListener('pointerup',e=>{if(e.pointerId===pointer)finish(true);});
 handle.addEventListener('pointercancel',()=>finish(false));
 handle.addEventListener('lostpointercapture',()=>{if(pointer!==-1)finish(false);});
 handle.addEventListener('keydown',e=>{
  if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;
  e.preventDefault();beginEdit();const l=displayLayout(),v=l.order.filter(x=>!l.hidden.includes(x));
  moveCard(id,v.indexOf(id)+(e.key==='ArrowUp'?-1:1));handle.focus({preventScroll:true});
 });
 handle.onclick=()=>{if(suppress){suppress=false;return;}beginEdit();};
}
// 編集中はカード本来のリンクや行動切替を実行しない。
$('daily-cards').addEventListener('click',e=>{
 if(editLayout&&!(e.target           ).closest('.card-reorder,.card-remove,.card-step')){e.preventDefault();e.stopPropagation();}
},true);
document.addEventListener?.('keydown',e=>{
 if(!editLayout)return;
 if(e.key==='Escape'){e.preventDefault();endEdit();$('edit-cards').focus({preventScroll:true});return;}
 if(e.key!=='Tab')return;
 const controls=[...Array.from($('card-edit-guide').querySelectorAll             ('button')),
  ...displayLayout().order.filter(id=>!displayLayout().hidden.includes(id)).flatMap(id=>[$('remove-'+id),$('step-up-'+id),$('step-down-'+id),$('reorder-'+id)])].filter(b=>!b.hidden&&!b.disabled);
 if(!controls.length)return;
 const i=controls.indexOf(document.activeElement               );
 e.preventDefault();controls[(i+(e.shiftKey?-1:1)+controls.length)%controls.length].focus();
});
// お気に入りは日付と時間帯を区別して端末内に保存する。
const favoriteDialog=$('favorite-dialog')                     ;
const favoriteTab=btn('favorite-tab');
let favoriteFilter                   ='all',favoriteClosing=false;
const currentFavorite=()         =>selectedHour?{date,minute:selectedHour.minute,end:selectedHour.end}:{date};
const favoriteItems=()=>profile.favorites??[];
const hasFavorite=(f         )=>favoriteItems().some(x=>favoriteKey(x)===favoriteKey(f));
function setFavoriteButton(b                  ,f         ){
 const saved=hasFavorite(f);b.textContent=saved?'♡ 登録済み':'♡ お気に入り';
 b.setAttribute('aria-pressed',String(saved));
 b.setAttribute('aria-label',fmt(f.date)+(f.minute?' '+f.minute+'〜'+f.end:'')+(saved?' のお気に入りを解除':' をお気に入りに登録'));
}
function dockPosition(){
 const d=profile.favoriteDock??{side:'right',y:.45};
 const h=window.innerHeight||800,lo=72,hi=Math.max(lo,h-96);
 return {side:d.side,top:lo+d.y*(hi-lo)};
}
function placeFavoriteTab(side                      ,top        ){
 const p=dockPosition();favoriteTab.dataset.side=side??p.side;
 favoriteTab.style.top=(top??p.top)+'px';
}
function updateFavoriteControls(){
 const main=btn('favorite-toggle');main.hidden=!inRange(date);setFavoriteButton(main,currentFavorite());
 const month=btn('month-favorite');month.hidden=!selected||screen!=='calendar'||mode!=='month';
 $('month-detail-wrap').hidden=!selected;
 if(selected)setFavoriteButton(month,{date:selected});
 const hour=btn('hour-favorite');hour.hidden=!hourChoice||screen!=='calendar'||mode!=='hours';
 if(hourChoice)setFavoriteButton(hour,hourChoice);
 favoriteTab.hidden=!favoriteItems().length;
 if(!favoriteTab.hidden)placeFavoriteTab();
}
function toggleFavorite(f         ){
 if(!inRange(f.date))return;
 const exists=hasFavorite(f),items=exists?favoriteItems().filter(x=>favoriteKey(x)!==favoriteKey(f)):[...favoriteItems(),f];
 try{
  save({...profile,favorites:items});
  text('favorite-status',exists?'お気に入りを解除しました。':'お気に入りに登録しました。');
  if(favoriteDialog.open)renderFavoriteList();
 }catch(e){text('favorite-status',String(e));}
}
function favoriteResult(f         )            {
 if(!profile.birth)return null;
 try{return f.minute?evaluateHour(profile.birth,profile.side,f.date,f.minute):evaluateDay(profile.birth,profile.side,f.date);}
 catch{return null;}
}
function closeFavoritePanel(direction){
 if(favoriteClosing||!favoriteDialog.open)return;
 favoriteClosing=true;
 const finish=()=>{
  favoriteDialog.classList.add('favorite-closing');
  favoriteDialog.close();favoriteClosing=false;
  if(!favoriteTab.hidden)favoriteTab.focus({preventScroll:true});
  else btn(screen==='daily'?'favorite-toggle':mode==='hours'?'hour-favorite':'month-favorite').focus({preventScroll:true});
 };
 if(typeof favoriteDialog.animate!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
 const x=direction==='left'||favoriteDialog.dataset.side==='left'?'-100%':'100%';
 const from=typeof getComputedStyle==='function'?getComputedStyle(favoriteDialog).transform:'none';
 favoriteDialog.classList.add('favorite-closing');
 const a=favoriteDialog.animate([{transform:from==='none'?'translateX(0)':from},{transform:'translateX('+x+')'}],{duration:300,easing:'ease-in',fill:'forwards'});
 a.onfinish=()=>{finish();a.cancel();};a.oncancel=()=>{if(favoriteClosing)finish();};
}
function openFavoritePanel(){
 if(!favoriteItems().length||favoriteDialog.open)return;
 setBulk(false);
 favoriteDialog.dataset.side=(profile.favoriteDock?.side??'right');
 favoriteFilter='all';
 favoriteDialog.classList.remove('favorite-closing');
 renderFavoriteList();favoriteDialog.showModal();btn('favorite-close').focus({preventScroll:true});
}
function openFavorite(f         ){
 // 一覧を閉じてから対象の日時を表示する。
 if(favoriteDialog.open){favoriteDialog.classList.add('favorite-closing');favoriteDialog.close();}
 favoriteClosing=false;date=f.date;selectedHour=f.minute&&f.end?{date:f.date,minute:f.minute,end:f.end}:null;
 radar=false;setScreen('daily');
 if(typeof window!=='undefined')window.scrollTo?.({top:0,behavior:'instant'});
}
function favoriteClock(f,now){
 const start=Date.parse(f.date+'T'+(f.minute||'00:00')+':00+09:00');
 const end=f.end?Date.parse(f.date+'T'+f.end+':00+09:00'):start+86400000;
 if(now>=end)return ['終了しました','past'];
 const active=now>=start;
 if(!f.minute){
  const days=Math.ceil((start-now)/86400000);
  return active?['今日','live']:[days===1?'明日':'あと'+days+'日','future'];
 }
 const seconds=((active?end:start)-now)/1000;
 const m=Math.ceil(seconds/60),h=Math.floor(m/60),d=Math.floor(h/24);
 const span=d?d+'日'+(h%24?h%24+'時間':''):h?h+'時間'+(m%60?m%60+'分':''):m+'分';
 if(active)return ['終了まで'+span,'live'];
 return [seconds<60?'まもなく開始':'あと'+span,seconds<=600?'soon':seconds<86400?'near':'future'];
}
const favList=$('favorite-list'),bulk=document.createElement('button'),bar=document.createElement('div'),drop=document.createElement('button');
bulk.type=drop.type='button';bulk.id='fav-edit';bulk.textContent='編集';
btn('favorite-close').before(bulk);
bar.id='fav-bar';bar.innerHTML='<button type="button">全選択</button><span aria-live="polite"></span>';
favList.before(bar);favList.after(drop);drop.id='fav-drop';bar.hidden=drop.hidden=true;
let editingFav=false,favTimer,rows=[];
const marked=new Set();
function syncBulk(){
 const n=marked.size;
 bar.lastChild.textContent=n+'件選択中';
 bar.firstChild.textContent=n===rows.length?'全選択解除':'全選択';
 drop.disabled=!n;drop.textContent='選択した'+n+'件を解除';
 for(const {check,card} of rows){
  check.checked=marked.has(check.value);card.classList.toggle('marked',check.checked);
 }
}
function setBulk(on){
 editingFav=on;marked.clear();bulk.textContent=on?'キャンセル':'編集';
 bar.hidden=drop.hidden=!on;favoriteDialog.classList.toggle('selecting',on);
 for(const b of favoriteDialog.querySelectorAll('.favorite-sort button'))b.disabled=on;
 for(const {check,open} of rows){check.hidden=!on;open.tabIndex=on?-1:0;}
 syncBulk();
}
bulk.onclick=()=>setBulk(!editingFav);
bar.firstChild.onclick=()=>{
 if(marked.size===rows.length)marked.clear();else rows.forEach(x=>marked.add(x.check.value));
 syncBulk();
};
function remainingFavorites(items,keys){return items.filter(f=>!keys.has(favoriteKey(f)));}
drop.onclick=()=>{
 if(!marked.size||!confirm('選択した'+marked.size+'件のお気に入りを解除しますか？\n登録したメモも削除されます。'))return;
 const count=marked.size;
 try{save({...profile,favorites:remainingFavorites(favoriteItems(),marked)});}
 catch(e){alert(String(e));return;}
 setBulk(false);renderFavoriteList();text('favorite-status',count+'件を解除しました。');
 if(!favoriteItems().length)closeFavoritePanel();
};
function notePrompt(clock){
 return clock.dataset.state==='past'?'この日の出来事をメモする':'タップしてメモを編集';
}
function tickFavorites(){
 clearTimeout(favTimer);
 const now=Date.now();
 for(const {clock,f,card,edit} of rows){
  const [s,state]=favoriteClock(f,now);
  if(clock.textContent!==s)clock.textContent=s;
  if(clock.dataset.state!==state){
   clock.dataset.state=state;
   card.classList.toggle('fav-ended',state==='past');
   if(edit.dataset.empty==='true')edit.textContent=notePrompt(clock);
  }
 }
 if(!document.hidden)favTimer=setTimeout(tickFavorites,60000-now%60000+30);
}
favoriteDialog.addEventListener('close',()=>{if(!favoriteDialog.open){clearTimeout(favTimer);setBulk(false);}});
document.addEventListener('visibilitychange',()=>{if(favoriteDialog.open)tickFavorites();});

function renderFavoriteList(){
 rows=[];
 const container=$('favorite-list');container.replaceChildren();
 const all=favoriteItems();
 const items=all.filter(f=>favoriteFilter==='all'||(favoriteFilter==='hour')===!!f.minute)
  .map(f=>({f,r:favoriteResult(f)}));
 items.sort((a,b)=>a.f.date.localeCompare(b.f.date)||(a.f.minute??'').localeCompare(b.f.minute??''));
 text('favorite-count',items.length+'件');$('favorite-empty').hidden=!!items.length;
 text('favorite-empty',all.length?'この種類の登録はありません。':'保存した予定はありません。日付や時間帯の「♡ お気に入り」から登録できます。');
 for(const filter of ['all','day','hour']         )btn('favorite-filter-'+filter).setAttribute('aria-pressed',String(favoriteFilter===filter));
 for(const {f,r} of items){
  const card=document.createElement('article');card.className='favorite-card compact-fav';card.dataset.kind=f.minute?'hour':'day';
  const open=document.createElement('button');open.type='button';open.className='favorite-card-open';
  const check=document.createElement('input');check.type='checkbox';check.hidden=true;check.value=favoriteKey(f);
  check.setAttribute('aria-label',fmt(f.date)+(f.minute||'')+'を選択');
  check.onchange=()=>{if(check.checked)marked.add(check.value);else marked.delete(check.value);syncBulk();};
  const left=document.createElement('span');left.className='fav-plate';
  const method=document.createElement('span');method.textContent=f.minute?'年月日時盤':'日盤';
  method.className='fav-kind';
  if(r)left.append(mini(r));else left.append('未設定');
  left.append(method);
  const right=document.createElement('span');right.className='fav-info';
  const heading=document.createElement('strong');heading.textContent=fmt(f.date);
  right.append(heading);
  if(f.minute){const time=document.createElement('span');time.className='fav-time';time.textContent=f.minute+'〜'+f.end;right.append(time);}
  const score=document.createElement('span');score.className='fortune-score lv'+(r?.score??1);score.textContent=r?fiveStars(r.score)+' '+labels[r.score]:'生年月日を設定';
  const clock=document.createElement('span');clock.className='fav-clock';
  right.append(score);
  if(r){
   const info=document.createElement('span');info.className='cal-day-ways';
   ways(info,r);right.append(info);
  }
  right.append(clock);open.append(left,right);
  open.onclick=()=>editingFav?check.click():openFavorite(f);
  card.append(check,open);
  const edit=document.createElement('button');edit.type='button';edit.className='fav-note';rows.push({check,card,clock,f,open,edit});
  const editor=document.createElement('div');editor.hidden=true;editor.className='favorite-memo-editor';
  const field=document.createElement('textarea');field.maxLength=120;field.setAttribute('aria-label','お気に入りのメモ');
  let note=f.memo||'';
  function displayNote(){
   edit.dataset.empty=String(!note);edit.textContent=note||notePrompt(clock);edit.setAttribute('aria-label',note?'メモを編集 '+note:'メモを追加');
   editor.hidden=true;edit.hidden=false;
  }
  function commitNote(value){
   try{
    const favorites=favoriteItems().map(x=>{
     if(favoriteKey(x)!==check.value)return x;
     const next={...x};if(value)next.memo=value;else delete next.memo;
     return next;
    });
    save({...profile,favorites});note=value;displayNote();edit.focus({preventScroll:true});
    text('favorite-status',note?'メモを保存しました。':'メモを削除しました。');
   }catch(e){alert(String(e));}
  }
  const saveNote=document.createElement('button'),cancelNote=document.createElement('button'),deleteNote=document.createElement('button');
  saveNote.type=cancelNote.type=deleteNote.type='button';
  saveNote.textContent='決定';cancelNote.textContent='キャンセル';deleteNote.textContent='削除';
  edit.onclick=()=>{field.value=note;deleteNote.hidden=!note;edit.hidden=true;editor.hidden=false;field.focus();};
  cancelNote.onclick=()=>{displayNote();edit.focus({preventScroll:true});};
  deleteNote.onclick=()=>{if(confirm('このメモを削除しますか？'))commitNote('');};
  saveNote.onclick=()=>{
   const value=field.value.trim();
   if(value)commitNote(value);else if(note)deleteNote.onclick();else cancelNote.onclick();
  };
  displayNote();editor.append(field,deleteNote,cancelNote,saveNote);card.append(edit,editor);container.append(card);
 }
 bulk.disabled=!rows.length;tickFavorites();
}
btn('favorite-toggle').onclick=()=>toggleFavorite(currentFavorite());
btn('month-favorite').onclick=()=>{if(selected)toggleFavorite({date:selected});};
btn('hour-favorite').onclick=()=>{if(hourChoice)toggleFavorite(hourChoice);};
// A left swipe dismisses the open sheet regardless of the tab's dock side.
let sheetGesture=null,blockSheetClick=false;
favoriteDialog.addEventListener('pointerdown',e=>{
 sheetGesture=null;
 if(favoriteClosing)return;
 blockSheetClick=false;
 if(!e.isPrimary||e.button!==0||e.pointerType==='mouse'||e.target.closest('textarea,input,select,[contenteditable]')||
    favoriteDialog.querySelector('.favorite-memo-editor:not([hidden])'))return;
 const bounds=favoriteDialog.getBoundingClientRect();
 if(e.clientX<bounds.left||e.clientX>bounds.right)return;
 sheetGesture={id:e.pointerId,x:e.clientX,y:e.clientY,scroll:favoriteDialog.scrollTop};
},true);
function sheetDelta(e){
 const start=sheetGesture;
 if(!start||start.id!==e.pointerId)return null;
 const dx=start.x-e.clientX,dy=Math.abs(start.y-e.clientY);
 if(Math.abs(favoriteDialog.scrollTop-start.scroll)>3||dx < -12||(dy>10&&dy*1.5>dx)){
  sheetGesture=null;return null;
 }
 return dx;
}
favoriteDialog.addEventListener('pointermove',e=>{
 const dx=sheetDelta(e);
 if(dx!==null&&dx>12)blockSheetClick=true;
},true);
favoriteDialog.addEventListener('pointerup',e=>{
 const dx=sheetDelta(e);
 sheetGesture=null;
 if(dx===null||dx<50)return;
 blockSheetClick=true;
 closeFavoritePanel('left');
},true);
favoriteDialog.addEventListener('pointercancel',()=>{sheetGesture=null;});
favoriteDialog.addEventListener('close',()=>{sheetGesture=null;blockSheetClick=false;});
favoriteDialog.addEventListener('click',e=>{
 if(favoriteClosing||(blockSheetClick&&e.detail)){
  e.preventDefault();e.stopImmediatePropagation();
 }
},true);
btn('favorite-close').onclick=()=>closeFavoritePanel();
favoriteDialog.addEventListener('cancel',e=>{e.preventDefault();closeFavoritePanel();});
favoriteDialog.addEventListener('click',e=>{
 if(e.target!==favoriteDialog)return;
 const r=favoriteDialog.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeFavoritePanel();
});
for(const filter of ['all','day','hour']         )btn('favorite-filter-'+filter).onclick=()=>{favoriteFilter=filter;renderFavoriteList();};
// 長押し後だけ移動し、左右の端に吸着する。
let tabPointer=-1,tabTimer                                   =null,tabDragging=false,tabSuppress=false;
let tabStart={x:0,y:0},pendingDock                  =null;
function clearTabTimer(){if(tabTimer!==null){clearTimeout(tabTimer);tabTimer=null;}}
function dockFromPointer(x       ,y       )             {
 const h=window.innerHeight||800,lo=72,hi=Math.max(lo,h-96);
 return {side:x<(window.innerWidth||400)/2?'left':'right',y:Math.max(0,Math.min(1,(y-lo)/Math.max(1,hi-lo)))};
}
function showPendingDock(d             ){
 const h=window.innerHeight||800,lo=72,hi=Math.max(lo,h-96);
 placeFavoriteTab(d.side,lo+d.y*(hi-lo));
}
favoriteTab.addEventListener('pointerdown',e=>{
 if(e.button!==0||tabPointer!==-1)return;
 tabPointer=e.pointerId;tabStart={x:e.clientX,y:e.clientY};tabSuppress=false;pendingDock=null;
 favoriteTab.setPointerCapture?.(e.pointerId);
 tabTimer=setTimeout(()=>{tabDragging=true;tabSuppress=true;favoriteTab.classList.add('dragging');},350);
});
favoriteTab.addEventListener('pointermove',e=>{
 if(e.pointerId!==tabPointer)return;
 if(!tabDragging){if(Math.hypot(e.clientX-tabStart.x,e.clientY-tabStart.y)>10){clearTabTimer();tabSuppress=true;}return;}
 e.preventDefault();pendingDock=dockFromPointer(e.clientX,e.clientY);showPendingDock(pendingDock);
});
function finishTabDrag(commit        ){
 clearTabTimer();
 if(tabDragging&&commit&&pendingDock){
  try{save({...profile,favoriteDock:pendingDock});}catch(e){text('favorite-status',String(e));}
 }
 tabDragging=false;tabPointer=-1;pendingDock=null;favoriteTab.classList.remove('dragging');placeFavoriteTab();
}
favoriteTab.addEventListener('pointerup',e=>{if(e.pointerId===tabPointer)finishTabDrag(true);});
favoriteTab.addEventListener('pointercancel',()=>finishTabDrag(false));
favoriteTab.addEventListener('lostpointercapture',()=>{if(tabPointer!==-1)finishTabDrag(false);});
favoriteTab.addEventListener('contextmenu',e=>e.preventDefault());
favoriteTab.onclick=()=>{if(tabSuppress){tabSuppress=false;return;}openFavoritePanel();};
favoriteTab.addEventListener('keydown',e=>{
 if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();const d=profile.favoriteDock??{side:'right'         ,y:.45};
 const next             ={side:e.key==='ArrowLeft'?'left':e.key==='ArrowRight'?'right':d.side,
  y:Math.max(0,Math.min(1,d.y+(e.key==='ArrowUp'?-.05:e.key==='ArrowDown'?.05:0)))};
 try{save({...profile,favoriteDock:next});}catch(err){text('favorite-status',String(err));}
});
if(typeof window!=='undefined')window.addEventListener?.('resize',()=>{if(!favoriteTab.hidden&&!tabDragging)placeFavoriteTab();});

// The floating control sits outside the sliding daily deck.
const homeTop=document.createElement('button');
homeTop.type='button';homeTop.id='home-return';
homeTop.setAttribute('aria-label','ホームの先頭へ戻る');
homeTop.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7"/></svg>';
document.body.append(homeTop);
const homeFoot=document.querySelector('nav.foot');
function positionHomeTop(){
 const bottom=Math.max(0,window.innerHeight-homeFoot.getBoundingClientRect().top)+12;
 const top=window.innerHeight-bottom-44;
 const tab=favoriteTab.hidden?null:favoriteTab.getBoundingClientRect();
 const overlap=tab&&favoriteTab.dataset.side==='right'&&tab.bottom+8>top&&tab.top<top+52;
 homeTop.style.bottom=(overlap?window.innerHeight-tab.top+8:bottom)+'px';
}
function showHomeTop(){
 const visible=screen==='daily'&&!editLayout&&window.scrollY>=150;
 if(visible===homeTop.classList.contains('shown'))return;
 if(visible)positionHomeTop();
 homeTop.classList.toggle('shown',visible);
 homeTop.disabled=!visible;
}
let returnFrame=0;
function stopHomeReturn(){cancelAnimationFrame(returnFrame);returnFrame=0;}
homeTop.onclick=()=>{
 stopHomeReturn();
 const start=window.scrollY,time=performance.now();
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){window.scrollTo(0,0);return;}
 function scrollStep(now){
  if(screen!=='daily'||editLayout)return;
  const t=Math.min(1,Math.max(0,(now-time)/400));
  window.scrollTo(0,Math.round(start*(1-t)**3));
  returnFrame=t<1?requestAnimationFrame(scrollStep):0;
 }
 returnFrame=requestAnimationFrame(scrollStep);
};
for(const event of ['pointerdown','wheel','keydown'])window.addEventListener(event,stopHomeReturn,{passive:true});
window.addEventListener('scroll',showHomeTop,{passive:true});
window.addEventListener('resize',positionHomeTop);
window.addEventListener('pageshow',showHomeTop);
if(typeof ResizeObserver!=='undefined')new ResizeObserver(positionHomeTop).observe(homeFoot);
new MutationObserver(()=>{showHomeTop();if(homeTop.classList.contains('shown'))positionHomeTop();})
 .observe(favoriteTab,{attributes:true,attributeFilter:['hidden','style','data-side']});
new MutationObserver(showHomeTop).observe(document.body,{attributes:true,attributeFilter:['class']});
new MutationObserver(showHomeTop).observe($('daily'),{attributes:true,attributeFilter:['hidden']});
showHomeTop();

applyCardOrder();refreshEditor();theme();renderActions();render();
setTimeout(()=>document.getElementById('launch-mark')?.remove(),1450);
if(!profile.birth) {panel('birth');dlg.showModal();}
setInterval(()=>{if(screen==='daily'&&date===jstDate())renderDaily();},60000);
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('./sw.js').catch(()=>{});
