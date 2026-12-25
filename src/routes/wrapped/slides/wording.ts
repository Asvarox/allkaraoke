import dayjs from 'dayjs';

import { WRAPPED_YEAR } from '~/routes/wrapped/wrapped-season';

export const plural = (count: number, noun: string) =>
  `${count.toLocaleString('en')} ${count === 1 ? noun : `${noun}s`}`;

export const formatDuration = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(' ');
};

export const formatHour = (hour: number) => `${String(hour % 24).padStart(2, '0')}:00`;

export const monthName = (month: number) => dayjs(new Date(WRAPPED_YEAR, month, 1)).format('MMMM');

export const indexOfMax = (values: number[]) => values.indexOf(Math.max(...values));
