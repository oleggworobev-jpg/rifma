/** Клиент веб-воркера: singleton, промисы по id запроса. */

import type { ManualStress, WorkerRequest, WorkerResponse, ProgressMessage, ReadyMessage, SearchOkMessage, SearchFailMessage, TranscribeManyMessage } from './protocol';
import type { SearchOptions } from './rhyme';

export type SearchResultMessage = SearchOkMessage | SearchFailMessage;

type Pending = {
  resolve: (value: never) => void;
  reject: (reason: Error) => void;
};

class RhymeClient {
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private nextId = 1;

  onProgress: ((p: ProgressMessage) => void) | null = null;
  onReady: ((m: ReadyMessage) => void) | null = null;
  onError: ((message: string) => void) | null = null;

  init(dictUrl: string): void {
    if (this.worker) return;
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => this.handle(event.data);
    worker.onerror = (event) => {
      this.onError?.(event.message || 'Ошибка веб-воркера');
    };
    worker.postMessage({ type: 'init', dictUrl } satisfies WorkerRequest);
  }

  private handle(msg: WorkerResponse): void {
    switch (msg.type) {
      case 'progress':
        this.onProgress?.(msg);
        break;
      case 'ready':
        this.onReady?.(msg);
        break;
      case 'error':
        this.onError?.(msg.message);
        break;
      case 'search': {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          (p.resolve as (v: SearchResultMessage) => void)(msg);
        }
        break;
      }
      case 'transcribeMany': {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          (p.resolve as (v: TranscribeManyMessage) => void)(msg);
        }
        break;
      }
    }
  }

  private request<T>(msg: WorkerRequest, id: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (!this.worker) {
        reject(new Error('Воркер не запущен'));
        return;
      }
      this.pending.set(id, { resolve: resolve as (v: never) => void, reject });
      this.worker.postMessage(msg);
    });
  }

  search(input: string, manual: ManualStress | null, options: SearchOptions): Promise<SearchResultMessage> {
    const id = this.nextId++;
    return this.request<SearchResultMessage>({ type: 'search', id, input, manual, options }, id);
  }

  transcribeMany(words: string[]): Promise<TranscribeManyMessage> {
    const id = this.nextId++;
    return this.request<TranscribeManyMessage>({ type: 'transcribeMany', id, words }, id);
  }
}

export const rhymeClient = new RhymeClient();
