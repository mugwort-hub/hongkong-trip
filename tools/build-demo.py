"""Build demo-trip.json — a public, personal-data-free demo itinerary for hongkong-trip.

Source of map geometry: the user's private trip export (geometry only, no personal text).
Run: python3 tools/build-demo.py
"""
import json, glob, os, copy

SRC = glob.glob('/workspace/attachments/2026-12-09/*.json')[0]
private = json.load(open(SRC))
geometry = private['data']['mapGeometry']


def round_coords(value):
    if isinstance(value, list):
        return [round_coords(v) for v in value]
    if isinstance(value, float):
        return round(value, 5)
    return value


geometry = {
    'land': {'type': 'FeatureCollection', 'features': [
        {'type': 'Feature', 'properties': f.get('properties', {}), 'geometry': {'type': f['geometry']['type'], 'coordinates': round_coords(f['geometry']['coordinates'])}}
        for f in geometry['land']['features']]},
    'roads': {'type': 'FeatureCollection', 'features': [
        {'type': 'Feature', 'properties': f.get('properties', {}), 'geometry': {'type': f['geometry']['type'], 'coordinates': round_coords(f['geometry']['coordinates'])}}
        for f in geometry['roads']['features']]},
}

COORDS = {
    'airport': [113.91373, 22.31347],
    'avenue': [114.17428, 22.29331],
    'harbour': [114.16801, 22.29750],
    'temple': [114.17002, 22.30503],
    'stay': [114.17245, 22.29802],
    'starferry': [114.16853, 22.29365],
    'central': [114.15880, 22.28200],
    'midlevels': [114.15318, 22.28256],
    'taikwun': [114.15410, 22.28132],
    'kennedy': [114.12685, 22.28101],
    'hkferry': [114.15177, 22.28809],
    'macaoferry': [113.55905, 22.19710],
    'senado': [113.53976, 22.19353],
    'stpaul': [113.54086, 22.19746],
    'taipa': [113.55699, 22.15353],
    'mongkok': [114.16936, 22.31925],
    'ladies': [114.17090, 22.31754],
}


def point(pid, label, area, activity, icon, time, query=None, travel=None, stay=None, n=None, stay_parts=None):
    p = {
        'id': pid,
        'coords': COORDS.get(pid) or COORDS[pid.rstrip('2')],
        'name': label,
        'stop': 0,
        'n': n,
        'query': query or label,
        'label': label,
        'area': area,
        'activity': activity,
        'activityIcon': icon,
        'time': time,
    }
    if stay:
        p['stayMinutes'] = stay
    if stay_parts:
        p['stayParts'] = stay_parts
    if travel:
        p['travelAfter'] = travel
    return p


def stop(time, name, icon, menu, details=None):
    s = {'time': time, 'name': name, 'icon': icon, 'menu': menu}
    if details:
        s['details'] = details
    return s


def walk(text, time, frm, to, note=None):
    t = {'type': 'walk', 'text': text, 'time': time, 'from': frm, 'to': to, 'mode': 'walking'}
    if note:
        t['note'] = note
    return t


def ride(kind, text, time, frm, to, mode, note=None, fare=None, fare_label=None, fare_source=None):
    t = {'type': kind, 'text': text, 'time': time, 'from': frm, 'to': to, 'mode': mode}
    if note:
        t['note'] = note
    if fare:
        t['fareComparison'] = fare
        t['fareLabel'] = fare_label
    if fare_source:
        t['source'] = fare_source
    return t


days = []

