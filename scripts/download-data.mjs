/**
 * Скачивание исходных данных для сборки словаря.
 * Запуск: npm run data:download
 *
 * Файлы кладутся в data/raw/ (не коммитятся, см. .gitignore).
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
fs.mkdirSync(RAW, { recursive: true });

const FILES = [
  {
    name: 'russian_accents_full.json',
    url: 'https://github.com/davnozdu/supertonic-dictionaries/releases/download/russian-v1.0/russian_accents_full.json',
    approx: '172 МБ',
    what: 'словоформы с ударением и буквой ё (Supertonic Dictionaries / RUAccent, MIT)',
  },
  {
    name: 'omographs.json.gz',
    url: 'https://huggingface.co/ruaccent/accentuator/resolve/main/dictionary/omographs.json.gz',
    approx: '0.2 МБ',
    what: 'варианты ударения омографов (RUAccent, MIT)',
  },
  {
    name: 'term2freq.7z',
    url: 'https://raw.githubusercontent.com/Koziev/NLP_Datasets/master/WordformFrequencies/Data/term2freq.7z',
    approx: '21 МБ',
    what: 'частотный словарь словоформ с частями речи (NLP_Datasets Н. Козиева, CC0)',
  },
];

async function download(file) {
  const dest = path.join(RAW, file.name);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) {
    console.log(`✓ ${file.name} уже скачан`);
    return;
  }
  console.log(`↓ ${file.name} — ${file.what} (${file.approx})…`);
  const res = await fetch(file.url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} для ${file.url}`);
  const tmp = `${dest}.part`;
  const out = fs.createWriteStream(tmp);
  const reader = res.body.getReader();
  let loaded = 0;
  let lastReport = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out.write(Buffer.from(value));
    loaded += value.byteLength;
    if (loaded - lastReport > 16 * 1024 * 1024) {
      lastReport = loaded;
      console.log(`  … ${(loaded / 1048576).toFixed(0)} МБ`);
    }
  }
  await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
  fs.renameSync(tmp, dest);
  console.log(`  готово: ${(loaded / 1048576).toFixed(1)} МБ`);
}

for (const file of FILES) {
  await download(file);
}

const dat = path.join(RAW, 'term2freq.dat');
if (!fs.existsSync(dat)) {
  console.log('Распаковка term2freq.7z…');
  try {
    execFileSync('tar', ['-xf', path.join(RAW, 'term2freq.7z'), '-C', RAW], { stdio: 'inherit' });
  } catch {
    console.error('Не удалось распаковать term2freq.7z через tar. Распакуйте его в data/raw/ вручную (7-Zip) — нужен файл term2freq.dat.');
    process.exitCode = 1;
  }
}
if (fs.existsSync(dat)) {
  fs.rmSync(path.join(RAW, 'term2freq.7z'), { force: true });
  console.log('✓ term2freq.dat на месте');
}

console.log('\nДанные готовы. Соберите словарь: npm run dict:build');
