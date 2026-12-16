const MONTH_MAP = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

const LEGACY_DATES = {
  'Dec-24': new Date(2024, 11, 31),
  'Oct-25': new Date(2025, 9, 31),
  'Nov-25': new Date(2025, 10, 30),
  '31-Dec': new Date(2025, 11, 31),
};

export function parsePeriodDate(periodStr) {
  if (!periodStr) return new Date(0);
  const str = String(periodStr).trim();
  if (LEGACY_DATES[str]) {
    return LEGACY_DATES[str];
  }
  const parts = str.split('-');
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const monthIdx = MONTH_MAP[parts[1]];
    const year = parseInt(parts[2], 10);
    if (!Number.isNaN(day) && monthIdx !== undefined && !Number.isNaN(year)) {
      return new Date(year, monthIdx, day);
    }
  }
  return new Date(0);
}

export function getPeriodYear(periodStr) {
  const date = parsePeriodDate(periodStr);
  if (date.getTime() <= 0) return null;
  return date.getFullYear();
}

export function sortByPeriodAsc(items) {
  return [...items].sort((a, b) => parsePeriodDate(a?.period) - parsePeriodDate(b?.period));
}

/**
 * Finds the YTD & Target Posisi baseline record for a given period:
 * - For any period in year Y (e.g. 2026), uses the latest period in year Y - 1 (typically Dec of Y - 1, e.g. 31-Dec-2025).
 * - If no record exists in year Y - 1, falls back to the earliest record in year Y (or the earliest historical record).
 */
export function getYtdBaselineItem(sortedItems, targetPeriod) {
  if (!Array.isArray(sortedItems) || sortedItems.length === 0) return null;
  const targetYear = getPeriodYear(targetPeriod);
  if (!targetYear) return sortedItems[0];

  const prevYearItems = sortedItems.filter((item) => getPeriodYear(item?.period) === targetYear - 1);
  if (prevYearItems.length > 0) {
    const decItem = [...prevYearItems]
      .reverse()
      .find((item) => parsePeriodDate(item?.period).getMonth() === 11);
    return decItem || prevYearItems[prevYearItems.length - 1];
  }

  const sameYearItems = sortedItems.filter((item) => getPeriodYear(item?.period) === targetYear);
  if (sameYearItems.length > 0) {
    return sameYearItems[0];
  }

  return sortedItems[0];
}
