import { samples } from "./samples.js";
export const categories = [
  {
    key: "Seminar",
    label: "Seminars",
    slug: "seminars",
    art: "seminar",
    line: "Guest lectures, expert talks and focused discussions.",
  },
  {
    key: "Conference",
    label: "Conferences",
    slug: "conferences",
    art: "conference",
    line: "Keynotes, panel discussions and industry summits.",
  },
  {
    key: "Hackathon",
    label: "Hackathons",
    slug: "hackathons",
    art: "hackathon",
    line: "Coding challenges, team builds and live demos.",
  },
  {
    key: "Workshop",
    label: "Workshops",
    slug: "workshops",
    art: "workshop",
    line: "Hands-on sessions in design, technology and more.",
  },
  {
    key: "Symposium",
    label: "Symposiums",
    slug: "symposiums",
    art: "symposium",
    line: "Research presentations and conversations across disciplines.",
  },
  {
    key: "Competition",
    label: "Competitions",
    slug: "competitions",
    art: "competition",
    line: "Contests, tournaments and campus challenges.",
  },
  {
    key: "Business",
    label: "Business",
    slug: "business",
    art: "business",
    line: "Startup meets, business talks and networking events.",
  },
];
export const topicFor = (e) =>
  categories.find((c) => c.key === e.category) || categories.at(-1);
export const inCategory = (e, c) => !c || e.category === c.key;
export const isComing = (e, now = Date.now()) => !e.sample && e.starts > now;
export function upcoming(events, now = Date.now()) {
  return events
    .filter((e) => isComing(e, now))
    .sort((a, b) => a.starts - b.starts || a.id - b.id);
}
export function matchEvent(e, query) {
  const contents = [
    e.title,
    e.category,
    e.description,
    e.subject,
    e.location,
    ...categories.filter((c) => inCategory(e, c)).map((c) => c.label),
  ]
    .join(" ")
    .toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => contents.includes(word));
}
export function onDate(e, parts) {
  return new Date(e.starts - (e.date_only ? 1 : 0)).toLocaleDateString(
    "en-GB",
    { timeZone: "Asia/Kolkata", ...parts },
  );
}
export function atTime(e) {
  return e.date_only
    ? ""
    : new Date(e.starts).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }) + " IST";
}
export const monthOf = (e) => onDate(e, { month: "long", year: "numeric" });
export const heroDate = (e) =>
  onDate(e, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const savedKey = "eventsphere.favourites.v1";
export function readFavourites() {
  try {
    const ids = JSON.parse(localStorage.getItem(savedKey) || "[]");
    if (Array.isArray(ids))
      return ids.filter(
        (id) => Number.isSafeInteger(id) || samples.some((s) => s.id === id),
      );
  } catch {
    /* Optional browser storage. */
  }
  return [];
}
