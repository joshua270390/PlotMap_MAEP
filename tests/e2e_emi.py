"""EMI page: one row per customer (same name + mobile), combined plan, payment proof upload. APIs are mocked."""
import json, sys, base64
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173'
fails = []; posts = []
def check(ok, msg):
    print(('PASS ' if ok else 'FAIL ') + msg)
    if not ok: fails.append(msg)
plots = [{'id': 1000 + n, 'project_id': 1, 'plot_number': str(n), 'status': 'Booked'} for n in (36, 37, 38, 39, 45)]
bk = lambda n, name, ph, i: {'id': i, 'project_id': 1, 'plot_id': 1000 + n, 'customer_name': name, 'phone': ph, 'status': 'Booked'}
DB = {'plans': [{'id': 7, 'project_id': 1, 'plot_id': 1039, 'plot_ids': [], 'booking_id': 4, 'customer_name': 'SARAVANAKUMAR P', 'phone': '9626554229', 'total_amount': 1052480, 'advance_amount': 0, 'emi_amount': 87706, 'months': 12, 'first_due': '2026-12-28', 'notes': ''}],
      'payments': [{'id': 1, 'plan_id': 7, 'amount': 25000, 'paid_on': '2026-12-28', 'mode': 'UPI', 'reference': '', 'note': '', 'receipt_no': 'MAEP/2026-27/00009', 'proof_path': ''}]}
def route(r):
    u, m = r.request.url, r.request.method
    j = lambda d, s=200: r.fulfill(status=s, content_type='application/json', body=json.dumps(d))
    if 'fonts.g' in u: return r.abort()
    if '/api/admin-auth' in u: return j({'ok': True})
    if '/api/projects' in u: return j({'ok': True, 'projects': []})
    if '/api/map-edits' in u: return j({'ok': True, 'data': {}})
    if '/api/emi' in u:
        if m == 'GET':
            return j({'ok': True, 'bookings': [bk(36, 'SARAVANAKUMAR P', '9626554229', 1), bk(37, 'SARAVANAKUMAR P', '9626554229', 2), bk(38, 'SARAVANAKUMAR P', '9626554229', 3), bk(39, 'SARAVANAKUMAR P', '9626554229', 4), bk(45, 'Dinesh', '9000000001', 5)],
                      'plots': plots, 'plans': DB['plans'], 'payments': DB['payments'], 'accounts': []})
        b = json.loads(r.request.post_data or '{}'); posts.append(b)
        if b['action'] == 'save-plan':
            p = DB['plans'][0]; p.update({k: b[k] for k in ('total_amount', 'months', 'emi_amount')}); p['plot_ids'] = b['plot_ids']; p['total_area_sqft'] = float(b.get('total_area_sqft') or 0); p['registration_amount'] = float(b.get('registration_amount') or 0)
            return j({'ok': True, 'plan': p})
        if b['action'] == 'add-payment':
            x = {'id': 2, 'plan_id': 7, 'amount': float(b['amount']), 'paid_on': b['paid_on'], 'mode': b['mode'], 'reference': '', 'note': '', 'receipt_no': 'MAEP/2026-27/00010', 'proof_path': 'plan-7/x.png' if b.get('proof') else ''}
            DB['payments'].append(x); return j({'ok': True, 'payment': x, 'proofError': ''})
        if b['action'] == 'upload-proof':
            DB['payments'][0]['proof_path'] = 'plan-7/old.png'; return j({'ok': True, 'payment': DB['payments'][0]})
        return j({'ok': True})
    return r.continue_()
