import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ClipboardCopy, Eraser, Feather, Leaf, Loader2, MousePointerClick, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { rhymeClient } from '../lib/workerClient';
import type { ManualStress, SearchOkMessage } from '../lib/protocol';
import { CATEGORY_ALL, scoreTails, type RhymeCandidate } from '../lib/rhyme';
import { CATEGORY_META } from '../lib/ui';
import { copyText } from '../lib/clipboard';
import { transcribeWord } from '../lib/phonetics';
import type { QueryInfo } from '../lib/engine';

const EXAMPLE_POEM = `За окном темнеет осень,
В лужах плавает луна.
Я спрошу у неба: «Просинь —
Это чья сейчас вина?»`;

const SCHEME_PALETTE = ['#ffb86b', '#fb7185', '#a78bfa', '#5eead4', '#7dd3fc', '#bef264', '#f0abfc', '#fdba74'];

interface WordRange {
  word: string;
  start: number;
  end: number;
}

interface SchemeItem {
  line: number;
  display: string;
  color: string;
  tailPhonetic: string;
}

function isLetter(ch: string): boolean {
  return /[а-яёА-ЯЁ]/.test(ch);
}

/** Все звуковые хвосты слова с учётом вариантов ударения (омографы вроде ви́на/вина́). */
function variantTails(q: QueryInfo | null): string[] {
  if (!q) return [];
  const set = new Set<string>();
  set.add(q.tail);
  for (const v of q.variants) {
    try {
      set.add(transcribeWord(v.word, v.ordinal).tail);
    } catch {
      // пропускаем некорректный вариант
    }
  }
  return [...set];
}

/** Найти слово под курсором (или последнее слово строки слева от курсора). */
function detectWord(text: string, pos: number): WordRange | null {
  let s = pos;
  let e = pos;
  while (s > 0 && isLetter(text[s - 1])) s--;
  while (e < text.length && isLetter(text[e])) e++;
  if (e > s) return { word: text.slice(s, e).toLowerCase(), start: s, end: e };

  let i = pos - 1;
  while (i >= 0 && text[i] !== '\n') {
    if (isLetter(text[i])) {
      e = i + 1;
      s = i;
      while (s > 0 && isLetter(text[s - 1])) s--;
      return { word: text.slice(s, e).toLowerCase(), start: s, end: e };
    }
    i--;
  }
  return null;
}

