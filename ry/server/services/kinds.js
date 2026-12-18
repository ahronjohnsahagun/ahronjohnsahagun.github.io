// File-kind detection. Dependency-free so the isolated archive worker can import it without touching config or the database.
export const EXT = {
  image: ["png", "jpg", "jpeg", "webp", "gif"],
  document: ["pdf", "docx", "doc", "txt", "rtf", "md"],
  spreadsheet: ["xlsx", "xls", "csv", "tsv"],
  presentation: ["pptx", "ppt"],
  code: ["java", "py", "js", "mjs", "ts", "tsx", "jsx", "html", "htm", "css", "sql", "json", "xml", "yml", "yaml", "c", "cpp", "h", "cs", "go", "rs", "rb", "php", "kt", "swift", "sh", "toml", "ini", "gradle", "properties", "bat", "ps1", "r", "m", "lua", "dart", "vue", "svelte", "log"],
  audio: ["mp3", "wav", "m4a"],
  video: ["mp4", "mov", "webm"],
  archive: ["zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "tar.gz", "tar.bz2", "tar.xz"],
};
export function fileExt(name) {
  const n = String(name).toLowerCase();
  for (const c of ["tar.gz", "tar.bz2", "tar.xz"]) if (n.endsWith("." + c)) return c;
  const i = n.lastIndexOf(".");
  return i > 0 ? n.slice(i + 1) : "";
}
export function detectKind(name) {
  const e = fileExt(name);
  for (const [k, list] of Object.entries(EXT)) if (list.includes(e)) return k;
  return null;
}
export const supportedExtensions = () => Object.fromEntries(Object.entries(EXT).map(([k, v]) => [k, v]));

