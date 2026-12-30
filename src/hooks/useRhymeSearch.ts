import { useEffect, useRef } from 'react';
import { rhymeClient } from '../lib/workerClient';
import { useAppStore } from '../store/useAppStore';

/**
 * Живой поиск рифм: следит за запросом, выбранным ударением и настройками,
 * шлёт запросы в воркер с небольшим debounce и отбрасывает устаревшие ответы.
 */
export function useRhymeSearch(): void {
  const query = useAppStore((s) => s.query);
  const manual = useAppStore((s) => s.manual);
  const options = useAppStore((s) => s.options);
  const ready = useAppStore((s) => s.engine.ready);
  const setResult = useAppStore((s) => s.setResult);
  const setSearching = useAppStore((s) => s.setSearching);
  const setSearchError = useAppStore((s) => s.setSearchError);
  const pushHistory = useAppStore((s) => s.pushHistory);

  const seqRef = useRef(0);

  useEffect(() => {
    if (!ready) return;
    const input = query.trim();
    if (!input) {
      seqRef.current++;
      setResult(null);
      setSearching(false);
      setSearchError(null);
      return;
    }
    if (!/[а-яё]/i.test(input)) {
      seqRef.current++;
      setResult(null);
      setSearching(false);
      setSearchError('Введите слово русскими буквами — например, «осень»');
      return;
    }

    const mySeq = ++seqRef.current;
    setSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(() => {
      rhymeClient
        .search(input, manual, options)
        .then((res) => {
          if (mySeq !== seqRef.current) return;
          if (res.ok) {
            setResult(res);
            pushHistory({
              word: res.query.word,
              display: res.query.display,
              ordinal: res.query.stressOrdinal,
              tailPhonetic: res.query.tailPhonetic,
              source: res.query.source,
            });
          } else {
            setResult(null);
            setSearchError(res.error);
          }
        })
        .catch((e: unknown) => {
          if (mySeq !== seqRef.current) return;
          setSearchError(e instanceof Error ? e.message : 'Не удалось выполнить поиск');
        })
        .finally(() => {
          if (mySeq === seqRef.current) setSearching(false);
        });
    }, 140);

    return () => window.clearTimeout(timer);
  }, [query, manual, options, ready, setResult, setSearching, setSearchError, pushHistory]);
}
