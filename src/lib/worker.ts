/// <reference lib="webworker" />

/**
 * Веб-воркер: загружает словарь, держит его в памяти и обслуживает запросы поиска.
 * UI не блокируется даже во время загрузки, распаковки и разбора индекса.
 */

import { parseDictionary, type ParsedDictionary } from './dict-format';
import { createStressEngine, transcribeFromInfo, transcribeQuery, type StressEngine } from './engine';
import { searchRhymes } from './rhyme';
import type {
  ProgressMessage,
  SearchFailMessage,
  SearchOkMessage,
  TranscribeManyMessage,
  TranscribeManyRequest,
  WorkerRequest,
  WorkerResponse,
} from './protocol';

let dict: ParsedDictionary | null = null;
let engine: StressEngine | null = null;

function post(msg: WorkerResponse): void {
  (self as unknown as { postMessage(m: WorkerResponse): void }).postMessage(msg);
}

function postProgress(stage: ProgressMessage['stage'], loaded: number, total: number): void {
  post({ type: 'progress', stage, loaded, total });
}

function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

function getDecompressionStream(): typeof DecompressionStream | null {
  return typeof DecompressionStream !== 'undefined' ? DecompressionStream : null;
}

async function gunzipBuffer(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const DS = getDecompressionStream();
  if (!DS) throw new Error('Браузер не поддерживает распаковку gzip. Обновите браузер.');
  const gunzip = new DS('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>;
  const stream = new Blob([buf]).stream().pipeThrough(gunzip);
  return new Response(stream).arrayBuffer();
}

/**
 * Загрузить словарь и вернуть сырой ArrayBuffer.
 * Поддерживает и dict.bin.gz, и несжатый dict.bin (определяем по magic-байтам),
 * поэтому файл можно отдавать с любого статического хостинга.
 */
async function loadDictionary(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Не удалось загрузить словарь (HTTP ${res.status})`);
  const total = Number(res.headers.get('content-length') ?? 0);

  if (!res.body) {
    const raw = await res.arrayBuffer();
    return isGzip(new Uint8Array(raw)) ? gunzipBuffer(raw) : raw;
  }

  const reader = res.body.getReader();
  const first = await reader.read();
  if (first.done || !first.value) throw new Error('Файл словаря пуст');

  const firstChunk = first.value;
  const gzipped = isGzip(firstChunk);
  if (gzipped && !getDecompressionStream()) {
    throw new Error('Браузер не поддерживает распаковку gzip. Обновите браузер.');
  }

  let loaded = firstChunk.byteLength;
  let lastReport = 0;
  if (total > 0) {
    lastReport = loaded;
    postProgress('download', loaded, total);
  }

  // Поток исходных байтов: сначала первый уже прочитанный чанк, затем остальное.
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(firstChunk);
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      if (!value) return;
      loaded += value.byteLength;
      if (loaded - lastReport > 400_000 || (total > 0 && loaded >= total)) {
        lastReport = loaded;
        postProgress('download', loaded, total || loaded);
      }
      controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });

  let output: ReadableStream<Uint8Array> = source;
  if (gzipped) {
    const DS = getDecompressionStream()!;
    const gunzip = new DS('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>;
    output = source.pipeThrough(gunzip);
  }

  const outReader = output.getReader();
  const chunks: Uint8Array[] = [];
  let outLen = 0;
  for (;;) {
    const { done, value } = await outReader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      outLen += value.byteLength;
    }
  }
  const merged = new Uint8Array(outLen);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.byteLength;
  }
  return merged.buffer;
}

async function init(dictUrl: string): Promise<void> {
  try {
    const t0 = performance.now();
    const buffer = await loadDictionary(dictUrl);

    postProgress('parse', buffer.byteLength, buffer.byteLength);
    // даём браузеру перерисовать прогресс перед синхронным разбором
    await new Promise((r) => setTimeout(r, 0));

    dict = parseDictionary(buffer);
    engine = createStressEngine(dict);

    post({
      type: 'ready',
      stats: {
        words: dict.header.wordCount,
        tails: dict.header.tailCount,
        lookup: dict.header.lookupCount,
        loadMs: Math.round(performance.now() - t0),
      },
    });
  } catch (e) {
    post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
}

function handleSearch(req: Extract<WorkerRequest, { type: 'search' }>): void {
  if (!dict || !engine) {
    post({ type: 'search', id: req.id, ok: false, error: 'Словарь ещё не загружен' } satisfies SearchFailMessage);
    return;
  }
  const t0 = performance.now();
  const q = transcribeQuery(engine, req.input, req.manual?.ordinal ?? null, req.manual?.word ?? null);
  if (!q) {
    post({ type: 'search', id: req.id, ok: false, error: 'Введите слово русскими буквами' } satisfies SearchFailMessage);
    return;
  }
  const t = transcribeFromInfo(engine, q);
  const outcome = searchRhymes(dict, t, req.options);
  const msg: SearchOkMessage = {
    type: 'search',
    id: req.id,
    ok: true,
    query: q,
    results: outcome.results,
    counts: outcome.counts,
    ms: Math.round((performance.now() - t0) * 10) / 10,
  };
  post(msg);
}

function handleTranscribeMany(req: TranscribeManyRequest): void {
  if (!engine) {
    post({ type: 'transcribeMany', id: req.id, items: req.words.map(() => null) } satisfies TranscribeManyMessage);
    return;
  }
  const items = req.words.map((w) => transcribeQuery(engine!, w));
  post({ type: 'transcribeMany', id: req.id, items } satisfies TranscribeManyMessage);
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  switch (msg.type) {
    case 'init':
      void init(msg.dictUrl);
      break;
    case 'search':
      handleSearch(msg);
      break;
    case 'transcribeMany':
      handleTranscribeMany(msg);
      break;
  }
});
