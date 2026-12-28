export const SUPPORTED_DATE_MIN='2026-01-01';
export const SUPPORTED_DATE_MAX='2027-12-31';
export function formatSupportedDate(date){
 const [year,month,day]=date.split('-').map(Number);
 return year+'年'+month+'月'+day+'日';
}
                                                            
                                            
export const cardIds = ['action','omen','direction','longOuting','week','ranking']         ;
                                            
                                                           
export function validateCardLayout(v        )            {
 if(!v||typeof v!=='object')throw Error('カード設定が無効です');
 const x=v              ;
 // 旧版の四柱推命カードだけを除去し、ほかの表示設定を引き継ぐ。
 const legacy=(id        )=>id==='pillars'||cardIds.includes(id          );
 if(!Array.isArray(x.order)||(x.order.length<4||x.order.length>6)||new Set(x.order).size!==x.order.length||
    !x.order.every(legacy)||!Array.isArray(x.hidden)||
    !x.hidden.every(legacy)||new Set(x.hidden).size!==x.hidden.length)
  throw Error('カード設定が無効です');
 const order=x.order.filter(id=>cardIds.includes(id));
 if(order.length<4)throw Error('カード設定が無効です');
 for(const id of cardIds)if(!order.includes(id))order.push(id);
 return {order,hidden:x.hidden.filter(id=>cardIds.includes(id))};
}
                                                                             
                                                          
export function favoriteKey(f         )        {return f.date+(f.minute?'@'+f.minute+'-'+f.end:'');}
export function validateFavorites(value        )            {
 if(!Array.isArray(value)||value.length>500)throw Error('お気に入りの形式が無効です');
 const out           =[],seen=new Set        ();
 for(const item of value){
  if(!item||typeof item!=='object')throw Error('お気に入りの形式が無効です');
  const f=item            ;ordinal(f.date);
  if(f.date<SUPPORTED_DATE_MIN||f.date>SUPPORTED_DATE_MAX)throw Error('お気に入りの日付が範囲外です');
  const validTime=(t        )            =>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  if((f.minute!==undefined||f.end!==undefined)&&
     (!validTime(f.minute)||!(validTime(f.end)||f.end==='24:00')||f.end <=f.minute))
   throw Error('お気に入りの時間帯が無効です');
  if(f.memo!==undefined&&(typeof f.memo!=='string'||f.memo.length>120))throw Error('メモが無効です');
  const clean         ={date:f.date,...(f.minute?{minute:f.minute,end:f.end}:{}),...(f.memo?{memo:f.memo}:{})};
  const key=favoriteKey(clean);if(seen.has(key))continue;
  seen.add(key);out.push(clean);
 }
 return out;
}
export function validateFavoriteDock(value        )              {
 if(!value||typeof value!=='object')throw Error('タブ位置が無効です');
 const d=value                ;
 if((d.side!=='left'&&d.side!=='right')||typeof d.y!=='number'||!Number.isFinite(d.y)||d.y<0||d.y>1)
  throw Error('タブ位置が無効です');
 return {side:d.side,y:d.y};
}
                                                                                                                                                                                                                                    
// 保存項目を個別に検証し、無関係な設定の破損でホームを失わないようにする。
export function restoreProfile(value        ,today       )                                    {
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('設定形式が無効です');
 const p=value                    ;
 const profile        ={birth:'',side:'',theme:'system'};
 let repaired=false;
 if(p.theme==='system'||p.theme==='light'||p.theme==='dark')profile.theme=p.theme;
 else repaired=true;
 if(p.side===''||p.side==='before'||p.side==='after')profile.side=p.side;
 else repaired=true;
 if(typeof p.birth==='string'){
  try{
   if(p.birth){ordinal(p.birth);birthStar(p.birth,profile.side);if(p.birth>today)throw Error();}
   profile.birth=p.birth;
  }catch{repaired=true;profile.side='';}
 }else{repaired=true;profile.side='';}
 if(p.home!==undefined){
  if(p.home&&coordinates(p.home.lat,p.home.lon))profile.home={lat:p.home.lat,lon:p.home.lon};
  else repaired=true;
 }
 if(p.cardOrder!==undefined){
  if(p.cardOrder==='omen-first'||p.cardOrder==='action-first')profile.cardOrder=p.cardOrder;
  else repaired=true;
 }
 if(p.cardLayout!==undefined){
  try{profile.cardLayout=validateCardLayout(p.cardLayout);}catch{repaired=true;}
 }
 if(p.favorites!==undefined){
  try{profile.favorites=validateFavorites(p.favorites);}catch{repaired=true;}
 }
 if(p.favoriteDock!==undefined){
  try{profile.favoriteDock=validateFavoriteDock(p.favoriteDock);}catch{repaired=true;}
 }
 return {profile,repaired};
}
                                                
                                                                                       
                                                                                 
                                                                                     
                                                                                                              
