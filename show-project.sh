#!/usr/bin/env bash
# What am I working with?  Run inside the project folder:  ./show-project.sh

cd "$(dirname "$0")" || exit 1

echo
echo "  GBP ⇄ INR Lab — project overview"
echo "  ================================"
echo
echo "  Files"
echo "  -----"
for f in index.html styles.css app.js data/history.js tools/fetch-rates.mjs README.md; do
  [ -f "$f" ] || continue
  printf '  %-26s %5s lines  %7s\n' "$f" "$(wc -l < "$f" | tr -d ' ')" "$(du -h "$f" | cut -f1)"
done

echo
echo "  Where the interesting bits are (app.js)"
echo "  --------------------------------------"
grep -nE '^  (const (DAILY|RATE|ROUTES|UK|INDIA_BANDS)|function (quote|ukTax|indiaTax|drawChart|renderSend|renderTax|renderRates|renderWorld))' app.js |
  sed 's/^/  line /'

echo
echo "  The four tabs"
echo "  -------------"
echo "  Send money      what a transfer costs after fees AND rate markup"
echo "  Tax & take-home same salary through UK 2026/27 and India FY 2026-27"
echo "  Six months      133 daily GBP/INR points + indexed currency chart"
echo "  World ranking   30 currencies ranked by six-month gain vs the dollar"

echo
echo "  Data right now"
echo "  --------------"
node -e '
  const fs=require("fs");
  const src=fs.readFileSync("data/history.js","utf8");
  const json=src.slice(src.indexOf("window.FX_DATA = ")+17, src.lastIndexOf(";"));
  const d=JSON.parse(json);
  const p=d.gbpInr.points;
  console.log("  GBP/INR  " + p.length + " daily points, " + d.gbpInr.start + " to " + d.gbpInr.end);
  console.log("           first " + p[0][1].toFixed(2) + "  ->  last " + p[p.length-1][1].toFixed(2));
  console.log("  World    " + Object.keys(d.global.rates).length + " currencies, " + d.global.dates.length + " weekly points");
' 2>/dev/null || echo "  (install Node to print the data summary)"

echo
echo "  Try it"
echo "  ------"
echo "  python3 -m http.server 8000    then open http://localhost:8000"
echo "  node tools/fetch-rates.mjs     refresh the six months of data"
echo
