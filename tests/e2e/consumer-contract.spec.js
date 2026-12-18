import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { consumerSemanticContract } from '../helpers/consumer-semantic-contract.mjs';
const baseline = JSON.parse(readFileSync('tests/fixtures/consumer-contract-baseline.json', 'utf8'));
const fixture = scenario => `/tests/fixtures/consumer-contract.html?scenario=${scenario}`;

for (const scenario of Object.keys(baseline.dom)) {
  test(`${scenario}: real consumer retains baseline semantics`, async ({ page }) => {
    // Pure parsed DOM before controllers upgrade it; interaction tests below load
    // the local fixture shell and actual global.js separately.
    await page.goto(`${fixture(scenario)}&runtime=0`);
    if (['collection-preferred', 'collection-fallback', 'collection-relevance'].includes(scenario)) {
      const collection = page.locator('.lemoon-plp');
      const facetRoot = collection.locator('[data-hidden-filter-params]');
      const nativeFilters = await collection.getAttribute('data-native-frame-filters');
      expect(JSON.parse(nativeFilters)).toEqual({ shape: null, material: null });
      const hiddenFilters = (await facetRoot.getAttribute('data-hidden-filter-params')).split(',');
      expect(hiddenFilters.pop()).toBe('filter.v.t.shopify.lens-type');

      // Assert the new filter metadata above, then compare the rest to the original baseline.
      await collection.evaluate(node => node.removeAttribute('data-native-frame-filters'));
      await facetRoot.evaluate((node, filters) => node.setAttribute('data-hidden-filter-params', filters), hiddenFilters.join(','));
    }
    expect(await page.locator('body').evaluate(consumerSemanticContract)).toEqual(baseline.dom[scenario]);
  });
}

for (const scenario of ['facets-horizontal', 'facets-drawer', 'facets-vertical', 'collection-preferred', 'collection-fallback', 'collection-relevance']) {
  test(`${scenario}: native sort identity, FormData and bubbling survive`, async ({ page }) => {
    const response = await page.goto(fixture(scenario));
    expect(response.status()).toBe(200);
    const selects = page.locator('select[name="sort_by"]');
    expect(await selects.count()).toBeGreaterThan(0);
    for (const select of await selects.all()) {
      const before = await select.evaluate(node => ({ id: node.id, description: node.getAttribute('aria-describedby'), form: node.form?.id, labelled: Boolean(node.getAttribute('aria-label') || node.labels?.length), value: node.value }));
      expect(before.description).toBe('a11y-refresh-page-message');
      expect(before.labelled).toBe(true);
      const value = scenario.startsWith('collection') ? 'price-ascending' : 'manual';
      await select.selectOption(value, { force: true });
      expect(await select.evaluate(node => new FormData(node.form).get('sort_by'))).toBe(value);
      await expect(page.locator('body')).toHaveAttribute('data-fixture-changed', 'sort_by');
      expect(await select.getAttribute('id')).toBe(before.id);
    }
  });
}

for (const scenario of ['slider-collection', 'slider-blog', 'slider-multicolumn']) {
  test(`${scenario}: actual Dawn controller updates counter and button states`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(fixture(scenario));
    const slider = page.locator('slider-component');
    const previous = slider.locator('button[name="previous"]'), next = slider.locator('button[name="next"]');
    await expect(previous).toBeDisabled();
    await expect(next).toBeEnabled();
    await expect(slider.locator('.slider-counter--current')).toHaveText('1');
    await expect(slider.locator('.slider-counter--total')).toHaveText('4');
    await next.click();
    await expect(slider.locator('.slider-counter--current')).toHaveText('2');
    await expect(previous).toBeEnabled();
    await previous.click();
    await expect(slider.locator('.slider-counter--current')).toHaveText('1');
    await expect(previous).toBeDisabled();
  });
}

