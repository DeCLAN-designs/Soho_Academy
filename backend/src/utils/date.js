const DEFAULT_TIMEZONE = "Africa/Nairobi";

const normalizeDate = (value) => {
  if (!value) return null;

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const normalized = new Date(value);
  if (Number.isNaN(normalized.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(normalized);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
};

const getTodayDateInTimezone = (timeZone = DEFAULT_TIMEZONE) =>
  new Date().toLocaleDateString("en-CA", { timeZone });

const addDaysToDateInTimezone = (days, timeZone = DEFAULT_TIMEZONE) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const date = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day) + days));
  return date.toISOString().slice(0, 10);
};

const formatDateRange = (value) => normalizeDate(value) || null;

module.exports = {
  DEFAULT_TIMEZONE,
  normalizeDate,
  formatDateRange,
  getTodayDateInTimezone,
  addDaysToDateInTimezone,
};
