import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
const fixture = '/tests/fixtures/mobile-search.html';
const renderedFixture = execFileSync(process.execPath, ['tests/helpers/search-renderer.mjs'], { encoding: 'utf8' });
const s = (name) => `[data-lemoon-search-${name}]`;
const products = (title = 'Producto predictivo') => Array.from({ length: 6 }, (_, i) => ({ id: 100 + i, title: `${title} ${i}`, url: `/products/predictive-${i}`, image: '/assets/lemoon-logo-refined-navy.svg', featured_image: { url: '/assets/lemoon-logo-refined-navy.svg', alt: title } }));
const payload = (items) => ({ resources: { results: { products: items, collections: [], pages: [], articles: [], queries: [] } } });
const openTrigger = (page) => page.locator(s('open')).filter({ visible: true });
const open = async (page) => { await openTrigger(page).click(); await expect(page.locator(s('input'))).toBeFocused(); };

test.beforeEach(async ({ page }) => {
  await page.route('**/tests/fixtures/mobile-search.html', route => route.fulfill({ contentType: 'text/html', body: renderedFixture }));
  await page.goto(fixture);
});

// Search form and shipping link are rendered from the theme's Liquid snippets; the surrounding shell is a local fixture.
test('opens from mobile search below the header with focus and internal scroll', async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, 180));
  await open(page);
  await expect(page.locator('.lemoon-mobile-search__heading')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Buscar productos' })).toBeVisible();
  await expect(page.locator(s('panel'))).toHaveAttribute('aria-modal', 'false');
  await expect(openTrigger(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator(s('input'))).toHaveCSS('border-top-color', 'rgb(102, 133, 173)');
  await expect(page.locator(s('input'))).toHaveCSS('border-top-width', '2px');
  await expect(page.locator(s('input'))).toHaveCSS('font-size', '18px');
  await expect(page.locator(s('input'))).toHaveCSS('outline-style', 'none');
  await expect(page.locator(s('input'))).toHaveCSS('box-shadow', 'none');
  const inputBox = await page.locator(s('input')).boundingBox();
  const submitBox = await page.locator(`${s('form')} [type=submit]`).boundingBox();
  expect(inputBox.height).toBe(submitBox.height);
  const header = await page.locator('[data-lemoon-search-header]').boundingBox();
  const panel = await page.locator(s('panel')).boundingBox();
  const initialStickyHeader = await page.locator('.lemoon-mobile-search__sticky-header').boundingBox();
  expect(panel.y).toBeCloseTo(header.y + header.height, 0);
  expect(initialStickyHeader.y).toBeCloseTo(panel.y, 0);
  expect(panel.width).toBe(390);
  await page.locator(s('panel')).evaluate((el) => { el.scrollTop = 400; });
  await expect.poll(() => page.locator(s('panel')).evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const headerAfterScroll = await page.locator('[data-lemoon-search-header]').boundingBox();
  expect(headerAfterScroll.y).toBeCloseTo(header.y, 0);
  await expect(page.locator('.section-header')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect.poll(async () => {
    const panel = await page.locator(s('panel')).boundingBox();
    const input = await page.locator(s('input')).boundingBox();
    return input.y - panel.y;
  }).toBeGreaterThanOrEqual(0);
  await expect.poll(async () => {
    const panel = await page.locator(s('panel')).boundingBox();
    const sticky = await page.locator('.lemoon-mobile-search__sticky-header').boundingBox();
    return sticky.y - panel.y;
  }).toBeCloseTo(0, 0);
  await expect.poll(async () => {
    const sticky = await page.locator('.lemoon-mobile-search__sticky-header').boundingBox();
    const form = await page.locator(s('form')).boundingBox();
    return sticky.y + sticky.height - form.y - form.height;
  }).toBeCloseTo(0, 0);
  await expect(page.locator('.lemoon-mobile-search__sticky-header')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.mouse.wheel(0, 300);
  expect(await page.evaluate(() => document.body.style.position)).toBe('');
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
});

test('opens desktop search in two columns with products and results on the left', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openTrigger(page).click();
  await expect(page.locator(s('input'))).toBeFocused();
  await expect(page.locator(s('panel'))).toBeVisible();
  await expect(page.getByRole('link', { name: 'Preguntas frecuentes' })).toHaveAttribute('href', '/pages/preguntas-frecuentes');
  const columns = page.locator('.lemoon-mobile-search__columns');
  await expect(columns).toHaveCSS('display', 'grid');
  expect((await columns.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' '))).length).toBe(2);
  const left = await page.locator('.lemoon-mobile-search__left-column').boundingBox();
  const right = await page.locator('.lemoon-mobile-search__right-column').boundingBox();
  expect(left.x + left.width).toBeLessThanOrEqual(right.x + 1);
  const suggestions = await page.locator('.lemoon-mobile-search__suggestions').boundingBox();
  const information = await page.locator('.lemoon-mobile-search__information').boundingBox();
  const trends = await page.locator('.lemoon-mobile-search__trends').boundingBox();
  expect(suggestions.x + suggestions.width).toBeLessThanOrEqual(information.x + 1);
  expect(information.x).toBeCloseTo(trends.x, 0);
  expect(await page.locator(s('results') + ' a').count()).toBe(3);
  expect(await openTrigger(page).getAttribute('aria-expanded')).toBe('true');
});

