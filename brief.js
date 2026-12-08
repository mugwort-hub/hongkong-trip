export const WEATHER_URL='https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=fnd&lang=en';
export function normalizeForecast(raw){
  if(!raw||!Array.isArray(raw.weatherForecast))throw new Error('날씨 예보를 읽지 못했어.');
  return {updatedAt:raw.updateTime||'',fetchedAt:new Date().toISOString(),days:raw.weatherForecast.filter(d=>/^\d{8}$/.test(d.forecastDate)).map(d=>({date:d.forecastDate,min:Number.isFinite(d.forecastMintemp?.value)?d.forecastMintemp.value:null,max:Number.isFinite(d.forecastMaxtemp?.value)?d.forecastMaxtemp.value:null,humidity:Number.isFinite(d.forecastMaxrh?.value)?d.forecastMaxrh.value:null,weather:String(d.forecastWeather||''),wind:String(d.forecastWind||''),psr:String(d.PSR||'')}))};
}
export function forecastForDay(payload,day,cache){
  const year=String(payload.year||payload.updatedAt||'2026').slice(0,4),date=year+'12'+String(day.id).padStart(2,'0');
  return cache?.days?.find(d=>d.date===date)||null;
}
export function weatherAdvice(forecast){
  if(!forecast)return {rain:false,hot:false,chilly:false,label:'해당 날짜 예보 확인 전'};
  const rain=/rain|shower|drizzle|thunder/i.test(forecast.weather)||/^medium|^high/i.test(forecast.psr);
  return {rain,hot:forecast.max!==null&&forecast.max>=26,chilly:forecast.min!==null&&forecast.min<=19,label:rain?'비, 소나기 예보':/sunny|fine/i.test(forecast.weather)?'맑거나 구름 조금':/cloud/i.test(forecast.weather)?'구름 많음':'예보 확인',range:forecast.min!==null&&forecast.max!==null?`${forecast.min}–${forecast.max}°C`:''};
}
const cashFood={cheunghing:100,lamhing:60,mycup:70,macchina:70,kamwah:100,mak:100,kai:70,sister:100,heart:50,cheunwo:60,kitchen:100,fook:70,donki:60,wahlok:100,sangkee:80,kaukee:100,dongkee:160,jenny:200,duck:250,darkside:250,mius:350};
export function makeDailyBrief(payload,day,weatherCache){
  const points=day.mapPoints,ids=new Set(points.map(p=>p.id)),has=id=>ids.has(id),forecast=forecastForDay(payload,day,weatherCache),wx=weatherAdvice(forecast),items=[],outfits=[],tips=[];
  const add=(id,label,reason)=>{if(!items.some(p=>p.id===id))items.push({id,label,reason});};
  const luggage=points[0].id!==points.at(-1).id;
  const walkCount=points.filter(p=>p.travelAfter?.type==='walk').length;
  const shooting=points.filter(p=>p.activityIcon==='camera'||/사진|영상/.test(p.activity)).length>=2||['westk','kennedy','yick'].some(has);
  const night=has('mius')||has('darkside')||has('macaoport')||/2[0-3][:시]/.test(points.at(-1).oldPlannedTime||'');
  const crossBorder=has('hkferry')||has('macaoferry')||has('macaoport');
  const macauDay=has('cunha')||has('senado')||(has('victoria')&&!has('harbourview'));
  if(luggage)add('luggage','캐리어·충전기 챙기기','오늘은 숙소를 옮기거나 공항·마카오로 이동하는 날이야.');
  if(crossBorder||has('airport')||has('hkcec'))add('passport','여권','출입경·비행기 또는 주얼리쇼 등록에 필요해.');
  if(has('hkcec'))add('badge','주얼리쇼 입장 배지','학교 집결 안내와 함께 챙겨 줘.');
  if(points.some(p=>['train','bus','tram'].includes(p.travelAfter?.type))&&(!macauDay||has('hkport')))add('octopus','옥토퍼스·잔액 확인','홍콩 버스·트램·MTR용. HK$100–150 정도 여유를 두는 준비 예산이야. 마카오 버스 현금과는 별도야.');
  if(has('victoria'))add('macau-coins','마카오 버스용 잔돈','현금은 1인·1회 MOP 6, 거스름돈이 없어. 마카오패스 일반카드 요금은 MOP 3이야. 홍콩 옥토퍼스와 구분해 줘.');
  if(shooting||points.length>=6){add('powerbank','보조배터리·휴대폰 케이블','지도·사진·영상을 오래 쓰는 날이야.');add('camera','디카 충전·메모리 여유','배터리 잔량과 촬영 가능한 용량을 출발 전에 확인해.');}
  if(has('simcity'))add('camera-test','휴대폰·카메라 테스트 목록','구매할 디카의 사진·영상·배터리·휴대폰 전송을 매장에서 확인해.');
  if(has('westk')||has('park'))add('picnic','1인용 돗자리',has('westk')?'오늘 서구룡에서 피크닉·쉬는 시간이 있어.':'빅토리아공원에서 앉아서 쉴 때 쓰면 좋아.');
  if(walkCount>=4||has('westk')||has('kennedy'))outfits.push({id:'shoes',text:'편한 신발',reason:`걷는 이동 구간 ${walkCount}개${has('westk')?'에 공원 산책까지 있어.':'가 있어.'}`});
  if(shooting)outfits.push({id:'photo-outfit',text:'사진에 마음에 드는 옷',reason:'사진·영상 찍는 곳이 여러 군데야. 반팔은 편하게, 신발은 걷기 좋게.'});
  if(night||wx.chilly){add('layer','반팔 위에 걸칠 겉옷',wx.chilly?`예보 최저 ${forecast.min}°C야. 저녁·바닷바람에 대비해.`:'밤 외출이나 늦은 귀가가 있어. 가디건·바람막이 하나 챙겨.');outfits.push({id:'layer-style',text:'반팔 + 벗기 쉬운 겉옷',reason:'네가 반팔 위주로 입는 기준으로 추천해.'});}
  if(wx.rain)add('umbrella','접이식 우산','선택한 날짜에 비·소나기 가능성이 있는 홍콩 예보야.');
  else if(!forecast)add('weather-check','출발 전 비 예보 확인','아직 이 날짜 예보가 없거나 갱신하지 못했어. 우산 필요 여부를 확인해.');
  if(wx.hot){add('hairtie','머리끈',`낮 최고 ${forecast.max}°C 예보야. 더우면 묶을 수 있게.`);add('water','물·손수건','더운 낮에 야외 촬영·이동할 때 쓰면 좋아.');}
  else if(shooting||has('westk')||has('park'))add('water','물·작은 휴지','야외 산책·촬영 중에 쓰기 좋아.');
  if(has('fully'))add('fragile','찻잔 넣을 가방·포장 여유','깨지는 물건을 살 예정이야. 포장 상태를 확인해.');
  if(has('sindart'))add('socks','피팅용 얇은 양말','발레슈즈 신어볼 때 쓰기 좋아.');
  if(has('jenny')||has('ladies')||has('market')||has('sino'))add('shoppingbag','접이식 장바구니','쿠키·굿즈·마트 쇼핑한 물건을 담아 줘.');
  if(has('victoria')&&has('cunha'))add('luggage-receipt','호텔 짐 보관표·수령 시간','두 사람 짐을 빅토리아 호텔에 맡기고 관광 후 찾아. 체크아웃 후 보관 가능 여부·비용·동행 짐도 받는지 먼저 확인해.');
  if(has('grandbay')&&points[0].id===points.at(-1).id)add('room','연박 객실·짐 확인','예약이 나뉘어 있어. 같은 방 연박인지, 짐을 맡겨야 하는지 확인해.');
  if(has('airport')&&points[0].id==='grandbay')add('korea-layer','인천 도착용 따뜻한 겉옷','귀국일 저녁 한국에 도착해. 캐리어 깊숙이 넣지 말아 줘.');
  const largePayments=new Set(['duck','darkside','mius']);let cardBudget=0;
  let cash=100;for(const id of ids){if(largePayments.has(id))cardBudget+=cashFood[id]||0;else cash+=cashFood[id]||0;}
  // Macau bus cash is per person per boarding. Hong Kong rides use Octopus.
  cash+=points.reduce((n,p)=>n+(p.travelAfter?.cashFare?.currency==='MOP'?p.travelAfter.cashFare.amount:0),0);
  if(has('macaoport'))cash+=80;if(has('argyle'))cash+=40;
  if(has('airport')&&points[0].id==='grandbay')cash=100;
  cash=Math.ceil(cash/100)*100;if(cardBudget)cash=Math.max(400,cash);
  const currency=macauDay?'MOP':'HKD';
  const cashPlan={currency,min:Math.max(200,cash-100),max:cash+100,cardBudget,note:'1인 준비용 여유 예산 · 확정 가격 아님. 현금 메모 장소·소액 식비·교통·예비비 기준이야. 카메라·신발·굿즈·페리 예매와 옥토퍼스 충전은 별도.',cashStops:points.filter(p=>['sangkee','kaukee','jenny'].includes(p.id)).map(p=>p.label)};
  if(cardBudget){cashPlan.note+=` 큰 식사·바 예산 약 HKD ${cardBudget}는 카드와 병행하는 기준이야. 모두 현금으로 낼 거면 별도로 더 준비해. 실제 결제수단은 매장에 확인해 줘.`;add('payment-card','큰 식사·바 결제 카드','위 현금액은 카드도 함께 쓰는 준비 기준이야. 매장 결제수단을 확인해.');}
  if(macauDay)cashPlan.note+=' 마카오 버스는 현금 MOP 6씩 계산. 홍콩 구간은 옥토퍼스 잔액을 별도로 준비해.';
  add('cash',`현금 ${currency} ${cashPlan.min}–${cashPlan.max}`,cashPlan.cashStops.length?cashPlan.cashStops.join('·')+'와 예비비를 고려한 준비액이야. 큰 쇼핑 예산은 별도야.':'식사·소액 결제·버스·예비비를 잡은 준비 예산이야.');
  if(has('fully'))tips.push({title:'밀크티 찻잔은 Fully에서 가격 확인',text:'네 메모에 저렴하게 사는 가게로 적혀 있어. 같은 찻잔·수량·포장 조건으로 비교하고 사 줘.',kind:'네 메모 · 가격 비교 필요'});
  if(has('jenny'))tips.push({title:'제니쿠키는 셩완점에서',text:'네 메모는 대기가 비교적 적다는 팁이야. 마카다미아·소포장 재고와 현금 결제를 확인해.',kind:'네 메모 · 대기 팁'});
  if(has('cunha'))tips.push({title:'관야거리에서 과자·에그타르트 그릇 보기',text:'홍콩보다 저렴하다는 네 메모를 반영했어. “30% 저렴”은 검증 전이라 같은 브랜드·중량의 실제 가격을 비교해 줘.',kind:'네 메모 · 할인율 미확인'});
  if(has('market')||has('donki'))tips.push({title:'마트는 같은 용량의 가격으로 비교',text:'개별 상품 가격과 당일 할인은 달라져. VLT·밀크티·과자는 묶음 수량과 단위 가격을 확인해. 현재 최저가로 단정하지 않아.',kind:'쇼핑 비교 팁'});
  if(has('ladies'))tips.push({title:'키링·고리수건은 여러 점포에서 견적 보기',text:'같은 디자인·수량으로 2~3곳을 비교해 줘. 메모의 개당 약 1,500원은 방문일 확정 가격이 아니야.',kind:'네 메모 · 가격 비교 필요'});
  const priority={luggage:0,passport:1,umbrella:2,picnic:3,layer:4,octopus:5,powerbank:6,camera:7,'camera-test':8,badge:9};
  items.sort((a,b)=>(priority[a.id]??20)-(priority[b.id]??20));
  return {items,outfits,tips,cashPlan,forecast,weather:wx,weatherUpdatedAt:weatherCache?.updatedAt||weatherCache?.fetchedAt||null,luggage,walkCount,shooting,macauDay};
}
