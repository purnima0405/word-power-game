/**
 * Which root was Root of the Day, and on which local day — so the pick holds all day even as the
 * learner reaches more roots. Kept under its own key, apart from saved progress; if storage is
 * unavailable the pick is simply made afresh, the same way, from what is reached.
 */
import type { RememberedRoot } from '../engine/roots';

export const ROOT_OF_THE_DAY_KEY = 'wpme.rootOfTheDay.v1';

export function readRememberedRoot(): RememberedRoot | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ROOT_OF_THE_DAY_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { day, rootId } = parsed as Partial<RememberedRoot>;
    return typeof day === 'string' && typeof rootId === 'string' ? { day, rootId } : null;
  } catch {
    return null;
  }
}

export function rememberRoot(pick: RememberedRoot) {
  try {
    localStorage.setItem(ROOT_OF_THE_DAY_KEY, JSON.stringify(pick));
  } catch {
    /* storage unavailable — the pick is remade the same way next time */
  }
}