test('keeps the focused desktop search form inside the viewport', async ({ page }) => {
  for (const width of [320, 390, 990, 1024, 1280]) {
    await page.setViewportSize({ width, height: 768 });
    await openTrigger(page).click();
    await expect(page.locator(s('input'))).toBeFocused();
    const bounds = await page.evaluate(() => {
      const input = document.querySelector('[data-lemoon-search-input]').getBoundingClientRect();
      const submit = document.querySelector('[data-lemoon-search-form] [type="submit"]').getBoundingClientRect();
      const panel = document.querySelector('[data-lemoon-search-panel]').getBoundingClientRect();
      return { viewport: document.documentElement.clientWidth, inputRight: input.right, submitRight: submit.right, panelRight: panel.right };
    });
    expect(bounds.inputRight, `input at ${width}px`).toBeLessThanOrEqual(bounds.viewport);
    expect(bounds.submitRight, `submit at ${width}px`).toBeLessThanOrEqual(bounds.viewport);
    expect(bounds.panelRight, `panel at ${width}px`).toBeLessThanOrEqual(bounds.viewport);
    await page.keyboard.press('Escape');
  }
});

test('compensates the focused search font size when the page is zoomed out', async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'scale', { configurable: true, value: 0.4 });
  });
  await open(page);
  await expect(page.locator(s('input'))).toHaveCSS('font-size', '40px');
  expect((await page.locator(s('input')).boundingBox()).height).toBe((await page.locator(`${s('form')} [type=submit]`).boundingBox()).height);
  await page.locator(s('close')).click();
  await expect(page.locator(s('input'))).toHaveCSS('font-size', '18px');
});

test('keeps the focused mobile search outside the sticky header positioning context', async ({ page }) => {
  await open(page);
  const root = page.locator('[data-lemoon-search]');
  expect(await root.evaluate((element) => element.parentElement === document.body)).toBe(true);
  await expect(root).toHaveCSS('position', 'absolute');
  await expect(page.locator('body')).not.toHaveCSS('position', 'fixed');
});

test('keeps focused text inputs at 16px on mobile to prevent automatic zoom', async ({ page }) => {
  const input = await page.evaluateHandle(() => {
    const element = document.createElement('input');
    element.type = 'text';
    element.style.fontSize = '12px';
    document.body.append(element);
    return element;
  });
  await input.evaluate((element) => element.focus());
  await expect(page.locator('input[type="text"]').last()).toHaveCSS('font-size', '16px');
});

test('keeps the visible announcement bar above the header and search panel', async ({ page }) => {
  const announcement = await page.locator('.announcement-bar-section').boundingBox();
  await open(page);
  const header = await page.locator('.section-header').boundingBox();
  const panel = await page.locator(s('panel')).boundingBox();
  expect(header.y).toBeCloseTo(announcement.y + announcement.height, 0);
  expect(Math.abs(panel.y - header.y - header.height)).toBeLessThanOrEqual(1);
});

