// Download the FE8 unit map sprites the scenario viewer draws, from the pinned
// FE-Repo commit named in data/mapsprites.json, into assets/mapsprites/. Each file is
// checked to be a PNG of exactly the size its mapping entry expects before it is saved.
// Sheets already on disk are skipped, so it is safe to re-run.
// Run: node --no-warnings tools/assetgen/mapsprites.ts [--force]
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchPlan, checkSheet, MAPSPRITE_DIR } from "./mapspritefiles.ts";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const OUT = join(ROOT, MAPSPRITE_DIR);

async function main(): Promise<void> {
  const force = process.argv.includes("--force");
  const mapping = JSON.parse(await readFile(join(ROOT, "data/mapsprites.json"), "utf8"));
  await mkdir(OUT, { recursive: true });
  const existing = new Set((await readdir(OUT)).filter((f) => f.endsWith(".png")));
  const plan = fetchPlan(mapping, existing, force);
  const total = Object.keys(mapping.classes).length;
  if (plan.length === 0) { console.log(`All ${total} map sprites are already in ${MAPSPRITE_DIR}/. Use --force to download them again.`); return; }

  console.log(`Downloading ${plan.length} map sprites from ${mapping.source.repo} @ ${mapping.source.commit.slice(0, 7)}...`);
  const failed: string[] = [];
  let bytes = 0;
  for (const p of plan) {
    try {
      const r = await fetch(p.url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = new Uint8Array(await r.arrayBuffer());
      const problem = checkSheet(buf, mapping.classes[p.id]);
      if (problem) throw new Error(problem);
      await writeFile(join(OUT, p.file), buf);
      bytes += buf.length;
    } catch (e) {
      failed.push(`${p.file}: ${(e as Error).message}`);
    }
  }
  const saved = plan.length - failed.length;
  console.log(`Saved ${saved} of ${plan.length} sprites (${Math.round(bytes / 1024)} KB) to ${MAPSPRITE_DIR}/.`);
  if (failed.length) {
    console.log(`Failed:\n  ${failed.join("\n  ")}`);
    console.log("Classes without a sprite fall back to the class token in the viewer.");
    process.exitCode = 1;
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
