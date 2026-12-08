import {validateTrip, escapeHTML as esc, mapsSearch, mapsDirections, safeExternal, pointKey, initialDay, pickDisplayTime, sanitizeDeviceState, candidatePlaces} from './model.js';
import {WEATHER_URL,normalizeForecast,makeDailyBrief} from './brief.js';

const $ = selector => document.querySelector(selector);
// ?demo=1 opens a public example itinerary. It never reads or writes the device store.
const demoMode = new URLSearchParams(location.search).get('demo') === '1';
const say = (personal, neutral) => demoMode ? neutral : personal;
const state = {payload:null,day:null,pane:'route',point:0,scope:'whole',timing:false,weather:null,candidateFilter:'all',candidateSearch:'',prefs:{selectedDay:null,visited:{},notes:{},packed:{}}};
const emojis = {'plane':'✈️','bus':'🚌','tram':'🚋','train':'🚇','train-front':'🚇','car':'🚕','walk':'🚶','ship':'⛴️','camera':'📷','utensils':'🍜','coffee':'☕','shopping-bag':'🛍️','ice-cream-bowl':'🍨','cookie':'🥭','bed-double':'🛏️','trees':'🌿','church':'⛪','book-open':'📚','graduation-cap':'🎟️','wine':'🍸'};
let database, toastTimer, notesTimer, metaWrites=Promise.resolve(), drawPending=false, offlineReady=false;
function notify(message) { clearTimeout(toastTimer); $('#toast').textContent=message; $('#toast').hidden=false; toastTimer=setTimeout(()=>$('#toast').hidden=true,4500); }
function dbOpen(){return new Promise((resolve,reject)=>{const request=indexedDB.open('hk-trip-pocket',1);request.onupgradeneeded=()=>request.result.createObjectStore('state');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
function dbGet(key){return new Promise((resolve,reject)=>{const tx=database.transaction('state','readonly'),request=tx.objectStore('state').get(key);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
function dbPut(key,value){return new Promise((resolve,reject)=>{const tx=database.transaction('state','readwrite');tx.objectStore('state').put(value,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
function persistPrefs(){
  if(demoMode){$('#save-state').textContent='예시 화면 · 저장 안 함';return Promise.resolve();}
  const snapshot=structuredClone(state.prefs);$('#save-state').textContent='저장 중';
  metaWrites=metaWrites.catch(()=>{}).then(()=>dbPut('prefs',snapshot)).then(()=>{$('#save-state').textContent='이 기기에 저장됨';}).catch(()=>{$('#save-state').textContent='저장 확인 필요';notify('기기 저장 공간을 확인해 줘. 일정 파일은 따로 보관해 줘.');});
  return metaWrites;
}
const currentDay=()=>state.payload?.data.days.find(d=>d.id===state.day);
const externalLink=(href,label)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
function completed(index,point){return !!state.prefs.visited[pointKey(state.day,index,point)];}
function updateNetwork(){
  if($('#network-state'))$('#network-state').textContent=navigator.onLine?(offlineReady?'오프라인 준비됨':'온라인'):'오프라인 · 저장된 일정';
}
async function swMessage(type){
  const registration=await navigator.serviceWorker.ready;
  const worker=registration.active;
  return new Promise((resolve,reject)=>{const channel=new MessageChannel();const timeout=setTimeout(()=>reject(new Error('준비 상태를 확인하지 못했어. 잠시 후 다시 눌러 줘.')),12000);channel.port1.onmessage=event=>{clearTimeout(timeout);resolve(event.data);};worker.postMessage({type},[channel.port2]);});
}
async function checkOffline(){
  if(!('serviceWorker' in navigator)){$('#offline-description').textContent='이 브라우저에서는 오프라인 저장이 지원되지 않아. Safari로 열어 줘.';return;}
  try{
    await navigator.serviceWorker.register('./service-worker.js',{scope:'./'});
    const result=await swMessage('OFFLINE_STATUS');offlineReady=!!result.ok;
    $('#offline-description').textContent=result.ok?say('앱 파일 저장 완료. 일정까지 불러오면 통신 없이 다시 열 수 있어.','앱 파일 저장 완료. 인터넷이 없어도 예시 일정을 열 수 있습니다.'):say('인터넷이 될 때 오프라인 준비를 눌러 줘.','인터넷이 연결된 상태에서 오프라인 준비를 눌러 주세요.');
    $('#offline-button').textContent=result.ok?'오프라인 준비 다시 확인':'오프라인 준비';updateNetwork();
  }catch{$('#offline-description').textContent=say('오프라인 준비를 아직 확인하지 못했어. 인터넷 연결 후 다시 눌러 줘.','오프라인 준비를 아직 확인하지 못했습니다. 인터넷 연결 후 다시 시도해 주세요.');}
}
async function prepareOffline(){
  const button=$('#offline-button');button.disabled=true;
  try{
    const result=await swMessage(navigator.onLine?'PREPARE_OFFLINE':'OFFLINE_STATUS');
    if(!result.ok)throw new Error('앱 파일을 모두 저장하지 못했어. 인터넷 연결 후 다시 눌러 줘.');
    offlineReady=true;$('#offline-description').textContent=`오프라인 준비 완료 · 앱 파일 ${result.count}개 저장됨. ${say(state.payload?'내 일정도 이 기기에 저장돼 있어.':'이제 내 일정 파일을 불러와 줘.','예시 일정은 인터넷 없이도 열 수 있습니다.')}`;
    $('#offline-button').textContent='오프라인 준비 다시 확인';updateNetwork();notify(say('오프라인 준비가 끝났어. 일정 원본 파일도 보관해 줘.','오프라인 준비가 끝났습니다. 이제 인터넷 없이도 예시 일정을 열 수 있습니다.'));
  }catch(error){notify(error.message||say('인터넷 연결 후 다시 시도해 줘.','인터넷 연결 후 다시 시도해 주세요.'));}finally{button.disabled=false;}
}
function showShell(){
  $('#welcome').hidden=!!state.payload;$('#trip-shell').hidden=!state.payload;document.body.classList.toggle('welcome-only',!state.payload);
  $('#export-button').disabled=!state.payload;$('#clear-button').disabled=!state.payload;
  if(!state.payload)return;
  $('#trip-title').textContent=state.payload.title||'내 여행';const days=state.payload.data.days;
  $('#trip-dates').textContent=`${days[0].date.split(' ')[0]} — ${days.at(-1).date.split(' ')[0]} · ${days.length} DAYS`;
  $('#save-state').textContent=say('이 기기에 저장됨','예시 화면 · 저장 안 함');renderDates();renderDay();
}
function renderDates(){
  $('#date-nav').innerHTML=state.payload.data.days.map(d=>`<button class="date-button" data-day="${esc(d.id)}" aria-label="${esc(d.date)}" aria-pressed="${d.id===state.day}"><span>12월</span><strong>${esc(d.id)}</strong><span>${esc(d.date.split(' ').at(-1))}</span></button>`).join('');
  $('#date-nav').querySelectorAll('[data-day]').forEach(button=>button.addEventListener('click',async()=>{clearTimeout(notesTimer);await persistPrefs();state.day=button.dataset.day;state.point=0;state.scope='whole';state.prefs.selectedDay=state.day;renderDates();renderDay();persistPrefs();}));
}
function renderDay(){
  const day=currentDay();if(!day)return;
  $('#day-kicker').textContent=day.date+' · '+day.mapPoints.length+'번의 방문';$('#day-title').textContent=day.title;
  const dep=day.departureFrom;
  $('#departure').textContent=dep?(day.mapPoints[0].id==='airport'?(demoMode?`${dep.label} · ${dep.departure}`:'15:30 홍콩공항 도착 · A21 버스로 몽콕 이동'):`${dep.previousNight} ${dep.label}에서 출발. ${dep.baggage}`):(day.hotel||'');
  const warns=Array.isArray(day.timeAudit?.warnings)?day.timeAudit.warnings:[];$('#review-badge').textContent=warns.length?'시간·순서 조정 필요':say('시간표는 검토 중','예시 시간표');$('#review-badge').className='badge';
  $('#day-cautions').hidden=!warns.length;
  $('#day-cautions').innerHTML=warns.length?`<summary>이날 확인·조정할 내용 ${warns.length}개</summary><ul>${warns.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:'';
  $('#timing-toggle').setAttribute('aria-pressed',String(state.timing));$('#timing-toggle').textContent=state.timing?'기존 목표 시간 보기':'시간 점검 보기';
  $('#time-review').hidden=!state.timing;
  $('#time-review').innerHTML=state.timing?`<p><strong>${say('전부 유지하면 어떻게 되는지 계산한 검토본이야.','일정을 모두 유지할 때의 시간을 계산한 검토본입니다.')}</strong></p><p>${esc(day.timeAudit?.summary||'체류 시간 확인 중')}</p>${warns.length?'<ul>'+warns.map(w=>`<li>${esc(w)}</li>`).join('')+'</ul>':''}<p>${say('줄·음식 대기 시간은 계획용 가정이야. 확정 시간표로 쓰지 말고, 과밀한 곳을 조정할 때 참고해 줘.','줄과 음식 대기 시간은 계획용 가정입니다. 확정 시간표로 쓰지 않고, 과밀한 곳을 조정할 때 참고합니다.')}</p>`:'';
  renderBrief();renderRoute();renderSaved();renderCandidates();setPane(state.pane,false);updateNetwork();
}
function weatherTime(iso){try{return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Hong_Kong',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(iso));}catch{return '확인 시각 없음';}}
function renderBrief(){
  if(!state.payload)return;const day=currentDay(),brief=makeDailyBrief(state.payload,day,state.weather,demoMode?'neutral':'personal'),cash=brief.cashPlan;
  const packHTML=items=>items.map(item=>{const key=day.id+':'+item.id;return `<label class="pack-item"><input type="checkbox" data-pack="${esc(key)}" ${state.prefs.packed?.[key]?'checked':''}><span><strong>${esc(item.label)}</strong><small>${esc(item.reason)}</small></span></label>`;}).join('');
  const stale=state.weather&&Date.now()-new Date(state.weather.fetchedAt).getTime()>24*3600000;
  $('#daily-brief').innerHTML=`<div class="brief-heading"><div><span class="eyebrow">BEFORE YOU GO</span><h2>${say('오늘하루 준비물 ! &gt;,&lt;','오늘의 준비물')}</h2></div><button id="weather-refresh" class="text-button">날씨 갱신</button></div>${brief.luggage?`<p class="luggage-banner">🧳 ${say('오늘은 캐리어를 들고 이동하는 날이야.','오늘은 캐리어를 들고 이동하는 날입니다.')}</p>`:''}<div class="weather-line"><span aria-hidden="true">${brief.weather.rain?'☔':brief.forecast?'🌤️':'☁️'}</span><span>${brief.forecast?esc(brief.weather.range+' · '+brief.weather.label):say('이 날짜의 날씨 예보가 아직 없어.','이 날짜의 예보가 아직 없습니다.')}<small>${brief.weatherUpdatedAt?`${stale?'지난 예보 · ':''}${esc(weatherTime(brief.weatherUpdatedAt))} 확인`:say('인터넷이 될 때 갱신해 줘.','인터넷이 연결되면 갱신할 수 있습니다.')}${brief.macauDay?' · 홍콩 예보 참고, 마카오 현지 날씨는 따로 확인':''}</small></span></div><div class="cash-brief"><strong>💵 ${cash.currency} ${cash.min}–${cash.max} 여유 현금</strong><details><summary>준비 금액 기준</summary><p>${esc(cash.note)}</p>${cash.cashStops.length?'<p>현금 메모 장소: '+esc(cash.cashStops.join(' · '))+'</p>':''}</details></div>${brief.outfits.length?'<div class="outfit-tips">'+brief.outfits.map(x=>`<div><strong>${esc(x.text)}</strong><small>${esc(x.reason)}</small></div>`).join('')+'</div>':''}<div class="pack-grid">${packHTML(brief.items.slice(0,6))}</div>${brief.items.length>6?`<details class="more-packing"><summary>준비물 ${brief.items.length-6}개 더 보기</summary><div class="pack-grid">${packHTML(brief.items.slice(6))}</div></details>`:''}${brief.tips.length?`<details class="shopping-brief"><summary>오늘 쇼핑 팁 ${brief.tips.length}개</summary>${brief.tips.map(t=>`<div><small>${esc(t.kind)}</small><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></div>`).join('')}</details>`:''}<p class="brief-source">날씨: <a href="https://www.hko.gov.hk/en/wxinfo/currwx/fnd.htm" target="_blank" rel="noopener noreferrer">홍콩 기상청 9일 예보</a> · 현금은 준비용 추정액 · 실제 할인·재고는 방문일 확인</p>`;
  $('#daily-brief').querySelectorAll('[data-pack]').forEach(input=>input.onchange=()=>{state.prefs.packed ||= {};state.prefs.packed[input.dataset.pack]=input.checked;persistPrefs();});
  $('#weather-refresh').onclick=()=>refreshWeather(true);
}
async function refreshWeather(manual=false){
  if(!state.payload)return;if(!navigator.onLine){if(manual)notify(say('오프라인이야. 마지막으로 저장한 예보를 보여줄게.','오프라인 상태입니다. 마지막으로 저장한 예보를 보여 드립니다.'));renderBrief();return;}
  const button=$('#weather-refresh');if(button)button.disabled=true;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch(WEATHER_URL,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});if(!response.ok)throw new Error('weather');
    const weather=normalizeForecast(await response.json());if(!demoMode)await dbPut('weather',weather);state.weather=weather;renderBrief();if(manual)notify(say('홍콩 기상청 예보를 새로 저장했어.','홍콩 기상청 예보를 새로 불러왔습니다.'));
  }catch{if(manual)notify(say('예보를 갱신하지 못했어. 저장된 예보의 확인 날짜를 참고해 줘.','예보를 갱신하지 못했습니다. 저장된 예보의 확인 날짜를 참고해 주세요.'));}
  finally{clearTimeout(timer);const b=$('#weather-refresh');if(b)b.disabled=false;}
}
function renderRoute(){
  const day=currentDay();
  const notes=Array.isArray(day.notes)?day.notes.filter(n=>typeof n==='string'):[];
  $('#day-notes-guide').hidden=!notes.length;
  $('#day-notes-guide').innerHTML=notes.length?`<summary>이날 일정 메모 ${notes.length}개</summary><ul>${notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`:'';
  $('#route-list').innerHTML=day.mapPoints.map((p,index)=>{
    const isDone=completed(index,p),s=day.stops[p.stop],source=safeExternal(s.source);
    const budgets=p.stayParts||[];
    const card=`<article class="place-card ${isDone?'visited':''}" id="stop-${index}"><div class="place-time">${esc(pickDisplayTime(day,p,state.timing))}${state.timing?' · 계산상':''}</div><div class="place-top"><div><h3 class="place-title"><span class="sequence">${p.n}</span>${esc(p.label)}</h3><p class="place-area">${esc(p.area)}</p></div><button class="visit-button" data-visit="${index}" aria-label="${esc(p.label)} 방문 완료" aria-pressed="${isDone}">${isDone?'✓':'○'}</button></div><p class="place-action"><span class="action-emoji" aria-hidden="true">${emojis[p.activityIcon]||'📍'}</span><span>${esc(p.activity)}</span></p><div class="place-links">${externalLink(mapsSearch(p),'구글맵·사진')}<button class="pill-button" data-show-map="${index}">여행 지도에서 보기</button>${source?externalLink(source,'운영 안내'):''}</div>${p.stayMinutes?`<details class="stay-details"><summary>머무는 시간 예산 ${p.stayMinutes}분 · 내역</summary><div class="budget-parts">${budgets.map(([name,n])=>`<span>${esc(name)} ${n}분</span>`).join('')}</div></details>`:''}${state.timing&&p.timeWarning?`<p class="item-warning">${esc(p.timeWarning)}</p>`:''}</article>`;
    const m=p.travelAfter;
    const fares=Array.isArray(m?.fareComparison)?`<details class="fare-comparison"><summary>💰 ${esc(m.fareLabel||'교통비 비교')}</summary><dl>${m.fareComparison.map(f=>`<div><dt>${esc(f.mode)}</dt><dd>${esc(f.price)}<small>${esc(f.basis||'')}</small></dd></div>`).join('')}</dl><p class="small-note">${say('대중교통은 성인 1인·편도, 택시는 차량 1대 기준이야. 12/8 확인 요금이며 시간은 대기·도보를 포함한 계획용 여유야.','대중교통은 성인 1인·편도, 택시는 차량 1대 기준입니다. 예시로 정리한 요금이며, 시간은 대기·도보를 포함한 계획용 여유입니다.')}</p></details>`:'';
    const leg=m?`<div class="travel-leg"><div class="travel-heading"><span aria-hidden="true">${emojis[m.type]||'🚶'}</span><span>${esc(m.text)}</span></div><p class="travel-time">${m.distance?esc(m.distance)+' · ':''}${esc(m.time)}</p>${m.note?`<p class="travel-note">${esc(m.note)}</p>`:''}${fares}<div class="place-links">${externalLink(mapsDirections(m),'이 구간 길찾기')}${safeExternal(m.source)?externalLink(safeExternal(m.source),'노선·요금 확인'):''}</div></div>`:'';
    return card+leg;
  }).join('');
  $('#route-list').querySelectorAll('[data-visit]').forEach(b=>b.addEventListener('click',()=>toggleVisited(Number(b.dataset.visit))));
  $('#route-list').querySelectorAll('[data-show-map]').forEach(b=>b.addEventListener('click',()=>{state.point=Number(b.dataset.showMap);state.scope=scopeForPoint(day.mapPoints[state.point]);setPane('map');}));
}
async function toggleVisited(index){const p=currentDay().mapPoints[index],key=pointKey(state.day,index,p);state.prefs.visited[key]=!state.prefs.visited[key];await persistPrefs();renderRoute();renderSaved();if(state.pane==='map')renderMapSelection();}
function renderSaved(){
  const day=currentDay(),done=day.mapPoints.filter((p,i)=>completed(i,p)).length;$('#done-count').textContent=`${done} / ${day.mapPoints.length}곳`;
  $('#saved-list').innerHTML=day.mapPoints.map((p,i)=>`<div class="saved-row"><span>${p.n}. ${esc(p.label)}</span><button class="visit-button" data-saved-visit="${i}" aria-label="${esc(p.label)} 방문 완료" aria-pressed="${completed(i,p)}">${completed(i,p)?'✓':'○'}</button></div>`).join('');
  $('#saved-list').querySelectorAll('[data-saved-visit]').forEach(b=>b.addEventListener('click',()=>toggleVisited(Number(b.dataset.savedVisit))));
  $('#day-notes').value=state.prefs.notes[state.day]||'';
}
function renderCandidates(){
  const trip=state.payload.data,proposals=Array.isArray(trip.scheduleProposals)?trip.scheduleProposals:[],options=Array.isArray(trip.options)?trip.options:[];
  $('#proposal-list').innerHTML=proposals.length?proposals.map(p=>`<article class="candidate-card proposal-card"><span class="candidate-status pending">조정 제안 · 반영 전</span><h3>${esc(p.title)}</h3><p>${esc(p.reason)}</p><div class="proposal-route">${esc(p.plan)}</div><p class="small-note">${esc(p.condition)}</p></article>`).join(''):'<p class="small-note">'+say('아래 후보와 확인할 내용을 보고 날짜를 정해 줘.','아래 저장한 장소와 확인할 내용을 볼 수 있습니다.')+'</p>';
  $('#plan-options').innerHTML=options.map(o=>`<details class="candidate-option"><summary>${esc(o.title)}</summary><p>${esc(o.text)}</p>${safeExternal(o.source)?externalLink(safeExternal(o.source),'안내 출처'):''}</details>`).join('');
  $('#candidate-search').value=state.candidateSearch;renderCandidateList();
}
function renderCandidateList(){
  const trip=state.payload.data,all=candidatePlaces(trip),places=candidatePlaces(trip,state.candidateFilter,state.candidateSearch),labels={scheduled:'일정에 반영',pending:'날짜 미정',branch:'지점 확인 필요'};
  $('#candidate-count').textContent=`${places.length} / ${all.length}곳`;
  $('#candidate-filters').querySelectorAll('[data-candidate-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.candidateFilter===state.candidateFilter)));
  $('#candidate-list').innerHTML=places.length?places.map(p=>`<article class="candidate-card"><div class="candidate-card-top"><span class="candidate-status ${['scheduled','pending','branch'].includes(p.status)?p.status:'pending'}">${esc(labels[p.status]||'날짜 미정')}</span><small>${esc(p.category||'저장한 장소')}</small></div><h3>${esc(p.name)}</h3>${p.note?`<p>${esc(p.note)}</p>`:''}<div class="place-links">${p.days.map(id=>`<button class="pill-button" data-candidate-day="${esc(id)}">${esc(trip.days.find(d=>d.id===id).date)} 일정 보기</button>`).join('')}${externalLink(mapsSearch(p),'지도·사진 찾기')}</div></article>`).join(''):`<p class="empty-candidates">${all.length?'조건에 맞는 장소가 없어. 검색어나 분류를 바꿔 줘.':'이 일정 파일에는 개별 저장 목록이 없어. 아래 확인할 내용은 그대로 볼 수 있어. 최신 개인 일정 파일을 불러오면 전체 목록이 나타나.'}</p>`;
  $('#candidate-list').querySelectorAll('[data-candidate-day]').forEach(b=>b.onclick=()=>{$('#date-nav').querySelector(`[data-day="${b.dataset.candidateDay}"]`)?.click();setPane('route');});
}
function setPane(pane,scroll=true){
  state.pane=pane;for(const name of ['route','map','saved','candidates'])$(`#${name}-pane`).hidden=name!==pane;
  $('#daily-brief').hidden=pane!=='route';
  $('#day-cautions').hidden=pane!=='route'||!currentDay()?.timeAudit?.warnings?.length;
  $('.day-heading').hidden=pane==='candidates';
  $('#bottom-nav').querySelectorAll('[data-pane]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pane===pane)));
  if(pane==='map'){renderScopes();queueDraw();renderMapSelection();}
  if(scroll)window.scrollTo({top:0,behavior:'instant'});
}
const areas={mk:{label:'몽콕·조던',bounds:[[114.162,22.299],[114.179,22.330]]},cwb:{label:'코즈웨이베이',bounds:[[114.177,22.273],[114.198,22.293]]},island:{label:'홍콩섬',bounds:[[114.120,22.269],[114.220,22.298]]},city:{label:'시내',bounds:[[114.140,22.273],[114.183,22.314]]},macau:{label:'마카오',bounds:[[113.530,22.142],[113.600,22.220]]},hk:{label:'홍콩 쪽',bounds:[[113.87,22.268],[114.190,22.390]]}};
const dayScopes={'9':['mk','cwb','city'],'10':['island','cwb'],'11':['mk','city'],'12':['island','cwb'],'13':['macau','city'],'14':['macau','hk'],'15':['city'],'16':[]};
function scopeForPoint(p){if(demoMode)return 'whole';return (dayScopes[state.day]||[]).find(k=>{const [a,b]=areas[k].bounds;return p.coords[0]>=a[0]&&p.coords[0]<=b[0]&&p.coords[1]>=a[1]&&p.coords[1]<=b[1];})||'whole';}
function renderScopes(){
  const scopes=['whole',...(demoMode?[]:(dayScopes[state.day]||[]))];if(!scopes.includes(state.scope))state.scope='whole';
  $('#map-scopes').innerHTML=scopes.map(k=>`<button data-scope="${k}" aria-pressed="${state.scope===k}">${k==='whole'?'전체 이동':areas[k].label}</button>`).join('');
  $('#map-scopes').querySelectorAll('[data-scope]').forEach(b=>b.addEventListener('click',()=>{state.scope=b.dataset.scope;renderScopes();queueDraw();}));
}
function renderMapSelection(){const day=currentDay(),p=day.mapPoints[state.point]||day.mapPoints[0];$('#map-selected').innerHTML=`<p class="place-time">${esc(pickDisplayTime(day,p,state.timing))}</p><h3>${p.n}. ${esc(p.label)}</h3><p class="place-area">${esc(p.area)}</p><p>${esc(p.activity)}</p><div class="place-links">${externalLink(mapsSearch(p),'구글맵·사진')}<button class="pill-button" id="selected-in-route">일정에서 보기</button></div>`;$('#selected-in-route').onclick=()=>{setPane('route',false);document.getElementById(`stop-${state.point}`)?.scrollIntoView({block:'start',behavior:'smooth'});};}
function queueDraw(){if(drawPending)return;drawPending=true;requestAnimationFrame(()=>{drawPending=false;if(state.payload&&state.pane==='map')drawMap();});}
function drawMap(){
  const d3=window.d3;if(!d3){notify('지도 파일이 준비되지 않았어. 오프라인 준비를 다시 확인해 줘.');return;}
  const day=currentDay(),points=day.mapPoints,box=$('#trip-map'),svg=box.querySelector('svg'),labels=$('#map-labels'),width=box.clientWidth;
  if(!width)return;const count=new Set(points.map(p=>p.id)).size,height=width<480?Math.max(470,count*58+65):Math.max(470,Math.ceil(count/3)*105+80);box.style.height=height+'px';svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('aria-label',day.date+' 방문 장소 지도');svg.replaceChildren();labels.replaceChildren();
  const node=(tag,attrs,parent=svg)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);parent.appendChild(el);return el;};
  const geometry=state.payload.data.mapGeometry,frame={type:'MultiPoint',coordinates:state.scope==='whole'?points.map(p=>p.coords):areas[state.scope].bounds};
  const projection=d3.geoMercator().fitExtent([[30,40],[width-30,height-40]],frame),path=d3.geoPath(projection),land=structuredClone(geometry.land);
  try{
    land.features.forEach(f=>{if(d3.geoArea(f)>2*Math.PI)f.geometry.coordinates.forEach(r=>r.reverse());});
    node('rect',{width,height,fill:'var(--sea)'});node('path',{d:path(land),fill:'var(--land)',stroke:'var(--road)','stroke-width':1});
    geometry.roads.features.forEach(f=>node('path',{d:path(f),fill:'none',stroke:'var(--road)','stroke-width':f.properties?.major?1.6:.7,opacity:f.properties?.major ? 0.8 : 0.52}));
    node('polyline',{points:points.map(p=>projection(p.coords).join(',')).join(' '),fill:'none',stroke:'var(--accent)','stroke-width':2,'stroke-dasharray':'5 6',opacity:.6});
    const grouped=new Map();points.forEach((p,i)=>{if(!grouped.has(p.id))grouped.set(p.id,[]);grouped.get(p.id).push(i);});const candidates=[],placed=[];
    for(const indices of grouped.values()){
      const p=points[indices[0]],[x,y]=projection(p.coords);if(x<0||x>width||y<0||y>height)continue;
      const wrap=document.createElement('div');wrap.className='map-label';wrap.style.visibility='hidden';const same=indices.every(i=>points[i].label===p.label),sets=same?[indices]:indices.map(i=>[i]);
      sets.forEach(set=>{const button=document.createElement('button');button.textContent=set.map(i=>points[i].n).join('·')+' '+points[set[0]].label;button.setAttribute('aria-label',set.map(i=>points[i].label).join(' / '));button.setAttribute('aria-pressed',String(set.includes(state.point)));button.onclick=()=>{state.point=set.includes(state.point)?set[(set.indexOf(state.point)+1)%set.length]:set[0];renderMapSelection();queueDraw();};wrap.appendChild(button);});
      labels.appendChild(wrap);const r=wrap.getBoundingClientRect();candidates.push({wrap,indices,x,y,w:r.width,h:r.height});
    }
    candidates.sort((a,b)=>a.y-b.y||a.x-b.x);
    for(const {wrap,x,y,w,h} of candidates){let best=null,score=Infinity;for(let yy=20+h/2;yy<=height-40-h/2;yy+=14)for(let xx=5+w/2;xx<=width-5-w/2;xx+=14){const rect={l:xx-w/2-4,r:xx+w/2+4,t:yy-h/2-5,b:yy+h/2+5};if(placed.some(q=>rect.l<q.r&&rect.r>q.l&&rect.t<q.b&&rect.b>q.t))continue;const dist=(xx-x)**2+(yy-y)**2;if(dist<score){score=dist;best={xx,yy,rect};}}
      if(!best)best={xx:Math.max(w/2+5,Math.min(width-w/2-5,x)),yy:Math.max(h/2+5,Math.min(height-h/2-40,y)),rect:{l:0,r:0,t:0,b:0}};placed.push(best.rect);
      node('line',{x1:x,y1:y,x2:Math.max(best.xx-w/2,Math.min(best.xx+w/2,x)),y2:Math.max(best.yy-h/2,Math.min(best.yy+h/2,y)),stroke:'var(--muted)','stroke-width':1});node('circle',{cx:x,cy:y,r:4,fill:'var(--accent)'});wrap.style.left=best.xx+'px';wrap.style.top=best.yy+'px';wrap.style.visibility='visible';
    }
    const km=[.1,.2,.5,1,2,5,10,20].filter(k=>k*1000/6371000/Math.cos(22.3*Math.PI/180)*projection.scale()<width/4).pop()||.1,px=km*1000/6371000/Math.cos(22.3*Math.PI/180)*projection.scale();node('line',{x1:15,x2:15+px,y1:height-15,y2:height-15,stroke:'var(--ink)','stroke-width':2});const t=node('text',{x:15,y:height-24,fill:'var(--ink)','font-size':12});t.textContent=km<1?km*1000+'m':km+'km';
  }catch{notify('지도 정보가 올바르지 않아. 원본 일정 파일을 다시 불러와 줘.');}
}
async function importFile(file){
  if(!file)return;if(file.size>8*1024*1024){notify('8MB 이하의 일정 파일을 선택해 줘.');return;}
  try{
    const payload=validateTrip(JSON.parse(await file.text()));
    const same=state.payload?.title===payload.title&&state.payload?.data?.days?.map(d=>d.id).join(',')===payload.data.days.map(d=>d.id).join(',');
    const prefs=sanitizeDeviceState(payload.data,payload.deviceState||(same?state.prefs:{}));
    // Commit the file locally before showing the success state. No upload or API request.
    await dbPut('trip',payload);await dbPut('prefs',prefs);state.payload=payload;state.prefs=prefs;state.day=initialDay(payload.data,prefs.selectedDay);state.point=0;state.scope='whole';state.pane='route';state.timing=false;showShell();$('#settings-dialog').close();window.scrollTo(0,0);notify('내 일정이 이 기기에 저장됐어.');refreshWeather();
  }catch(error){notify(error.message?.startsWith('Unexpected')?'일정 파일을 읽을 수 없어. 원본 JSON 파일을 선택해 줘.':error.message||'저장하지 못했어. 원본 파일은 그대로 보관해 줘.');}
  finally{$('#trip-file').value='';}
}
function exportBackup(){if(!state.payload)return;const payload={...state.payload,deviceState:state.prefs};const url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='hongkong-trip-backup.private.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);notify('일정과 기록이 들어 있는 백업 파일을 저장해 줘.');}
async function clearTrip(){if(!confirm('이 기기에 저장한 일정·방문 표시·메모를 지울까? 원본 일정 파일로 다시 불러올 수 있어.'))return;await dbPut('trip',null);await dbPut('prefs',{selectedDay:null,visited:{},notes:{},packed:{}});state.payload=null;state.prefs={selectedDay:null,visited:{},notes:{},packed:{}};$('#settings-dialog').close();showShell();notify('이 기기의 일정이 지워졌어.');}
$('#settings-button').onclick=()=>$('#settings-dialog').showModal();$('#close-settings').onclick=()=>$('#settings-dialog').close();
for(const id of ['import-welcome','import-settings'])$('#'+id).onclick=()=>$('#trip-file').click();
$('#trip-file').onchange=event=>importFile(event.target.files[0]);$('#offline-button').onclick=prepareOffline;$('#export-button').onclick=exportBackup;$('#clear-button').onclick=()=>clearTrip().catch(()=>notify('일정을 지우지 못했어. 다시 시도해 줘.'));
$('#bottom-nav').querySelectorAll('[data-pane]').forEach(b=>b.onclick=()=>setPane(b.dataset.pane));$('#timing-toggle').onclick=()=>{state.timing=!state.timing;renderDay();};
$('#candidate-search').oninput=event=>{state.candidateSearch=event.target.value;renderCandidateList();};
$('#candidate-filters').querySelectorAll('[data-candidate-filter]').forEach(b=>b.onclick=()=>{state.candidateFilter=b.dataset.candidateFilter;renderCandidateList();});
$('#day-notes').oninput=event=>{state.prefs.notes[state.day]=event.target.value;clearTimeout(notesTimer);$('#save-state').textContent='저장 중';notesTimer=setTimeout(()=>persistPrefs(),350);};
window.addEventListener('online',updateNetwork);window.addEventListener('offline',updateNetwork);window.addEventListener('pagehide',()=>{clearTimeout(notesTimer);if(state.payload)persistPrefs();});
new ResizeObserver(queueDraw).observe($('#trip-map'));
const demoStaticCopy=[['#saved-pane > p.small-note','예시 화면에서는 방문 표시와 메모가 저장되지 않습니다.'],['.map-caption','북쪽 ↑ · 점선은 방문 순서입니다. 실제 교통 노선 모양과는 다릅니다.'],['.candidate-intro','날짜를 정하지 못한 곳도 여기에 함께 두었습니다. 조정 제안은 선택하기 전까지 기존 동선에 반영하지 않습니다.']];
function applyDemoCopy(){for(const [selector,text] of demoStaticCopy){const element=document.querySelector(selector);if(element)element.textContent=text;}}
function renderDemoSettings(){
  const body=document.querySelector('#settings-dialog .settings-body');if(!body)return;
  body.innerHTML='<div class="setting-item"><h3>오프라인 준비</h3><p id="offline-description">앱 파일을 저장하면 인터넷 없이도 예시 일정을 열 수 있습니다.</p><button id="offline-button" class="primary-button">오프라인 준비</button><p class="small-note">예시 일정은 화면에서만 쓰이고 기기에 저장되지 않습니다.</p></div><div class="setting-item"><h3>실제 앱에서는</h3><p>직접 만든 일정 JSON 파일 하나를 불러오면 일정·동선·시간 예산이 기기에 저장되고, 방문 표시와 메모를 남길 수 있습니다.</p><a class="primary-button" href="./">앱 첫 화면으로</a></div>';
  $('#offline-button').onclick=prepareOffline;
}
async function startDemo(){
  const response=await fetch('./demo-trip.json',{cache:'no-cache'});if(!response.ok)throw new Error('demo');
  const payload=validateTrip(await response.json());
  state.payload=payload;state.prefs={selectedDay:null,visited:{},notes:{},packed:{}};state.day=initialDay(payload.data,null);state.point=0;state.pane='route';
  document.body.classList.add('demo-mode');applyDemoCopy();showShell();renderDemoSettings();updateNetwork();checkOffline();refreshWeather();
}
async function boot(){
  if(demoMode){$('#demo-banner').hidden=false;$('#welcome').hidden=true;try{await startDemo();}catch{$('#welcome').hidden=false;const note=document.createElement('p');note.className='demo-banner';note.innerHTML='예시 일정을 불러오지 못했습니다. <a href="./">앱 첫 화면으로</a>';$('#import-welcome').before(note);}return;}
  try{database=await dbOpen();const [payload,prefs,weather]=await Promise.all([dbGet('trip'),dbGet('prefs'),dbGet('weather')]);state.weather=weather||null;if(payload){state.payload=validateTrip(payload);state.prefs=sanitizeDeviceState(payload.data,prefs);state.day=initialDay(state.payload.data,state.prefs.selectedDay);}showShell();checkOffline();if(state.payload&&(!weather||Date.now()-new Date(weather.fetchedAt).getTime()>3*3600000))refreshWeather();}catch{showShell();$('#import-welcome').disabled=true;notify('이 브라우저에서 기기 저장을 열지 못했어. Safari의 일반 탭에서 다시 열어 줘.');}}
boot();
