import { fromDay } from './days';

// How the dashboard writes a date, everywhere: day, short month, year, as in
// "28 Nov 2026". One spelling in one order, whatever the browser's language,
// so a date never reads as 11 December on one screen and 12 November on the
// next. A day kept as "YYYY-MM-DD" is read in the editor's own calendar, so
// no time zone moves it.
const read = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? fromDay(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// Written out here so every month is three letters; the browser's own short
// months are not ("Sept" beside "Nov").
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');
const short = { format: (date) => `${date.getDate()} ${MONTHS[date.getMonth()]}` };
const full = { format: (date) => `${short.format(date)} ${date.getFullYear()}` };
const clock = { format: (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}` };

/** "28 Nov 2026". */
export const showDate = (value, empty = '') => {
  const date = read(value);
  return date ? full.format(date) : empty;
};

/** "28 Nov", for a tight list where the year is plain from what is around it. */
export const showShortDate = (value, empty = '') => {
  const date = read(value);
  return date ? short.format(date) : empty;
};

/** "28 Nov 2026, 10:56". */
export const showDateTime = (value, empty = '') => {
  const date = read(value);
  return date ? `${full.format(date)}, ${clock.format(date)}` : empty;
};

/**
 * How long ago, worded one way everywhere: "just now", "5 min ago", "3 h ago",
 * "2 days ago", then the date once it is two weeks old.
 */
export const showAgo = (value, empty = '') => {
  const date = read(value);
  if (!date) return empty;
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return full.format(date);
};