export const directions             = ['北','北東','東','南東','南','南西','西','北西'];
// 真北から時計回り。四正は30度、四隅は60度。
export const directionBounds=[-15,15,75,105,165,195,255,285,345]         ;
export const labels = ['','平穏','末吉','小吉','中吉','大吉'];
export const stars = ['','一白水星','二黒土星','三碧木星','四緑木星','五黄土星','六白金星','七赤金星','八白土星','九紫火星'];
const DAY = 86400000;
export const wrap = (n       )        => ((n-1)%9+9)%9+1;
export function ordinal(s       )        {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw Error('日付が無効です');
  const t=Date.parse(s+'T00:00:00Z');
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s) throw Error('日付が無効です');
  return Math.floor(t/DAY);
}
// 数字入力と区切り付き入力を受け付け、実在する日付だけを ISO 形式にする。
export function parseBirthInput(value       )             {
 const s=value.normalize('NFKC').trim();
 const m=/^(\d{4})(\d{2})(\d{2})$/.exec(s)||/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
 if(!m)return null;
 const date=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
 try{ordinal(date);return date;}catch{return null;}
}
export function shift(s       ,n       )        {return new Date((ordinal(s)+n)*DAY).toISOString().slice(0,10);}
export function jstDate(now     =new Date())        {return new Date(now.getTime()+9*3600000).toISOString().slice(0,10);}
export function jstMinute(now     =new Date())        {return new Date(now.getTime()+9*3600000).toISOString().slice(0,16);}
export function yearStar(year       )        {return wrap(11-(year%9));}
// 節入りの公表時刻（日本標準時、分単位）。月は小寒から順に並ぶ。
const terms                         = {
  2026:['01-05T17:23','02-04T05:02','03-05T22:59','04-05T03:40','05-05T20:49','06-06T00:48','07-07T10:57','08-07T20:43','09-07T23:41','10-08T15:29','11-07T18:52','12-07T11:53'],
  2027:['01-05T23:10','02-04T10:46','03-06T04:40','04-05T09:17','05-06T02:25','06-06T06:26','07-07T16:37','08-08T02:27','09-08T05:28','10-08T21:17','11-08T00:39','12-07T17:38']
};
export function birthStar(birth       ,side          ='')        {
  ordinal(birth);
  const y=Number(birth.slice(0,4)), md=birth.slice(5);
  if(y<1900||y>2027) throw Error('対応する生年は1900〜2027年です');
  const r= y===2025?'02-03':terms[y]?.[1]?.slice(0,5);
  if(r && md!==r) return yearStar(md<r?y-1:y);
  if(!r && (md<'02-03'||md>'02-05')) return yearStar(md<'02-03'?y-1:y);
  if(!side) throw Error('立春前後の出生区分を選んでください');
  return yearStar(side==='before'?y-1:y);
}
export function needsSide(birth       )         {
  if(!birth) return false;
  const y=Number(birth.slice(0,4)),md=birth.slice(5);
  const r=y===2025?'02-03':terms[y]?.[1]?.slice(0,5);
  return r?md===r:md>='02-03'&&md<='02-05';
}
const solstices = [
 ['2025-06-21',-1],['2025-12-22',1],['2026-06-21',-1],
 ['2026-12-22',1],['2027-06-21',-1],['2027-12-22',1],['2028-06-21',-1]
]         ;
const anchor=ordinal('2026-12-16'); // 甲子日
function switchDay(s       )        {
  const d=ordinal(s), mod=((d-anchor)%60+60)%60;
  return d+(mod<30?-mod:60-mod);
}
function dayCycle(date       )                                {
  const d=ordinal(date);
  for(let i=0;i<solstices.length-1;i++){
    const [a,dir]=solstices[i], [b,nextDir]=solstices[i+1];
    const start=switchDay(a),end=switchDay(b),len=end-start;
    if(d<start||d>=end)continue;
    if(len!==180&&len!==240) throw Error('置閏区間を確認できません');
    const offset=d-start;
    if(len===240&&offset>=210) return {star:wrap((nextDir===1?1:9)+(d-end)*nextDir),direction:nextDir};
    return {star:wrap((dir===1?1:9)+offset*dir),direction:dir};
  }
  throw Error('日盤の対応範囲外です');
}
export function dayStar(date       )        {return dayCycle(date).star;}
// 子刻は23時開始。暦日の表示は0時に変わるが、時盤の干支は23時に翌日へ進む。
export function hourStar(date       ,minute       )        {
  ordinal(date);
  if(date<SUPPORTED_DATE_MIN||date>SUPPORTED_DATE_MAX||!/^([01]\d|2[0-3]):[0-5]\d$/.test(minute))throw Error('日時が対応範囲外です');
  const hour=Number(minute.slice(0,2)), effective=hour===23?shift(date,1):date;
  const direction=dayCycle(effective).direction;
  const branch=((ordinal(effective)-anchor)%3+3)%3;
  const start=direction===1?[1,4,7][branch]:[9,6,3][branch];
  const slot=Math.floor(((hour+1)%24)/2);
  return wrap(start+direction*slot);
}
export function centersAt(date       ,minute='12:00')          {
  ordinal(date);
  if(date<SUPPORTED_DATE_MIN||date>SUPPORTED_DATE_MAX) throw Error('対象日は2026〜2027年です');
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(minute))throw Error('時刻が無効です');
  const instant=date+'T'+minute, y=Number(date.slice(0,4));
  let solarYear=y, monthIndex=0, found=false;
  for(let i=0;i<12;i++) if(instant>=y+'-'+terms[y][i]) {monthIndex=i;found=true;}
  if(!found){solarYear=y-1;monthIndex=11;}
  else if(monthIndex===0){solarYear=y-1;}
  const annual=yearStar(solarYear);
  const tiger=({1:8,4:8,7:8,2:2,5:2,8:2,3:5,6:5,9:5}                         )[annual];
  // 月盤の順序は寅月（立春）から丑月（小寒）まで。
  const index=(monthIndex+11)%12;
  return [annual,wrap(tiger-index),dayStar(date)];
}
// 節入りが時間枠の途中にある場合は、その分で表示を分割する。
export function hourSegments(date       ,start       ,end       )          {
  ordinal(date);
  const list=terms[Number(date.slice(0,4))];
  if(!list)throw Error('対象日は2026〜2027年です');
  const cuts=list.filter(t=>t.startsWith(date.slice(5)+'T')).map(t=>{
    const [h,m]=t.slice(-5).split(':').map(Number);return h*60+m;
  }).filter(n=>n>start&&n<end);
  return [start,...cuts,end].map(n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'));
}
const offsets=[-4,3,-2,-1,4,-3,2,1];
export const board=(center       )         =>offsets.map(n=>wrap(center+n));
const element=['','水','土','木','木','土','金','金','土','火'];
const feeds                      ={'木':'火','火':'土','土':'金','金':'水','水':'木'};
// 本命星から見た五行の関係。五黄は方位の注意条件として扱う。
export function relation(person       ,star       )          {
  if(star===5)return '五黄';
  if(feeds[element[star]]===element[person])return '生気';
  if(element[person]===element[star])return '比和';
  if(feeds[element[person]]===element[star])return '退気';
  return '相剋';
}
function boardReasons(honmei       ,b         ,i       ,prefix       )         {
  const why         =[],op=b[(i+4)%8];
  if(b[i]===5)why.push(prefix+'盤 五黄殺');
  if(op===5)why.push(prefix+'盤 暗剣殺');
  if(b[i]===honmei)why.push(prefix+'盤 本命殺');
  if(op===honmei)why.push(prefix+'盤 本命的殺');
  return why;
}
                                                                       
function dayMetrics(honmei       ,dayCenter       )            {
  const b=board(dayCenter);let points=0,caution=0,life=0,good=0;
  for(let i=0;i<8;i++){
    const reasons=boardReasons(honmei,b,i,'日');
    const rel=relation(honmei,b[i]);
    if(reasons.length){points--;caution++;}
    else if(rel==='生気'){points+=3;life++;good++;}
    else if(rel==='比和'){points+=2;good++;}
    else if(rel==='退気'){points++;good++;}
  }
  return {points,caution,life,good};
}
function dayFortuneScore(honmei       ,dayCenter       )        {
  const metrics=Array.from({length:9},(_,i)=>dayMetrics(honmei,i+1));
  const compare=(a           ,b           )=>a.points-b.points||b.caution-a.caution||a.life-b.life||a.good-b.good;
  const groups=[...new Map(metrics.map(x=>[`${x.points}|${x.caution}|${x.life}|${x.good}`,x])).values()].sort(compare);
  const target=metrics[dayCenter-1];
  const rank=groups.findIndex(x=>x.points===target.points&&x.caution===target.caution&&x.life===target.life&&x.good===target.good);
  return groups.length===1?3:1+Math.round(4*rank/(groups.length-1));
}
function assess(honmei       ,centers         ,date       ,prefixes=['年','月','日','時'])        {
  const boards=centers.map(board), caution                  ={},good               ={};
  const conditional                      ={},details={}                     ;
  const last=boards.length-1;
  const positive=(r         )=>r==='生気'||r==='比和'||r==='退気';
  for(let i=0;i<8;i++){
    const d=directions[i],reasons=boards.map((b,j)=>boardReasons(honmei,b,i,prefixes[j]));
    const relations=boards.map(b=>relation(honmei,b[i])),primary=relations[last];
    let score=1;
    if(reasons[last].length)caution[d]=reasons[last];
    else if(positive(primary)){
      const context=reasons.slice(0,last).flat();
      if(context.length)conditional[d]=context;
      else{
        const allSupport=relations.slice(0,last).every(positive);
        score=primary==='生気'?(allSupport?5:4):primary==='比和'?3:2;
        good[d]=score;
      }
    }
    details[d]={relations,reasons,score};
  }
  const score=centers.length===1||last===2?dayFortuneScore(honmei,centers[centers.length===1?0:2]):Math.max(1,...Object.values(good)            );
  return {date,honmei,centers,score,
    good,caution,conditional,details,primary:last===3?'時':'日'};
}
export function evaluate(birth       ,side          ,date       ,minute='12:00')        {
  return assess(birthStar(birth,side),centersAt(date,minute),date);
}
export function evaluateDay(birth       ,side          ,date       )        {
  return assess(birthStar(birth,side),[dayStar(date)],date,['日']);
}
export function evaluateLongOuting(birth       ,side          ,date       )        {
  const honmei=birthStar(birth,side),centers=centersAt(date),boards=centers.map(board);
  const good               ={},caution                  ={},conditional                      ={};
  const details={}                     ;
  const prefixes=['年','月','日'];
  const positive=(r         )=>r==='生気'||r==='比和'||r==='退気';
  for(let i=0;i<8;i++){
    const d=directions[i],reasons=boards.map((b,j)=>boardReasons(honmei,b,i,prefixes[j]));
    const relations=boards.map(b=>relation(honmei,b[i]));
    const hasCaution=reasons.some(x=>x.length>0),hasGood=relations.some(positive);
    const dayGood=positive(relations[2])&&reasons[2].length===0;
    let score=1;
    if(dayGood&&!hasCaution){
      score=relations[2]==='生気'?5:relations[2]==='比和'?3:2;
      good[d]=score;
    }else if(hasGood&&hasCaution){
      conditional[d]=reasons.flat();
    }else if(hasCaution){
      caution[d]=reasons.flat();
    }
    details[d]={relations,reasons,score};
  }
  return {date,honmei,centers,score:Math.max(1,...Object.values(good)),good,caution,conditional,details,primary:'日'};
}
export function evaluateHour(birth       ,side          ,date       ,minute       )        {
  return assess(birthStar(birth,side),[...centersAt(date,minute),hourStar(date,minute)],date);
}
export function directionAt(bearing       )           {
  if(!Number.isFinite(bearing))throw Error('方位角が無効です');
  const a=((bearing%360)+360)%360;
  const i=directionBounds.slice(1).findIndex(n=>a<n);
  return i<0?'北':directions[i];
}
export function coordinates(lat       ,lon       )         {
  return Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180;
}
export function bearingDistance(a                        ,b                        )                            {
  if(!coordinates(a.lat,a.lon)||!coordinates(b.lat,b.lon))throw Error('座標が無効です');
  const r=Math.PI/180, p=a.lat*r,q=b.lat*r, dl=(b.lon-a.lon)*r,dp=q-p;
  const h=Math.sin(dp/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(dl/2)**2;
  const km=6371.0088*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
  if(km<0.001)throw Error('自宅と目的地が近すぎるため方位を判定できません');
  if(Math.abs(Math.cos(p))<1e-12)throw Error('極点を起点とする方位は判定できません');
  const bearing=(Math.atan2(Math.sin(dl)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(dl))/r+360)%360;
  return {bearing,km};
}

                                
                                                                                               
  
// 各日から最高評価の時間帯を一つ選び、対象期間の上位候補を返す。
export function hourRecommendations(birth       ,side          ,dates,cutoff=null)                      {
  const slots=[[0,60],...Array.from({length:11},(_,i)=>[60+i*120,180+i*120]),[1380,1440]];
                                                                        
  const compare=(a          ,b          )=>b.score-a.score||b.strength-a.strength||
    a.caution.length-b.caution.length||Number(b.daytime)-Number(a.daytime)||
    a.date.localeCompare(b.date)||a.minute.localeCompare(b.minute);
  const daily            =[];
  for(const date of [...new Set(dates)]){
    let best               =null;
    for(const [start,end] of slots){
      const cuts=hourSegments(date,start,end);
      for(let i=0;i<cuts.length-1;i++){
        const minute=cuts[i],until=cuts[i+1];
        if(cutoff&&date+'T'+until<=cutoff)continue;
        const r=evaluateHour(birth,side,date,minute);
        if(!Object.keys(r.good).length)continue;
        const dirs=directions.filter(d=>r.good[d]===r.score);
        const c          ={date,minute,end:until,score:r.score,directions:dirs,
          caution:directions.filter(d=>d in r.caution),daytime:minute>='07:00'&&until<='21:00',
          strength:dirs.length};
        if(!best||compare(c,best)<0)best=c;
      }
    }
    if(best)daily.push(best);
  }
  return daily.sort(compare).slice(0,3).map(({daytime,strength,...c})=>c);
}

                                                                                        
// 日付に応じて表現を選び、再描画や日付を戻したときも同じ文章を使う。
export function buildHomeReading(r       )                   {
 const parts                  =[];
 const add=(text       ,kind                         )=>{if(text)parts.push(kind?{text,kind}:{text});};
 const seed=ordinal(r.date);
 const choose=    (items    ,offset=0)  =>items[((seed+offset)%items.length+items.length)%items.length];
 const d=directions.filter(x=>x in r.good).sort((a,b)=>(r.good[b]||0)-(r.good[a]||0))[0];
 if(!d){
  const c=directions.find(x=>x in r.conditional);
  if(c){
   add(c,'action');add('は'+r.primary+'盤で好相性ですが、'+(r.conditional[c]||[]).join('・')+'が重なります。');
  }else add(r.primary+'盤の相性と注意条件を照合した結果、吉方位の候補はありません。');
  const a=choose([
   ['急がずに','予定と予算を','見直してみましょう。'],
   ['次の外出に備えて、','無理のない計画','を立ててみてください。'],
   ['今日は','支出や予定の整理','に時間を充てるのもよいでしょう。']
  ]);
  add(a[0]);add(a[1],'action');add(a[2]);
  return parts;
 }
 const detail=r.details[d],relation=detail.relations.at(-1)||'比和';
 const variant=choose([0,1,2],directions.indexOf(d));
 if(variant===0&&r.score===5){
  add(r.primary+'盤の総合評価は上位で、');add(d,'good');add('が');add(relation,'relation');add('に当たります。');
 }else if(variant===1){
  add(r.primary+'盤の');add(relation,'relation');add('に当たるのは');add(d,'good');add('です。');
 }else{
  add(d,'good');add('は'+r.primary+'盤の');add(relation,'relation');add('に当たります。');
 }
 const actions                                  ={
  生気:[
   ['進めたい予定があれば、','必要な準備を一つ','整えてみましょう。'],
   ['新しい予定に向けて、','小さな一歩','を踏み出してみてください。'],
   ['買い物の前に、','予算と目的','を確認しておくとよいでしょう。'],
   ['気になる計画は、','着手する順番','を決めるところから始めましょう。']
  ],
  比和:[
   ['予定を詰め込まず、','今の計画を確認する時間','を取ってみましょう。'],
   ['家計や予定を、','落ち着いて見直す','のによい日でしょう。'],
   ['いつもの行動を大切に、','支出の予定','を整理してみてください。'],
   ['進行中のことは、','必要な確認を一つ','済ませておくとよいでしょう。']
  ],
  退気:[
   ['急いで進めず、','支出や予定の整理','に時間を使ってみましょう。'],
   ['新しい予定は慎重に。','予算の確認','から始めてみてください。'],
   ['無理に動くより、','次の行動の準備','を整えるとよいでしょう。'],
   ['判断を急がず、','必要な情報の確認','を優先してみましょう。']
  ]
 };
 const key=relation==='生気'||relation==='比和'||relation==='退気'?relation:'比和';
 const a=choose(actions[key]);
 add(a[0]);add(a[1],'action');add(a[2]);
 const cautions=directions.filter(x=>x in r.caution);
 if(cautions.length){add('注意方位は');add(cautions.join('・'),'caution');add('です。');}
 return parts;
}