# ── Day 1 ──────────────────────────────────────────────────────────────
d1_points = [
    point('airport', '홍콩공항', '첵랍콕', '입국심사와 수하물 수취 후 A21 버스 승차', 'plane', '15:30–16:45', n=1,
          stay=75, stay_parts=[['입국·수하물', 60], ['버스 승차 준비', 15]],
          travel=ride('bus', 'A21 · Hung Hom Station 방면', '버스 65–90분', 'Hong Kong International Airport',
                      'Avenue of Stars Tsim Sha Tsui', 'transit',
                      note='공항 버스 터미널에서 승차합니다. 성인 1인 HK$34.6 기준입니다.',
                      fare=[{'mode': 'A21 버스', 'price': 'HK$34.6', 'basis': '성인 1인·편도'},
                            {'mode': '공항철도(구룡) + 택시', 'price': 'HK$105 + 약 HK$30', 'basis': '옥토퍼스 기준 + 구룡역에서 침사추이'},
                            {'mode': '택시', 'price': 'HK$300 내외', 'basis': '차량 1대·짐 2개 기준'}],
                      fare_label='공항에서 침사추이까지 교통비 비교',
                      fare_source='https://mobile.citybus.com.hk/nwp3/?ds=A21--Hung_Hom_Station&f=1&l=0')),
    point('avenue', '스타의 거리', '침사추이', '빅토리아 하버를 따라 산책하고 스카이라인 촬영', 'camera', '17:30–18:30', n=2,
          query='Avenue of Stars Tsim Sha Tsui', stay=60, stay_parts=[['산책', 40], ['사진', 20]],
          travel=walk('하버시티 방면 도보', '도보 10분', 'Avenue of Stars Tsim Sha Tsui', 'Harbour City Hong Kong', '해안 도로를 따라 이동합니다.')),
    point('harbour', '하버시티', '침사추이', '저녁 식사와 쇼핑몰 구경', 'shopping-bag', '18:40–20:00', n=3,
          query='Harbour City Hong Kong', stay=80, stay_parts=[['저녁', 50], ['쇼핑', 30]],
          travel=walk('템플스트리트 방면 도보', '도보 20분', 'Harbour City Hong Kong', 'Temple Street Night Market', '거리 구경을 겸해 걸어서 이동합니다.')),
    point('temple', '템플스트리트 야시장', '조던', '야시장 구경과 길거리 간식', 'utensils', '20:20–21:30', n=4,
          query='Temple Street Night Market', stay=70, stay_parts=[['야시장', 50], ['간식', 20]],
          travel=walk('숙소 방면 도보', '도보 12분', 'Temple Street Night Market', 'Tsim Sha Tsui Hong Kong')),
    point('stay', '숙소', '침사추이', '숙소 도착 · 짐 정리와 다음 날 준비', 'bed-double', '21:45', n=5, stay=0),
]
for i, p in enumerate(d1_points):
    p['n'] = i + 1
    p['stop'] = i

d1_stops = [
    stop('15:30', '홍콩공항 도착', 'plane', '입국심사·수하물 수취 60–90분 배정',
         ['착륙 시간은 버스 출발 시간이 아닙니다. 16:30–17:00 입국장 밖으로 나오는 것을 기준으로 잡았습니다.']),
    stop('17:30', '스타의 거리', 'camera', '해안 산책 40분 · 사진 20분'),
    stop('18:40', '하버시티', 'shopping-bag', '저녁 50분 · 쇼핑 30분'),
    stop('20:20', '템플스트리트 야시장', 'utensils', '야시장 50분 · 간식 20분'),
    stop('21:45', '숙소', 'bed-double', '체크인 후 휴식'),
]

days.append({
    'id': '10',
    'date': '12/10 목',
    'title': '홍콩공항 → 침사추이 · 스타의 거리',
    'regions': [['plane', '공항'], ['camera', '스타의 거리'], ['shopping-bag', '하버시티'], ['bed-double', '숙소']],
    'hotel': '침사추이 역 도보 5분 거리 숙소를 기준으로 짠 예시 일정입니다.',
    'notes': [
        '공항 도착 시간과 입국 수속 시간을 분리해, 지연되어도 첫 일정이 무너지지 않게 잡았습니다.',
        '저녁 이후 일정은 도보 이동만으로 이어지도록 묶었습니다.',
    ],
    'departureFrom': {
        'label': '홍콩공항 · 15:30 도착',
        'previousNight': '인천 출발',
        'departure': '입국·수하물 수취 후 A21 버스',
        'baggage': '캐리어를 들고 숙소로 바로 이동',
    },
    'stops': d1_stops,
    'mapPoints': d1_points,
    'timeAudit': {
        'stayMinutes': 285,
        'travelMinutes': 145,
        'start': '15:30',
        'finish': '21:45',
        'warnings': [],
        'summary': '머무름 4시간 45분 + 이동 2시간 25분 · 마지막 일정 21:45 종료',
    },
})

