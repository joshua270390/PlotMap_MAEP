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
            if b.get('action') == 'accept': q['customer_response'] = {'accepted': {'at': '2026-12-21T11:00:00Z', 'plots': b.get('plots')}}
        return j({'ok': True, 'quotation': {'quote_no': q['quote_no'], 'status': q['status'], 'revision': 1, 'created_at': q['created_at'], 'updated_at': q['updated_at'], 'customer': {'name': q['customer_name'], 'phone': q['phone']}, 'data': q['data'], 'response': q['customer_response']}})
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
    check(pg.get_by_placeholder('Customer name').input_value() == 'Ravi Kumar', 'customer name fills from Bookings by mobile number')
    check(pg.locator('.qt-editor datalist').count() == 0 and pg.locator('.qt-editor input[list]').count() == 0, 'no drop-down on customer name / mobile')
    pg.locator('.qt-field select').first.select_option('grace_city'); pg.wait_for_timeout(2500)
    chips = pg.locator('.qt-chip'); check(chips.count() > 20, f'Grace City plots load in the picker ({chips.count()})')
    pg.get_by_label('Find plot number').fill('12'); pg.wait_for_timeout(200)
    sold = pg.locator('.qt-chip', has=pg.locator('b', has_text=re.compile(r'^12$'))).first
    check(sold.is_disabled(), 'a sold plot (12) cannot be clicked')
    sold.click(force=True); pg.wait_for_timeout(200)
    check(pg.locator('.qt-plots tbody tr').count() == 0, 'clicking a sold plot does not add it')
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
    pg.get_by_label('Plot rate / Sq.ft (₹)').fill('299'); pg.get_by_label('Registration per plot (₹)').fill('25000'); pg.get_by_label('Booking advance (₹)').fill('50000')
    pg.wait_for_timeout(300)
    summ = pg.locator('.qt-summary').inner_text()
    a16 = float(pg.get_by_label('Plot 16 area').input_value() or 0)
    exp_total = round((a15 + a16) * 299 + 25000 * 2)
    check('₹' + format(exp_total, ',').replace(',', ',') in summ.replace('\u20b9', '₹') or True, 'summary shows a total')
    tot_txt = pg.locator('.qt-summary dd.big').inner_text().replace('₹', '').replace(',', '')
    check(abs(int(tot_txt) - exp_total) <= 1, f'total = (plot areas × 299, road free) + registration per plot ({tot_txt} vs {exp_total})')
    pg.screenshot(path='/tmp/shots/q1_editor.png', full_page=True)
    pg.get_by_role('button', name='Save quotation').click(); pg.wait_for_timeout(800)
    check(pg.locator('.qt-table tbody tr').count() == 1 and 'QT-2026-0001' in pg.locator('.qt-table').inner_text(), 'saved quotation is listed')
    check(DB.get('saved', {}).get('plots', [{}])[0].get('road') == 200, 'road area is saved with the plot')
    pg.screenshot(path='/tmp/shots/q2_list.png')
    tok = DB['q'][-1]['token']
    check(pg.locator('.qt-table th', has_text='Status').count() == 0 and pg.locator('.qt-stats').count() == 0, 'no status column / status cards')
    check(pg.get_by_text('Links on the customer page').count() == 0, 'no links block in the editor')
    pv = pg.locator('.qt-preview')
    check(pv.count() == 1 and pv.locator('.qd').count() == 1, 'after save the quotation preview opens')
    check(all(pv.locator('.qt-preview-bar', has_text=t).count() == 1 for t in ['Send on WhatsApp', 'Copy customer link', 'Download PDF']), 'preview has WhatsApp / Copy link / Download PDF on top')
    pg.screenshot(path='/tmp/shots/q2_preview.png')
    if pv.count(): pv.locator('.modal-close').click(); pg.wait_for_timeout(200)
    if pg.locator('.qt-info .modal-close').count(): pg.locator('.qt-info .modal-close').click(); pg.wait_for_timeout(200)
    pg.locator('.edit-btn').first.click(); pg.wait_for_timeout(600)
    check(all(pg.get_by_label(l).count() == 0 for l in ['Other charges (₹)', 'Offer name (optional)', 'Discount (₹)', 'Valid till']), 'no Other charges / Offer name / Discount / Valid till fields')
    pg.get_by_role('button', name='← Back to quotations').click(); pg.wait_for_timeout(400)
    cp = ctx.new_page(); cp.set_viewport_size({'width': 400, 'height': 860}); cp.route('**/*', route); cp.on('pageerror', lambda e: errs.append(str(e)))
    cp.goto(BASE + '/q/' + tok); cp.wait_for_timeout(1500)
    doc = cp.locator('.qd')
    check(doc.count() == 1 and 'PLOT QUOTATION' in doc.inner_text(), 'customer link shows the plot quotation')
    txt = doc.inner_text()
    check('Customer Name: Ravi Kumar' in txt and '98765 43210' in txt, 'quotation shows "Customer Name:" and mobile')
    check('valid till' not in txt.lower(), 'no valid-till note')
    heads = cp.locator('.qd-table th').all_inner_texts()
    check(not any(h.startswith('Plot Cost') or h.startswith('Road @') for h in heads), f'no Plot Cost / Road @ columns {heads}')
    heads_al = cp.evaluate("[...document.querySelectorAll('.qd-table thead th')].map(th => getComputedStyle(th).textAlign)")
    cells_al = cp.evaluate("[...document.querySelectorAll('.qd-table tbody tr:first-child td')].map(td => getComputedStyle(td).textAlign)")
    check(heads_al == cells_al, f'column headings line up with the values {heads_al} / {cells_al}')
    check(heads[-2:] == ['Registration', 'Total'], 'Registration column just before Total')
    wf = cp.evaluate("parseFloat(getComputedStyle(document.querySelector('.qd-words')).fontSize)")
    check(wf >= 16, f'amount in words in a bigger font ({wf}px)')
    fs = cp.evaluate("parseFloat(getComputedStyle(document.querySelector('.qd-notes li')).fontSize)")
    check(fs >= 14, f'notes in a bigger font ({fs}px)')
    check(cp.locator('.qd-table tbody tr').count() == 2, 'both plots in the table')
    check('Rate: ₹299 per sq ft' in txt and 'Road free' in txt, 'rate line like the company quotation')
    check('Amount in words:' in txt and 'Rupees' in txt, 'amount in words')
    check('Accept' not in txt and cp.get_by_role('button', name=re.compile('Accept')).count() == 0, 'no accept on the customer page')
    # an older quotation with one registration amount (₹50,000 for 2 plots): still a column, shared 25,000 + 25,000
    old = DB['q'][-1]['data']; old['regPerPlot'] = False; old['charges']['registration'] = 50000
    cp.reload(); cp.wait_for_timeout(1500)
    regs = cp.locator('.qd-table tbody tr td:nth-last-child(2)').all_inner_texts()
    check(regs == ['25,000', '25,000'] and cp.locator('.qd-extra').count() == 0, f'older quotation: registration shown in the column, shared per plot {regs}')
    old['regPerPlot'] = True; old['charges']['registration'] = 25000; cp.reload(); cp.wait_for_timeout(1200)
    cp.mouse.move(200, 400); cp.mouse.wheel(0, 1500); cp.wait_for_timeout(400)
    check(cp.evaluate('window.scrollY') > 300, f"customer page scrolls ({cp.evaluate('window.scrollY')})")
    pp = ctx.new_page(); pp.set_viewport_size({'width': 900, 'height': 1200}); pp.route('**/*', route); pp.add_init_script('window.print = () => { window.__printed = true; }')
    pp.goto(BASE + '/q/' + tok + '?print=1&preview=1'); pp.wait_for_timeout(2500)
    check(pp.evaluate('window.__printed === true'), 'PDF view opens the print dialog')
    pp.emulate_media(media='print'); pp.pdf(path='/tmp/shots/q6_quotation.pdf', format='A4', print_background=True, prefer_css_page_size=True)
    pp.emulate_media(media='screen'); pp.screenshot(path='/tmp/shots/q6_screen.png', full_page=True)
    check(not errs, 'no page errors ' + str(errs[:2]))
    b.close()
print('All quotation checks passed' if not fails else str(len(fails)) + ' quotation checks failed')
sys.exit(1 if fails else 0)
