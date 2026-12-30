export async function api(path, data, signal) {
  let response;
  try {
    response = await fetch("/api/" + path, {
      cache: "no-store",
      signal,
      ...(data !== undefined
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }
        : {}),
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new Error("Network unavailable. Check your connection and retry.", {
      cause: err,
    });
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("The EventSphere API is unavailable. Please try again.");
  }
  if (!response.ok)
    throw Object.assign(
      new Error(result.error || "Unable to complete request."),
      { status: response.status },
    );
  return result;
}
export const when = (time, dateOnly = false) =>
  new Date(time - (dateOnly ? 1 : 0)).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(dateOnly ? {} : { hour: "numeric", minute: "2-digit", hour12: true }),
  }) + (dateOnly ? "" : " IST");
export const timing = (e) =>
  e.sample || e.event < 0
    ? "Date to be announced"
    : when(e.starts, !!e.date_only);
export function state(e) {
  if (!e.sample && e.deadline <= Date.now()) return "Registration closed";
  if (e.booked >= e.capacity) return "Sold out";
  return "";
}
export function seats(e) {
  const n = Math.max(0, e.capacity - e.booked);
  return state(e) || n + (n === 1 ? " seat available" : " seats available");
}
const storageKey = "eventsphere.passes.v1";
export function saved() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(data)
      ? data.filter(
          (p) =>
            p &&
            /^[A-F0-9]{16}$/.test(p.id) &&
            typeof p.name === "string" &&
            Number.isInteger(p.event),
        )
      : [];
  } catch {
    return [];
  }
}
export function save(passes) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(passes));
    return true;
  } catch {
    return false;
  }
}
