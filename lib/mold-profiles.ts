import { days, grid, newMold, uid, type Asset, type Mold } from './encarte';
export const profileDays = [...days.slice(1), days[0]];
export const dayLabel = (day: string) => (day === days[0] ? 'Sem dia definido' : day);
export const profileDay = (m: Mold) => (profileDays.includes(m.day) ? m.day : days[0]);
export const SPECIAL_DAY = 'Dias especiais';
/** Nos dias especiais cada molde é uma campanha: lista todos, sem filtrar por quantidade. */
export const GONDOLA_DAY = 'Gôndolas';
export const isSpecialDay = (day: string) => day === SPECIAL_DAY || day === GONDOLA_DAY;
/** Dias que o encarte pode usar (as gôndolas têm a sua própria escolha). */
export const flyerDays = profileDays.filter((d) => d !== GONDOLA_DAY);
export function profileMolds(molds: Mold[], day: string, capacity: string, archived = false) {
  return molds.filter(
    (m) =>
      Boolean(m.archived) === archived &&
      profileDay(m) === day &&
      (isSpecialDay(day) ||
        (capacity === 'other'
          ? ![16, 20, 24].includes(m.slots.length)
          : m.slots.length === Number(capacity))),
  );
}
export function createVariant(asset: Asset, name: string, day: string, capacity: number) {
  const m = newMold(asset, name);
  m.day = day;
  m.slots = grid(capacity / 4, 4, { x: 0.015, y: 0.09, w: 0.97, h: 0.89 });
  return m;
}
export function duplicateVariant(m: Mold, day: string): Mold {
  return {
    ...structuredClone(m),
    id: uid(),
    version: 0,
    name: m.name + ' — cópia',
    day,
    archived: false,
  };
}
// Dia da semana atual no formato dos moldes (getDay: 0 = domingo).
export function todayDay(date = new Date()) {
  const d = date.getDay();
  return days[d === 0 ? 7 : d];
}
// Capacidade com menos páginas e, empatando, menos espaços vazios na última.
export function bestCapacity(molds: Mold[], day: string, count: number) {
  if (!count || isSpecialDay(day)) return undefined;
  return [16, 20, 24]
    .filter((cap) => profileMolds(molds, day, String(cap)).length)
    .map((cap) => {
      const pages = Math.ceil(count / cap);
      return { cap, pages, empty: pages * cap - count };
    })
    .sort((a, b) => a.pages - b.pages || a.empty - b.empty)[0];
}
