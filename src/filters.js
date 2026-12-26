import { labelText } from './print.js';
import { inCategory } from './util.js';

export const NO_FILTER = {
  q: '', status: '', place: '', sort: '', dupes: false,
};

// Shared, so the print page works on the same guests as the list.
export const filters = { ...NO_FILTER };
export const isFiltered = () => Object.keys(NO_FILTER).some((key) => filters[key] !== NO_FILTER[key]);

// The place as it is printed, so "Di tempat", "-Di Tempat" and "" count as one.
const placeOf = (guest) => labelText(guest).rest.at(-1);
const nameKey = (guest) => labelText(guest).names.at(-1).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const byName = (a, b) => String(a.Nama).localeCompare(String(b.Nama), 'id');

const SORTS = {
  az: byName,
  za: (a, b) => byName(b, a),
  baru: (a, b) => String(b.DitambahkanPada ?? '').localeCompare(String(a.DitambahkanPada ?? '')),
};

export function placeOptions(rows) {
  const places = new Map();
  for (const row of rows) {
    const label = placeOf(row);
    const value = label.toLowerCase();
    if (!places.has(value)) places.set(value, { value, label, count: 0 });
    places.get(value).count += 1;
  }
  return [...places.values()].sort((a, b) => a.label.localeCompare(b.label, 'id'));
}

export function applyFilters(rows, category, f) {
  const q = f.q.trim().toLowerCase();
  // Counted over every guest: the same person in two categories gets two invitations.
  const names = new Map();
  if (f.dupes) rows.forEach((r) => names.set(nameKey(r), (names.get(nameKey(r)) || 0) + 1));

  const list = inCategory(rows, category).filter((r) => (
    (!q || `${r.Nama} ${r.Alamat} ${r.Catatan ?? ''}`.toLowerCase().includes(q))
    && (!f.status || Boolean(r.SudahDicetak) === (f.status === 'sudah'))
    && (!f.place || placeOf(r).toLowerCase() === f.place)
    && (!f.dupes || names.get(nameKey(r)) > 1)
  ));
  // Duplicates are only easy to compare when they sit next to each other.
  const sort = SORTS[f.sort] || (f.dupes && byName);
  return sort ? [...list].sort(sort) : list;
}

// Says in words which guests are left, for pages that do not show the filter controls.
export function describeFilters(rows) {
  const { q, status, place, sort, dupes } = filters;
  return [
    q.trim() && `pencarian "${q.trim()}"`,
    status && `${status} dicetak`,
    place && `alamat ${placeOptions(rows).find((p) => p.value === place)?.label ?? place}`,
    dupes && 'nama ganda',
    sort && { az: 'urut nama A–Z', za: 'urut nama Z–A', baru: 'urut terbaru' }[sort],
  ].filter(Boolean).join(', ');
}