test('keeps header buttons clickable while the search panel is open', async ({ page }) => {
  await page.evaluate(() => { window.headerActionCount = 0; });
  await page.locator('[data-lemoon-nav-open]').evaluate((button) => button.addEventListener('click', () => { window.headerActionCount += 1; }));
  await open(page);
  await page.locator('[data-lemoon-nav-open]').click();
  await expect.poll(() => page.evaluate(() => window.headerActionCount)).toBe(1);
  await expect(page.locator(s('panel'))).toBeHidden();
  await openTrigger(page).click();
  await expect(page.locator(s('panel'))).toBeVisible();
});

for (const method of ['close', 'Escape', 'overlay']) {
  test(`closes by ${method} and restores scroll and focus`, async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, 140));
    await open(page);
    if (method === 'Escape') await page.keyboard.press('Escape');
    else if (method === 'overlay') {
      await expect(page.locator(s('overlay'))).toBeVisible();
      await page.touchscreen.tap(10, 835);
    }
    else await page.locator(s('close')).click();
    await expect(page.locator(s('panel'))).toBeHidden();
    await expect(openTrigger(page)).toBeFocused();
    await expect(openTrigger(page)).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => window.scrollY)).toBe(140);
    expect(await page.evaluate(() => document.body.style.position)).toBe('');
    await page.keyboard.press('Escape');
    await expect(openTrigger(page)).toBeFocused();
  });
}

test('selects three distinct suggestions again on every opening', async ({ page }) => {
  await open(page);
  await expect(page.locator('#Lemoon-Mobile-Search-fixture-Suggested')).toHaveText('Productos sugeridos');
  const first = await page.locator(`${s('results')} a`).allTextContents();
  expect(first).toHaveLength(3);
  expect(new Set(first).size).toBe(3);
  await page.locator(s('close')).click();
  await open(page);
  const second = await page.locator(`${s('results')} a`).allTextContents();
  expect(second).toHaveLength(3);
  expect(second).not.toEqual(first);
});

test('shows the three most recently viewed products with their images', async ({ page }) => {
  await page.route('**/products/*.js', (route) => {
    const handle = new URL(route.request().url()).pathname.split('/').pop().replace(/\.js$/, '');
    const ids = { wabi: 3, biobio: 2, arica: 1, colca: 4 };
    return route.fulfill({ json: { id: ids[handle] } });
  });
  await page.evaluate(() => localStorage.setItem('lemoon:recently-viewed-products', JSON.stringify([
    { id: '3', title: 'Lemoon Wabi', url: '/products/wabi', image: '/assets/lemoon-logo-refined-navy.svg' },
    { id: '2', title: 'Lemoon Biobio', url: '/products/biobio', image: '/assets/lemoon-logo-refined-navy.svg' },
    { id: '1', title: 'Lemoon Arica', url: '/products/arica', image: '/assets/lemoon-logo-refined-navy.svg' },
    { id: '4', title: 'Lemoon Colca', url: '/products/colca', image: '/assets/lemoon-logo-refined-navy.svg' },
  ])));
  await open(page);
  await expect(page.locator('#Lemoon-Mobile-Search-fixture-Suggested')).toHaveText('Visto recién');
  await expect(page.locator(`${s('results')} a`)).toHaveCount(3);
  await expect(page.locator(`${s('results')} a`).first()).toContainText('Lemoon Wabi');
  await expect(page.locator(`${s('results')} img`)).toHaveCount(3);
  await expect(page.locator(`${s('results')} img`).first()).toHaveJSProperty('naturalWidth', 824);
});

test('only offers verified recent products and fills gaps with older visits', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('lemoon:recently-viewed-products', JSON.stringify([
    { id: '1', title: 'Producto despublicado', url: '/products/despublicado' },
    { id: '2', title: 'Producto vigente', url: '/es/products/vigente?variant=2' },
    { id: '3', title: 'Producto sin stock', url: '/products/agotado' },
    { id: '4', title: 'Producto anterior', url: '/products/anterior' },
  ])));
  await page.route('**/products/*.js', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/es/products/vigente.js') return route.fulfill({ json: { id: 2 } });
    if (path === '/products/agotado.js') return route.fulfill({ json: { id: 3, available: false } });
    if (path === '/products/anterior.js') return route.fulfill({ json: { id: 4 } });
    return route.fulfill({ status: 404 });
  });
  await open(page);
  await expect(page.getByRole('link', { name: 'Producto despublicado' })).toHaveCount(0);
  await expect(page.locator(`${s('results')} a`)).toHaveText([
    'Producto vigente', 'Producto sin stock', 'Producto anterior',
  ]);
  await expect(page.getByRole('link', { name: 'Producto vigente' })).toHaveAttribute('href', '/es/products/vigente?variant=2');
});

