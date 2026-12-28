import { milliseconds } from '~/interfaces';

const HOUR = 60 * 60 * 1000;
/** The countdown shows for this long before midnight, and the wishes for as long after it */
export const NEW_YEAR_WINDOW: milliseconds = 6 * HOUR;

export type NewYearPhase =
  | { type: 'countdown'; msLeft: milliseconds; year: number }
  | { type: 'celebration'; msSince: milliseconds; year: number };

export const getNextNewYear = (now: Date) => new Date(now.getFullYear() + 1, 0, 1);

/** What to show at the given moment in the player's own time zone, or null outside of the New Year's night */
export default function getNewYearPhase(now: Date): NewYearPhase | null {
  const nextNewYear = getNextNewYear(now);
  const msLeft = nextNewYear.getTime() - now.getTime();
  if (msLeft <= NEW_YEAR_WINDOW) {
    return { type: 'countdown', msLeft, year: nextNewYear.getFullYear() };
  }

  const msSince = now.getTime() - new Date(now.getFullYear(), 0, 1).getTime();
  if (msSince < NEW_YEAR_WINDOW) {
    return { type: 'celebration', msSince, year: now.getFullYear() };
  }

  return null;
}

/** `5:59:59`, `59:59`, then just the seconds for the last ten */
export const formatTimeLeft = (msLeft: milliseconds) => {
  // Rounded up, so it reads zero exactly at midnight and not a second early
  const total = Math.ceil(msLeft / 1000);
  if (total <= 10) return `${total}`;

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = `${total % 60}`.padStart(2, '0');

  return hours > 0 ? `${hours}:${`${minutes}`.padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
};
