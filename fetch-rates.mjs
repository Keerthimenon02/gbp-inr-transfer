#!/usr/bin/env node
/* Refreshes data/history.js with the last six months of ECB reference rates.
   Needs Node 18+ (global fetch).   Usage:  node tools/fetch-rates.mjs  */

import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "data", "history.js");

const iso = (d) => d.toISOString().slice(0, 10);
const end = new Date();
const start = new Date(end);
start.setMonth(start.getMonth() - 6);

const URL_GBP = `https://api.frankfurter.dev/v1/${iso(start)}..${iso(end)}?base=GBP&symbols=INR`;
const URL_USD = `https://api.frankfurter.dev/v1/${iso(start)}..${iso(end)}?base=USD`;

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.json();
}

const [gbp, usd] = await Promise.all([get(URL_GBP), get(URL_USD)]);

const points = Object.keys(gbp.rates)
  .sort()
  .map((d) => [d, gbp.rates[d].INR]);

const usdDates = Object.keys(usd.rates).sort();
const weekly = usdDates.filter((_, i) => i % 5 === 0);
if (weekly[weekly.length - 1] !== usdDates[usdDates.length - 1]) weekly.push(usdDates[usdDates.length - 1]);

const codes = Object.keys(usd.rates[usdDates[usdDates.length - 1]]).sort();
const rates = {};
for (const c of codes) rates[c] = weekly.map((d) => Number(usd.rates[d][c].toFixed(6)));

const data = {
  source: "European Central Bank reference rates, via Frankfurter (api.frankfurter.dev)",
  generated: iso(end),
  note: "ECB reference rates are published on working days around 16:00 CET. Indicative, not dealing rates.",
  gbpInr: { base: "GBP", quote: "INR", start: points[0][0], end: points[points.length - 1][0], points },
  global: { base: "USD", frequency: "weekly", dates: weekly, rates }
};

const body =
  "/* FX data — ECB reference rates via Frankfurter. Generated " + iso(end) + ". */\n" +
  "window.FX_DATA = " + JSON.stringify(data) + ";\n";

await writeFile(OUT, body);

console.log(`Wrote ${OUT}`);
console.log(`  GBP/INR : ${points.length} daily points, ${data.gbpInr.start} → ${data.gbpInr.end}`);
console.log(`  World   : ${codes.length} currencies, ${weekly.length} weekly points`);
