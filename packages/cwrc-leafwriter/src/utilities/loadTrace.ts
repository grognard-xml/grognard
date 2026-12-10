/**
 * Document-load timing.
 *
 * One trace covers one document open: from the tab switch (or the first
 * loadDocumentXML call) until the main thread has been quiet for QUIET_MS
 * after `documentLoaded`. It records
 *  - named phases (time since the previous mark),
 *  - the synchronous cost of each event subscriber fired while it runs,
 *  - long tasks (>50 ms) on the main thread, so deferred work that the
 *    phases and subscribers miss still shows up in the total.
 *
 * The summary is logged at info level and the last traces are kept on
 * `window.__grognardLoadTimings`, so packaged builds (where info logs are
 * hidden) can still be inspected from DevTools.
 */
import { log } from './log';

const QUIET_MS = 1500;
const MAX_TRACE_MS = 30_000;
const KEEP_TRACES = 10;

export interface LoadTracePhase {
  name: string;
  /** ms since the previous phase mark */
  ms: number;
  /** ms since the trace started */
  at: number;
}

export interface LoadTraceSubscriber {
  event: string;
  source: string;
  ms: number;
  at: number;
}

export interface LoadTraceResult {
  label: string;
  startedAt: string;
  /** documentLoaded fired, ms since start (null if it never did) */
  documentLoadedAt: number | null;
  /** last long task ended / documentLoaded, whichever is later */
  settledAt: number;
  phases: LoadTracePhase[];
  subscribers: LoadTraceSubscriber[];
  longTasks: { at: number; ms: number }[];
  longTasksAfterLoadMs: number;
}

interface ActiveTrace {
  label: string;
  t0: number;
  last: number;
  startedAt: string;
  documentLoadedAt: number | null;
  phases: LoadTracePhase[];
  subscribers: LoadTraceSubscriber[];
  longTasks: { at: number; ms: number }[];
  observer: PerformanceObserver | null;
  quietTimer: ReturnType<typeof setTimeout> | null;
  capTimer: ReturnType<typeof setTimeout> | null;
}

declare global {
  interface Window {
    __grognardLoadTimings?: LoadTraceResult[];
  }
}

let active: ActiveTrace | null = null;

const now = () => performance.now();
const round = (ms: number) => Math.round(ms * 10) / 10;

const startLongTaskObserver = (trace: ActiveTrace) => {
  if (typeof PerformanceObserver === 'undefined') return null;
  if (!PerformanceObserver.supportedEntryTypes?.includes('longtask')) return null;
  const observer = new PerformanceObserver((list) => {
    if (active !== trace) return;
    for (const entry of list.getEntries()) {
      if (entry.startTime < trace.t0) continue;
      trace.longTasks.push({ at: round(entry.startTime - trace.t0), ms: round(entry.duration) });
    }
    if (trace.documentLoadedAt !== null) scheduleQuietEnd(trace);
  });
  observer.observe({ type: 'longtask', buffered: false });
  return observer;
};

const scheduleQuietEnd = (trace: ActiveTrace) => {
  if (trace.quietTimer) clearTimeout(trace.quietTimer);
  trace.quietTimer = setTimeout(() => finish(trace), QUIET_MS);
};

const finish = (trace: ActiveTrace) => {
  if (active !== trace) return;
  active = null;
  trace.observer?.disconnect();
  if (trace.quietTimer) clearTimeout(trace.quietTimer);
  if (trace.capTimer) clearTimeout(trace.capTimer);

  const loadedAt = trace.documentLoadedAt;
  const lastTaskEnd = trace.longTasks.reduce((max, t) => Math.max(max, t.at + t.ms), 0);
  const longTasksAfterLoadMs =
    loadedAt === null
      ? 0
      : trace.longTasks.filter((t) => t.at >= loadedAt).reduce((sum, t) => sum + t.ms, 0);

  const result: LoadTraceResult = {
    label: trace.label,
    startedAt: trace.startedAt,
    documentLoadedAt: loadedAt,
    settledAt: round(Math.max(loadedAt ?? 0, lastTaskEnd)),
    phases: trace.phases,
    subscribers: [...trace.subscribers].sort((a, b) => b.ms - a.ms),
    longTasks: trace.longTasks,
    longTasksAfterLoadMs: round(longTasksAfterLoadMs),
  };

  if (typeof window !== 'undefined') {
    const list = (window.__grognardLoadTimings ??= []);
    list.push(result);
    if (list.length > KEEP_TRACES) list.splice(0, list.length - KEEP_TRACES);
  }

  log.info(
    `[load-trace] ${result.label}: documentLoaded at ${loadedAt ?? 'never'} ms, ` +
      `settled at ${result.settledAt} ms (${trace.longTasks.length} long tasks, ` +
      `${result.longTasksAfterLoadMs} ms after load)`,
  );
  log.info('[load-trace] phases', result.phases);
  log.info('[load-trace] slowest subscribers', result.subscribers.slice(0, 15));
};

export const loadTrace = {
  /**
   * Start a new trace. A trace already running is kept when `keepActive`
   * is set, so the inner entry point (loadDocumentXML) does not reset one
   * started by the outer (tab switch).
   */
  begin(label: string, { keepActive = false }: { keepActive?: boolean } = {}) {
    if (active && keepActive) return;
    if (active) finish(active);
    const t0 = now();
    const trace: ActiveTrace = {
      label,
      t0,
      last: t0,
      startedAt: new Date().toISOString(),
      documentLoadedAt: null,
      phases: [],
      subscribers: [],
      longTasks: [],
      observer: null,
      quietTimer: null,
      capTimer: null,
    };
    active = trace;
    trace.observer = startLongTaskObserver(trace);
    trace.capTimer = setTimeout(() => finish(trace), MAX_TRACE_MS);
    performance.mark?.('grognard-load:begin');
  },

  isActive() {
    return active !== null;
  },

  /** Close the current phase. */
  mark(name: string) {
    const trace = active;
    if (!trace) return;
    const t = now();
    trace.phases.push({ name, ms: round(t - trace.last), at: round(t - trace.t0) });
    trace.last = t;
    performance.mark?.(`grognard-load:${name}`);
  },

  /** documentLoaded fired: the trace ends once the main thread goes quiet. */
  documentLoaded() {
    const trace = active;
    if (!trace || trace.documentLoadedAt !== null) return;
    trace.documentLoadedAt = round(now() - trace.t0);
    scheduleQuietEnd(trace);
  },

  /** Abandon the trace (load failed or was superseded). */
  cancel() {
    if (active) finish(active);
  },

  recordSubscriber(event: string, source: string, startedAt: number) {
    const trace = active;
    if (!trace) return;
    const end = now();
    trace.subscribers.push({
      event,
      source,
      ms: round(end - startedAt),
      at: round(startedAt - trace.t0),
    });
  },
};

/**
 * Best-effort "caller @ file:line" of the code that subscribed, taken from a
 * stack captured inside the event's subscribe function: its first frame is
 * subscribe itself, the next one the subscriber.
 */
export const describeSubscriber = (fn: (...args: any[]) => any, stack: string | undefined) => {
  const frames = stack
    ?.split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at '));
  const frame = frames?.find((line, i) => i > 0 && !/tracedSubscribe/.test(line));
  const where = frame
    ?.replace(/^at\s+/, '')
    .replace(/\?[^:)]*/, '')
    .replace(/^.*\/(src\/)/, '$1')
    .replace(/^.*webpack-internal:\/\/\/\.?\/?/, '');
  const name = fn.name && fn.name !== 'anonymous' ? fn.name : '(anonymous)';
  return where ? `${name} @ ${where}` : name;
};