# ── Day 2 ──────────────────────────────────────────────────────────────
d2_points = [
    point('stay', '숙소', '침사추이', '숙소에서 출발', 'bed-double', '09:20', n=1, stay=0,
          travel=ride('train', 'MTR로 스타페리 부두 이동', '10분', 'Tsim Sha Tsui Station', 'Star Ferry Pier Tsim Sha Tsui', 'transit')),
    point('starferry', '스타페리 (침사추이)', '침사추이', '스타페리로 빅토리아 하버 횡단', 'ship', '09:40–09:55', n=1,
          query='Star Ferry Pier Tsim Sha Tsui', stay=15,
          travel=ride('ship', '스타페리 · 센트럴 방면', '약 10분', 'Star Ferry Pier Tsim Sha Tsui',
                   'Star Ferry Pier Central', 'transit', note='옥토퍼스 카드로 승선할 수 있습니다.')),
    point('central', '센트럴', '센트럴', '도심 빌딩 사이와 트램 거리 산책', 'train-front', '10:10–11:00', n=2,
          query='Central Hong Kong', stay=50,
          travel=walk('미드레벨 에스컬레이터 방면 도보', '도보 12분', 'Central Hong Kong', 'Mid-Levels Escalator Hong Kong')),
    point('midlevels', '미드레벨 에스컬레이터', '센트럴', '자동 보행 에스컬레이터를 따라 소호 골목 산책', 'walk', '11:10–12:00', n=3,
          query='Mid-Levels Escalator Hong Kong', stay=50,
          travel=walk('타이쿤 방면 도보', '도보 6분', 'Mid-Levels Escalator Hong Kong', 'Tai Kwun Hong Kong')),
    point('taikwun', '타이쿤', '센트럴', '옛 경찰서를 고친 문화 공간에서 전시 관람', 'camera', '12:05–13:10', n=4,
          query='Tai Kwun Hong Kong', stay=65, stay_parts=[['전시', 45], ['카페', 20]],
          travel=ride('bus', '버스 또는 트램으로 케네디타운 이동', '20–25분', 'Tai Kwun Hong Kong',
                      'Kennedy Town Hong Kong', 'transit', note='노선과 요금은 방문일 앱에서 확인합니다.')),
    point('kennedy', '케네디타운', '케네디타운', '바닷가 산책로와 동네 카페', 'camera', '13:40–15:30', n=5,
          query='Kennedy Town Promenade Hong Kong', stay=110, stay_parts=[['산책', 60], ['카페', 50]],
          travel=ride('train', 'MTR 아일랜드선으로 숙소 복귀', '30분', 'Kennedy Town Station', 'Tsim Sha Tsui Station', 'transit')),
    point('stay', '숙소', '침사추이', '숙소로 돌아와 휴식', 'bed-double', '16:10', n=6, stay=0),
]
for i, p in enumerate(d2_points):
    p['n'] = i + 1
    p['stop'] = i

days.append({
    'id': '11',
    'date': '12/11 금',
    'title': '센트럴 · 미드레벨 에스컬레이터 · 케네디타운',
    'regions': [['ship', '스타페리'], ['train-front', '센트럴'], ['walk', '미드레벨'], ['camera', '케네디타운']],
    'hotel': '침사추이 숙소에서 09:20 출발합니다.',
    'notes': [
        '페리와 도보를 섞어, 같은 구간을 왕복하지 않도록 동선을 한 방향으로 정리했습니다.',
        '전시·카페 체류 시간은 대기 시간을 포함한 계획용 기준입니다.',
    ],
    'stops': [
        stop('09:20', '숙소 출발', 'bed-double', 'MTR 10분'),
        stop('09:40', '스타페리 승선', 'ship', '페리 10분'),
        stop('10:10', '센트럴', 'train-front', '거리 산책 50분'),
        stop('11:10', '미드레벨 에스컬레이터', 'walk', '에스컬레이터·골목 50분'),
        stop('12:05', '타이쿤', 'camera', '전시 45분 · 카페 20분'),
        stop('13:40', '케네디타운', 'camera', '산책 60분 · 카페 50분'),
        stop('16:10', '숙소', 'bed-double', '휴식'),
    ],
    'mapPoints': d2_points,
    'timeAudit': {
        'stayMinutes': 290,
        'travelMinutes': 90,
        'start': '09:20',
        'finish': '16:10',
        'warnings': [],
        'summary': '머무름 4시간 50분 + 이동 1시간 20분 · 마지막 일정 16:10 종료',
    },
})

