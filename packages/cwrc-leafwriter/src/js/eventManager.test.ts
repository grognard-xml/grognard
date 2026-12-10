import EventManager from './eventManager';
import { loadTrace } from '../utilities/loadTrace';

describe('EventManager traced events', () => {
  afterEach(() => loadTrace.cancel());

  it('still fires, unsubscribes and passes arguments for traced events', () => {
    const events = new EventManager();
    const calls: unknown[][] = [];
    const handler = (...args: unknown[]) => calls.push(args);

    events.event('documentLoaded').subscribe(handler);
    events.event('documentLoaded').publish(true, 'body');
    events.event('documentLoaded').unsubscribe(handler);
    events.event('documentLoaded').publish(false, null);

    expect(calls).toEqual([[true, 'body']]);
  });

  it('records each subscriber while a load trace is active', () => {
    const events = new EventManager();
    const onLoaded = jest.fn();
    events.event('documentLoaded').subscribe(onLoaded);

    loadTrace.begin('test');
    events.event('documentLoaded').publish(true, null);
    loadTrace.cancel();

    expect(onLoaded).toHaveBeenCalledTimes(1);
    const last = window.__grognardLoadTimings?.at(-1);
    expect(last?.label).toBe('test');
    expect(last?.documentLoadedAt).not.toBeNull();
    expect(last?.subscribers).toHaveLength(1);
    expect(last?.subscribers[0]?.source).toMatch(/onLoaded|mockConstructor|anonymous/);
    expect(last?.phases.map((p) => p.name)).toEqual([
      'before documentLoaded',
      'documentLoaded handlers (sync)',
    ]);
  });

  it('leaves untraced events unwrapped', () => {
    const events = new EventManager();
    const handler = jest.fn();
    events.event('nodeChanged').subscribe(handler);
    events.event('nodeChanged').unsubscribe(handler);
    events.event('nodeChanged').publish();
    expect(handler).not.toHaveBeenCalled();
  });
});
