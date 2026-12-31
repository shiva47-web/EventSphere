import { readFile, writeFile } from "node:fs/promises";
import { samples, archived } from "../src/samples.js";

// Pages direct uploads need one self-contained module. Share the immutable
// event identifiers with the UI without shipping posters or UI code to D1.
const catalog = samples.map(({ eventId, slug, title, category, location }) => ({
  eventId,
  slug,
  title,
  category,
  location,
}));
const reserved = [...catalog, ...archived];
for (const key of ["eventId", "slug"]) {
  if (new Set(reserved.map((s) => s[key])).size !== reserved.length)
    throw new Error("Duplicate practice " + key);
}
if (!reserved.every((s) => Number.isSafeInteger(s.eventId) && s.eventId < 0))
  throw new Error("Practice events need dedicated negative IDs");
const source = await readFile("cloud/worker.js", "utf8");
const marker = 'import { samples, archived } from "../src/samples.js";';
const venueMarker = 'import { campusVenue, venues } from "../src/venues.js";';
const venueSource = (await readFile("src/venues.js", "utf8")).replace(
  /^export /gm,
  "",
);
if (!source.startsWith(marker) || !source.includes(venueMarker))
  throw new Error("Missing practice catalogue import");
await writeFile(
  "dist/_worker.js",
  source
    .replace(venueMarker, () => venueSource)
    .replace(
      marker,
      () =>
        "const samples = " +
        JSON.stringify(catalog) +
        ";\nconst archived = " +
        JSON.stringify(archived) +
        ";",
    ),
);
await writeFile(
  "dist/_routes.json",
  JSON.stringify({ version: 1, include: ["/api/*"], exclude: [] }) + "\n",
);
const packages = [
  "bootstrap",
  "@fontsource-variable/manrope",
  "@fontsource-variable/dm-sans",
  "jsqr",
  "qrcode.react",
  "lucide-react",
  "react",
  "react-dom",
  "react-router",
  "react-router-dom",
  "scheduler",
  "cookie",
  "set-cookie-parser",
];
const notices = await Promise.all(
  packages.map(async (name) => {
    const base = "node_modules/" + name + "/LICENSE";
    const license = await readFile(base, "utf8").catch(() =>
      readFile(base + ".md", "utf8"),
    );
    return name + "\n\n" + license;
  }),
);
await writeFile("dist/THIRD-PARTY.txt", notices.join("\n\n"));