export function WorkshopView() {
  const text = useAppStore((s) => s.workshopText);
  const setText = useAppStore((s) => s.setWorkshopText);
  const showToast = useAppStore((s) => s.showToast);
  const ready = useAppStore((s) => s.engine.ready);

  const taRef = useRef<HTMLTextAreaElement>(null);
  const [active, setActive] = useState<WordRange | null>(null);
  const [locked, setLocked] = useState<WordRange | null>(null);
  const [suggest, setSuggest] = useState<SearchOkMessage | null>(null);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [editorHideBanal, setEditorHideBanal] = useState(true);
  const [editorManual, setEditorManual] = useState<ManualStress | null>(null);
  const [scheme, setScheme] = useState<SchemeItem[]>([]);

  const target = locked ?? active;

  // при смене слова сбрасываем ручное ударение
  useEffect(() => {
    setEditorManual(null);
  }, [target?.word]);

  // --- подбор рифм к активному слову ---
  useEffect(() => {
    const word = target?.word;
    if (!ready || !word || !/[а-яё]/.test(word)) {
      setSuggest(null);
      setSuggestLoading(false);
      return;
    }
    let cancelled = false;
    setSuggestLoading(true);
    const timer = window.setTimeout(() => {
      rhymeClient
        .search(word, editorManual, {
          minScore: 0.35,
          categories: CATEGORY_ALL,
          hideBanal: editorHideBanal,
          sort: 'fresh',
          limit: 600,
        })
        .then((res) => {
          if (cancelled) return;
          if (res.ok) setSuggest(res);
          else setSuggest(null);
        })
        .catch(() => {
          if (!cancelled) setSuggest(null);
        })
        .finally(() => {
          if (!cancelled) setSuggestLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [target?.word, editorHideBanal, editorManual, ready]);

  // --- схема рифмовки окончаний строк ---
  useEffect(() => {
    const endings: { line: number; word: string }[] = [];
    text.split('\n').forEach((line, idx) => {
      const m = line.match(/[а-яёА-ЯЁ]+/g);
      if (m && m.length > 0) endings.push({ line: idx + 1, word: m[m.length - 1].toLowerCase() });
    });
    if (endings.length === 0) {
      setScheme([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      rhymeClient
        .transcribeMany(endings.map((e) => e.word))
        .then((res) => {
          if (cancelled) return;
          const reps: string[][] = [];
          const items: SchemeItem[] = endings.map((e, i) => {
            const q = res.items[i];
            if (!q) return { line: e.line, display: e.word, color: '#6f6882', tailPhonetic: '' };
            const tails = variantTails(q);
            let g = reps.findIndex((group) => group.some((a) => tails.some((b) => scoreTails(a, b) >= 0.9)));
            if (g < 0) {
              reps.push(tails);
              g = reps.length - 1;
            }
            return {
              line: e.line,
              display: q.display,
              color: SCHEME_PALETTE[g % SCHEME_PALETTE.length],
              tailPhonetic: q.tailPhonetic,
            };
          });
          setScheme(items);
        })
        .catch(() => undefined);
    }, 420);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [text]);

  // --- обработчики редактора ---
  const syncActive = useCallback(
    (value: string, pos: number, keepLocked: boolean) => {
      const a = detectWord(value, pos);
      setActive(a);
      if (!keepLocked) {
        setLocked(null);
        return;
      }
      setLocked((prev) => {
        if (!prev) return prev;
        if (!a || a.start !== prev.start || a.end !== prev.end) return null;
        return prev;
      });
    },
    [],
  );

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setText(value);
    syncActive(value, e.target.selectionStart ?? value.length, false);
  };

  const handleSelect = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    syncActive(text, el.selectionStart ?? 0, true);
  };

  const insert = (c: RhymeCandidate) => {
    const t = target;
    if (!t) return;
    const before = text.slice(0, t.start);
    const after = text.slice(t.end);
    const newText = before + c.word + after;
    const caret = before.length + c.word.length;
    setText(newText);
    const range: WordRange = { word: t.word, start: before.length, end: caret };
    setLocked(range);
    setActive({ word: c.word, start: before.length, end: caret });
    window.requestAnimationFrame(() => {
      const ta = taRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(caret, caret);
      }
    });
    showToast(`Вставлено: ${c.display}`);
  };

  const copyPoem = () => {
    if (!text.trim()) {
      showToast('Пока нечего копировать');
      return;
    }
    void copyText(text).then((ok) => showToast(ok ? 'Стих скопирован' : 'Не удалось скопировать'));
  };

  const clearPoem = () => {
    if (!text.trim()) return;
    setText('');
    setActive(null);
    setLocked(null);
    setSuggest(null);
    setScheme([]);
    showToast('Черновик очищен');
    taRef.current?.focus();
  };

  const loadExample = () => {
    setText(EXAMPLE_POEM);
    setActive(null);
    setLocked(null);
    setEditorManual(null);
    showToast('Пример загружен — поставьте курсор на слово');
    window.requestAnimationFrame(() => {
      const ta = taRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    });
  };

  // --- подсказки для панели ---
  const suggestions = useMemo(() => {
    if (!suggest) return [];
    const exact = suggest.results.filter((r) => r.category === 'rich' || r.category === 'exact').slice(0, 8);
    const approx = suggest.results.filter((r) => r.category === 'approx').slice(0, 6);
    const asson = suggest.results.filter((r) => r.category === 'assonance').slice(0, 4);
    return [...exact, ...approx, ...asson];
  }, [suggest]);

  const linesCount = text.length === 0 ? 0 : text.split('\n').length;
  const charsCount = text.replace(/\s/g, '').length;
  const queryInfo = suggest?.query ?? null;
  const showSuggestions = !!target && !!suggest && suggestions.length > 0;

  return (
    <div className="animate-fade-up">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.24em] text-amber-100/70">
            <Feather size={13} />
            мастерская
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-cream sm:text-3xl">
            Пишите стих — <span className="font-serif text-[1.15em] font-semibold italic text-gradient">рифмы под рукой</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/45">
            Поставьте курсор на слово или в конец строки — справа появятся рифмы. Кликните по подходящей, чтобы вставить
            её в текст.
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        {/* Редактор */}
        <section className="glass flex flex-col rounded-3xl p-4 sm:p-6 lg:self-start">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-white/60">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.05] text-amber-200/80">
                <Feather size={15} />
              </span>
              <span className="font-medium text-white/75">Черновик</span>
              <span className="hidden text-xs text-white/30 sm:inline">
                {linesCount} {linesCount === 1 ? 'строка' : linesCount >= 2 && linesCount <= 4 ? 'строки' : 'строк'} · {charsCount} знаков
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={loadExample}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-white/60 transition hover:border-amber-300/30 hover:text-amber-100"
              >
                <Sparkles size={13} />
                Пример
              </button>
              <button
                onClick={copyPoem}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-white/60 transition hover:border-amber-300/30 hover:text-amber-100"
              >
                <ClipboardCopy size={13} />
                Скопировать
              </button>
              <button
                onClick={clearPoem}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-white/60 transition hover:border-rose-300/30 hover:text-rose-200"
              >
                <Eraser size={13} />
                Очистить
              </button>
            </div>
          </div>

          <div className="relative mt-4">
            <textarea
              ref={taRef}
              value={text}
              onChange={handleChange}
              onSelect={handleSelect}
              onClick={handleSelect}
              onKeyUp={handleSelect}
              placeholder="Здесь рождается стих…"
              spellCheck={false}
              className="poem-area h-[330px] w-full resize-none bg-transparent font-serif text-[1.3rem] leading-[1.9] text-cream outline-none sm:h-[400px] sm:text-[1.45rem]"
              aria-label="Текст стихотворения"
            />
            <span className="pointer-events-none absolute bottom-0 right-1 h-6 w-6 rounded-br-lg border-b border-r border-white/[0.08]" />
          </div>

          <div className="mt-4 border-t border-white/[0.06] pt-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] uppercase tracking-[0.2em] text-white/30">Схема рифмовки строк</span>
              {scheme.length > 0 && <span className="text-[11px] text-white/25">одинаковый цвет — созвучные окончания</span>}
            </div>
            {scheme.length === 0 ? (
              <p className="mt-2 text-[13px] text-white/30">
                Допишите хотя бы одну строку — покажем, какие окончания рифмуются между собой.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {scheme.map((s) => (
                  <span
                    key={s.line}
                    data-testid="scheme-chip"
                    data-color={s.color}
                    className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.03] py-1 pl-2.5 pr-3"
                    title={s.tailPhonetic ? `Звуковой хвост: [${s.tailPhonetic}]` : undefined}
                  >
                    <span className="text-[10px] tabular-nums text-white/25">{s.line}</span>
                    <span className="font-serif text-[15px] leading-none text-white/80">{s.display}</span>
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: s.color, boxShadow: `0 0 10px ${s.color}` }}
                    />
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Подсказки */}
        <aside className="glass flex max-h-[calc(100vh-6rem)] flex-col rounded-3xl p-4 sm:p-6 lg:sticky lg:top-24 lg:self-start">
          {!target && (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.03] text-amber-200/70">
                <MousePointerClick size={22} />
              </span>
              <h2 className="mt-5 font-serif text-2xl text-cream">Рифмы появятся здесь</h2>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/40">
                Начните печатать стих в редакторе или поставьте курсор на любое слово — мы сразу подберём созвучия.
              </p>
              <div className="mt-6 w-full max-w-xs space-y-2 text-left text-[13px] text-white/40">
                {['Напечатайте строку или нажмите «Пример»', 'Поставьте курсор на слово или в конец строки', 'Кликните по рифме — она встанет в текст'].map((step, i) => (
                  <div key={step} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[10px] font-semibold text-amber-200/80">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {target && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-[0.22em] text-white/35">Рифмы к слову</div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <span data-testid="workshop-query-word" className="break-words font-serif text-[2rem] font-semibold leading-[1.1] text-cream">
                      {queryInfo?.display ?? target.word}
                    </span>
                    {queryInfo && <span className="font-mono text-xs text-amber-100/60">[{queryInfo.tailPhonetic}]</span>}
                  </div>
                </div>
                {suggestLoading && <Loader2 size={17} className="mt-1 shrink-0 animate-spin text-amber-200/70" />}
              </div>

              {queryInfo && queryInfo.variants.length > 1 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] text-white/30">ударение:</span>
                  {queryInfo.variants.map((v) => {
                    const activeVariant = v.ordinal === queryInfo.stressOrdinal && v.word === queryInfo.word;
                    return (
                      <button
                        key={`${v.ordinal}|${v.word}`}
                        onClick={() => setEditorManual({ ordinal: v.ordinal, word: v.word })}
                        className={`rounded-lg border px-2.5 py-1 font-serif text-[15px] leading-none transition ${
                          activeVariant
                            ? 'border-amber-300/45 bg-amber-300/[0.14] text-amber-100'
                            : 'border-white/[0.08] bg-white/[0.03] text-white/50 hover:border-amber-300/25 hover:text-amber-100'
                        }`}
                      >
                        {v.display}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
                <button
                  role="switch"
                  aria-checked={editorHideBanal}
                  onClick={() => setEditorHideBanal((v) => !v)}
                  className="inline-flex items-center gap-2 text-left"
                  title="Скрыть продуктивные суффиксные окончания и заезженные пары"
                >
                  <span
                    className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors ${
                      editorHideBanal ? 'bg-gradient-to-r from-sun to-coral' : 'bg-white/[0.12]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-all ${
                        editorHideBanal ? 'left-[1.05rem]' : 'left-0.5'
                      }`}
                    />
                  </span>
                  <span className={`inline-flex items-center gap-1.5 text-xs ${editorHideBanal ? 'text-cream' : 'text-white/50'}`}>
                    <Leaf size={12} />
                    Только свежие
                  </span>
                </button>
                {suggest && <span className="text-[11px] text-white/25">{suggest.ms} мс</span>}
              </div>

              <div className="-mx-2 mt-3 flex-1 space-y-0.5 overflow-y-auto pr-1">
                {suggestLoading && suggestions.length === 0 && (
                  <div className="space-y-2 px-2 py-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="skeleton h-11 rounded-xl" />
                    ))}
                  </div>
                )}

                {!suggestLoading && suggest && suggestions.length === 0 && (
                  <div className="px-2 py-8 text-center text-sm text-white/40">
                    Ничего не нашлось. Попробуйте отключить «Только свежие» или выбрать другое слово.
                  </div>
                )}

                {suggestions.map((s) => {
                  const meta = CATEGORY_META[s.category];
                  return (
                    <button
                      key={`${s.word}|${s.stressOrdinal}|${s.tail}`}
                      onClick={() => insert(s)}
                      className="group flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition hover:border-white/[0.08] hover:bg-white/[0.05]"
                      title="Вставить в стих"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-serif text-[1.3rem] font-semibold leading-tight text-cream transition group-hover:text-amber-50">
                          {s.display}
                        </span>
                        <span className="mt-0.5 block font-mono text-[10px] text-white/30">[{s.tailPhonetic}]</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2.5">
                        <span className={`hidden items-center gap-1.5 text-[11px] sm:inline-flex ${meta.text}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                          {meta.short}
                        </span>
                        <span className="w-9 text-right text-xs tabular-nums text-white/40">{Math.round(s.score * 100)}%</span>
                        <ArrowRight size={14} className="text-white/20 transition group-hover:translate-x-0.5 group-hover:text-amber-200" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {showSuggestions && (
                <div className="mt-3 border-t border-white/[0.06] pt-3 text-[11px] text-white/25">
                  Кликните по слову — оно встанет вместо выделенного. Список останется, пока вы не начнёте печатать.
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
