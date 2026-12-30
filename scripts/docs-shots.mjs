import { chromium } from 'playwright-core';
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
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  for (const p of candidates) if (p && fs.existsSync(p)) return p;
  throw new Error('Не найден Edge/Chrome. Укажите путь через переменную окружения BROWSER_PATH.');
}

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173/rifma/';
fs.mkdirSync('docs', { recursive: true });

const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.body.innerText.includes('Загружаем словарь'), null, { timeout: 90000 });
await page.waitForTimeout(800);
await page.screenshot({ path: 'docs/home.png' });

const input = page.locator('input[aria-label="Слово для поиска рифм"]');
await input.fill('любовь');
await page.waitForTimeout(1100);
await page.screenshot({ path: 'docs/search.png' });

// ассонансы: показать весь диапазон
await input.fill('осень');
await page.waitForTimeout(900);
await page.getByRole('button', { name: /^Ассонансы/ }).click();
await page.waitForTimeout(900);
for (let i = 0; i < 3; i++) {
  const more = page.getByRole('button', { name: /Показать ещё/ }).first();
  if (await more.count()) {
    await more.click();
    await page.waitForTimeout(300);
  }
}
await page.evaluate(() => {
  const el = document.querySelector('[data-section="Ассонансы"]');
  if (el) window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 80 + el.getBoundingClientRect().height - 760, behavior: 'instant' });
});
await page.waitForTimeout(500);
await page.screenshot({ path: 'docs/assonances.png' });

// мастерская
await page.getByRole('button', { name: 'Мастерская' }).click();
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'Пример' }).click();
await page.waitForTimeout(2600);
const ta = page.locator('textarea[aria-label="Текст стихотворения"]');
await ta.click();
await page.keyboard.press('Control+End');
await page.keyboard.press('ArrowUp');
await page.keyboard.press('ArrowUp');
await page.keyboard.press('End');
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(1400);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
await page.screenshot({ path: 'docs/workshop.png' });

// мобильная версия
const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const mobile = await mobileCtx.newPage();
await mobile.goto(BASE, { waitUntil: 'domcontentloaded' });
await mobile.waitForFunction(() => !document.body.innerText.includes('Загружаем словарь'), null, { timeout: 90000 });
await mobile.waitForTimeout(600);
await mobile.screenshot({ path: 'docs/mobile-home.png' });
await mobile.locator('input[aria-label="Слово для поиска рифм"]').fill('осень');
await mobile.waitForTimeout(1200);
await mobile.evaluate(() => window.scrollTo({ top: 120, behavior: 'instant' }));
await mobile.waitForTimeout(300);
await mobile.screenshot({ path: 'docs/mobile.png' });

await browser.close();
console.log('docs screenshots done');
