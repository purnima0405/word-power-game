/**
 * Active learning time: what the daily goal and the week chart on My Progress measure.
 *
 * Wall-clock time would count a session left open over lunch. Instead, time is credited only
 * between two interactions (a click, a key, a scroll) that are close together, and only while
 * the page is visible and the activity isn't paused. A long gap is treated as time away and
 * credited nothing, so the figure errs low rather than high.
 */
import { useEffect, useRef } from 'react';
import { addActiveTime } from './progress';

/** A gap between interactions longer than this counts as time away. */
export const IDLE_AFTER_MS = 90_000;
/** Time is saved in chunks, so each click doesn't rewrite all of saved progress. */
const SAVE_EVERY_MS = 15_000;

/** How much of the gap since the last interaction counts as active. */
export function creditedMs(last: number | null, now: number): number {
  if (last === null) return 0;
  const gap = now - last;
  return gap > 0 && gap <= IDLE_AFTER_MS ? gap : 0;
}

const EVENTS = ['pointerdown', 'keydown', 'wheel', 'scroll', 'input'] as const;

/**
 * Counts active time while the calling screen is mounted. Opening the screen counts as an
 * interaction, so reading its first page is credited once the learner acts on it.
 */
export function useActiveTime(paused = false) {
  const pausedRef = useRef(paused);
  const controls = useRef({ pause: () => {}, resume: () => {} });

  useEffect(() => {
    let last: number | null = Date.now();
    let pending = 0;

    const save = () => {
      const seconds = Math.floor(pending / 1000);
      if (seconds > 0) addActiveTime(seconds);
      pending -= seconds * 1000;
    };
    const onInteraction = () => {
      if (pausedRef.current || document.visibilityState === 'hidden') return;
      const now = Date.now();
      pending += creditedMs(last, now);
      last = now;
      if (pending >= SAVE_EVERY_MS) save();
    };
    // Hidden or paused: credit up to now, then wait for the learner to come back.
    const stop = () => {
      pending += creditedMs(last, Date.now());
      save();
      last = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') stop();
      else if (!pausedRef.current) last = Date.now();
    };
    controls.current = { pause: stop, resume: () => (last = Date.now()) };

    EVENTS.forEach((e) => window.addEventListener(e, onInteraction, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', stop);
    return () => {
      stop();
      EVENTS.forEach((e) => window.removeEventListener(e, onInteraction, { capture: true }));
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', stop);
    };
  }, []);

  useEffect(() => {
    if (paused === pausedRef.current) return;
    if (paused) controls.current.pause();
    else controls.current.resume();
    pausedRef.current = paused;
  }, [paused]);
}
