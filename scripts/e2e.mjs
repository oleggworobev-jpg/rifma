import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function findBrowser() {
  const candidates = [
    process.env.BROWSER_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  for (const p of candidates) if (p && fs.existsSync(p)) return p;
  throw new Error('Не найден Edge/Chrome. Укажите путь через переменную окружения BROWSER_PATH.');
}

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173/rifma/';
fs.mkdirSync('shots', { recursive: true });

const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.body.innerText.includes('Загружаем словарь'), null, { timeout: 90000 });
await page.waitForTimeout(500);

const input = page.locator('input[aria-label="Слово для поиска рифм"]');
const queryWord = page.getByTestId('query-word');
const queryCard = page.locator('section.glass').first();

async function search(w) {
  await input.fill(w);
  await page.waitForTimeout(900);
}

// 1. любовь
await search('любовь');
assert.equal(await queryWord.textContent(), 'любо́вь');
const exactSection = page.locator('[data-section="Точные и богатые"]');
await exactSection.waitFor();
const exactText = await exactSection.innerText();
assert.ok(exactText.includes('кро́вь'), 'кровь should be in exact section');
assert.ok(exactText.includes('вно́вь'), 'вновь should be in exact section');
const exactWords = await exactSection.locator('article button[title="Подобрать рифмы к этому слову"]').allInnerTexts();
assert.ok(!exactWords.map((s) => s.trim()).includes('любо́вь'), 'query word must be excluded');
console.log('1. любовь: ok,', exactWords.length, 'exact/rich cards');

// 2. ассонансы: весь диапазон
await page.getByRole('button', { name: /^Ассонансы/ }).click();
await page.waitForTimeout(800);
const assonSection = page.locator('[data-section="Ассонансы"]');
await assonSection.waitFor();
assert.equal(await page.locator('[data-section="Точные и богатые"]').count(), 0);
const assonTexts = await assonSection.locator('article').allInnerTexts();
assert.ok(assonTexts.every((t) => t.includes('Ассонанс')));
for (let i = 0; i < 4; i++) {
  const btn = assonSection.getByRole('button', { name: /Показать ещё/ });
  if ((await btn.count()) === 0) break;
  await btn.click();
  await page.waitForTimeout(250);
}
const scores = (await assonSection.locator('article svg + span').allInnerTexts()).map((s) => parseInt(s, 10)).filter((n) => !Number.isNaN(n));
const minScore = Math.min(...scores);
assert.ok(minScore <= 40, `deep assonances should be reachable, got min ${minScore}`);
console.log('2. ассонансы: ok, min score', minScore, 'cards', scores.length);
await page.screenshot({ path: 'shots/07-osen-assonansy.png', fullPage: true });

// 3. сброс фильтров
await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
await page.waitForTimeout(800);
assert.ok(await page.locator('[data-section="Точные и богатые"]').count());

// 4. омограф замок
await search('замок');
assert.equal(await queryWord.textContent(), 'за́мок');
await page.getByRole('button', { name: 'замо́к', exact: true }).click();
await page.waitForTimeout(900);
assert.equal(await queryWord.textContent(), 'замо́к');
assert.ok((await page.locator('[data-section="Точные и богатые"]').innerText()).includes('мо́г'), 'замо́к should rhyme with мог');
console.log('4. омограф замок: ok');

// 5. ё: звёзды vs звезды
await search('звёзды');
assert.ok((await queryCard.innerText()).includes('ˈozdɨ'));
assert.ok((await page.locator('[data-section="Точные и богатые"]').innerText()).includes('кинозвёзды'));
await search('звезды');
assert.ok((await queryCard.innerText()).includes('ˈezdɨ'));
console.log('5. ё: ok');

// 6. скрыть банальное + баннер
await search('дорога');
await page.getByRole('switch').first().click();
await page.waitForTimeout(900);
assert.ok((await page.locator('body').innerText()).includes('скрыто фильтром «Скрыть банальное»'));
await page.getByRole('button', { name: 'Показать', exact: true }).click();
await page.waitForTimeout(900);
assert.ok((await page.locator('[data-section="Точные и богатые"]').innerText()).includes('ро́га'));
await page.getByRole('switch').first().click();
await page.waitForTimeout(600);
console.log('6. скрыть банальное: ok');

