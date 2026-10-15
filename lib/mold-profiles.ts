import { days, grid, newMold, uid, type Asset, type Mold } from './encarte';
export const profileDays = [...days.slice(1), days[0]];
export const dayLabel = (day: string) => (day === days[0] ? 'Sem dia definido' : day);
export const profileDay = (m: Mold) => (profileDays.includes(m.day) ? m.day : days[0]);
export function profileMolds(molds: Mold[], day: string, capacity: string, archived = false) {
  return molds.filter(
    (m) =>
      Boolean(m.archived) === archived &&
      profileDay(m) === day &&
      (capacity === 'other'
        ? ![16, 20, 24].includes(m.slots.length)
        : m.slots.length === Number(capacity)),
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
