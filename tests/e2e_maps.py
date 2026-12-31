"""Browser checks for every plot map (run: python tests/e2e_maps.py http://localhost:4173).

Guards against the Elite Avenue problems coming back:
  1. Sold / available colours follow the inventory number, even when a plot's label equals
     another plot's inventory number (renumbered maps).
  2. Customer pins land on the right plot, and come back when Admin Edit is closed and reopened.
  3. "Add dimension label" puts the label exactly where you click, on every map.
The API is mocked, so no real data is read or changed.
"""
import json
import re, sys
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173').rstrip('/')
BUILT_IN = ['velavan_nagar', 'grace_city', 'saraswathi_garden', 'shanmuga_avenue', 'meenakshi_garden_phase1',
            'meenakshi_garden_phase2', 'sivagangai_farm_land', 'poonchuthi_farm_land']

# A created map numbered like Elite Avenue: inventory 1 shows "3", inventory 3 shows "1", ...
def box(x, y):
    return f'{x},{y} {x+200},{y} {x+200},{y+150} {x},{y+150}'
RENUMBERED = {
    'id': 'custom-99', 'project_id': 99, 'slug': 'test_renumbered', 'name': 'Test Renumbered', 'route': '/test_renumbered',
    'customProjectId': 99, 'mapKey': 'custom_project_test', 'mapReady': True, 'layout': 'Test layout', 'location': 'Test',
    'geometry': {
        'G': {'base': ['M0,0L900,0L900,60L0,60Z'], 'dash': [], 'misc': [], 'park': [], 'trees': []},
        'P': [[1, 100, 175, box(0, 100), 1200, False], [2, 300, 175, box(200, 100), 1200, False],
              [3, 500, 175, box(400, 100), 1200, False], [4, 700, 175, box(600, 100), 1200, False]],
        'DM': [], 'LB': [], 'key': 'custom_project_test', 'compact': True,
        'bounds': {'x': 0, 'y': 0, 'width': 900, 'height': 300}, 'canvasWidth': 900, 'canvasHeight': 300,
        'plotLabels': {'1': '3', '2': '4', '3': '1', '4': '2'}, 'roadLabels': [], 'plotAreaLabels': [], 'dimensionLabels': [],
    },
}
# Database (inventory numbers): only inventory 3 (painted "1") is sold, booked by Anitha.
PLOTS = {'1': 'Available', '2': 'Available', '3': 'Sold', '4': 'Available'}
BOOKINGS = {'ok': True, 'plots': [{'id': 903, 'plot_number': '3'}], 'bookings': [{'plot_id': 903, 'customer_name': 'Anitha', 'status': 'Sold'}]}

failures = []
def check(ok, msg):
    print(('PASS ' if ok else 'FAIL ') + msg)
    if not ok:
        failures.append(msg)

def route(r):
    u = r.request.url
    if '/api/admin-auth' in u:
        return r.fulfill(status=200, content_type='application/json', body='{"ok":true,"role":"admin"}')
    if '/api/projects' in u:
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'projects': [RENUMBERED]}))
    if 'view=bookings' in u:
        return r.fulfill(status=200, content_type='application/json', body=json.dumps(BOOKINGS))
    if '/api/plots' in u:
        body = {'ok': True, 'plots': PLOTS, 'details': {}} if 'project_id=99' in u else {'ok': True, 'plots': {}, 'details': {}}
        return r.fulfill(status=200, content_type='application/json', body=json.dumps(body))
    if '/api/map-edits' in u and r.request.method == 'GET':
        return r.fulfill(status=200, content_type='application/json', body='{"ok":true,"edits":null}')
    if '/api/' in u:
        return r.fulfill(status=200, content_type='application/json', body='{"ok":true}')
    return r.continue_()

def open_admin(pg, first=True):
    pg.get_by_role('button', name='Admin Edit').click()
    pg.wait_for_timeout(400)
    if first:
        pg.locator('input[placeholder*=PIN]').first.fill('1234')
        pg.keyboard.press('Enter')
    pg.wait_for_timeout(1200)

def plot_fill(pg, plot_id):
    return pg.evaluate("id => { const e = document.querySelector('#ov [data-id=\"' + id + '\"]'); return e ? getComputedStyle(e).fill : null; }", plot_id)