test('falls back to suggestions when no recent product can be verified', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('lemoon:recently-viewed-products', JSON.stringify([
    { id: '1', title: 'Producto despublicado', url: '/products/despublicado' },
    { id: '2', title: 'Producto sin verificar', url: '/products/sin-verificar' },
  ])));
  await page.route('**/products/despublicado.js', (route) => route.fulfill({ status: 404 }));
  await page.route('**/products/sin-verificar.js', (route) => route.fulfill({ status: 503 }));
  const unavailable = page.waitForResponse('**/products/sin-verificar.js');
  await open(page);
  await unavailable;
  await expect(page.locator('#Lemoon-Mobile-Search-fixture-Suggested')).toHaveText('Productos sugeridos');
  await expect(page.locator(`${s('results')} a`)).toHaveCount(3);
  await expect(page.getByRole('link', { name: 'Producto despublicado' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Producto sin verificar' })).toHaveCount(0);
});

test('recent products that finish loading do not replace an active search', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('lemoon:recently-viewed-products', JSON.stringify([
    { id: '1', title: 'Producto recién visto', url: '/products/reciente' },
  ])));
  let releaseRecent;
  const holdRecent = new Promise((resolve) => { releaseRecent = resolve; });
  await page.route('**/products/reciente.js', async (route) => {
    await holdRecent;
    await route.fulfill({ json: { id: 1 } });
  });
  await page.route('**/search/suggest.json?**', (route) => route.fulfill({ json: payload(products()) }));
  await open(page);
  const input = page.locator(s('input'));
  await input.fill('lentes');
  await expect(page.locator(`${s('results')} a`).first()).toHaveText('Producto predictivo 0');
  const verified = page.waitForResponse('**/products/reciente.js');
  releaseRecent();
  await verified;
  await expect(page.locator(`${s('results')} a`).first()).toHaveText('Producto predictivo 0');
  await input.clear();
  await expect(page.locator(`${s('results')} a`)).toHaveText('Producto recién visto');
});

test('uses the product fallback image when suggestions have no image', async ({ page }) => {
  await page.route('**/search/suggest.json?**', (route) => route.fulfill({ json: payload([{ id: 999, title: 'Lemoon Zara', url: '/products/lemoon-zara', image: null }]) }));
  await open(page);
  const initialImage = page.locator(`${s('results')} img`).first();
  await expect(initialImage).toHaveAttribute('src', '/assets/lemoon-product-fallback.png');
  await expect(initialImage).toHaveJSProperty('naturalWidth', 1254);
  await expect(initialImage).toHaveCSS('object-fit', 'cover');
  await page.locator(s('input')).fill('zara');
  const predictedImage = page.locator(`${s('results')} img`).first();
  await expect(predictedImage).toHaveAttribute('src', '/assets/lemoon-product-fallback.png');
  await expect(predictedImage).toHaveJSProperty('naturalWidth', 1254);
});

test('keeps product cards free of decorative right arrows', async ({ page }) => {
  await open(page);
  await expect(page.locator(`${s('results')} .lemoon-mobile-search__product > .lemoon-icon`)).toHaveCount(0);
  await expect(page.locator(`${s('slide')} .lemoon-mobile-search__product > .lemoon-icon`)).toHaveCount(0);
});

test('aligns the underlined show-all results link to the left without a decorative arrow', async ({ page }) => {
  await open(page);
  const showAll = page.locator(s('all'));
  const results = page.locator(s('results'));
  expect(await showAll.evaluate((link, list) => list.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING, await results.elementHandle())).toBeTruthy();
  await expect(showAll).toHaveCSS('text-decoration-line', 'underline');
  await expect(showAll).toHaveCSS('justify-content', 'flex-start');
  await expect(showAll.locator('.lemoon-icon')).toHaveCount(0);
});

