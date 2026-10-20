// Lighthouse performance, this build vs branch 3, same machine, same static server.
// node scripts/lighthouse-compare.mjs [runs] [newUrl] [baseUrl]
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const [runs = "2", next = "http://127.0.0.1:4401/", base = "http://127.0.0.1:4402/"] = process.argv.slice(2);
const dir = "artifacts/verification/continuous/lighthouse";
mkdirSync(dir, { recursive: true });
const chrome = chromium.executablePath();
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const rows = [];
for (const [name, url] of [["branch 3", base], ["continuous", next]]) for (const preset of ["mobile", "desktop"]) for (let i = 0; i < +runs; i++) {
  const out = `${dir}/${name.replace(/\s/g, "")}-${preset}-${i}.json`;
  const args = ["-y", "lighthouse@12.8.2", url, `--chrome-path=${chrome}`, "--only-categories=performance", "--output=json", `--output-path=${out}`, "--quiet", "--chrome-flags=--headless=new"];
  if (preset === "desktop") args.push("--preset=desktop");
  try { execFileSync(npx, args, { stdio: "ignore", shell: true, timeout: 240000 }); } catch { /* lighthouse exits non-zero on some warnings */ }
  const r = JSON.parse(readFileSync(out, "utf8")), a = r.audits;
  rows.push({ build: name, preset, run: i, score: Math.round(r.categories.performance.score * 100), fcp: a["first-contentful-paint"].numericValue, lcp: a["largest-contentful-paint"].numericValue, tbt: a["total-blocking-time"].numericValue, cls: a["cumulative-layout-shift"].numericValue, si: a["speed-index"].numericValue });
  console.log(JSON.stringify(rows.at(-1)));
}
writeFileSync(`${dir}/summary.json`, JSON.stringify(rows, null, 2));
