export const venues = [
  "Outdoor Ground",
  "Indoor Auditorium 1",
  "Indoor Auditorium 2",
];

// Map former city labels on read, including passes saved on this device.
// No event rows, pass codes, or saved copies need rewriting.
const legacyVenues = new Map([
  ["Chennai", venues[0]],
  ["Bangalore", venues[1]],
  ["Coimbatore", venues[2]],
]);
export const campusVenue = (value) => legacyVenues.get(value) ?? value;