test('places the close chevron left of the search input', async ({ page }) => {
  await open(page);
  const close = await page.locator(s('close')).boundingBox();
  const input = await page.locator(s('input')).boundingBox();
  expect(close.x + close.width).toBeLessThan(input.x);
  expect(Math.abs(close.y + close.height / 2 - input.y - input.height / 2)).toBeLessThanOrEqual(1);
});

test('preserves suggestions for one or two characters and debounces predictions from three', async ({ page }) => {
  const requests = [];
  await page.route('**/search/suggest.json?**', async (route) => { requests.push(new URL(route.request().url())); await route.fulfill({ json: payload(products()) }); });
  await open(page);
  const initial = await page.locator(s('results')).textContent();
  for (const term of ['s', 'so']) { await page.locator(s('input')).fill(term); await page.waitForTimeout(350); expect(await page.locator(s('results')).textContent()).toBe(initial); }
  expect(requests).toHaveLength(0);
  await page.locator(s('input')).fill('sol');
  await page.locator(s('input')).fill('solar');
  await expect(page.locator(`${s('results')} a`)).toHaveCount(5);
  await expect(page.locator(s('status'))).toContainText('5');
  await expect(page.locator(s('results'))).toContainText('Producto predictivo');
  expect(requests).toHaveLength(1);
  expect(requests[0].searchParams.get('q')).toBe('solar');
  expect(requests[0].searchParams.get('resources[type]')).toBe('product');
  expect(requests[0].searchParams.get('resources[limit]')).toBe('5');
  await expect(page.locator(`${s('results')} img`).first()).toHaveAttribute('src', '/assets/lemoon-logo-refined-navy.svg');
  await expect(page.locator(`${s('results')} a`).first()).toHaveAttribute('href', '/products/predictive-0');
});

test('shows loading and rejects late results after a newer term or closure', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/search/suggest.json?**', async (route) => {
    const term = new URL(route.request().url()).searchParams.get('q');
    if (term === 'old') await held;
    await route.fulfill({ json: payload(products(term)) }).catch(() => {});
  });
  await open(page);
  await page.locator(s('input')).fill('old');
  await expect(page.locator(s('status'))).toContainText('Buscando');
  await expect(page.locator(s('results'))).toHaveAttribute('aria-busy', 'true');
  await page.locator(s('input')).fill('new');
  await expect(page.locator(s('results'))).toContainText('new 0');
  release();
  await page.waitForTimeout(100);
  await expect(page.locator(s('results'))).not.toContainText('old 0');
});

test('invalidates a held response when the panel closes', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/search/suggest.json?**', async (route) => { await held; await route.fulfill({ json: payload(products('cerrado')) }).catch(() => {}); });
  await open(page);
  await page.locator(s('input')).fill('old');
  await expect(page.locator(s('status'))).toContainText('Buscando');
  await page.keyboard.press('Escape');
  await expect(page.locator(s('panel'))).toBeHidden();
  release();
  await page.waitForTimeout(100);
  await open(page);
  await expect(page.locator(s('results'))).not.toContainText('cerrado');
});

test('renders external product titles as text and rejects executable links', async ({ page }) => {
  await page.route('**/search/suggest.json?**', (route) => route.fulfill({ json: payload([{ ...products()[0], title: '<img src=x onerror=alert(1)>' }, { ...products()[1], url: 'javascript:alert(1)' }]) }));
  await open(page);
  await page.locator(s('input')).fill('sol');
  await expect(page.locator(`${s('results')} [data-product-title]`)).toHaveText(['<img src=x onerror=alert(1)>']);
  await expect(page.locator(`${s('results')} [onerror]`)).toHaveCount(0);
  await expect(page.locator(`${s('results')} a[href^="javascript:"]`)).toHaveCount(0);
});

