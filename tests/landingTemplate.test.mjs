import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptContent } from '../src/landingTemplateAdapt.js';

const page = {
  mode: 'advanced',
  advanced: { project: 'x', css: '.a{}', html: '<h1>Velavan Nagar</h1><p>Kallikudi, Madurai</p><a href="/velavan_nagar/layout">View Layout</a><a href="/velavan_nagar">Home</a><img src="https://x.supabase.co/storage/v1/object/public/landing-media/velavan_nagar/a.jpg"><form data-project="Velavan Nagar"></form><b>VELAVAN NAGAR</b>' },
  builder: { rows: [{ cta: { href: '/velavan_nagar/layout', label: 'View Velavan Nagar' } }] },
};
const pairs = [['Velavan Nagar', 'Grace City'], ['Kallikudi, Madurai', 'Chennampatti, Madurai'], ['/velavan_nagar/layout', '/grace_city/layout'], ['/velavan_nagar', '/grace_city'], ['', '']];

test('names, location and links are swapped; photo addresses are kept', () => {
  const out = adaptContent(page, pairs);
  const h = out.advanced.html;
  assert.ok(h.includes('<h1>Grace City</h1>'));
  assert.ok(h.includes('Chennampatti, Madurai'));
  assert.ok(h.includes('href="/grace_city/layout"') && h.includes('href="/grace_city"'));
  assert.ok(h.includes('landing-media/velavan_nagar/a.jpg'), 'uploaded photo URL must not change');
  assert.ok(h.includes('data-project="Grace City"') && h.includes('GRACE CITY'));
  assert.equal(out.builder.rows[0].cta.href, '/grace_city/layout');
  assert.equal(out.builder.rows[0].cta.label, 'View Grace City');
  assert.equal(out.advanced.project, undefined);
  assert.equal(page.advanced.html.includes('Velavan Nagar'), true, 'template itself is not changed');
});
