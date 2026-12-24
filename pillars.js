// 四柱推命の簡易表示。節入り近傍では近似式から月柱を確定しない。
const stems=['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const branches=['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
const elements=['木','木','火','火','土','土','金','金','水','水'];
const mod=(x       ,n       )=>((x%n)+n)%n;
const dayMs=86400000,anchor=Date.parse('2026-12-16T00:00:00Z');
const pair=(i       )=>stems[mod(i,10)]+branches[mod(i,12)];
// 太陽黄経の近似。節入り当日を含む前後1日は月柱を保留する。
function longitude(ms       )        {
 const t=(ms/86400000+2440587.5-2451545)/36525;
 const rad=Math.PI/180;
 const l=280.46646+36000.76983*t+0.0003032*t*t;
 const m=(357.52911+35999.05029*t-0.0001537*t*t)*rad;
 const c=(1.914602-0.004817*t-0.000014*t*t)*Math.sin(m)+(0.019993-0.000101*t)*Math.sin(2*m)+0.000289*Math.sin(3*m);
 return mod(l+c-0.00569-0.00478*Math.sin((125.04-1934.136*t)*rad),360);
}
export function pillars(birth       ,time='',side='' ) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(birth))return null;
 const ms=Date.parse(birth+'T00:00:00Z'),year=Number(birth.slice(0,4));
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==birth||year<1900||year>2027||
    (time!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)))return null;
 // 日本標準時を仮定する。日界は23時とする。
 const effective=ms+(time&&Number(time.slice(0,2))===23?dayMs:0);
 const dayCycle=mod(Math.floor((effective-anchor)/dayMs),60),dayStem=dayCycle%10;
 const noon=ms+3*3600000; // JST 12:00
 const lon=longitude(noon),month=mod(Math.floor(mod(lon-315,360)/30),12);
 const remainder=mod(lon-315,30),near=Math.min(remainder,30-remainder)<1.1;
 const solarYear=year-((Number(birth.slice(5,7))<=2&&month>=10)?1:0);
 const yearCycle=mod(solarYear-1984,60);
 // 立春近傍は年柱も保留。既存の立春前後指定があっても近似計算に混ぜない。
 const nearRisshun=near&&(month===11||month===0)&&Number(birth.slice(5,7))===2;
 const yearStem=yearCycle%10;
 const monthStem=mod((yearStem%5)*2+2+month,10);
 const monthPair=stems[monthStem]+branches[mod(2+month,12)];
 const hourBranch=time?Math.floor((Number(time.slice(0,2))+1)/2)%12:0;
 const hourStem=mod((dayStem%5)*2+hourBranch,10);
 return {year:nearRisshun?'未確定':pair(yearCycle),month:near?'未確定':monthPair,day:pair(dayCycle),
  hour:time?stems[hourStem]+branches[hourBranch]:'未入力',dayStem:stems[dayStem],element:elements[dayStem],
  note:near?'節入り付近のため月柱は保留しています。':time?'日本時間・23時日界の簡易表示です。':'出生時刻未入力のため時柱は表示しません。23時日界の扱いは出生時刻で変わる場合があります。'};
}
export function pillarHint(element       ,purpose       )        {
 const hints                        ={
  '木':['仕事の目標と次の手順を整理する','貯蓄目標を段階に分ける','必要な購入を先に計画する'],
  '火':['提案の要点を伝わる形にまとめる','臨時収入の使い道を先に決める','勢いで買わず一度予算を確認する'],
  '土':['継続中の仕事の進み具合を確認する','生活費と予備費を分けて確認する','長く使う物の費用を比べる'],
  '金':['仕事の条件や見積もりを整理する','固定費を一つ見直す','購入条件と価格を比較する'],
  '水':['新しい仕事の情報を整理する','収支の流れを確認する','購入を急がず候補を比べる']
 };
 return hints[element]?.[purpose]??'';
}
// 日干と対象日の天干の通変星。財星を収益予測として扱わない。
export function dailyTenGod(birth       ,date       ,time='')        {
 const p=pillars(birth,time);
 if(!p||!/^\d{4}-\d{2}-\d{2}$/.test(date))return '';
 const ms=Date.parse(date+'T00:00:00Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==date)return '';
 const a=stems.indexOf(p.dayStem),b=mod(Math.floor((ms-anchor)/dayMs),10);
 const relation=mod(Math.floor(b/2)-Math.floor(a/2),5),same=a%2===b%2;
 return [['比肩','劫財'],['食神','傷官'],['偏財','正財'],['偏官','正官'],['偏印','印綬']][relation][same?0:1];
}