# ── Day 3 ──────────────────────────────────────────────────────────────
d3_points = [
    point('stay', '숙소', '침사추이', '숙소에서 출발', 'bed-double', '07:50', n=1, stay=0,
          travel=ride('train', 'MTR로 셩완 페리터미널 이동', '20분', 'Tsim Sha Tsui Station', 'Hong Kong Macau Ferry Terminal', 'transit')),
    point('hkferry', '터보젯 터미널', '셩완', '탑승 수속 후 마카오로 출발', 'ship', '08:30–09:15', n=1,
          query='Hong Kong Macau Ferry Terminal Sheung Wan', stay=45, stay_parts=[['수속', 30], ['대기', 15]],
          travel=ride('ship', '페리 · 마카오 외항 방면', '약 60분', 'Hong Kong Macau Ferry Terminal',
                      'Macau Outer Harbour Ferry Terminal', 'transit', note='여권을 준비하고 출국 심사를 거칩니다.')),
    point('macaoferry', '마카오 외항', '마카오 반도', '입국 심사 후 버스로 구시가지 이동', 'bus', '10:20–10:40', n=2,
          query='Macau Outer Harbour Ferry Terminal', stay=20,
          travel=ride('bus', '버스 3번 · 세나도광장 방면', '15분', 'Macau Outer Harbour Ferry Terminal',
                      'Senado Square Macau', 'transit', note='버스 요금은 MOP 6이며 거스름돈이 없습니다.')),
    point('senado', '세나도광장', '마카오 구시가지', '포르투갈식 건물과 광장 산책', 'camera', '11:00–12:00', n=3,
          query='Senado Square Macau', stay=60,
          travel=walk('세인트폴 유적 방면 도보', '도보 6분', 'Senado Square Macau', "Ruins of St. Paul's Macau")),
    point('stpaul', '세인트폴 유적', '마카오 구시가지', '성벽과 계단, 언덕 위 전망', 'camera', '12:10–12:50', n=4,
          query="Ruins of St. Paul's Macau", stay=40,
          travel=ride('bus', '버스로 타이파 이동', '25분', "Ruins of St. Paul's Macau", 'Taipa Village Macau', 'transit')),
    point('taipa', '타이파 빌리지', '타이파', '골목 산책과 에그타르트', 'cookie', '13:30–15:00', n=5,
          query='Taipa Village Macau', stay=90, stay_parts=[['점심', 50], ['골목 산책', 40]],
          travel=ride('bus', '버스로 외항 복귀', '25분', 'Taipa Village Macau', 'Macau Outer Harbour Ferry Terminal', 'transit')),
    point('macaoferry2', '마카오 외항', '마카오 반도', '페리 탑승 수속 후 홍콩으로', 'ship', '15:40–16:30', n=6,
          query='Macau Outer Harbour Ferry Terminal', stay=50,
          travel=ride('ship', '페리 · 홍콩 셩완 방면', '약 60분', 'Macau Outer Harbour Ferry Terminal',
                      'Hong Kong Macau Ferry Terminal', 'transit')),
    point('stay', '숙소', '침사추이', '숙소 도착 · 휴식', 'bed-double', '18:00', n=7, stay=0),
]
for i, p in enumerate(d3_points):
    p['n'] = i + 1
    p['stop'] = i

days.append({
    'id': '12',
    'date': '12/12 토',
    'title': '마카오 당일치기 · 세나도광장 · 타이파',
    'regions': [['ship', '페리'], ['camera', '세나도광장'], ['cookie', '타이파'], ['bed-double', '숙소']],
    'hotel': '침사추이 숙소에서 07:50 출발합니다.',
    'notes': [
        '페리 시간을 기준으로 하루를 나눠, 귀국 페리 시각에 맞춰 역산했습니다.',
        '마카오 구간은 버스와 도보만 사용하고, 요금은 현금 MOP로 계산했습니다.',
    ],
    'stops': [
        stop('07:50', '숙소 출발', 'bed-double', 'MTR 20분'),
        stop('08:30', '터보젯 터미널', 'ship', '수속 30분 · 대기 15분'),
        stop('10:20', '마카오 외항', 'bus', '입국 심사 20분'),
        stop('11:00', '세나도광장', 'camera', '광장 산책 60분'),
        stop('12:10', '세인트폴 유적', 'camera', '유적·전망 40분'),
        stop('13:30', '타이파 빌리지', 'cookie', '점심 50분 · 산책 40분'),
        stop('15:40', '마카오 외항', 'ship', '수속 후 탑승'),
        stop('18:00', '숙소', 'bed-double', '휴식'),
    ],
    'mapPoints': d3_points,
    'timeAudit': {
        'stayMinutes': 305,
        'travelMinutes': 225,
        'start': '07:50',
        'finish': '18:00',
        'warnings': [],
        'summary': '머무름 5시간 5분 + 이동 3시간 25분 · 마지막 일정 18:00 종료',
    },
})