def dimension_check(pg, name):
    for k in range(3):
        pg.get_by_role('button', name='Add dimension label').click()
        pg.wait_for_timeout(300)
        pt = pg.evaluate("""k => { const ps = [...document.querySelectorAll('#ov [data-id]')].map(e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; })
            .filter(o => o.x > 420 && o.x < 1150 && o.y > 200 && o.y < 700 && o.w > 15); return ps[Math.floor(ps.length * (k + 1) / 4)] || null; }""", k)
        if not pt:
            check(False, f'{name}: no plot visible to click')
            return
        pg.mouse.click(pt['x'], pt['y'])
        pg.wait_for_timeout(400)
        got = pg.evaluate("""() => { const t = [...document.querySelectorAll('#ov text[data-dm^="a"]')].pop(); if (!t) return null; const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }""")
        dist = ((got[0] - pt['x']) ** 2 + (got[1] - pt['y']) ** 2) ** 0.5 if got else 1e9
        check(dist < 4, f'{name}: dimension label {k + 1} placed {dist:.0f}px from the click')


def text_tools_check(pg, name, road_sel):
    """Road name: change words, copy / paste / delete; dimension copy / paste; select all plot numbers -> one size."""
    i = pg.evaluate("""s => [...document.querySelectorAll(s)].findIndex(e => { const r = e.getBoundingClientRect(); if (!(r.width > 8 && r.x > 380 && r.x < 1250 && r.y > 200 && r.y < 720)) return false; const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return top === e || e.contains(top); })""", road_sel)
    if i < 0:
        check(False, f'{name}: no road name visible'); return
    c = pg.evaluate("""([s, i]) => { const r = [...document.querySelectorAll(s)][i].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }""", [road_sel, i])
    pg.mouse.click(*c); pg.wait_for_timeout(400)
    w = pg.locator('.cv-words')
    check(w.count() == 1, f'{name}: road name shows a words box')
    if w.count() != 1: return
    w.fill(w.input_value() + ' X'); pg.wait_for_timeout(600)
    txt = pg.evaluate("([s, i]) => [...document.querySelectorAll(s)][i].textContent", [road_sel, i])
    check(txt.endswith(' X'), f'{name}: road name words changed ({txt})')
    pg.evaluate('document.activeElement.blur()')
    n0 = pg.locator('#ov [data-tk^="xt"]').count()
    pg.keyboard.press('Control+c'); pg.keyboard.press('Control+v'); pg.wait_for_timeout(500)
    check(pg.locator('#ov [data-tk^="xt"]').count() == n0 + 1 and pg.locator('#ov [data-tk^="xt"]').last.text_content() == txt, f'{name}: Ctrl+C / Ctrl+V pastes a copy of the road name')
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    check(pg.locator('#ov [data-tk^="xt"]').count() == n0, f'{name}: undo removes the pasted road name')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    b = pg.get_by_role('button', name=re.compile('Select all plot numbers'))
    b.click(); pg.wait_for_timeout(400)
    pg.locator('.cv-bar .cv-num').fill('29'); pg.wait_for_timeout(500)
    total = pg.locator('#ov text.n[data-tk]').count()
    got = pg.evaluate("() => [...document.querySelectorAll('#ov text.n[data-tk]')].filter(e => e.style.fontSize === '29px').length")
    check(total > 0 and got == total, f'{name}: select all plot numbers sets one font size ({got}/{total})')
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300); pg.keyboard.press('Escape')


