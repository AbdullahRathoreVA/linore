// Seasonal moments, computed from the calendar so nothing needs editing each year. One source for the
// opening poster, the moving banner and the AI advisor. `?event=<id>` previews one on any day.
export type EventId = 'blackfriday' | 'christmas' | 'sales' | 'spring';
export interface ShopEvent { id: EventId; from: string; to: string }

const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const add = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
/** n-th given weekday (0 = Sunday) of a month. */
const nth = (y: number, m: number, wd: number, n: number) => { const f = day(y, m, 1); return add(f, ((wd - f.getUTCDay() + 7) % 7) + (n - 1) * 7); };

export function eventsOf(y: number): ShopEvent[] {
  const bf = add(nth(y, 11, 4, 4), 1); // the day after the 4th Thursday of November
  const sales = nth(y, 1, 3, 2); // French winter sales: 2nd Wednesday of January, 4 weeks
  return [
    { id: 'sales', from: iso(sales), to: iso(add(sales, 27)) },
    { id: 'spring', from: `${y}-03-20`, to: `${y}-04-10` },
    { id: 'blackfriday', from: iso(add(bf, -7)), to: iso(add(bf, 3)) }, // a week before to Cyber Monday
    { id: 'christmas', from: iso(add(bf, 4)), to: `${y}-12-26` },
  ];
}
export function eventOn(isoDay: string): ShopEvent | undefined {
  const y = Number(isoDay.slice(0, 4));
  return eventsOf(y).find(e => isoDay >= e.from && isoDay <= e.to);
}
export const EVENT_IDS: EventId[] = ['blackfriday', 'christmas', 'sales', 'spring'];