# ── Day 4 ──────────────────────────────────────────────────────────────
d4_points = [
    point('mongkok', '몽콕', '몽콕', '가게 골목과 시장 구경', 'shopping-bag', '10:30–12:00', n=1,
          query='Mong Kok Hong Kong', stay=90,
          travel=walk('레이디스마켓 방면 도보', '도보 8분', 'Mong Kok Hong Kong', 'Ladies Market Hong Kong')),
    point('ladies', '레이디스마켓', '몽콕', '기념품과 잡화 쇼핑', 'shopping-bag', '12:10–13:30', n=2,
          query='Ladies Market Hong Kong', stay=80,
          travel=ride('bus', 'A21 버스로 공항 이동', '버스 60–75분', 'Ladies Market Hong Kong',
                      'Hong Kong International Airport', 'transit', note='공항까지 직행 노선입니다. 여유 있게 탑승합니다.')),
    point('airport', '홍콩공항', '첵랍콕', '출국 수속과 탑승', 'plane', '15:00–17:30', n=3,
          query='Hong Kong International Airport', stay=150),
]
for i, p in enumerate(d4_points):
    p['n'] = i + 1
    p['stop'] = i

days.append({
    'id': '13',
    'date': '12/13 일',
    'title': '몽콕 · 레이디스마켓 → 홍콩공항',
    'regions': [['shopping-bag', '몽콕'], ['plane', '공항']],
    'hotel': '침사추이 숙소에서 10:00 체크아웃합니다.',
    'notes': [
        '출국 3시간 전 공항 도착을 기준으로, 마지막 쇼핑 시간을 앞에 두었습니다.',
        '캐리어는 숙소에 맡기고 가벼운 짐으로 이동하는 일정입니다.',
    ],
    'stops': [
        stop('10:30', '몽콕', 'shopping-bag', '골목·시장 90분'),
        stop('12:10', '레이디스마켓', 'shopping-bag', '쇼핑 80분'),
        stop('15:00', '홍콩공항', 'plane', '출국 수속 150분'),
    ],
    'mapPoints': d4_points,
    'timeAudit': {
        'stayMinutes': 320,
        'travelMinutes': 115,
        'start': '10:30',
        'finish': '17:30',
        'warnings': [],
        'summary': '머무름 5시간 20분 + 이동 1시간 55분 · 마지막 일정 17:30 종료',
    },
})

saved_places = [
    {'name': '스타의 거리', 'category': '산책·전망', 'status': 'scheduled', 'days': ['10'],
     'note': '해가 진 뒤 스카이라인 조명을 보기 좋은 곳입니다. 사진 지점은 사람이 적은 구간으로 잡았습니다.'},
    {'name': '타이쿤', 'category': '문화 공간', 'status': 'scheduled', 'days': ['11'],
     'note': '옛 경찰서를 개조한 복합 문화 공간입니다. 전시 일정은 방문일 공지로 확인합니다.'},
    {'name': '미드레벨 에스컬레이터', 'category': '산책', 'status': 'scheduled', 'days': ['11'],
     'note': '오전에는 하행, 오후에는 상행 방향으로 운행합니다.'},
    {'name': '세나도광장', 'category': '관광', 'status': 'scheduled', 'days': ['12'],
     'note': '주변 골목에 먹거리가 모여 있습니다. 점심은 타이파에서 먹는 일정으로 나눴습니다.'},
    {'name': '레이디스마켓', 'category': '쇼핑', 'status': 'scheduled', 'days': ['13'],
     'note': '오후에 여는 점포가 많습니다. 출국 시간을 고려해 낮 시간으로 잡았습니다.'},
]

options = [
    {'title': '옥토퍼스 카드와 현금 사용 구간',
     'text': '홍콩 구간은 옥토퍼스 카드, 마카오 버스는 현금 MOP 6으로 나눠 계산했습니다. 카드 잔액과 환전 금액은 출발 전에 한 번 더 확인하는 것을 기준으로 둡니다.'},
    {'title': '공항 이동 수단 비교',
     'text': 'A21 버스는 요금이 낮고 숙소 앞에서 내릴 수 있지만 이동 시간이 깁니다. 공항철도는 빠르지만 환승이 필요합니다. 짐이 많거나 시간이 촉박한 날에는 공항철도를 선택하는 편이 낫습니다.'},
]

payload = {
    'format': 'hk-trip-pocket',
    'version': 1,
    'title': '홍콩·마카오 4일 일정',
    'updatedAt': '2026-12-08T09:00:00+09:00',
    'demo': True,
    'data': {
        'days': days,
        'options': options,
        'updated_on': '2026-12-08',
        'savedPlaces': saved_places,
        'savedPlacesInfo': {'count': len(saved_places), 'note': '예시 일정에 함께 넣은 장소 목록입니다.'},
        'scheduleProposals': [],
        'mapGeometry': geometry,
    },
}

out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'demo-trip.json')
with open(out, 'w', encoding='utf-8') as fh:
    json.dump(payload, fh, ensure_ascii=False, separators=(',', ':'))
print(out, os.path.getsize(out), 'bytes')