def shape_tools_check(pg, name):
    """Boundaries & roads: drag a plot corner (undo restores), widen a road, draw a new plot."""
    pg.get_by_role('button', name='Edit boundaries & roads').click(); pg.wait_for_timeout(300)
    find = """s => { for (const e of document.querySelectorAll(s)) { const r = e.getBoundingClientRect(); if (r.width < 12) continue; for (const [fx, fy] of [[.5, .5], [.3, .3], [.7, .7], [.3, .7], [.7, .3]]) { const cx = r.x + r.width * fx, cy = r.y + r.height * fy; if (cx < 380 || cx > 1250 || cy < 180 || cy > 740) continue; const t = document.elementFromPoint(cx, cy); if (t && (t === e || e.contains(t))) return [cx, cy, e.dataset.id || e.dataset.sk]; } } return null; }"""
    c = pg.evaluate(find, '#ov path[data-id]')
    if not c:
        check(False, f'{name}: no plot to edit'); return
    pg.mouse.click(c[0], c[1]); pg.wait_for_timeout(300)
    d0 = pg.locator(f'#ov path[data-id="{c[2]}"]').get_attribute('d')
    k = pg.evaluate("() => { for (const c of document.querySelectorAll('.sh-corner')) { const r = c.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (x > 380 && x < 1250 && y > 150 && y < 760 && document.elementFromPoint(x, y) === c) return [x, y]; } return null; }")
    if not k:
        check(False, f'{name}: no corner handle visible'); return
    pg.mouse.move(*k); pg.mouse.down()
    for i in range(1, 7): pg.mouse.move(k[0] + 3 * i, k[1] + 2 * i)
    pg.mouse.up(); pg.wait_for_timeout(300)
    check(pg.locator(f'#ov path[data-id="{c[2]}"]').get_attribute('d') != d0, f'{name}: dragging a corner changes plot {c[2]} boundary')
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    check(pg.locator(f'#ov path[data-id="{c[2]}"]').get_attribute('d') == d0, f'{name}: undo restores the boundary')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    r = pg.evaluate(find, '#ov path.rd[data-sk^="rd"]')
    if r:
        pg.mouse.click(r[0], r[1]); pg.wait_for_timeout(300)
        w = pg.locator('.shape-w input[type=number]')
        if w.count():
            w0 = float(w.first.input_value() or 0); pg.locator('.shape-w').first.get_by_role('button', name='More').click(); pg.wait_for_timeout(300)
            check(abs(float(w.first.input_value()) - (w0 + 5)) <= 1, f'{name}: road width + button ({w0} -> {w.first.input_value()})')
            pg.keyboard.press('Control+z'); pg.wait_for_timeout(200)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.get_by_role('button', name='＋ New plot').click(); pg.wait_for_timeout(200)
    n0 = pg.locator('#ov path[data-id]').count()
    for (x, y) in [(600, 300), (680, 300), (680, 360), (600, 360)]: pg.mouse.click(x, y); pg.wait_for_timeout(100)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    check(pg.locator('#ov path[data-id]').count() == n0 + 1, f'{name}: a new plot can be drawn')
    check(pg.locator('.sh-mid').count() == 0, f'{name}: no + handles on the selected plot')
    # drag the right side of the new plot: both its corners move together, the side stays straight
    pts0 = pg.evaluate("() => [...document.querySelectorAll('.sh-corner')].map(c => { const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })")
    pg.mouse.move(680, 330); pg.mouse.down()
    for i in range(1, 7): pg.mouse.move(680 + 4 * i, 330 + 1)
    pg.mouse.up(); pg.wait_for_timeout(300)
    pts1 = pg.evaluate("() => [...document.querySelectorAll('.sh-corner')].map(c => { const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })")
    moved = [i for i in range(min(len(pts0), len(pts1))) if abs(pts1[i][0] - pts0[i][0]) > 5]
    check(len(pts1) == 4 and len(moved) == 2 and all(abs(pts1[i][1] - pts0[i][1]) < 1 for i in range(4)), f'{name}: dragging a side moves that whole side straight {pts0} -> {pts1}')
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    check(pg.locator('#ov path[data-id]').count() == n0, f'{name}: undo removes the drawn plot')
    pg.keyboard.press('Control+y'); pg.wait_for_timeout(300); pg.keyboard.press('Control+y'); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Close boundary & road tools').click(); pg.wait_for_timeout(200)
    nd = pg.locator('#ov text[data-dm^="a"]').count()
    pg.get_by_role('button', name='Add dimension label').click(); pg.wait_for_timeout(200); pg.mouse.click(640, 330); pg.wait_for_timeout(300)
    pg.keyboard.press('Escape'); pg.get_by_role('button', name='Edit boundaries & roads').click(); pg.wait_for_timeout(300)
    pg.mouse.click(608, 306); pg.wait_for_timeout(300)
    dp = pg.get_by_role('button', name='Delete plot')
    if dp.count(): dp.click(); pg.wait_for_timeout(300)
    check(dp.count() == 0 and pg.locator('#ov path[data-id]').count() == n0 and pg.locator('#ov text[data-dm^="a"]').count() == nd, f'{name}: deleting a new plot also deletes the dimension given in it')
    # new road: draw, then pick it again, change length and give it a name
    pg.get_by_role('button', name='＋ New road').click(); pg.wait_for_timeout(200)
    for (x, y) in [(560, 420), (760, 420)]: pg.mouse.click(x, y); pg.wait_for_timeout(100)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.mouse.click(660, 420); pg.wait_for_timeout(300)
    check(pg.locator('.shape-sel', has_text='New road').count() == 1, f'{name}: a drawn road can be picked again by clicking it')
    rows = pg.locator('.shape-w')
    if rows.count() >= 3:
        L0 = float(rows.nth(1).locator('input').input_value()); rows.nth(1).get_by_role('button', name='More').click(); pg.wait_for_timeout(300)
        check(abs(float(rows.nth(1).locator('input').input_value()) - (L0 + 20)) <= 1, f'{name}: road length + button')
        rows.nth(2).locator('input').fill('20 FEET ROAD'); pg.wait_for_timeout(800)
        check(pg.locator('#ov text', has_text='20 FEET ROAD').count() >= 1, f'{name}: road name shows on the new road')
    else:
        check(False, f'{name}: new road panel has width, length and name ({rows.count()})')
    nm = pg.locator('#ov text', has_text='20 FEET ROAD').first.bounding_box()
    pg.mouse.click(nm['x'] + nm['width'] / 2, nm['y'] + nm['height'] / 2); pg.wait_for_timeout(400)
    fs = pg.locator('input[aria-label="Font size"]')
    check(fs.count() == 1, f'{name}: clicking the road name opens the text toolbar')
    if fs.count():
        fs.click(); [pg.keyboard.press('Backspace') for _ in range(4)]
        check(fs.input_value() == '', f'{name}: font size box can be cleared with Backspace')
        pg.keyboard.type('33'); pg.wait_for_timeout(300)
        check(fs.input_value() == '33', f'{name}: new font size can be typed')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.mouse.click(575, 420); pg.wait_for_timeout(300)
    n0 = pg.locator('#ov text', has_text='TEXT').count()
    pg.get_by_role('button', name='＋ Add text on this road').click(); pg.wait_for_timeout(500)
    check(pg.locator('#ov text', has_text='TEXT').count() == n0 + 1, f'{name}: extra text can be added on the road')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.mouse.click(700, 420); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Delete road').click(); pg.wait_for_timeout(300)
    check(pg.locator('#ov text', has_text='20 FEET ROAD').count() == 0, f'{name}: deleting the road removes its name')
    pg.get_by_role('button', name='Close boundary & road tools').click(); pg.wait_for_timeout(200)

