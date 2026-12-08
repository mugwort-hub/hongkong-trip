export const FORMAT = 'hk-trip-pocket';
export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function validateTrip(payload) {
  if (!payload || payload.format !== FORMAT || payload.version !== 1) throw new Error('홍콩 주머니용 일정 파일을 선택해 줘.');
  const trip = payload.data;
  if (!trip || !Array.isArray(trip.days) || !trip.days.length || trip.days.length > 60) throw new Error('날짜 정보가 올바르지 않아. 원본 파일을 다시 선택해 줘.');
  const ids = new Set();
  for (const day of trip.days) {
    if (typeof day.id !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(day.id) || ids.has(day.id) || !Array.isArray(day.mapPoints) || !Array.isArray(day.stops) || day.mapPoints.length > 100 || !day.mapPoints.length) throw new Error('일정의 날짜·장소 정보가 올바르지 않아.');
    ids.add(day.id);
    for (const p of day.mapPoints) {
      if (!Array.isArray(p.coords) || p.coords.length !== 2 || !p.coords.every(Number.isFinite) || Math.abs(p.coords[0]) > 180 || Math.abs(p.coords[1]) > 85 || !Number.isInteger(p.stop) || !day.stops[p.stop] || !Number.isInteger(p.n) || p.n<1 || p.n>100 || typeof p.id !== 'string' || typeof p.label !== 'string' || typeof p.activity !== 'string') throw new Error('장소 위치나 연결 정보가 올바르지 않아.');
      if(p.stayParts && (!Array.isArray(p.stayParts) || p.stayParts.some(b=>!Array.isArray(b)||typeof b[0]!=='string'||!Number.isFinite(b[1])||b[1]<0))) throw new Error('머무는 시간 정보가 올바르지 않아.');
    }
  }
  if (!trip.mapGeometry || !['land','roads'].every(k => trip.mapGeometry[k]?.type === 'FeatureCollection' && Array.isArray(trip.mapGeometry[k].features))) throw new Error('저장된 지도 정보가 없는 파일이야.');
  return payload;
}
export function mapsSearch(point) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(point.query || point.name || point.label); }
export function candidatePlaces(trip,filter='all',search='') {
  const allowed=new Set(['all','scheduled','pending','branch']);
  const mode=allowed.has(filter)?filter:'all',query=String(search).trim().toLocaleLowerCase();
  return (Array.isArray(trip.savedPlaces)?trip.savedPlaces:[]).filter(p=>p&&typeof p.name==='string').filter(p=>(mode==='all'||p.status===mode)&&(!query||(p.name+' '+(p.note||'')+' '+(p.category||'')).toLocaleLowerCase().includes(query))).map(p=>({...p,days:(Array.isArray(p.days)?p.days:[]).filter(id=>trip.days.some(d=>d.id===id))}));
}
export function mapsDirections(move) { return 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(move.from || '') + '&destination=' + encodeURIComponent(move.to || '') + '&travelmode=' + (['walking','transit','driving'].includes(move.mode) ? move.mode : 'walking') + (move.via ? '&waypoints=' + encodeURIComponent(move.via) : ''); }
export function safeExternal(value) { try { const u = new URL(value); return ['https:','http:'].includes(u.protocol) ? u.href : null; } catch { return null; } }
export function pointKey(dayId, index, point) { return `${dayId}:${index}:${point.id}`; }
export function initialDay(trip, saved, now = new Date()) {
  if (trip.days.some(d => d.id === saved)) return saved;
  const hk = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const month = Number(hk.find(p=>p.type==='month').value), day = Number(hk.find(p=>p.type==='day').value);
  return month === 12 && trip.days.some(d => Number(d.id) === day) ? String(day) : trip.days[0].id;
}
export function pickDisplayTime(day, point, audited) { return audited ? point.time : (point.oldPlannedTime || point.time || day.stops[point.stop]?.time || '시간 조정 중'); }
export function sanitizeDeviceState(trip,raw={}) {
  const result={selectedDay:trip.days.some(d=>d.id===raw?.selectedDay)?raw.selectedDay:null,visited:{},notes:{},packed:{}};
  for(const day of trip.days){
    if(typeof raw?.notes?.[day.id]==='string')result.notes[day.id]=raw.notes[day.id].slice(0,6000);
    day.mapPoints.forEach((p,i)=>{const key=pointKey(day.id,i,p);if(raw?.visited?.[key]===true)result.visited[key]=true;});
    for(const [key,value] of Object.entries(raw?.packed||{}).slice(0,2000)){if(value===true&&key.startsWith(day.id+':')&&/^[a-z0-9:-]{1,100}$/i.test(key))result.packed[key]=true;}
  }
  return result;
}
