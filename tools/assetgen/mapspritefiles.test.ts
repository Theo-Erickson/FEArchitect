import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceUrl, pngSize, checkSheet, fetchPlan, MAPSPRITE_DIR } from "./mapspritefiles.ts";

const SOURCE = { repo: "Klokinator/FE-Repo", commit: "90c91d7d07a8aa02e3278bb7ceceee58287018e9", dir: "Map Sprites" };

// A minimal PNG: signature plus an IHDR chunk carrying width and height.
function png(w: number, h: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  b.set([0, 0, 0, 13, 73, 72, 68, 82], 8); // length 13, "IHDR"
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
}

test("MAPSPRITE_DIR is the folder the viewer reads", () => {
  assert.equal(MAPSPRITE_DIR, "assets/mapsprites");
});

test("sourceUrl pins the commit and encodes every path segment", () => {
  assert.equal(
    sourceUrl(SOURCE, "Mounted - Cavs, Paladins, Rangers/Paladin (M) Lance {IS}-stand.png"),
    "https://raw.githubusercontent.com/Klokinator/FE-Repo/90c91d7d07a8aa02e3278bb7ceceee58287018e9/" +
      "Map%20Sprites/Mounted%20-%20Cavs%2C%20Paladins%2C%20Rangers/Paladin%20(M)%20Lance%20%7BIS%7D-stand.png",
  );
});

test("sourceUrl rejects paths that climb out of the source folder", () => {
  assert.throws(() => sourceUrl(SOURCE, "../README.md"), /src/);
  assert.throws(() => sourceUrl(SOURCE, "a/../../x.png"), /src/);
  assert.throws(() => sourceUrl({ ...SOURCE, repo: "not a repo" }, "a.png"), /repo/);
});

test("pngSize reads width and height, or null for non-PNG bytes", () => {
  assert.deepEqual(pngSize(png(16, 96)), { w: 16, h: 96 });
  assert.equal(pngSize(new TextEncoder().encode("<html>404</html>")), null);
  assert.equal(pngSize(new Uint8Array(4)), null);
});

test("checkSheet accepts a sheet that fits the entry's frames and explains a mismatch", () => {
  const e = { w: 16, h: 32, frames: 3, stride: [0, 32] as [number, number], x: 0, y: 0 };
  assert.equal(checkSheet(png(16, 96), e), null);
  assert.match(checkSheet(new TextEncoder().encode("nope"), e)!, /not a PNG/);
  assert.match(checkSheet(png(32, 96), e)!, /16x96/);
  assert.match(checkSheet(png(16, 48), e)!, /16x96/);
});

test("fetchPlan dedupes shared sheets, skips files on disk, and refetches with force", () => {
  const mapping = {
    source: SOURCE,
    classes: {
      fighter: { sheet: "fighter.png", src: "Axe/Fighter.png" },
      infantry: { sheet: "infantry.png", src: "Axe/Fighter.png" },
      mage: { sheet: "mage.png", src: "Magi/Mage.png" },
    },
  };
  const plan = fetchPlan(mapping as any, new Set(["mage.png"]), false);
  assert.deepEqual(plan.map((p) => p.file), ["fighter.png", "infantry.png"]);
  assert.ok(plan.every((p) => p.url.startsWith("https://raw.githubusercontent.com/")));
  assert.deepEqual(fetchPlan(mapping as any, new Set(["mage.png"]), true).map((p) => p.file), ["fighter.png", "infantry.png", "mage.png"]);
});

test("fetchPlan rejects unsafe local sheet names and classes with no src", () => {
  const bad = (cls: object) => () => fetchPlan({ source: SOURCE, classes: { x: cls } } as any, new Set(), false);
  assert.throws(bad({ sheet: "../evil.png", src: "a.png" }), /sheet/);
  assert.throws(bad({ sheet: "con.png", src: "a.png" }), /sheet/);
  assert.throws(bad({ sheet: "x.png" }), /src/);
  assert.throws(() => fetchPlan({ classes: {} } as any, new Set(), false), /source/);
});

test("every class in the committed data/mapsprites.json can be fetched", () => {
  const mapping = JSON.parse(readFileSync(new URL("../../data/mapsprites.json", import.meta.url), "utf8"));
  const plan = fetchPlan(mapping, new Set(), false);
  assert.equal(plan.length, Object.keys(mapping.classes).length);
  assert.match(mapping.source.commit, /^[0-9a-f]{40}$/);
});
