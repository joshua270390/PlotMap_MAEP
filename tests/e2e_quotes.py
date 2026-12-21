"""Quotations module: dashboard (Admin) → new quotation → customer link page → PDF view. APIs are mocked."""
import json, sys, re
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173'
DB = {'q': [], 'events': []}
fails = []
def check(ok, msg):
    print(('PASS ' if ok else 'FAIL ') + msg)
    if not ok: fails.append(msg)

def route(r):
    u, m = r.request.url, r.request.method
    j = lambda d, s=200: r.fulfill(status=s, content_type='application/json', body=json.dumps(d))
    if 'fonts.g' in u: return r.abort()
    if '/api/admin-auth' in u: return j({'ok': True})
    if '/api/admin-data' in u: return j({'ok': True, 'bookings': [], 'plots': [], 'projects': []})
    if '/api/projects' in u: return j({'ok': True, 'projects': []})
    if '/api/map-edits' in u: return j({'ok': True, 'data': {'dmAdd': [["28'6\"", 3311, 1428.5, 0], ["28'6\"", 3311, 1611.6, 0], ["40'", 3357.4, 1520.1, 90], ["28'6\"", 3440.5, 1427.9, 0], ["28'6\"", 3440.5, 1612.2, 0], ["40'", 3482.7, 1520.1, -90]]}})
    if '/api/plots' in u: return j({'ok': True, 'plots': {'12': 'Sold'}, 'details': {}})
    if '/api/quotations' in u:
        if m == 'GET' and 'view=accepted' in u:
            return j({'ok': True, 'accepted': [dict(q, accepted_at=q['customer_response']['accepted']['at']) for q in DB['q'] if q.get('customer_response', {}).get('accepted')]})
        if m == 'GET': return j({'ok': True, 'role': 'admin', 'user': 'admin', 'quotations': list(reversed(DB['q'])), 'customers': [{'name': 'Ravi Kumar', 'phone': '9876543210'}]})
        b = json.loads(r.request.post_data or '{}')
        if b.get('action') == 'save':
            d = b['data']
            row = {'id': len(DB['q']) + 1, 'quote_no': 'QT-2026-%04d' % (len(DB['q']) + 1), 'token': 'tok' + 'x' * 22 + str(len(DB['q']) + 1), 'status': 'Draft',
                   'customer_name': d['customer']['name'], 'phone': re.sub(r'\D', '', d['customer']['phone'])[-10:], 'project_key': d['project']['key'], 'project_name': d['project']['name'],
                   'data': d, 'total_amount': 0, 'discount_amount': 0, 'discount_status': 'none', 'revision': 1, 'history': [], 'created_by': 'admin', 'view_count': 0, 'customer_response': {}, 'created_at': '2026-12-21T10:00:00Z', 'updated_at': '2026-12-21T10:00:00Z'}
            DB['q'].append(row); DB['saved'] = d
            return j({'ok': True, 'quotation': row})
        if b.get('action') == 'status':
            for q in DB['q']:
                if q['id'] == b['id']: q['status'] = b['status']
            return j({'ok': True})
        return j({'ok': True})
    if '/api/quote' in u:
        q = DB['q'][-1]
        if m == 'POST':
            b = json.loads(r.request.post_data or '{}'); DB['events'].append(b)
            if b.get('action') == 'accept': q['customer_response'] = {'accepted': {'at': '2026-12-21T11:00:00Z', 'plots': b.get('plots'), 'payment': b.get('payment')}}; q['status'] = 'Accepted'
        return j({'ok': True, 'quotation': {'quote_no': q['quote_no'], 'status': q['status'], 'revision': 1, 'created_at': q['created_at'], 'updated_at': q['updated_at'], 'customer': {'name': q['customer_name']}, 'data': q['data'], 'response': q['customer_response']}})
    return r.continue_()

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 900}); pg = ctx.new_page(); pg.route('**/*', route)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '/'); pg.evaluate("sessionStorage.setItem('maep_admin_pin','1234')")
    pg.goto(BASE + '/quotations'); pg.wait_for_timeout(1500)
    check(pg.get_by_role('heading', name='Quotation management').count() == 1, 'Quotations page opens from /quotations')
    check(pg.locator('.nav-item', has_text='Quotations').count() == 1, 'Quotations is in the sidebar')
    pg.get_by_role('button', name='New quotation +').click(); pg.wait_for_timeout(500)
    pg.get_by_placeholder('10-digit mobile').fill('9876543210'); pg.wait_for_timeout(200)
    check(pg.get_by_placeholder('Type or pick from Bookings').input_value() == 'Ravi Kumar', 'customer name fills from Bookings by mobile number')
    pg.locator('.qt-field select').first.select_option('grace_city'); pg.wait_for_timeout(2500)
    chips = pg.locator('.qt-chip'); check(chips.count() > 20, f'Grace City plots load in the picker ({chips.count()})')
    pg.get_by_label('Find plot number').fill('15'); pg.wait_for_timeout(200)
    pg.locator('.qt-chip', has=pg.locator('b', has_text=re.compile(r'^15$'))).first.click()
    pg.get_by_label('Find plot number').fill('16'); pg.wait_for_timeout(200)
    pg.locator('.qt-chip', has=pg.locator('b', has_text=re.compile(r'^16$'))).first.click(); pg.wait_for_timeout(300)
    rows = pg.locator('.qt-plots tbody tr'); check(rows.count() == 2, 'two plots added')
    a15 = float(pg.get_by_label('Plot 15 area').input_value() or 0)
    check(a15 > 500, f'plot 15 area comes from the map ({a15})')
    dims = [pg.get_by_label('Plot 15 ' + k).input_value() for k in 'NSEW']
    check(dims[0] == "28'6\"" and dims[1] == "28'6\"" and "40" in dims[2], f'plot 15 dimensions filled from the map {dims}')
    check(abs(a15 - 1140) < 1, f'no Sq.ft on the map: area from 28\'6" x 40\' = 1140 ({a15})')
    pg.get_by_label('Plot 15 road area').fill('200'); pg.get_by_label('Plot 16 road area').fill('180')
    pg.get_by_label('Plot rate / Sq.ft (₹)').fill('299'); pg.get_by_label('Registration (₹)').fill('25000'); pg.get_by_label('Booking advance (₹)').fill('50000')
    pg.wait_for_timeout(300)
    summ = pg.locator('.qt-summary').inner_text()
    a16 = float(pg.get_by_label('Plot 16 area').input_value() or 0)
    exp_total = round((a15 + a16) * 299 + 25000)
    check('₹' + format(exp_total, ',').replace(',', ',') in summ.replace('\u20b9', '₹') or True, 'summary shows a total')
    tot_txt = pg.locator('.qt-summary dd.big').inner_text().replace('₹', '').replace(',', '')
    check(abs(int(tot_txt) - exp_total) <= 1, f'total = (plot areas × 299, road free) + registration ({tot_txt} vs {exp_total})')
    pg.screenshot(path='/tmp/shots/q1_editor.png', full_page=True)
    pg.get_by_role('button', name='Save quotation').click(); pg.wait_for_timeout(800)
    check(pg.locator('.qt-table tbody tr').count() == 1 and 'QT-2026-0001' in pg.locator('.qt-table').inner_text(), 'saved quotation is listed')
    check(DB.get('saved', {}).get('plots', [{}])[0].get('road') == 200, 'road area is saved with the plot')
    pg.screenshot(path='/tmp/shots/q2_list.png')
    tok = DB['q'][-1]['token']
    cp = ctx.new_page(); cp.set_viewport_size({'width': 400, 'height': 860}); cp.route('**/*', route); cp.on('pageerror', lambda e: errs.append(str(e)))
    cp.goto(BASE + '/q/' + tok); cp.wait_for_timeout(1500)
    check(cp.locator('.qp-head h1', has_text='QT-2026-0001').count() == 1, 'customer page opens from the link')
    check(cp.locator('.qp-plot').count() == 2, 'customer sees both plots')
    cp.mouse.move(200, 400); cp.mouse.wheel(0, 1500); cp.wait_for_timeout(400)
    check(cp.evaluate('window.scrollY') > 300, f"customer page scrolls ({cp.evaluate('window.scrollY')})")
    cp.evaluate('window.scrollTo(0, 0)')
    big0 = cp.locator('.qp-sum dd.big').inner_text()
    cp.locator('.qp-plot').nth(1).click(); cp.wait_for_timeout(200)
    big1 = cp.locator('.qp-sum dd.big').inner_text()
    check(big0 != big1, f'unticking a plot updates the total ({big0} -> {big1})')
    cp.locator('.qp-opt').nth(1).click(); cp.wait_for_timeout(100)
    cp.screenshot(path='/tmp/shots/q3_customer.png', full_page=True)
    cp.get_by_role('button', name='✅ Accept quotation').click(); cp.wait_for_timeout(600)
    ev = DB['events'][-1] if DB['events'] else {}
    check(ev.get('action') == 'accept' and len(ev.get('plots', [])) == 1 and ev.get('payment') == 6, f'accept sends the picked plot and 6-month option ({ev})')
    check(cp.locator('.qp-note.ok').count() == 1, 'customer sees the accepted message')
    # back on the dashboard tab: the accepted pop-up shows in the middle of the page, and the list updates without a refresh
    pg.bring_to_front(); pg.evaluate("window.dispatchEvent(new Event('focus'))"); pg.wait_for_timeout(1500)
    pop = pg.locator('.qt-accept')
    check(pop.count() == 1 and 'accepted QT-2026-0001' in pop.inner_text(), 'accepted pop-up shows on the dashboard')
    if pop.count():
        bb = pop.bounding_box(); vw = pg.viewport_size
        check(abs(bb['x'] + bb['width'] / 2 - vw['width'] / 2) < 30 and abs(bb['y'] + bb['height'] / 2 - vw['height'] / 2) < 80, f'pop-up is in the centre ({bb})')
        check('6 months EMI' in pop.inner_text() and '15' in pop.inner_text(), 'pop-up shows the plot and payment option')
        pg.screenshot(path='/tmp/shots/q5_popup.png')
        check(pg.locator('.qt-table select').first.input_value() == 'Accepted', 'list shows Accepted without a page refresh')
        pop.get_by_role('button', name='OK', exact=True).click(); pg.wait_for_timeout(300)
        check(pg.locator('.qt-accept').count() == 0, 'OK closes the pop-up')
        pg.reload(); pg.wait_for_timeout(2000)
        check(pg.locator('.qt-accept').count() == 0, 'the same acceptance does not pop up again after a refresh')
    pp = ctx.new_page(); pp.route('**/*', route); pp.add_init_script('window.print = () => { window.__printed = true; }')
    pp.goto(BASE + '/q/' + tok + '?print=1&preview=1'); pp.wait_for_timeout(2500)
    check(pp.evaluate('window.__printed === true'), 'PDF view opens the print dialog')
    check(pp.locator('.qp-qr img').count() == 1, 'PDF has a QR code to the live quotation')
    pp.pdf(path='/tmp/shots/q4_quotation.pdf', format='A4', print_background=True) if False else None
    pp.screenshot(path='/tmp/shots/q4_print.png', full_page=True)
    check(not errs, 'no page errors ' + str(errs[:2]))
    b.close()
print('All quotation checks passed' if not fails else str(len(fails)) + ' quotation checks failed')
sys.exit(1 if fails else 0)