test('password and default social consumers keep distinct configured orders and accessible labels', async ({ page }) => {
  for (const scenario of ['password-social', 'default-social']) {
    await page.goto(fixture(scenario));
    const links = page.locator('ul.list-social a');
    expect(await links.count()).toBe(9);
    const order = await links.evaluateAll(nodes => nodes.map(node => new URL(node.href).pathname.slice(1)));
    expect(order).toEqual(scenario === 'password-social' ? ['twitter', 'facebook', 'pinterest', 'instagram', 'tiktok', 'tumblr', 'snapchat', 'youtube', 'vimeo'] : ['facebook', 'instagram', 'youtube', 'tiktok', 'twitter', 'pinterest', 'snapchat', 'tumblr', 'vimeo']);
    for (const link of await links.all()) await expect(link).toHaveAccessibleName(/\S/);
  }
});

for (const width of [390, 750, 1440]) {
  test(`editorial consumers retain baseline viewport widths at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    for (const scenario of ['about', 'service-benefits', 'service-operations', 'crystal']) {
      await page.goto(fixture(scenario));
      // Services already overflow to424px at390 in the base offline fixture.
      // Preserve this known limitation without calling the extraction a reflow fix.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(baseline.reflow[width][scenario]);
      await expect(page.locator('h1,h2').first()).toBeVisible();
    }
  });
}

test('rendered volume tiers drive the real price-per-item controller as quantity changes', async ({ page }) => {
  await page.goto(fixture('price-controller'));
  const input = page.getByLabel('Cantidad');
  const price = page.locator('#Price-Per-Item-contract-price .price-per-item--current');
  await expect(price).toContainText('10000 CLP');
  for (const [quantity, expected] of [['3', '9000 CLP'], ['8', '7000 CLP'], ['1', '10000 CLP']]) {
    await input.fill(quantity);
    await input.dispatchEvent('change');
    await expect(price).toContainText(expected);
  }
});

test('collection native fallback reinforces its border without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  try {
    await page.goto(fixture('collection-preferred'));
    const select = page.locator('#SortBy');
    await expect(select).toBeVisible();
    await expect(page.locator('.lemoon-sort-menu')).toBeHidden();
    for (const edge of ['top', 'right', 'bottom', 'left']) {
      await expect(select).toHaveCSS(`border-${edge}-width`, '1px');
      await expect(select).toHaveCSS(`border-${edge}-color`, 'rgb(102, 133, 173)');
    }
    await select.focus();
    await expect(select).toHaveCSS('outline-style', 'none');
    await expect(select).toHaveCSS('border-top-width', '2px');
    await expect(select).toHaveCSS('border-top-color', 'rgb(102, 133, 173)');
    await expect(select).toHaveCSS('box-shadow', 'none');
    await page.emulateMedia({ forcedColors: 'active' });
    await expect(select).toHaveCSS('border-top-style', 'solid');
    await expect(select).toHaveCSS('border-top-width', '2px');
    await expect(select).toHaveCSS('outline-style', 'solid');
    await expect(select).toHaveCSS('outline-width', '2px');
  } finally { await context.close(); }
});

test('enhanced collection sorting hides the native select and retains focus on its visible summary', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(fixture('collection-preferred'));
  await expect(page.locator('#SortBy')).toBeHidden();
  const summary = page.locator('.lemoon-sort-menu summary');
  await expect(summary).toBeVisible();
  await summary.focus();
  await expect(summary).toHaveCSS('outline-width', '2px');
  await expect(summary).toHaveCSS('outline-color', 'rgb(118, 118, 118)');
  expect(await summary.evaluate(node => parseFloat(getComputedStyle(node).outlineOffset))).toBeGreaterThanOrEqual(2);
});

test('PLP keeps the previous result count visible until the new count arrives', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const response = await page.request.get(fixture('collection-relevance'));
  const responseHtml = await response.body();
  let releaseResponse;
  const pendingResponse = new Promise((resolve) => { releaseResponse = resolve; });
  await page.route((url) => url.searchParams.has('section_id'), async (route) => {
    await pendingResponse;
    await route.fulfill({ status: 200, contentType: 'text/html', body: responseHtml });
  });
  await page.goto(fixture('collection-relevance'));
  const count = page.locator('.lemoon-plp-toolbar__count #ProductCount');
  await count.evaluate((node) => {
    node.textContent = '37 anteojos';
    node.dataset.productCount = '37';
  });
  await page.locator('#SortBy').selectOption('price-ascending', { force: true });
  await expect(count).toHaveClass(/loading/);
  await expect(count).toHaveCSS('visibility', 'visible');
  await expect(count).toHaveText('37 anteojos');
  releaseResponse();
  await expect(count).not.toHaveClass(/loading/);
  await expect(count).toHaveText('0 anteojos');
});

test('collection sort options display their normal Spanish capitalization', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(fixture('collection-relevance'));
  const options = page.locator('.lemoon-sort-menu__options button');
  await expect(options.first()).toHaveText('Relevancia');
  for (const option of await options.all()) await expect(option).toHaveCSS('text-transform', 'none');
});

test('PLP filter toggle keeps sentence case and reset reopens the desktop sidebar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const unfiltered = await page.request.get(fixture('collection-preferred'));
  const unfilteredHtml = await unfiltered.body();
  let releaseReset;
  const resetResponse = new Promise((resolve) => { releaseReset = resolve; });
  await page.route((url) => url.searchParams.has('section_id'), async (route) => {
    await resetResponse;
    await route.fulfill({ status: 200, contentType: 'text/html', body: unfilteredHtml });
  });
  await page.goto(fixture('collection-filtered'));
  const toggle = page.locator('[data-filter-toggle]');
  const sidebar = page.locator('#main-collection-filters');
  await expect(toggle).toHaveText('Ocultar filtros');
  await expect(toggle).toHaveCSS('text-transform', 'none');
  await toggle.click();
  await expect(toggle).toHaveText('Mostrar filtros');
  await expect(toggle).toHaveCSS('text-transform', 'none');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(sidebar).toHaveJSProperty('inert', true);

  await page.locator('.lemoon-filter-reset a').click();
  await expect(toggle).toHaveText('Mostrar filtros');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(sidebar).toHaveJSProperty('inert', true);
  releaseReset();
  await expect(toggle).toHaveText('Ocultar filtros');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(sidebar).toHaveJSProperty('inert', false);
  await expect(page.locator('.lemoon-plp')).not.toHaveClass(/lemoon-plp--filters-hidden/);
  await expect(page.locator('.lemoon-filter-reset')).toBeHidden();
});

test('PLP keeps the desktop sidebar closed when reset fails', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route((url) => url.searchParams.has('section_id'), (route) => route.fulfill({ status: 503, body: 'Unavailable' }));
  await page.goto(fixture('collection-filtered'));
  const toggle = page.locator('[data-filter-toggle]');
  await toggle.click();
  await page.locator('.lemoon-filter-reset a').click();
  await expect(page.locator('#ProductGridContainer .collection')).not.toHaveClass(/loading/);
  await expect(toggle).toHaveText('Mostrar filtros');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#main-collection-filters')).toHaveJSProperty('inert', true);
});

test('PLP reset is usable only while a filter is applied', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(fixture('collection-relevance'));
  await page.addScriptTag({ url: '/assets/lemoon-collection-plp.js' });
  const reset = page.locator('[data-clear-filters]');
  const applied = page.locator('[data-plp-has-active-filters]');
  await expect(applied).toHaveAttribute('data-plp-has-active-filters', 'false');
  await expect(reset).toHaveAttribute('aria-disabled', 'true');
  await expect(reset).not.toHaveAttribute('href');
  const initialURL = page.url();
  await reset.evaluate((element) => element.click());
  await expect(page).toHaveURL(initialURL);

  await page.evaluate(() => {
    history.pushState({}, '', '?filter.p.m.custom.frame_shape=&sort_by=most-relevant');
    document.dispatchEvent(new CustomEvent('lemoon:facets-updated'));
  });
  await expect(reset).toHaveAttribute('aria-disabled', 'true');
  await expect(reset).not.toHaveAttribute('href');

  await page.evaluate(() => {
    history.pushState({}, '', '?filter.p.m.custom.frame_shape=no-existe&sort_by=most-relevant');
    document.dispatchEvent(new CustomEvent('lemoon:facets-updated'));
  });
  await expect(reset).toHaveAttribute('aria-disabled', 'true');
  await expect(reset).not.toHaveAttribute('href');

  await page.evaluate(() => {
    history.pushState({}, '', '?filter.p.m.custom.frame_shape=redondo&sort_by=most-relevant');
    document.querySelector('[data-plp-has-active-filters]').dataset.plpHasActiveFilters = 'true';
    const selected = document.createElement('span');
    selected.hidden = true;
    selected.dataset.plpActiveOption = '';
    selected.dataset.filterParam = 'filter.p.m.custom.frame_shape';
    selected.dataset.filterValue = 'redondo';
    document.querySelector('#ProductGridContainer').append(selected);
    document.dispatchEvent(new CustomEvent('lemoon:facets-updated'));
  });
  await expect(reset).not.toHaveAttribute('aria-disabled');
  await expect(reset).toHaveAttribute('href', /\/collections\/fixture\?sort_by=most-relevant$/);

  await page.evaluate(() => {
    history.pushState({}, '', '?sort_by=most-relevant');
    document.querySelector('[data-plp-has-active-filters]').dataset.plpHasActiveFilters = 'false';
    document.querySelectorAll('[data-plp-active-option]').forEach(node => node.remove());
    document.dispatchEvent(new CustomEvent('lemoon:facets-updated'));
  });
  await expect(reset).toHaveAttribute('aria-disabled', 'true');
  await expect(reset).not.toHaveAttribute('href');
});

test('facet sort selectors retain approved boundaries and focus in the production stylesheet order', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(fixture('facets-horizontal'));
  const select = page.locator('#SortBy');
  await expect(select).toBeVisible();
  for (const edge of ['top', 'right', 'bottom', 'left']) {
    await expect(select).toHaveCSS(`border-${edge}-width`, '1px');
    await expect(select).toHaveCSS(`border-${edge}-color`, 'rgb(102, 133, 173)');
  }
  await select.focus();
  await expect(select).toHaveCSS('outline-style', 'none');
  await expect(select).toHaveCSS('border-top-width', '2px');
  await expect(select).toHaveCSS('border-top-color', 'rgb(102, 133, 173)');
  await expect(select).toHaveCSS('box-shadow', 'none');
  await page.emulateMedia({ forcedColors: 'active' });
  await page.keyboard.press('Tab');
  await select.focus();
  await expect(select).toHaveCSS('border-top-style', 'solid');
  await expect(select).toHaveCSS('border-top-width', '2px');
  await expect(select).toHaveCSS('outline-style', 'solid');
  await expect(select).toHaveCSS('outline-width', '2px');
});

test('mobile facet sort reinforces its border after component-facets stylesheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(fixture('facets-horizontal'));
  await page.locator('details.mobile-facets__disclosure > summary').click();
  const select = page.locator('#SortBy-mobile');
  await expect(select).toBeVisible();
  await select.focus();
  await expect(select).toHaveCSS('border-top-width', '2px');
  await expect(select).toHaveCSS('border-top-color', 'rgb(102, 133, 173)');
  await expect(select).toHaveCSS('outline-style', 'none');
  await expect(select).toHaveCSS('box-shadow', 'none');
  await page.emulateMedia({ forcedColors: 'active' });
  await page.keyboard.press('Tab');
  await select.focus();
  await expect(select).toHaveCSS('border-top-style', 'solid');
  await expect(select).toHaveCSS('border-top-width', '2px');
  await expect(select).toHaveCSS('outline-style', 'solid');
  await expect(select).toHaveCSS('outline-width', '2px');
});