def decor_check(pg, name):
    """Trees & cars: drag a tree, change its type, plant one, add and delete a car."""
    T = lambda: pg.locator('#ov g.trees use').count()
    C = lambda: pg.locator('#ov .map-cars > g').count()
    pg.get_by_role('button', name=re.compile('Trees & cars \\(move')).click(); pg.wait_for_timeout(300)
    n0, c0 = T(), C()
    h = pg.evaluate("""() => { const all = [...document.querySelectorAll('.dc-tree')]; for (const c of all) { const r = c.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (x > 400 && x < 1250 && y > 150 && y < 760 && document.elementFromPoint(x, y) === c) return [x, y, all.indexOf(c)]; } return null; }""")
    if h:
        x0 = pg.locator('.dc-tree').nth(h[2]).get_attribute('cx')
        pg.mouse.move(h[0], h[1]); pg.mouse.down()
        for k in range(1, 7): pg.mouse.move(h[0] + 5 * k, h[1] + 3 * k)
        pg.mouse.up(); pg.wait_for_timeout(300)
        check(pg.locator('.dc-tree').nth(h[2]).get_attribute('cx') != x0, f'{name}: a tree can be dragged to a new place')
        pg.get_by_role('button', name=re.compile('Coconut')).click(); pg.wait_for_timeout(200)
        check(pg.locator('#ov g.trees use[href="#tr-c"]').count() == 1, f'{name}: picked tree changes to a coconut tree')
        pg.get_by_role('button', name='Delete tree').click(); pg.wait_for_timeout(200)
        check(T() == n0 - 1, f'{name}: tree can be deleted')
    else:
        check(False, f'{name}: no tree to drag')
    pg.get_by_role('button', name=re.compile('Plant tree')).click(); pg.get_by_role('button', name=re.compile('Pine')).click()
    pg.mouse.click(700, 400); pg.wait_for_timeout(300)
    check(pg.locator('#ov g.trees use[href="#tr-pi"]').count() == 1, f'{name}: a pine tree can be planted')
    pg.get_by_role('button', name=re.compile('Add car')).click()
    pg.mouse.click(520, 300); pg.wait_for_timeout(100); pg.mouse.click(880, 300); pg.wait_for_timeout(300)
    check(C() == c0 + 1, f'{name}: a car can be added')
    pg.keyboard.press('Delete'); pg.wait_for_timeout(300)
    check(C() == c0, f'{name}: Delete removes the car')
    if c0:
        pg.locator('.decor-cars .x').first.click(); pg.wait_for_timeout(300)
        check(C() == c0 - 1, f'{name}: an existing car can be removed from the car list')
        pg.get_by_role('button', name='Remove all cars').click(); pg.wait_for_timeout(300)
        check(C() == 0, f'{name}: Remove all cars')
    pg.get_by_role('button', name=re.compile('Road lines')).click(); pg.wait_for_timeout(300)
    hd = pg.evaluate("""() => { const all = [...document.querySelectorAll('.dc-dashhit')]; for (const c of all) { const L = c.getTotalLength(); for (const f of [.3, .5, .7]) { const pt = c.getPointAtLength(L * f), m = c.getScreenCTM(), x = pt.x * m.a + pt.y * m.c + m.e, y = pt.x * m.b + pt.y * m.d + m.f; if (x > 400 && x < 1250 && y > 150 && y < 760 && document.elementFromPoint(x, y) === c) return [x, y, all.indexOf(c)]; } } return null; }""")
    if hd:
        d0 = pg.locator('#ov path.dash').nth(hd[2]).get_attribute('d')
        pg.mouse.click(hd[0], hd[1]); pg.wait_for_timeout(300)
        e = pg.locator('.dc-dash.on circle.sh-corner').first.bounding_box()
        x, y = e['x'] + e['width'] / 2, e['y'] + e['height'] / 2
        pg.mouse.move(x, y); pg.mouse.down()
        for k in range(1, 7): pg.mouse.move(x - 6 * k, y + 4 * k)
        pg.mouse.up(); pg.wait_for_timeout(300)
        check(pg.locator('#ov path.dash').nth(hd[2]).get_attribute('d') != d0, f'{name}: a road centre line can be extended by dragging its end')
    else:
        check(False, f'{name}: no road centre line to pick')
    pg.get_by_role('button', name='Close boundary & road tools').click(); pg.wait_for_timeout(200)

