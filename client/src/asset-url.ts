export function publicAsset(path: string) {
  const normalized = path.replace(/^\/+/, "");
  if (typeof window !== "undefined" && window.location.protocol === "file:") return `./${normalized}`;
  return `/${normalized}`;
}
