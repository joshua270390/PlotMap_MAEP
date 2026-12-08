import test from 'node:test';
import assert from 'node:assert/strict';
import { menuItemsHtml, menuHtml, MENU_DEFAULT_ITEMS } from '../src/maepWidgets.js';

test('flat items become nested sub menus (WordPress style)', () => {
  const html = menuItemsHtml([
    { label: 'Home', href: '/', depth: 0 },
    { label: 'Projects', href: '#p', depth: 0 },
    { label: 'Grace City', href: '/grace_city', depth: 1 },
    { label: 'Phase 1', href: '#', depth: 2 },
    { label: 'Contact', href: 'tel:+918838286576', depth: 0, newTab: true },
  ]);
  assert.equal((html.match(/<ul/g) || []).length, 3);
  assert.match(html, /<li class="maep-mi maep-has-sub"[^>]*><a href="#p"[^>]*>Projects<\/a><ul class="maep-sub"/);
  assert.match(html, /Grace City<\/a><ul class="maep-sub"[^>]*><li class="maep-mi"[^>]*><a href="#"[^>]*>Phase 1/);
  assert.match(html, /href="tel:\+918838286576" target="_blank" rel="noopener"/);
});

test('a sub item can never skip a level or go deeper than 3 levels', () => {
  const html = menuItemsHtml([{ label: 'A', depth: 2 }, { label: 'B', depth: 5 }, { label: 'C', depth: 9 }, { label: 'D', depth: 9 }]);
  // A is forced to the top level, B under A, C under B, D stays at level 3 (sibling of C).
  assert.equal((html.match(/<ul/g) || []).length, 3);
  assert.match(html, />C<\/a><\/li><li class="maep-mi"[^>]*><a[^>]*>D</);
});

test('labels and links are escaped; default menu has a drop-down', () => {
  const html = menuItemsHtml([{ label: '<b>x</b>', href: '"><script>', depth: 0 }]);
  assert.ok(!html.includes('<b>x</b>') && !html.includes('"><script>'));
  assert.match(menuHtml(MENU_DEFAULT_ITEMS), /maep-has-sub/);
  assert.match(menuHtml(), /maep-menu-toggle/);
});