with sync_playwright() as p:
    browser = p.chromium.launch()
    # 1 + 2: renumbered map
    pg = browser.new_page(viewport={'width': 1366, 'height': 800})
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/*', route)
    pg.goto(BASE + '/test_renumbered/layout')
    pg.wait_for_timeout(3000)
    sold, free = plot_fill(pg, 3), plot_fill(pg, 1)
    check(sold is not None and sold != free, f'renumbered map: inventory 3 (painted "1") shows sold, inventory 1 (painted "3") does not [{sold} vs {free}]')
    open_admin(pg)
    titles = [t.text_content() for t in pg.locator('[data-enquiry-pin] title').all()]
    check(titles == ['Enquiry for Unit 1: Anitha'], f'renumbered map: pin on inventory 3 shown as Unit 1 {titles}')
    pg.get_by_role('button', name='Exit').click()
    pg.wait_for_timeout(600)
    open_admin(pg, first=False)
    check(pg.locator('[data-enquiry-pin]').count() == 1, 'renumbered map: pin comes back after Exit and reopening Admin Edit')
    dimension_check(pg, 'test_renumbered')
    check(not errors, f'renumbered map: no page errors {errors[:1]}')
    pg.close()
    # 3: every built-in map
    for m in BUILT_IN:
        pg = browser.new_page(viewport={'width': 1366, 'height': 800})
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.route('**/*', route)
        pg.goto(f'{BASE}/{m}/layout')
        pg.wait_for_timeout(3000)
        open_admin(pg)
        dimension_check(pg, m)
        shape_tools_check(pg, m)
        if m in ('velavan_nagar', 'grace_city'):
            decor_check(pg, m)
            text_tools_check(pg, m, '#ov text.road-name' if m == 'velavan_nagar' else '#ov text.road-label')
        check(not errors, f'{m}: no page errors {errors[:1]}')
        pg.close()
    # 4: Employee studio gets the same text tools
    pg = browser.new_page(viewport={'width': 1366, 'height': 800})
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.add_init_script("sessionStorage.setItem('maep_employee_token', 'emp-test-token')")
    pg.route('**/*', route)
    pg.goto(BASE + '/velavan_nagar/layout')
    pg.wait_for_timeout(3000)
    pg.get_by_role('button', name='Employee Edit').click()
    pg.wait_for_timeout(1200)
    check(pg.get_by_text('Employee studio').count() > 0, 'employee: Employee studio opens')
    text_tools_check(pg, 'employee velavan_nagar', '#ov text.road-name')
    check(not errors, f'employee: no page errors {errors[:1]}')
    pg.close()
    # 5: dimensions stay with their own plot (Grace City plots 15 / 16), and the whole-map clean-up
    def grace_with(x15):
        edits = {'dmAdd': [["28'6\"", 3311, 1428.5, 0], ["28'6\"", 3311, 1611.6, 0], ["40", 3357.4, 1520.1, 90], ["28'6\"", x15, 1427.9, 0], ["28'6\"", x15, 1612.2, 0], ["40", 3482.7, 1520.1, -90]]}
        def rt(r):
            if '/api/map-edits' in r.request.url and r.request.method == 'GET':
                return r.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'data': edits, 'updated_at': '2026-12-17T00:00:00Z'}))
            return route(r)
        pg = browser.new_page(viewport={'width': 1366, 'height': 800}); pg.route('**/*', rt)
        pg.goto(BASE + '/grace_city/layout'); pg.wait_for_timeout(3000); open_admin(pg)
        pg.get_by_role('button', name='Edit boundaries & roads').click(); pg.wait_for_timeout(300)
        pg.locator('.shape-snap input').uncheck()
        el = pg.locator('#ov path[data-id="16"]'); bb = el.bounding_box(); pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2)
        for _ in range(6): pg.mouse.wheel(0, -300); pg.wait_for_timeout(120)
        pg.wait_for_timeout(400)
        return pg, el
    def dims_in(pg, pid):
        return sorted(pg.evaluate("""id => { const b = document.querySelector('#ov path[data-id="'+id+'"]').getBoundingClientRect();
          return [...document.querySelectorAll('#ov text')].filter(t => !t.closest('.sh-ui') && /'/.test(t.textContent)).map(t => { const r = t.getBoundingClientRect(); return [t.textContent, r.x + r.width / 2, r.y + r.height / 2]; })
            .filter(([s, x, y]) => x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height).map(([s]) => s); }""", pid))
    pg, el = grace_with(3440.5)
    b16 = el.bounding_box(); pg.mouse.click(b16['x'] + b16['width'] / 2, b16['y'] + b16['height'] / 2); pg.wait_for_timeout(300)
    d15 = dims_in(pg, '15'); w15 = pg.locator('#ov path[data-id="15"]').bounding_box()['width']
    for dx in (w15 * 0.8, -w15 * 0.8):
        sd = pg.evaluate("() => { const l = [...document.querySelectorAll('.sh-side')].map(l => l.getBoundingClientRect()).filter(b => b.width < 2).sort((a, b) => b.x - a.x)[0]; return [l.x, l.y + l.height / 2]; }")
        pg.mouse.move(*sd); pg.mouse.down()
        for i in range(1, 11): pg.mouse.move(sd[0] + dx * i / 10, sd[1] + 1)
        pg.mouse.up(); pg.wait_for_timeout(400)
    check(len(d15) == 3 and dims_in(pg, '15') == d15, f'grace 15/16: dragging 16 over 15 and back leaves 15 its own dimensions {d15} -> {dims_in(pg, "15")}')
    pg.close()
    pg, el = grace_with(3364.8)
    pg.get_by_role('button', name='🧹 Fix misplaced dimensions (whole map)').click(); pg.wait_for_timeout(500)
    check(len(dims_in(pg, '15')) == 3 and len(dims_in(pg, '16')) == 3, f'grace 15/16: clean-up gives 15 back its two 28\'6" dimensions ({dims_in(pg, "15")} / {dims_in(pg, "16")})')
    pg.close()
    browser.close()

print(f'\n{len(failures)} failed' if failures else '\nAll map checks passed')
sys.exit(1 if failures else 0)