// 7. избранное
await search('любовь');
const firstBookmark = page.locator('[data-section="Точные и богатые"] article').first().getByRole('button', { name: 'В избранное' });
await firstBookmark.click();
await page.waitForTimeout(350);
assert.ok((await page.locator('body').innerText()).includes('Добавлено в избранное'));
await page.locator('header').getByRole('button', { name: /Избранное/ }).click();
await page.waitForTimeout(500);
const drawer = page.locator('aside[aria-label="Избранное"]');
await drawer.waitFor();
const drawerText = await drawer.innerText();
assert.ok(drawerText.includes('сохранённая рифма'), 'drawer should show favorites count, got: ' + drawerText.slice(0, 80));
await page.screenshot({ path: 'shots/11-favorites.png' });
await drawer.getByRole('button', { name: 'Закрыть избранное' }).click();
await page.waitForTimeout(400);
console.log('7. избранное: ok');

// 8. мастерская
await page.getByRole('button', { name: 'Мастерская' }).click();
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Пример' }).click();
await page.waitForTimeout(500);
const ta = page.locator('textarea[aria-label="Текст стихотворения"]');
await ta.click();
await page.keyboard.press('Control+End');
await page.keyboard.press('ArrowUp');
await page.keyboard.press('ArrowUp');
await page.keyboard.press('End');
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(1400);
const aside = page.locator('aside');
const asideText = await aside.innerText();
assert.ok(asideText.includes('луна́'), 'suggestions should be for луна́');
const chips = page.getByTestId('scheme-chip');
assert.equal(await chips.count(), 4);
const colors = await chips.evaluateAll((els) => els.map((e) => e.getAttribute('data-color')));
console.log('scheme colors', colors);
assert.equal(colors[0], colors[2], 'осень and просинь should rhyme');
assert.equal(colors[1], colors[3], 'луна and вина should rhyme');
assert.notEqual(colors[0], colors[1]);
await page.screenshot({ path: 'shots/12-workshop.png' });

const firstSuggestion = aside.locator('button[title="Вставить в стих"]').first();
const suggestionWord = (await firstSuggestion.innerText()).split('\n')[0].trim();
await firstSuggestion.click();
await page.waitForTimeout(450);
const taValue = await ta.inputValue();
console.log('inserted', suggestionWord, '=> line 2:', taValue.split('\n')[1]);
assert.ok(!taValue.split('\n')[1].includes('плавает луна.'), 'word should be replaced');
assert.ok(taValue.split('\n')[1].endsWith('.'), 'punctuation should be preserved');
assert.ok((await aside.innerText()).includes('луна́'), 'suggestions stay for the original word after insertion');
await page.screenshot({ path: 'shots/13-workshop-inserted.png' });
await page.keyboard.type('!');
await page.waitForTimeout(900);
const workshopWord = await page.getByTestId('workshop-query-word').textContent();
console.log('after typing, workshop word =', workshopWord);
assert.notEqual(workshopWord, 'луна́', 'typing unlocks suggestions and re-targets the active word');
console.log('8. мастерская: ok');

// 9. мобильная ширина: нет горизонтального скролла
const mobile = await context.newPage();
await mobile.setViewportSize({ width: 390, height: 844 });
await mobile.goto(BASE, { waitUntil: 'domcontentloaded' });
await mobile.waitForFunction(() => !document.body.innerText.includes('Загружаем словарь'), null, { timeout: 90000 });
await mobile.locator('input[aria-label="Слово для поиска рифм"]').fill('осень');
await mobile.waitForTimeout(1200);
const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
assert.ok(overflow <= 1, `mobile horizontal overflow: ${overflow}px`);
await mobile.screenshot({ path: 'shots/10-mobile-osen.png', fullPage: true });
console.log('9. мобильная вёрстка: ok');

assert.deepEqual(errors, [], 'no console/page errors');
console.log('E2E OK');
await browser.close();