for (const state of ['empty', 'error']) {
  test(`announces ${state} and keeps typed search available`, async ({ page }) => {
    await page.route('**/search/suggest.json?**', (route) => route.fulfill(state === 'empty' ? { json: payload([]) } : { status: 500, body: 'failure' }));
    await open(page);
    await page.locator(s('input')).fill('nada');
    await expect(page.locator(s('status'))).toContainText(state === 'empty' ? 'No encontramos' : 'No pudimos');
    await expect(page.locator(s('input'))).toHaveValue('nada');
    await expect(page.locator(s('all'))).toHaveAttribute('href', '/search?q=nada&type=product');
    await expect(page.locator(s('results'))).toHaveAttribute('aria-busy', 'false');
  });
}

for (const method of ['submit', 'all']) {
  for (const term of ['', 'lentes & sol']) {
    test(`${method} navigates with ${term || 'empty query'} to the localized route`, async ({ page }) => {
      await page.locator('[data-lemoon-search]').evaluate((el) => { el.dataset.searchUrl = '/es/search'; el.querySelector('form').action = '/es/search'; });
      await page.route('**/es/search?**', (route) => route.fulfill({ contentType: 'text/html', body: 'Search results' }));
      await page.route('**/es/search', (route) => route.fulfill({ contentType: 'text/html', body: 'Search results' }));
      await open(page);
      await page.locator(s('input')).fill(term);
      if (method === 'submit') await page.locator(`${s('form')} [type=submit]`).click();
      else await page.locator(s('all')).click();
      await expect(page).toHaveURL(term ? /\/es\/search\?q=lentes\+%26\+sol&type=product$/ : /\/es\/search$/);
    });
  }
}

test('carousel supports arrows, dots and horizontal swipe without wrapping', async ({ page, browserName }) => {
  await open(page);
  const previousArrow = page.locator(`${s('previous')} .lemoon-icon`);
  await expect(previousArrow).toHaveAttribute('width', '24');
  await expect(previousArrow).toHaveClass(/arrow-left-filled/);
  await expect(previousArrow.locator('path')).toHaveCSS('fill', 'rgb(11, 31, 58)');
  await expect(previousArrow.locator('path')).toHaveCSS('stroke', 'none');
  await expect(page.locator(s('previous'))).toBeDisabled();
  await page.locator(s('next')).click();
  await expect(page.locator(s('slide')).nth(1)).toHaveAttribute('aria-hidden', 'false');
  await page.locator(s('dot')).nth(3).click();
  await expect(page.locator(s('next'))).toBeDisabled();
  await expect(page.locator(s('dot')).nth(3)).toHaveAttribute('aria-current', 'true');
  const carouselBox = await page.locator(s('carousel')).boundingBox();
  await expect.poll(async () => {
    const box = await page.locator(s('slide')).nth(3).boundingBox();
    return Math.abs(box.x + box.width - carouselBox.x - carouselBox.width);
  }).toBeLessThanOrEqual(1);
  const lastSlideBox = await page.locator(s('slide')).nth(3).boundingBox();
  const previousSlideBox = await page.locator(s('slide')).nth(2).boundingBox();
  expect(Math.abs(lastSlideBox.x + lastSlideBox.width - carouselBox.x - carouselBox.width)).toBeLessThanOrEqual(1);
  expect(previousSlideBox.x).toBeLessThan(carouselBox.x);
  expect(previousSlideBox.x + previousSlideBox.width).toBeGreaterThan(carouselBox.x);
  await page.locator(s('carousel')).scrollIntoViewIfNeeded();
  await expect.poll(async () => {
    const box = await page.locator(s('slide')).nth(3).boundingBox();
    return Math.abs(box.x + box.width - carouselBox.x - carouselBox.width);
  }).toBeLessThanOrEqual(1);
  const box = await page.locator(s('slide')).nth(3).boundingBox();
  const x = box.x + 40;
  const y = box.y + box.height / 2;
  if (browserName === 'chromium') {
    await test.step('swipe with native Chromium touch input', async () => {
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 70, y }] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 140, y: y + 5 }] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await session.detach();
    });
  } else {
    // Cross-engine component proof; dispatchEvent does not reproduce trusted device touch.
    await test.step('exercise the carousel handler with synthetic TouchEvents', async () => {
      const carousel = page.locator(s('carousel'));
      const touch = (clientX, clientY) => ({ identifier: 0, clientX, clientY });
      const start = [touch(x, y)];
      await carousel.dispatchEvent('touchstart', { touches: start, changedTouches: start, targetTouches: start });
      for (const point of [touch(x + 70, y), touch(x + 140, y + 5)]) {
        await carousel.dispatchEvent('touchmove', { touches: [point], changedTouches: [point], targetTouches: [point] });
      }
      await carousel.dispatchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [touch(x + 140, y + 5)] });
    });
  }
  await expect(page.locator(s('slide')).nth(2)).toHaveAttribute('aria-hidden', 'false');
  await page.locator(s('dot')).first().click();
  await expect(page.locator(s('previous'))).toBeDisabled();
});

