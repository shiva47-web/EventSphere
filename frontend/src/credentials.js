// Passwords stay in the browser. This derived credential travels over HTTPS
// and is sensitive too. Never log it or put it in a URL or browser storage.
const encode = (bytes) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
export const newSalt = () => encode(crypto.getRandomValues(new Uint8Array(16)));
export async function credential(password, salt) {
  if (!crypto.subtle)
    throw new Error("Open EventSphere over HTTPS to sign in.");
  const utf8 = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    utf8.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: utf8.encode("EventSphere account v1/" + salt),
      iterations: 600000,
    },
    key,
    256,
  );
  return encode(new Uint8Array(bits));
}