png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1366, 'height': 900}); pg = ctx.new_page(); pg.route('**/*', route)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '/'); pg.evaluate("sessionStorage.setItem('maep_admin_pin','1234')")
    pg.goto(BASE + '/emi'); pg.wait_for_timeout(2500)
    rows = pg.locator('.emi-table tbody tr')
    sar = pg.locator('.emi-table tbody tr', has_text='SARAVANAKUMAR P')
    check(sar.count() == 1, f'Saravanakumar shows as one row ({sar.count()})')
    check('Units 36, 37, 38, 39' in sar.first.inner_text(), 'the row lists all 4 units')
    check(rows.count() == 2, f'2 customer rows in all ({rows.count()})')
    sar.get_by_role('button', name='Open').click(); pg.wait_for_timeout(500)
    d = pg.locator('.emi-drawer')
    check('Units 36, 37, 38' in d.inner_text() and 'not in this EMI plan yet' in d.inner_text(), 'drawer says units 36-38 are not in the plan yet')
    ins = d.locator('.emi-card').filter(has_text='Record payment')
    names = [t for t in ins.locator('label, button').all_inner_texts()]
    i_proof = next(i for i, t in enumerate(names) if t.startswith('Payment proof')); i_save = next(i for i, t in enumerate(names) if 'Save & make receipt' in t)
    check(i_proof < i_save, 'Payment proof upload is above Save & make receipt')
    d.get_by_role('button', name='Edit plan').click(); pg.wait_for_timeout(200)
    check(d.get_by_text('Total value of 4 plots').count() == 1, 'plan form asks for the total value of 4 plots')
    d.get_by_label('Total area (sq ft)').fill('3520'); d.get_by_label('Registration charges (₹)').fill('100000')
    check('Rate ₹299 per sq ft' in d.inner_text(), 'plan form shows the rate per sq ft')
    d.get_by_role('button', name='Save plan').click(); pg.wait_for_timeout(800)
    sp = [x for x in posts if x['action'] == 'save-plan']
    check(sp and sp[-1].get('id') == 7 and sorted(sp[-1]['plot_ids']) == [1036, 1037, 1038, 1039] and sp[-1]['plot_id'] == 1039, 'save-plan updates plan 7 with all 4 plots')
    d = pg.locator('.emi-drawer')
    check('not in this EMI plan yet' not in d.inner_text(), 'after saving, all units are in the plan')
    pg.on('popup', lambda pop: None)
    d.locator('.emi-proof input[type=file]').set_input_files({'name': 'upi.png', 'mimeType': 'image/png', 'buffer': png})
    pg.wait_for_timeout(300)
    check('upi.png' in d.inner_text(), 'chosen proof file is shown')
    with pg.expect_popup() as pop: d.get_by_role('button', name='Save & make receipt').click()
    rec = pop.value; rec.wait_for_load_state(); pg.wait_for_timeout(500)
    ap = [x for x in posts if x['action'] == 'add-payment'][-1]
    check(ap.get('proof', {}).get('name') == 'upi.png' and ap['proof']['type'] == 'image/png' and ap['proof']['data'], 'payment is sent with the proof file')
    rec.wait_for_selector('a#dl:not([aria-disabled])', timeout=20000)
    check(rec.locator('text=Print / Save as PDF').count() == 0, 'no Print / Save as PDF button on the receipt')
    with rec.expect_download() as dl: rec.locator('a#dl').click()
    path = '/tmp/emi_receipt.pdf'; dl.value.save_as(path)
    import subprocess, shutil
    raw = open(path, 'rb').read()
    check(dl.value.suggested_filename.endswith('.pdf') and raw[:5] == b'%PDF-' and len(raw) > 20000, 'Download PDF saves a real PDF file')
    if shutil.which('pdftotext'):  # text checks only where poppler is installed
        txt = subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, text=True).stdout
        check('36, 37, 38 & 39' in txt and 'PAYMENT RECEIPT' in txt and 'MAEP/2026-27/00010' in txt, 'receipt PDF lists all 4 units and the receipt no.')
        check('87,706' in txt and 'Balance payable' in txt and 'DUBAI OFFICE' in txt, 'PDF has amounts, balance and both offices')
        check('3,520 sq ft' in txt and 'per sq ft' not in txt and '1,00,000' in txt and '11,52,480' in txt and '10,39,774' in txt, 'PDF shows total area (no rate), registration, total amount and balance')
    pg.wait_for_timeout(500)
    check(d.get_by_role('button', name='Proof').count() >= 1, 'saved receipt has a Proof button')
    d.locator('.emi-upload input').first.set_input_files({'name': 'old.png', 'mimeType': 'image/png', 'buffer': png}); pg.wait_for_timeout(800)
    check(any(x['action'] == 'upload-proof' and x['payment_id'] == 1 for x in posts), 'proof can be added to an old receipt')
    check(not errs, 'no page errors ' + str(errs[:2]))
    pg.screenshot(path='/tmp/emi_drawer.png')
    b.close()
sys.exit(1 if fails else 0)
