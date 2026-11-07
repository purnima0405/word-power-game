/**
 * Whether this browser has seen the Welcome page. A brand-new learner is shown it once, on their
 * first visit to Home; it stays available from About in Settings. Kept apart from saved progress:
 * it is a fact about this device, not about the learner's reading.
 */
import type { Progress } from './progress';

export const WELCOME_KEY = 'wpme.welcomed.v1';

export function hasSeenWelcome(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) !== null;
  } catch {
    return true; // storage unavailable: don't show the page on every visit
  }
}

export function markWelcomeSeen() {
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    /* storage unavailable — the page may show again next visit */
  }
}

/** Nothing started yet: no session begun or finished, no word met, no activity. */
export const isNewLearner = (p: Progress) =>
  !Object.keys(p.sessions).length && !Object.keys(p.runs).length && !Object.keys(p.words).length && !p.history?.length;
