'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const root = path.join(__dirname, '..');
const activityPath = '/activities/math/05-okruhlyandiya/';
const engines = { chromium, webkit };
const viewports = {
  desktop: { width: 1280, height: 900 },
  mobile: { width: 390, height: 844 },
};

function contentType(filePath) {
  if (filePath.endsWith('.html')) return 'text/html; charset=utf-8';
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (filePath.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

function localServer() {
  return new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      const relative = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
      const filePath = path.resolve(root, `.${relative}`);
      if (!filePath.startsWith(`${root}${path.sep}`) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        response.writeHead(404, { 'Cache-Control': 'no-store' });
        response.end('Not found');
        return;
      }
      response.writeHead(200, { 'Content-Type': contentType(filePath), 'Cache-Control': 'no-store' });
      fs.createReadStream(filePath).pipe(response);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}/` }));
  });
}

function watch(page, base) {
  const errors = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('request', (request) => {
    if (!request.url().startsWith(base)) errors.push(`unexpected request: ${request.url()}`);
  });
  page.on('requestfailed', (request) => errors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText || ''}`));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`response: ${response.status()} ${response.url()}`);
  });
  return errors;
}

async function assertLayout(page, label) {
  const layout = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    controls: [...document.querySelectorAll('button:not([hidden]),a.catalog-link')]
      .filter((node) => node.offsetParent !== null && !node.disabled)
      .map((node) => {
        const box = node.getBoundingClientRect();
        return { text: node.getAttribute('aria-label') || node.textContent.trim(), width: box.width, height: box.height };
      }),
  }));
  assert.ok(layout.document <= layout.viewport + 1, `${label}: no horizontal overflow (${layout.document}/${layout.viewport})`);
  for (const control of layout.controls) {
    assert.ok(control.text, `${label}: every visible control has an accessible name`);
    assert.ok(control.height >= 40 && control.width >= 40, `${label}: usable target ${control.text} (${control.width}x${control.height})`);
  }
}