test('puts the banner first and uses PLP product cards in the trends carousel', async ({ page }) => {
  await open(page);
  const slides = page.locator(s('slide'));
  await expect(slides).toHaveCount(4);
  await expect(slides.first().locator('.lemoon-mobile-search__banner')).toBeVisible();
  await expect(slides.nth(1).locator('.product-card-wrapper')).toHaveCount(1);
  await expect(slides.nth(3).locator('.product-card-wrapper')).toHaveCount(1);
  await expect(page.locator(s('dot'))).toHaveCount(4);
});

test('peeks the next carousel item and uses the PLP card without quick add', async ({ page }) => {
  await open(page);
  const carousel = await page.locator(s('carousel')).boundingBox();
  const firstProduct = page.locator(s('slide')).nth(1);
  const firstProductBox = await firstProduct.boundingBox();
  expect(firstProductBox.x).toBeGreaterThan(carousel.x);
  expect(firstProductBox.x).toBeLessThan(carousel.x + carousel.width);
  const visiblePeek = (carousel.x + carousel.width - firstProductBox.x) / firstProductBox.width;
  expect(visiblePeek).toBeGreaterThan(0.35);
  expect(visiblePeek).toBeLessThan(0.45);
  await page.locator(s('next')).click();
  await expect(firstProduct).toHaveAttribute('aria-hidden', 'false');
  await expect.poll(async () => {
    const box = await firstProduct.boundingBox();
    return Math.abs(box.x - carousel.x);
  }).toBeLessThanOrEqual(1);
  await expect(firstProduct.locator('.card')).toHaveCSS('border-top-width', '0px');
  await expect(firstProduct.locator('.quick-add__submit')).toHaveCount(0);
});

test('automatically advances the carousel after three seconds without interaction', async ({ page }) => {
  await open(page);
  await expect(page.locator(s('dot')).first()).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(3100);
  await expect(page.locator(s('dot')).nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(page.locator(s('slide')).nth(1)).toHaveAttribute('aria-hidden', 'false');
  await page.locator(s('next')).click();
  await expect(page.locator(s('dot')).nth(2)).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(3100);
  await expect(page.locator(s('dot')).nth(2)).toHaveAttribute('aria-current', 'true');
});

test('allows keyboard navigation through the header and keeps search open on resize', async ({ page, browserName }) => {
  // WebKit on macOS uses Option+Tab to include links in keyboard navigation.
  const tabKey = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
  await open(page);
  await page.locator(s('close')).focus();
  await page.keyboard.press(`Shift+${tabKey}`);
  await expect(page.locator('.lemoon-header__quick-link').last()).toBeFocused();
  await page.keyboard.press(tabKey);
  await expect(page.locator(s('close'))).toBeFocused();
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(async () => (await page.locator(s('panel')).boundingBox()).width).toBe(320);
  await expect.poll(async () => { const box = await page.locator(s('panel')).boundingBox(); return box.y + box.height; }).toBe(544);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator(s('panel'))).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('');
});

test('reduced motion keeps focus and closure functional without a fade', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  expect(await page.locator('[data-lemoon-search]').evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
  await page.keyboard.press('Escape');
  await expect(openTrigger(page)).toBeFocused();
});

test('closed fading content cannot reclaim focus and reopening cancels the pending hide', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    document.querySelector('[data-lemoon-search-close]').click();
    document.querySelector('[data-lemoon-search-input]').focus();
  });
  await expect(openTrigger(page)).toBeFocused();
  await open(page);
  await page.waitForTimeout(200);
  await expect(page.locator(s('panel'))).toBeVisible();
  await expect(page.locator(s('input'))).toBeFocused();
});
