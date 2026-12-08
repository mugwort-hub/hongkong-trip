"""Local verification for hongkong-trip ?demo=1 — storage isolation, console errors, screenshots."""
import json, os, sys, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = '/workspace/work/hk-demo-check'
os.makedirs(OUT, exist_ok=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

handler = functools.partial(Quiet, directory=ROOT)
httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
port = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{port}/'
print('serving', ROOT, BASE)

demo = json.load(open(os.path.join(ROOT, 'demo-trip.json'), encoding='utf-8'))
private_trip = json.loads(json.dumps(demo))
private_trip['title'] = '테스트 개인 일정'
private_trip['demo'] = False
private_prefs = {'selectedDay': '10', 'visited': {'10:0:airport': True}, 'notes': {'10': '개인 메모 보존 확인'}, 'packed': {}}

results = []
def check(name, ok, detail=''):
    results.append((name, ok, detail))
    print(('PASS' if ok else 'FAIL'), '-', name, ('| ' + str(detail) if detail else ''))

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale='ko-KR', timezone_id_context='Asia/Seoul' if False else None)
    page = ctx.new_page()
    errors, requests_failed = [], []
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' else None)
    page.on('requestfailed', lambda r: requests_failed.append(r.url + ' :: ' + str(r.failure)))
    page.on('response', lambda r: requests_failed.append(f'HTTP {r.status} {r.url}') if r.status >= 400 else None)

    # 1. plain landing
    page.goto(BASE, wait_until='load')
    page.wait_for_timeout(800)
    check('plain landing shows welcome', page.is_visible('#welcome') and page.is_hidden('#trip-shell'))
    page.screenshot(path=f'{OUT}/plain-landing-390.png', full_page=True)

    # 2. seed device store with a private trip, reload, confirm it renders
    page.evaluate("""async (payload) => {
      const db = await new Promise((res, rej) => { const r = indexedDB.open('hk-trip-pocket', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('state'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const put = (k, v) => new Promise((res, rej) => { const tx = db.transaction('state', 'readwrite'); tx.objectStore('state').put(v, k);
        tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
      await put('trip', payload.trip); await put('prefs', payload.prefs);
      localStorage.setItem('kProbe', 'keep-me');
    }""", {'trip': private_trip, 'prefs': private_prefs})
    page.reload(wait_until='load')
    page.wait_for_timeout(1200)
    title_plain = page.inner_text('#trip-title')
    check('plain mode loads stored private trip', title_plain == '테스트 개인 일정', title_plain)
    check('plain mode has no demo banner', page.is_hidden('#demo-banner'))

    # 3. demo mode
    demo_errors_before = len(errors)
    page.goto(BASE + '?demo=1', wait_until='load')
    page.wait_for_selector('#trip-shell:not([hidden])', timeout=8000)
    page.wait_for_timeout(1200)
    title_demo = page.inner_text('#trip-title')
    check('demo mode loads demo itinerary', title_demo == '홍콩·마카오 4일 일정', title_demo)
    check('demo banner visible', page.is_visible('#demo-banner'), page.inner_text('#demo-banner'))
    check('demo starts on first demo day', page.inner_text('#day-title').strip().startswith('홍콩공항'), page.inner_text('#day-title'))
    check('no console errors in demo', len(errors) == demo_errors_before, errors[max(0, demo_errors_before - 3):])
    check('no failed requests in demo', not requests_failed, requests_failed[:5])

    text = page.inner_text('body')
    for bad in ['네가', '오늘하루', '저장됐어', 'Starway', 'ㅇㅅㅇ', '학교', '미우스', '제니쿠키']:
        check(f'demo text free of "{bad}"', bad not in text, [l for l in text.split('\n') if bad in l][:2])

    page.screenshot(path=f'{OUT}/demo-route-390.png', full_page=True)
    page.screenshot(path=f'{OUT}/demo-route-top-390.png')

    # brief + packing, day 2
    page.click('[data-day="11"]')
    page.wait_for_timeout(700)
    check('day switch works', '센트럴' in page.inner_text('#day-title'), page.inner_text('#day-title'))
    page.screenshot(path=f'{OUT}/demo-day2-390.png', full_page=True)
    page.locator('#daily-brief').screenshot(path=f'{OUT}/demo-brief-390.png')

    # map pane
    page.click('#bottom-nav [data-pane="map"]')
    page.wait_for_timeout(1200)
    check('map renders labels', page.locator('.map-label button').count() >= 4, page.locator('.map-label button').count())
    page.screenshot(path=f'{OUT}/demo-map-390.png', full_page=True)

    # candidates + saved panes
    page.click('#bottom-nav [data-pane="candidates"]')
    page.wait_for_timeout(500)
    page.screenshot(path=f'{OUT}/demo-candidates-390.png', full_page=True)
    page.click('#bottom-nav [data-pane="saved"]')
    page.wait_for_timeout(400)
    page.screenshot(path=f'{OUT}/demo-saved-390.png', full_page=True)

    # 4. storage untouched after demo use
    stored = page.evaluate("""async () => {
      const db = await new Promise((res, rej) => { const r = indexedDB.open('hk-trip-pocket', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('state'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const get = (k) => new Promise((res, rej) => { const tx = db.transaction('state', 'readonly'); const q = tx.objectStore('state').get(k);
        q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      return {trip: await get('trip'), prefs: await get('prefs'), weather: await get('weather'), probe: localStorage.getItem('kProbe')};
    }""")
    check('demo did not overwrite stored trip', stored['trip']['title'] == '테스트 개인 일정', stored['trip'].get('title'))
    check('demo did not change stored prefs', stored['prefs'] == private_prefs, stored['prefs'])
    check('demo did not write weather cache', stored['weather'] is None, stored['weather'])
    check('localStorage untouched', stored['probe'] == 'keep-me', stored['probe'])

    # 5. back to plain mode
    page.goto(BASE, wait_until='load')
    page.wait_for_timeout(900)
    check('plain mode still shows private trip after demo', page.inner_text('#trip-title') == '테스트 개인 일정', page.inner_text('#trip-title'))
    check('plain mode keeps saved visited mark', '✓' in page.inner_text('#saved-pane') or page.locator('#saved-pane .visit-button[aria-pressed="true"]').count() >= 1)

    # 6. desktop demo view
    ctx2 = browser.new_context(viewport={'width': 1200, 'height': 900}, locale='ko-KR')
    page2 = ctx2.new_page()
    page2.goto(BASE + '?demo=1', wait_until='load')
    page2.wait_for_selector('#trip-shell:not([hidden])', timeout=8000)
    page2.wait_for_timeout(900)
    page2.screenshot(path=f'{OUT}/demo-desktop.png', full_page=True)

    browser.close()

httpd.shutdown()
failed = [r for r in results if not r[1]]
print('\n', len(results) - len(failed), '/', len(results), 'passed')
sys.exit(1 if failed else 0)
