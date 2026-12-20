/**
 * Local calendar date helpers (immune to UTC midnight shifts such as 00:00-02:59 in UTC+3).
 */
export function formatLocalYmd(dateInput = new Date()) {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) {
    const fallback = new Date();
    return `${fallback.getFullYear()}-${String(fallback.getMonth() + 1).padStart(2, "0")}-${String(fallback.getDate()).padStart(2, "0")}`;
  }
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function getLocalRelativeYmd(daysAgo = 0, baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - Number(daysAgo || 0));
  return formatLocalYmd(d);
}

export function getLocalMonthStartYmd(baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
  return formatLocalYmd(d);
}