async function assertSemanticContrast(page, label) {
  const ratios = await page.evaluate(() => {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;';
    host.innerHTML = '<div class="fb good"><p class="verdict">Правильно!</p><button class="btn mint">Далі</button></div>' +
      '<div class="fb bad"><p class="verdict">Ще подивимось</p></div>';
    document.body.appendChild(host);
    const rgb = (value) => value.match(/[\d.]+/g).slice(0, 3).map(Number);
    const luminance = (value) => {
      const channels = rgb(value).map((channel) => {
        const normalized = channel / 255;
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const contrast = (foreground, background) => {
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    };
    const measure = (selector, backgroundSelector = selector) => {
      const style = getComputedStyle(host.querySelector(selector));
      const background = getComputedStyle(host.querySelector(backgroundSelector));
      return contrast(style.color, background.backgroundColor);
    };
    const result = {
      success: measure('.good .verdict', '.good'),
      error: measure('.bad .verdict', '.bad'),
      successButton: measure('.good .btn'),
    };
    host.remove();
    return result;
  });
  for (const [surface, ratio] of Object.entries(ratios)) {
    assert.ok(ratio >= 4.5, `${label}: ${surface} text meets WCAG AA contrast (${ratio})`);
  }
}

async function state(page) {
  return page.evaluate(() => window.__okruhlyandiya.state());
}

async function formattedAnswer(page) {
  return page.evaluate(() => {
    const api = window.__okruhlyandiya;
    const current = api.state().game;
    return api.format(current.qs[current.i].cor);
  });
}

async function enterWithKeypad(page, displayed, exerciseBackspace) {
  const raw = displayed.replace(/\s|\u2009/g, '').replace('−', '-');
  if (exerciseBackspace) {
    await page.getByRole('button', { name: '9', exact: true }).click();
    await page.getByRole('button', { name: 'Стерти останній символ' }).click();
  }
  for (const character of raw) {
    const name = character === '-' ? 'Знак мінус' : character === ',' ? 'Десяткова кома' : character;
    await page.getByRole('button', { name, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Перевірити' }).click();
}

async function answerQuestion(page, options) {
  const snapshot = await state(page);
  const question = snapshot.game.qs[snapshot.game.i];
  options.coverage.add(question.type);
  if (!question.v && question.type === 'choice') options.coverage.add('reverse');
  if (question.v && question.v.i < 0) options.coverage.add('negative');

  if (options.showHint) {
    await page.getByRole('button', { name: 'Підказка' }).click();
    assert.equal(await page.locator('#hint').getAttribute('aria-expanded'), 'true', `${options.label}: hint expands`);
    assert.ok((await page.locator('#hintText').textContent()).length > 20, `${options.label}: contextual hint has useful content`);
    options.showHint = false;
  }

  if (options.wrong) {
    if (question.type === 'input') {
      const answer = await formattedAnswer(page);
      const wrong = answer === '1' ? '2' : '1';
      await page.keyboard.type(wrong);
      await page.keyboard.press('Enter');
    } else if (question.type === 'multi') {
      await page.locator('.opt').first().click();
      await page.getByRole('button', { name: 'Перевірити' }).click();
    } else {
      let wrongIndex;
      if (question.type === 'line') {
        const answer = await formattedAnswer(page);
        const labels = await page.locator('#answer .opt').allTextContents();
        wrongIndex = labels.findIndex((label) => label !== answer);
      } else {
        wrongIndex = question.opts.findIndex((option) => !option.ok);
      }
      await page.locator('#answer .opt').nth(wrongIndex).click();
    }
    assert.match(await page.locator('.verdict').textContent(), /Ще подивимось/, `${options.label}: wrong feedback`);
    options.wrong = false;
  } else if (question.type === 'input') {
    const answer = await formattedAnswer(page);
    if (options.keypad) await enterWithKeypad(page, answer, options.backspace);
    else {
      await page.keyboard.type(answer.replace(/\s|\u2009/g, '').replace('−', '-').replace(',', '.'));
      await page.keyboard.press('Enter');
    }
    options.keypad = !options.keypad;
    options.backspace = false;
  } else if (question.type === 'multi') {
    for (let index = 0; index < question.opts.length; index += 1) {
      if (question.opts[index].ok) await page.locator('#answer .opt').nth(index).click();
    }
    await page.getByRole('button', { name: 'Перевірити' }).click();
  } else if (question.type === 'line') {
    const answer = await formattedAnswer(page);
    await page.locator('#answer .opt', { hasText: answer }).click();
  } else {
    const correctIndex = question.opts.findIndex((option) => option.ok);
    await page.locator('#answer .opt').nth(correctIndex).click();
  }

  assert.equal((await state(page)).game.answered, true, `${options.label}: answer is accepted`);
  const explanation = await page.locator('.why').textContent();
  assert.ok(explanation.length > 30, `${options.label}: explanation is shown`);
  assert.ok(explanation.includes(await formattedAnswer(page)), `${options.label}: explanation agrees with displayed answer`);
  await page.locator('#fb .btn').click();
}

async function playCurrentGame(page, label, wrongFirst) {
  const snapshot = await state(page);
  const total = snapshot.game.qs.length;
  const options = {
    label,
    coverage: new Set(),
    showHint: true,
    wrong: wrongFirst,
    keypad: true,
    backspace: true,
  };
  for (let index = 0; index < total; index += 1) await answerQuestion(page, options);
  await page.locator('#s-result:not([hidden])').waitFor();
  assert.match(await page.locator('#resultCard').textContent(), /правильно|Марафон завершено/, `${label}: result shown`);
  return options.coverage;
}

async function openFromCatalog(page, base, label) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.locator('#chooser-view:not([hidden])').waitFor();
  assert.equal(await page.locator('[data-count-for="math"]').textContent(), '7 завдань', `${label}: catalog count`);
  await page.locator('[data-subject="math"]').click();
  await page.locator('label[for="grade-5"]').click();
  const card = page.locator('.activity-card', { hasText: 'Округляндія' });
  await card.waitFor();
  await Promise.all([
    page.waitForURL((url) => url.pathname.endsWith(activityPath)),
    card.locator('.activity-link').click(),
  ]);
  await page.locator('#s-home:not([hidden])').waitFor();
  assert.equal(await page.locator('h1').textContent(), 'Округляндія', `${label}: catalog card opens activity`);
  await page.locator('#sound').focus();
  const focusStyle = await page.locator('#sound').evaluate((node) => getComputedStyle(node).outlineStyle);
  assert.notEqual(focusStyle, 'none', `${label}: keyboard focus is visible`);
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.matches('button,a')), `${label}: Tab moves to another control without a trap`);
}

async function exerciseBasicFlow(page, base, label) {
  await openFromCatalog(page, base, label);
  await assertLayout(page, label);
  await assertSemanticContrast(page, `${label}/automatic-theme`);
  await page.getByRole('button', { name: /Увімкнути (?:світлу|темну) тему/ }).click();
  assert.ok(['light', 'dark'].includes(await page.locator('html').getAttribute('data-theme')), `${label}: explicit theme toggle applies`);
  await assertSemanticContrast(page, `${label}/toggled-theme`);
  await page.getByRole('button', { name: 'Вимкнути звук' }).click();
  assert.equal(await page.getByRole('button', { name: 'Увімкнути звук' }).textContent(), '🔇', `${label}: sound toggle updates accessibly`);

  await page.locator('.mode-card[data-mode="natural"]').click();
  await page.locator('#s-levels:not([hidden])').waitFor();
  await page.locator('#lvList .lvl').first().click();
  await page.locator('#s-rule:not([hidden])').waitFor();
  assert.match(await page.locator('#ruleBody').textContent(), /0, 1, 2, 3, 4/, `${label}: level rule appears`);
  await page.getByRole('button', { name: 'Зрозуміло, починаємо' }).click();
  const coverage = await playCurrentGame(page, `${label}/level`, true);
  for (const family of ['line', 'choice', 'input']) assert.ok(coverage.has(family), `${label}: ${family} task exercised`);
  assert.ok(Number(await page.locator('#starcount').textContent()) >= 1, `${label}: stars unlock after completion`);
  await page.getByRole('button', { name: 'Ще раз' }).click();
  assert.equal((await state(page)).game.i, 0, `${label}: retry starts a fresh level`);
  await page.getByRole('button', { name: 'Назад' }).click();
  assert.equal(await page.locator('#lvList .lvl').nth(1).isEnabled(), true, `${label}: next level remains unlocked`);

  await page.getByRole('button', { name: 'Назад' }).click();
  const storedStars = Number(await page.locator('#starcount').textContent());
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(Number(await page.locator('#starcount').textContent()), storedStars, `${label}: progress persists locally`);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Скинути прогрес' }).click();
  assert.equal(await page.locator('#starcount').textContent(), '0', `${label}: confirmed reset clears local progress`);

  await Promise.all([
    page.waitForURL((url) => url.pathname === '/'),
    page.locator('.catalog-link').click(),
  ]);
  await page.locator('#chooser-view:not([hidden])').waitFor();
  assert.equal(await page.locator('[data-count-for="math"]').textContent(), '7 завдань', `${label}: catalog link returns to root`);
}

async function exerciseAdvancedFlow(page, base, label) {
  await page.goto(new URL(activityPath, base).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.setItem('okruhlyandiya.v1', JSON.stringify({
    natural: { 0: 3, 1: 3, 2: 3, 3: 3, 4: 3 },
    decimal: { 0: 3, 1: 3, 2: 3, 3: 3, 4: 3 },
    marathon: { natural: 0, decimal: 0 }, sound: false, theme: 'light',
  })));
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.mode-card[data-mode="decimal"]').click();
  await page.locator('#lvList .lvl').nth(4).click();
  await page.getByRole('button', { name: 'Зрозуміло, починаємо' }).click();
  const coverage = await playCurrentGame(page, `${label}/master`, false);
  for (const family of ['input', 'choice', 'multi', 'reverse']) assert.ok(coverage.has(family), `${label}: ${family} master task exercised`);
  await page.getByRole('button', { name: 'До списку рівнів' }).click();
  await page.locator('#lvList .lvl.marathon').click();
  assert.equal((await state(page)).marathon, true, `${label}: marathon starts`);
  await playCurrentGame(page, `${label}/marathon`, false);
  assert.match(await page.locator('#resultCard').textContent(), /12 з 12 правильних відповідей/, `${label}: marathon completes`);
}

async function verifyStorageFailure(browser, base, engineName) {
  const context = await browser.newContext({ viewport: viewports.mobile, reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new Error('storage unavailable'); };
    Storage.prototype.setItem = () => { throw new Error('storage unavailable'); };
  });
  const page = await context.newPage();
  const errors = watch(page, base);
  await page.goto(new URL(activityPath, base).href, { waitUntil: 'networkidle' });
  await page.locator('.mode-card[data-mode="natural"]').click();
  await page.locator('#lvList .lvl').first().click();
  await page.getByRole('button', { name: 'Зрозуміло, починаємо' }).click();
  const options = { label: `${engineName}/storage`, coverage: new Set(), showHint: false, wrong: false, keypad: false, backspace: false };
  await answerQuestion(page, options);
  assert.deepEqual(errors, [], `${engineName}: localStorage failure is contained`);
  await context.close();
}

async function runEngine(name, browserType, base) {
  const browser = await browserType.launch({ headless: true });
  try {
    for (const [viewportName, viewport] of Object.entries(viewports)) {
      const colorScheme = viewportName === 'desktop' ? 'light' : 'dark';
      const context = await browser.newContext({ viewport, colorScheme, reducedMotion: 'reduce' });
      await context.setExtraHTTPHeaders({ 'Cache-Control': 'no-cache', Pragma: 'no-cache' });
      await context.addInitScript(() => {
        let value = 11;
        Math.random = () => {
          value = (value + 0x6d2b79f5) >>> 0;
          let next = value;
          next = Math.imul(next ^ (next >>> 15), next | 1);
          next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
          return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
        };
      });
      const page = await context.newPage();
      const errors = watch(page, base);
      const label = `${name}/${viewportName}/${colorScheme}`;
      await exerciseBasicFlow(page, base, label);
      assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true, `${label}: reduced motion active`);
      if (viewportName === 'desktop') await exerciseAdvancedFlow(page, base, label);
      assert.deepEqual(errors, [], `${label}: zero console, request, and response failures`);
      await context.close();
    }
    await verifyStorageFailure(browser, base, name);
  } finally {
    await browser.close();
  }
}

(async () => {
  const local = await localServer();
  try {
    const requested = (process.env.BROWSERS || 'chromium,webkit').split(',').map((value) => value.trim()).filter(Boolean);
    for (const name of requested) {
      assert.ok(engines[name], `supported browser engine: ${name}`);
      await runEngine(name, engines[name], local.base);
    }
    console.log(`PASS: ${requested.join(' + ')} desktop/mobile catalog, complete levels, reverse/multi/input/choice/line tasks, retry, marathon, persistence, themes, reduced motion, accessibility and network checks`);
  } finally {
    await new Promise((resolve) => local.server.close(resolve));
  }
})().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
