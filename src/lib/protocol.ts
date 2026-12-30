/** Протокол обмена между UI и веб-воркером. */

import type { QueryInfo } from './engine';
import type { CategoryCounts, RhymeCandidate, SearchOptions } from './rhyme';

export interface ManualStress {
  ordinal: number;
  word?: string;
}

export interface InitRequest {
  type: 'init';
  dictUrl: string;
}

export interface SearchRequest {
  type: 'search';
  id: number;
  input: string;
  manual: ManualStress | null;
  options: SearchOptions;
}

export interface TranscribeManyRequest {
  type: 'transcribeMany';
  id: number;
  words: string[];
}

export type WorkerRequest = InitRequest | SearchRequest | TranscribeManyRequest;

export interface ReadyMessage {
  type: 'ready';
  stats: { words: number; tails: number; lookup: number; loadMs: number };
}

export interface ProgressMessage {
  type: 'progress';
  stage: 'download' | 'parse';
  loaded: number;
  total: number;
}

export interface WorkerErrorMessage {
  type: 'error';
  message: string;
}

export interface SearchOkMessage {
  type: 'search';
  id: number;
  ok: true;
  query: QueryInfo;
  results: RhymeCandidate[];
  counts: CategoryCounts;
  ms: number;
}

export interface SearchFailMessage {
  type: 'search';
  id: number;
  ok: false;
  error: string;
}

export interface TranscribeManyMessage {
  type: 'transcribeMany';
  id: number;
  items: (QueryInfo | null)[];
}

export type WorkerResponse =
  | ReadyMessage
  | ProgressMessage
  | WorkerErrorMessage
  | SearchOkMessage
  | SearchFailMessage
  | TranscribeManyMessage;
