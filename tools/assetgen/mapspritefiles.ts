// Where the FE8 unit map sprites come from and how they land on disk. The sprites are
// Nintendo art from the community FE-Repo: gitignored, never committed (see
// assets/mapsprites/CREDITS.md). data/mapsprites.json pins the repo commit and gives
// each class a `src` path, so every machine fetches the same files.

export const MAPSPRITE_DIR = "assets/mapsprites"; // repo-relative

export interface SpriteSource { repo: string; commit: string; dir: string }

interface Frames { x: number; y: number; w: number; h: number; frames: number; stride: [number, number] }

export interface FetchMapping {
  source?: SpriteSource;
  classes: Record<string, { sheet?: string; src?: string }>;
}

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const SAFE_SHEET = /^[a-z0-9_-]+\.png$/;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])\.png$/;

// Raw download URL for one source file, pinned to the mapping's commit.
export function sourceUrl(source: SpriteSource, src: string): string {
  if (!/^[\w.-]+\/[\w.-]+$/.test(source.repo)) throw new Error(`bad source repo: ${source.repo}`);
  if (!/^[0-9a-f]{7,40}$/.test(source.commit)) throw new Error(`bad source commit: ${source.commit}`);
  const parts = [...source.dir.split("/"), ...src.split("/")];
  if (!src || parts.some((p) => p === "" || p === "." || p === "..")) throw new Error(`bad src path: ${src}`);
  return `https://raw.githubusercontent.com/${source.repo}/${source.commit}/${parts.map(encodeURIComponent).join("/")}`;
}

// Width and height from a PNG's IHDR, or null when the bytes are not a PNG.
export function pngSize(bytes: Uint8Array): { w: number; h: number } | null {
  if (bytes.length < 24 || PNG_SIG.some((v, i) => bytes[i] !== v)) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { w: dv.getUint32(16), h: dv.getUint32(20) };
}

// Null when the downloaded sheet has exactly the size the entry's frames need, else why not.
export function checkSheet(bytes: Uint8Array, e: Frames): string | null {
  const size = pngSize(bytes);
  if (!size) return "not a PNG";
  const w = e.x + e.w + e.stride[0] * (e.frames - 1), h = e.y + e.h + e.stride[1] * (e.frames - 1);
  return size.w === w && size.h === h ? null : `expected ${w}x${h}, got ${size.w}x${size.h}`;
}

// The downloads still needed: one per local sheet, skipping sheets already on disk
// unless force. Throws on a missing source, a class with no src, or an unsafe sheet name.
export function fetchPlan(mapping: FetchMapping, existing: Set<string>, force: boolean): { id: string; file: string; url: string }[] {
  if (!mapping.source) throw new Error("mapping has no source (repo, commit, dir)");
  const plan: { id: string; file: string; url: string }[] = [];
  const seen = new Set<string>();
  for (const [id, e] of Object.entries(mapping.classes)) {
    const file = e.sheet ?? "";
    if (!SAFE_SHEET.test(file) || WINDOWS_RESERVED.test(file)) throw new Error(`${id}: unsafe sheet name: ${file}`);
    if (!e.src) throw new Error(`${id}: no src path`);
    if (seen.has(file) || (!force && existing.has(file))) continue;
    seen.add(file);
    plan.push({ id, file, url: sourceUrl(mapping.source, e.src) });
  }
  return plan;
}
