const TIME_ZONE = "America/Mexico_City";
export const DAY_MS = 24 * 60 * 60 * 1000;

export function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function percentage(value, total) {
  return total ? Math.round((number(value) / number(total)) * 100) : 0;
}

export function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

const LANGUAGES = { de: "German", es: "Spanish", fr: "French", it: "Italian", pt: "Portuguese" };

// Lesson numbers repeat in every course, so "1.1" alone is ambiguous.
export function courseName(id = "") {
  const [first, ...rest] = id.split("-");
  const level = LANGUAGES[first] ? rest : [first, ...rest];
  return id ? `${LANGUAGES[first] ?? "English"} ${level.join("-").toUpperCase().replace("-PLUS", "+")}` : "";
}

export function friendlyDate(value) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  }).format(date);
}

export function relativeDate(value, now) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  const days = Math.max(0, Math.floor((now - date.getTime()) / DAY_MS));
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  return new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, month: "short", day: "numeric", year: "numeric" }).format(date);
}

export function money(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(number(value));
}

export function monthName(key, style = "short") {
  const [year, month] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC", month: style, ...(style === "long" ? { year: "numeric" } : {}),
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function isConfusing(item) {
  return /confusa/i.test(item.clarity_rating ?? "");
}

export function learnerStatus(learner, now) {
  if (!number(learner.visits)) return { key: "not-started", label: "Not started" };
  const lastSeen = new Date(learner.last_seen).getTime();
  const days = Number.isFinite(lastSeen) ? (now - lastSeen) / DAY_MS : Infinity;
  if (!number(learner.completed_sessions) && days > 7) return { key: "stalled", label: "Stalled" };
  if (days > 14) return { key: "inactive", label: "Inactive" };
  if (days <= 7) return { key: "active", label: "Active" };
  return { key: "in-progress", label: "In progress" };
}
