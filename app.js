/* ------------------------------------------------------------------
   GBP ⇄ INR Lab
   Plain JavaScript. No dependencies, no build step.

   Four views:
     send  — what a transfer really costs, both directions
     tax   — the same salary through the UK and Indian systems
     rates — six months of GBP/INR and where each currency stands
     world — 30 currencies ranked by six-month change against the dollar
   ------------------------------------------------------------------ */

(function () {
  "use strict";

  /* ---------- data ---------- */
  const DATA = window.FX_DATA;
  if (!DATA) {
    document.querySelector("main").innerHTML =
      '<div class="note">The data file <code>data/history.js</code> did not load. Keep the <code>data</code> folder next to <code>index.html</code>.</div>';
    return;
  }

  const DAILY = DATA.gbpInr.points;                       // [[isoDate, INR per GBP], ...]
  const RATE = DAILY[DAILY.length - 1][1];                // latest mid-market rate
  const RATE_START = DAILY[0][1];
  const GLOBAL = DATA.global;                             // { dates, rates: { CODE: [...] } , base: "USD" }
  const CODES = Object.keys(GLOBAL.rates).sort();

  const CURRENCY_NAMES = {
    AUD: "Australian dollar", BGN: "Bulgarian lev", BRL: "Brazilian real",
    CAD: "Canadian dollar", CHF: "Swiss franc", CNY: "Chinese yuan",
    CZK: "Czech koruna", DKK: "Danish krone", EUR: "Euro", GBP: "Pound sterling",
    HKD: "Hong Kong dollar", HUF: "Hungarian forint", IDR: "Indonesian rupiah",
    ILS: "Israeli shekel", INR: "Indian rupee", ISK: "Icelandic króna",
    JPY: "Japanese yen", KRW: "South Korean won", MXN: "Mexican peso",
    MYR: "Malaysian ringgit", NOK: "Norwegian krone", NZD: "New Zealand dollar",
    PHP: "Philippine peso", PLN: "Polish złoty", RON: "Romanian leu",
    SEK: "Swedish krona", SGD: "Singapore dollar", THB: "Thai baht",
    TRY: "Turkish lira", USD: "US dollar", ZAR: "South African rand"
  };

  /* Provider fee structures.
     feePct     % of the amount taken as a fee
     feeFlat    fixed fee, in the currency being sent
     marginPct  how far their rate sits above mid-market, in %
     These are realistic ORDER-OF-MAGNITUDE samples, not live quotes.
     Replace them with what you see at checkout. */
  const ROUTES = {
    out: {
      send: "GBP", receive: "INR", label: "GBP → INR",
      providers: [
        { name: "Wise",              kind: "digital", feePct: 0.55, feeFlat: 0.35,  marginPct: 0.05, speed: "1–2 days",        note: "Mid-market rate, fee shown up front" },
        { name: "Revolut",           kind: "digital", feePct: 0.35, feeFlat: 0,     marginPct: 0.20, speed: "Same day – 2 days", note: "Free monthly allowance, weekend markup" },
        { name: "Remitly",           kind: "digital", feePct: 0,    feeFlat: 1.99,  marginPct: 1.10, speed: "Minutes – 3 days",  note: "Express delivery costs more" },
        { name: "Paysend",           kind: "digital", feePct: 0,    feeFlat: 1.50,  marginPct: 1.30, speed: "Minutes – 1 day",   note: "Flat fee, card funded" },
        { name: "Xoom (PayPal)",     kind: "digital", feePct: 0,    feeFlat: 1.99,  marginPct: 1.70, speed: "Minutes – 1 day",   note: "Card or PayPal balance" },
        { name: "OFX",               kind: "digital", feePct: 0,    feeFlat: 0,     marginPct: 1.00, speed: "1–2 days",          note: "No fee, margin sits in the rate" },
        { name: "Western Union",     kind: "cash",    feePct: 0,    feeFlat: 0,     marginPct: 2.10, speed: "Minutes – 2 days",  note: "Cash pickup, the rate does the charging" },
        { name: "Bank wire (SWIFT)", kind: "bank",    feePct: 0,    feeFlat: 20,    marginPct: 2.60, speed: "2–5 days",          note: "Correspondent banks may add more" }
      ]
    },
    in: {
      send: "INR", receive: "GBP", label: "INR → GBP",
      providers: [
        { name: "Wise",                  kind: "digital", feePct: 0.60, feeFlat: 0,    marginPct: 0.10, speed: "1–3 days",       note: "Needs Indian KYC and bank details" },
        { name: "Online remittance agent", kind: "digital", feePct: 0.35, feeFlat: 250, marginPct: 1.40, speed: "1–2 days",       note: "Typical Indian aggregator pricing" },
        { name: "Money-changer (FFMC)",  kind: "cash",    feePct: 0,    feeFlat: 500,  marginPct: 1.80, speed: "Same day",        note: "Counter service, limited amounts" },
        { name: "Western Union",         kind: "cash",    feePct: 0,    feeFlat: 600,  marginPct: 2.00, speed: "Minutes – 1 day", note: "Agent location or app" },
        { name: "Bank (SWIFT outward)",  kind: "bank",    feePct: 0,    feeFlat: 1500, marginPct: 2.40, speed: "2–5 days",        note: "Branch visit, forms, correspondent fees" }
      ]
    }
  };

  const KIND_LABEL = { digital: "App", cash: "Cash", bank: "Bank" };

  /* ---------- state ---------- */
  const state = {
    tab: "send",
    dir: "out",
    amount: 1000,
    salary: 55000,
    salaryUnit: "GBP",
    regime: "new",
    salaried: true
  };

  /* ---------- helpers ---------- */
  const $ = (id) => document.getElementById(id);

  function money(v, code, digits) {
    if (!isFinite(v)) return "—";
    const d = digits === undefined ? (Math.abs(v) >= 1000 ? 0 : 2) : digits;
    try {
      return new Intl.NumberFormat(code === "INR" ? "en-IN" : "en-GB", {
        style: "currency", currency: code,
        minimumFractionDigits: 0, maximumFractionDigits: d
      }).format(v);
    } catch {
      return v.toFixed(d) + " " + code;
    }
  }

  const pct = (v, d) => (isFinite(v) ? v.toFixed(d === undefined ? 2 : d) + "%" : "—");

  function signed(v, d) {
    const s = (d === undefined ? 2 : d);
    return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(s) + "%";
  }

  function parseAmount(raw) {
    const n = parseFloat(String(raw).replace(/[^\d.]/g, ""));
    return isFinite(n) && n > 0 ? n : 0;
  }

  function group(n, digits) {
    return new Intl.NumberFormat("en-GB", { maximumFractionDigits: digits || 0 }).format(n);
  }

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function shortDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return d + " " + MONTHS[m - 1];
  }

  function longDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return d + " " + MONTHS[m - 1] + " " + y;
  }

  function median(arr) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /* ==================================================================
     SEND MONEY
     ================================================================== */

  function quote(provider, amount, rate) {
    const fee = amount * (provider.feePct / 100) + provider.feeFlat;
    const net = Math.max(amount - fee, 0);
    const theirRate = rate * (1 - provider.marginPct / 100);
    const received = net * theirRate;
    const cost = amount - received / rate;
    return {
      provider, fee, received, cost,
      costPct: amount > 0 ? (cost / amount) * 100 : 0,
      effectiveRate: amount > 0 ? amount / received : NaN
    };
  }

  function renderSend() {
    const dir = ROUTES[state.dir];
    const amount = state.amount;
    /* `rate` is always INR per £1; the pair flips with the direction. */
    const pairRate = state.dir === "out" ? RATE : 1 / RATE;

    $("sendLabel").textContent = "You send";
    $("sendCcy").textContent = dir.send;
    $("recvCcy").textContent = dir.receive;
    $("ratePill").textContent = "1 GBP = " + RATE.toFixed(2) + " INR";

    const mid = amount * pairRate;
    $("sendMid").textContent = amount ? money(mid, dir.receive, 2) : "—";
    $("sendHint").innerHTML = amount
      ? "Mid-market rate, no fees: <b>" + money(amount, dir.send) + "</b> → <b>" + money(mid, dir.receive) + "</b>"
      : "Enter an amount to compare routes.";

    const quotes = dir.providers
      .map((p) => quote(p, amount || 0, pairRate))
      .sort((a, b) => b.received - a.received);

    const best = quotes[0];
    const worst = quotes[quotes.length - 1];
    const box = $("sendBest");

    if (!amount) {
      box.innerHTML = "";
    } else {
      box.innerHTML =
        '<p class="kicker">Cheapest route</p>' +
        '<p class="pick">' + best.provider.name + " → " + money(best.received, dir.receive) + "</p>" +
        '<p class="detail">Costs <b>' + money(best.cost, dir.send) + "</b> (" + pct(best.costPct) +
        ") to send " + money(amount, dir.send) + "." +
        (worst.received < best.received
          ? " The worst option here (" + worst.provider.name + ") delivers <b>" +
            money(best.received - worst.received, dir.receive) + " less</b>."
          : "") +
        "</p>";
    }

    const rows = $("sendRows");
    if (!amount) {
      rows.innerHTML = '<p class="small" style="padding:16px 10px">Enter an amount to see the routes.</p>';
      $("sendNote").textContent = "";
    } else {
      rows.innerHTML = quotes.map((q, i) => {
        const isBest = i === 0;
        const feeText = q.fee < 0.005 ? "no fee" : money(q.fee, dir.send, 2);
        return (
          '<div class="trow' + (isBest ? " win" : "") + '" role="row">' +
            '<span class="prov" role="cell">' +
              '<span class="name">' + q.provider.name +
                (isBest ? '<span class="tag best">cheapest</span>' : '<span class="tag">' + (KIND_LABEL[q.provider.kind] || "") + "</span>") +
              "</span>" +
              '<span class="note">' + q.provider.note + "</span>" +
            "</span>" +
            '<span class="num" data-label="Fee">' + feeText + "</span>" +
            '<span class="num" data-label="Rate markup">' + q.provider.marginPct.toFixed(2) + "%</span>" +
            '<span class="num gain" data-label="Recipient gets">' + money(q.received, dir.receive) + "</span>" +
            '<span class="num cost' + (q.costPct > 3 ? " bad" : "") + '" data-label="Total cost">' +
              money(q.cost, dir.send) + " · " + pct(q.costPct) + "</span>" +
            '<span class="speed" data-label="Speed">' + q.provider.speed + "</span>" +
          "</div>"
        );
      }).join("");

      $("sendNote").textContent = "Nominal rate you get: ₹" + best.effectiveRate.toFixed(2) + " per £1 · all costs in " + dir.send;
    }

    $("sendTaxNote").innerHTML = state.dir === "out"
      ? "<strong>Beyond the fee:</strong> there is no UK tax on sending your own money abroad. India may tax the recipient on interest or investment income, which is separate from the transfer. Watch the amount: transfers above £1,000 in a year are reported under the UK–India exchange-of-information rules."
      : "<strong>India's extra layer:</strong> remittances out of India fall under the LRS (limit US$250,000 a year). Above ₹10,00,000 sent in a year, 20% TCS applies — it is a tax collected up front, creditable against the sender's income-tax liability, so it is a cash-flow cost rather than a true loss. The fee comparison above does not include it.";

    renderChips();
  }

  function renderChips() {
    const presets = state.dir === "out" ? [100, 500, 1000, 5000] : [10000, 50000, 100000, 500000];
    $("sendChips").innerHTML = presets
      .map((v) => '<button class="chip" type="button" data-amount="' + v + '">' +
        (state.dir === "out" ? "£" + group(v) : "₹" + new Intl.NumberFormat("en-IN").format(v)) + "</button>")
      .join("");
  }

  /* ==================================================================
     TAX
     ================================================================== */

  const UK = {
    personalAllowance: 12570,
    taperFrom: 100000,
    higherThreshold: 50270,
    additionalThreshold: 125140,
    ni: { primary: 12570, upper: 50270, main: 8, above: 2 }
  };

  const INDIA_BANDS = {
    new: [
      { to: 400000, rate: 0 }, { to: 800000, rate: 5 }, { to: 1200000, rate: 10 },
      { to: 1600000, rate: 15 }, { to: 2000000, rate: 20 }, { to: 2400000, rate: 25 },
      { to: Infinity, rate: 30 }
    ],
    old: [
      { to: 250000, rate: 0 }, { to: 500000, rate: 5 }, { to: 1000000, rate: 20 },
      { to: Infinity, rate: 30 }
    ]
  };

  function ukTax(gross) {
    const pa = Math.max(0, UK.personalAllowance - Math.max(0, gross - UK.taperFrom) / 2);
    const taxable = Math.max(0, gross - pa);
    const bands = [
      { name: "Basic", rate: 20, from: 0, to: 37700 },
      { name: "Higher", rate: 40, from: 37700, to: UK.additionalThreshold },
      { name: "Additional", rate: 45, from: UK.additionalThreshold, to: Infinity }
    ];

    let tax = 0;
    const detail = [];
    bands.forEach((b) => {
      const amount = Math.max(0, Math.min(taxable, b.to) - b.from);
      const t = amount * b.rate / 100;
      tax += t;
      detail.push({ name: b.name, rate: b.rate, amount, tax: t });
    });

    const ni = Math.max(0, Math.min(gross, UK.ni.upper) - UK.ni.primary) * UK.ni.main / 100 +
               Math.max(0, gross - UK.ni.upper) * UK.ni.above / 100;

    let marginal = 0;
    if (gross > UK.additionalThreshold) marginal = 45 + 2;
    else if (gross > UK.taperFrom) marginal = 60 + 2;
    else if (gross > UK.higherThreshold) marginal = 40 + 2;
    else if (gross > UK.ni.primary) marginal = 20 + 8;

    return {
      gross, taxable, allowance: pa, tax, ni, net: Math.max(0, gross - tax - ni),
      detail, marginal,
      topBand: tax > 0 ? detail.filter((d) => d.amount > 0).pop() : { name: "Personal allowance", rate: 0 }
    };
  }

  function indiaTax(gross, regime, salaried) {
    const deduction = salaried ? (regime === "new" ? 75000 : 50000) : 0;
    const taxable = Math.max(0, gross - deduction);
    const slabs = INDIA_BANDS[regime];

    let prev = 0;
    let tax = 0;
    const detail = [];
    for (const s of slabs) {
      const amount = Math.max(0, Math.min(taxable, s.to) - prev);
      const t = amount * s.rate / 100;
      tax += t;
      detail.push({ name: s.rate === 0 ? "Nil" : s.rate + "%", rate: s.rate, amount, tax: t });
      prev = s.to;
      if (taxable <= s.to) break;
    }

    /* Section 87A rebate */
    let rebate = 0;
    if (regime === "new") {
      if (taxable <= 1200000) rebate = Math.min(tax, 60000);
      else if (tax > taxable - 1200000) rebate = tax - (taxable - 1200000); // marginal relief
    } else if (taxable <= 500000) {
      rebate = Math.min(tax, 12500);
    }

    const afterRebate = Math.max(0, tax - rebate);

    /* Surcharge on very high incomes */
    let surPct = 0;
    if (regime === "new") {
      surPct = taxable > 20000000 ? 25 : taxable > 10000000 ? 15 : taxable > 5000000 ? 10 : 0;
    } else {
      surPct = taxable > 50000000 ? 37 : taxable > 20000000 ? 25 : taxable > 10000000 ? 15 : taxable > 5000000 ? 10 : 0;
    }
    const surcharge = afterRebate * surPct / 100;
    const cess = (afterRebate + surcharge) * 0.04;
    const total = afterRebate + surcharge + cess;

    const marginalBand = detail.filter((d) => d.amount > 0).pop() || { name: "Nil", rate: 0 };

    return {
      gross, deduction, taxable, detail, tax, rebate, surcharge, cess, total,
      net: Math.max(0, gross - total),
      marginalBand,
      topRate: marginalBand.rate
    };
  }

  function bandBar(detail, palette) {
    const total = detail.reduce((s, d) => s + d.amount, 0) || 1;
    const segs = detail
      .filter((d) => d.amount > 0.5)
      .map((d, i) => '<i title="' + d.name + " · " + d.rate + '%" style="width:' +
        (d.amount / total * 100).toFixed(2) + "%;background:" + palette[i % palette.length] + '"></i>')
      .join("");
    const legend = detail
      .filter((d) => d.amount > 0.5)
      .map((d, i) => '<span><b style="background:' + palette[i % palette.length] + '"></b>' +
        (d.rate === 0 ? "Nil" : d.rate + "%") + " · " + pct(d.amount / total * 100, 0) + "</span>")
      .join("");
    return { bar: segs, legend };
  }

  const PALETTE = ["#dfe6e1", "#8fcbb4", "#4f9e83", "#2a7a63", "#175d4b", "#0f7d5c", "#0a4a3a"];

  function bandRows(detail, fmt) {
    return detail.map((d) => {
      const active = d.amount > 0.5 ? " active" : "";
      return '<div class="bandrow' + active + '">' +
        "<span>" + (d.name === "Nil" ? "No tax" : d.rate + "% band") + "</span>" +
        '<span class="r">' + (d.amount > 0 ? fmt(d.amount) : "—") + "</span>" +
        '<span class="r">' + (d.tax > 0 ? fmt(d.tax) : "—") + "</span>" +
        "</div>";
    }).join("");
  }

  function renderTax() {
    const inGBP = state.salaryUnit === "GBP";
    const grossGBP = inGBP ? state.salary : state.salary / RATE;
    const grossINR = inGBP ? state.salary * RATE : state.salary;

    const uk = ukTax(grossGBP);
    const india = indiaTax(grossINR, state.regime, state.salaried);

    const gbp = (v) => money(v, "GBP");
    const gbp2 = (v) => money(v, "GBP", 2);
    const inr = (v) => money(v, "INR");

    $("salaryCcy2").textContent = inGBP ? "INR" : "GBP";
    $("salaryConverted").textContent = inGBP ? inr(grossINR) : gbp(grossGBP);
    $("salaryHint").textContent = "at 1 GBP = ₹" + RATE.toFixed(2) + " · data of " + longDate(DATA.gbpInr.end);

    /* UK card */
    const ukBars = bandBar(uk.detail, PALETTE);
    $("ukCard").innerHTML =
      '<div class="taxcard">' +
        '<h3><span class="flag">🇬🇧</span> United Kingdom <span class="yearTag">tax year 2026/27</span></h3>' +
        '<p class="netbig">' + gbp(uk.net) + "</p>" +
        '<p class="netsub">take-home a year · ' + gbp(uk.net / 12) + " a month</p>" +
        '<div class="bandbar">' + ukBars.bar + "</div>" +
        '<div class="legend">' + ukBars.legend + "</div>" +
        '<div class="kv" style="margin-top:14px">' +
          '<div class="line"><span>Gross salary</span><span>' + gbp(uk.gross) + "</span></div>" +
          '<div class="line minus"><span>Income tax</span><span>−' + gbp(uk.tax) + "</span></div>" +
          '<div class="line minus"><span>National Insurance</span><span>−' + gbp(uk.ni) + "</span></div>" +
          '<div class="line total"><span>Net</span><span>' + gbp(uk.net) + "</span></div>" +
        "</div>" +
        '<div class="topband">Top band: <b>' + (uk.topBand.rate ? uk.topBand.name + " rate " + uk.topBand.rate + "%" : "Personal allowance, 0%") +
          "</b><br>You keep " + (100 - uk.marginal) + "p of the next £1 you earn.</div>" +
        "<details><summary>Band by band</summary>" + bandRows(uk.detail, gbp2) + "</details>" +
      "</div>";

    /* India card */
    const inBars = bandBar(india.detail, PALETTE);
    $("inCard").innerHTML =
      '<div class="taxcard">' +
        '<h3><span class="flag">🇮🇳</span> India <span class="yearTag">FY 2026–27 · ' +
          (state.regime === "new" ? "new regime" : "old regime") + "</span></h3>" +
        '<p class="netbig">' + inr(india.net) + "</p>" +
        '<p class="netsub">take-home a year · ' + inr(india.net / 12) + " a month</p>" +
        '<div class="bandbar">' + inBars.bar + "</div>" +
        '<div class="legend">' + inBars.legend + "</div>" +
        '<div class="kv" style="margin-top:14px">' +
          '<div class="line"><span>Gross salary</span><span>' + inr(india.gross) + "</span></div>" +
          '<div class="line"><span>Standard deduction</span><span>' + (india.deduction ? "−" + inr(india.deduction) : "—") + "</span></div>" +
          '<div class="line minus"><span>Income tax' + (india.rebate ? " (after 87A rebate)" : "") + "</span><span>−" + inr(india.tax - india.rebate) + "</span></div>" +
          '<div class="line minus"><span>Surcharge + 4% cess</span><span>−' + inr(india.surcharge + india.cess) + "</span></div>" +
          '<div class="line total"><span>Net</span><span>' + inr(india.net) + "</span></div>" +
        "</div>" +
        '<div class="topband">Top band: <b>' + india.marginalBand.name + " band, " + india.topRate + "%</b>" +
          (india.rebate > 0 ? "<br>§87A rebate of " + inr(india.rebate) + " wipes out the basic tax." : "") +
        "</div>" +
        '<div class="chips" style="margin-top:12px">' +
          '<button class="chip' + (state.regime === "new" ? " on" : "") + '" data-regime="new" type="button">New regime</button>' +
          '<button class="chip' + (state.regime === "old" ? " on" : "") + '" data-regime="old" type="button">Old regime</button>' +
          '<button class="chip' + (state.salaried ? " on" : "") + '" data-salaried="1" type="button">Salaried</button>' +
        "</div>" +
        "<details><summary>Band by band</summary>" + bandRows(india.detail, inr) + "</details>" +
      "</div>";

    /* Comparison */
    const keepUK = uk.gross > 0 ? uk.net / uk.gross * 100 : 0;
    const keepIN = india.gross > 0 ? india.net / india.gross * 100 : 0;
    const indiaNetGBP = india.net / RATE;
    const diff = indiaNetGBP - uk.net;

    $("taxCompare").innerHTML =
      '<div class="cardhead"><h2>The same money, two systems</h2>' +
      '<p class="small">' + gbp(grossGBP) + " = " + inr(grossINR) + " at today's rate</p></div>" +
      '<div class="comparebars">' +
        '<div class="comparebar"><span>🇬🇧 UK keeps</span><div class="track"><i style="width:' + keepUK.toFixed(1) + '%;background:#2563a8"></i></div><span class="val">' + keepUK.toFixed(1) + "%</span></div>" +
        '<div class="comparebar"><span>🇮🇳 India keeps</span><div class="track"><i style="width:' + keepIN.toFixed(1) + '%;background:var(--green)"></i></div><span class="val">' + keepIN.toFixed(1) + "%</span></div>" +
      "</div>" +
      '<div class="kv" style="margin-top:16px">' +
        '<div class="line"><span>Take-home in the UK</span><span>' + gbp(uk.net) + "</span></div>" +
        '<div class="line"><span>Take-home in India</span><span>' + inr(india.net) + " ≈ " + gbp(indiaNetGBP) + "</span></div>" +
        '<div class="line total"><span>Difference, converted</span><span>' + (diff >= 0 ? "+" : "−") + gbp(Math.abs(diff)) + " in India</span></div>" +
      "</div>" +
      '<p class="hint" style="margin-top:12px">A currency conversion is not purchasing power: ₹' + group(india.net) +
        " goes much further in India than " + gbp(indiaNetGBP) + " does in Britain. Compare local prices, not just the converted total.</p>";

    $("salaryChips").innerHTML = (inGBP ? [35000, 55000, 80000, 120000] : [800000, 1500000, 2500000, 4000000])
      .map((v) => '<button class="chip" type="button" data-salary="' + v + '">' +
        (inGBP ? "£" + group(v) : "₹" + new Intl.NumberFormat("en-IN").format(v)) + "</button>").join("");

    $("inCard").querySelectorAll("[data-regime]").forEach((b) => {
      b.addEventListener("click", () => { state.regime = b.dataset.regime; renderTax(); });
    });
    $("inCard").querySelectorAll("[data-salaried]").forEach((b) => {
      b.addEventListener("click", () => { state.salaried = !state.salaried; renderTax(); });
    });
  }

  /* ==================================================================
     CHART
     ================================================================== */

  function drawChart(host, cfg) {
    const labels = cfg.labels;
    const series = cfg.series;
    const n = labels.length;
    const W = 880;
    const H = cfg.height || 260;
    const P = { l: 56, r: 14, t: 16, b: 30 };

    const values = [];
    series.forEach((s) => s.values.forEach((v) => { if (typeof v === "number" && isFinite(v)) values.push(v); }));
    let lo = Math.min.apply(null, values);
    let hi = Math.max.apply(null, values);
    if (!isFinite(lo) || !isFinite(hi)) { lo = 0; hi = 1; }
    if (lo === hi) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.1;
    lo -= pad; hi += pad;

    const X = (i) => P.l + (i / (n - 1)) * (W - P.l - P.r);
    const Y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);

    let grid = "";
    const ticks = cfg.yTicks || 4;
    for (let i = 0; i <= ticks; i++) {
      const v = lo + (hi - lo) * i / ticks;
      const y = Y(v);
      grid += '<line x1="' + P.l + '" y1="' + y.toFixed(1) + '" x2="' + (W - P.r) + '" y2="' + y.toFixed(1) + '" stroke="#eef1ee" stroke-width="1"/>';
      grid += '<text x="' + (P.l - 8) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" font-size="10.5" fill="#8c9992">' + cfg.yFmt(v) + "</text>";
    }

    let defs = "";
    let paths = "";
    series.forEach((s, si) => {
      const d = s.values.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + "," + Y(v).toFixed(1)).join(" ");
      if (cfg.area && si === 0) {
        defs = '<defs><linearGradient id="fill-' + host.id + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="' + s.color + '" stop-opacity="0.20"/>' +
          '<stop offset="100%" stop-color="' + s.color + '" stop-opacity="0"/></linearGradient></defs>';
        paths += '<path d="' + d + " L" + X(n - 1).toFixed(1) + "," + (H - P.b) + " L" + P.l + "," + (H - P.b) +
          ' Z" fill="url(#fill-' + host.id + ')"/>';
      }
      paths += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + (si === 0 ? 2.3 : 1.7) +
        '" stroke-linejoin="round" stroke-linecap="round" opacity="' + (si === 0 ? 1 : 0.9) + '"/>';
      paths += '<circle cx="' + X(n - 1).toFixed(1) + '" cy="' + Y(s.values[n - 1]).toFixed(1) +
        '" r="3.3" fill="#fff" stroke="' + s.color + '" stroke-width="2"/>';
    });

    const xIdx = [0, Math.floor((n - 1) / 2), n - 1];
    const xLabels = xIdx.map((i) =>
      '<text x="' + X(i).toFixed(1) + '" y="' + (H - 9) + '" text-anchor="' +
      (i === 0 ? "start" : i === n - 1 ? "end" : "middle") + '" font-size="10.5" fill="#8c9992">' +
      shortDate(labels[i]) + "</text>").join("");

    const legend = series.length > 1
      ? '<div class="legend" style="margin-bottom:6px">' + series.map((s) =>
          '<span><b style="background:' + s.color + '"></b>' + s.name + "</span>").join("") + "</div>"
      : "";

    host.innerHTML = legend +
      '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + (cfg.aria || "line chart") + '">' +
        defs + grid + paths + xLabels +
        '<rect class="hover" x="' + P.l + '" y="' + P.t + '" width="' + (W - P.l - P.r) + '" height="' + (H - P.t - P.b) + '" fill="transparent"/>' +
        '<line class="cross" x1="0" y1="' + P.t + '" x2="0" y2="' + (H - P.b) + '" stroke="#b9c4bf" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>' +
        '<g class="dots"></g>' +
      "</svg>" +
      '<div class="tip" aria-hidden="true"></div>';

    const svg = host.querySelector("svg");
    const cross = host.querySelector(".cross");
    const dots = host.querySelector(".dots");
    const tip = host.querySelector(".tip");

    function move(ev) {
      const b = svg.getBoundingClientRect();
      const scale = W / b.width;
      const px = (ev.clientX - b.left) * scale;
      const step = (W - P.l - P.r) / (n - 1);
      const i = clamp(Math.round((px - P.l) / step), 0, n - 1);

      cross.setAttribute("x1", X(i));
      cross.setAttribute("x2", X(i));
      cross.setAttribute("opacity", "1");

      dots.innerHTML = series.map((s) =>
        '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(s.values[i]).toFixed(1) +
        '" r="4" fill="#fff" stroke="' + s.color + '" stroke-width="2"/>').join("");

      tip.innerHTML = '<div class="d">' + longDate(labels[i]) + "</div>" +
        series.map((s) =>
          '<div class="row"><span><i style="background:' + s.color + '"></i>' + s.name + "</span><b>" +
          (s.fmt || cfg.yFmt)(s.values[i]) + "</b></div>").join("");

      tip.classList.add("on");
      tip.style.left = clamp((X(i) / W) * 100, 8, 92) + "%";
      tip.style.top = (Y(series[0].values[i]) / H) * 100 + "%";
    }

    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerdown", move);
    svg.addEventListener("pointerleave", () => {
      tip.classList.remove("on");
      cross.setAttribute("opacity", "0");
      dots.innerHTML = "";
    });
  }

  /* ==================================================================
     RATES — six months
     ================================================================== */

  function changePct(from, to) { return (to / from - 1) * 100; }

  function renderRates() {
    const val = DAILY.map((p) => p[1]);
    const first = val[0];
    const last = val[val.length - 1];
    const high = Math.max.apply(null, val);
    const low = Math.min.apply(null, val);
    const avg = val.reduce((a, b) => a + b, 0) / val.length;
    const chg = changePct(first, last);

    $("rateStats").innerHTML = [
      { lab: "£1 buys today", val: "₹" + last.toFixed(2), sub: "mid-market, " + longDate(DATA.gbpInr.end) },
      { lab: "Six months ago", val: "₹" + first.toFixed(2), sub: longDate(DATA.gbpInr.start) },
      { lab: "Change", val: signed(chg), sub: "pound " + (chg > 0 ? "stronger" : "weaker") + " vs rupee", cls: chg >= 0 ? "up" : "down" },
      { lab: "Range", val: "₹" + low.toFixed(2) + "–" + high.toFixed(2), sub: "average ₹" + avg.toFixed(2) }
    ].map((s) =>
      '<div class="stat"><div class="lab">' + s.lab + '</div><div class="val ' + (s.cls || "") + '">' + s.val +
      '</div><div class="sub">' + s.sub + "</div></div>").join("");

    drawChart($("chartGbp"), {
      labels: DAILY.map((p) => p[0]),
      series: [{ name: "₹ per £1", color: "#0f7d5c", values: val, fmt: (v) => "₹" + v.toFixed(2) }],
      yFmt: (v) => "₹" + v.toFixed(0),
      height: 270, area: true,
      aria: "GBP to INR exchange rate over six months"
    });

    $("gbpChartNote").textContent = longDate(DATA.gbpInr.start) + " → " + longDate(DATA.gbpInr.end) + " · hover for any day";

    const sendMore = 1000 * (last - first);
    const gbpFromRupees = 100000 / last - 100000 / first;
    $("gbpInsight").innerHTML = "£1 bought ₹" + first.toFixed(2) + " in May and ₹" + last.toFixed(2) +
      " now — the pound " + (chg >= 0 ? "gained " : "lost ") + Math.abs(chg).toFixed(2) + "% against the rupee. " +
      "For someone sending pounds to India, the same £1,000 delivers <b>" +
      (sendMore >= 0 ? "₹" + new Intl.NumberFormat("en-IN").format(Math.round(sendMore)) + " more" : "₹" + new Intl.NumberFormat("en-IN").format(Math.round(-sendMore)) + " less") +
      "</b> than in May. Going the other way, ₹1,00,000 now buys <b>£" + Math.abs(gbpFromRupees).toFixed(0) +
      (gbpFromRupees >= 0 ? " more" : " less") + "</b> than it did in May.";

    /* Indexed chart: each currency's value in USD, 100 at the start */
    const dates = GLOBAL.dates;
    const idx = {};
    CODES.forEach((c) => {
      const r = GLOBAL.rates[c];
      idx[c] = r.map((v) => (r[0] / v) * 100);
    });
    const medianIdx = dates.map((_, i) => median(CODES.map((c) => idx[c][i])));

    drawChart($("chartIndex"), {
      labels: dates,
      series: [
        { name: "Pound sterling", color: "#0f7d5c", values: idx.GBP, fmt: (v) => v.toFixed(1) },
        { name: "Indian rupee", color: "#c4692f", values: idx.INR, fmt: (v) => v.toFixed(1) },
        { name: "Median of " + CODES.length, color: "#9aa7a0", values: medianIdx, fmt: (v) => v.toFixed(1) }
      ],
      yFmt: (v) => v.toFixed(0),
      height: 250,
      aria: "Currency value against the US dollar, indexed to 100"
    });

    const gbpIdx = idx.GBP[idx.GBP.length - 1];
    const inrIdx = idx.INR[idx.INR.length - 1];
    const medEnd = medianIdx[medianIdx.length - 1];
    $("indexInsight").innerHTML = "Six months on, £1 buys <b>" + (gbpIdx - 100).toFixed(1) +
      "% less</b> in dollars and ₹1 buys <b>" + (inrIdx - 100).toFixed(1) + "% less</b>, against a median of <b>" +
      (medEnd - 100).toFixed(1) +       "%</b> across the " + CODES.length + " currencies. " +
      (gbpIdx > medEnd ? "The pound is holding up better than the typical currency." : "The pound is doing worse than the typical currency.") +
      " A big fall in the pound and rupee at the same time is mostly dollar strength rather than weakness in either economy.";

    /* Month-by-month table */
    const byMonth = {};
    DAILY.forEach(([d, v]) => { byMonth[d.slice(0, 7)] = { d, v }; });
    const months = Object.keys(byMonth).sort();
    $("monthRows").innerHTML = months.map((m, i) => {
      const cur = byMonth[m];
      const prev = i > 0 ? byMonth[months[i - 1]] : null;
      const ch = prev ? changePct(prev.v, cur.v) : 0;
      const label = MONTHS[Number(m.slice(5, 7)) - 1] + " " + m.slice(0, 4);
      return '<div class="trow"><span class="num" data-label="Month">' + label + "</span>" +
        '<span class="num" data-label="₹ per £1">₹' + cur.v.toFixed(2) + "</span>" +
        '<span class="num ' + (ch >= 0 ? "up" : "down") + '" data-label="Month change">' +
          (prev ? signed(ch) : "—") + "</span>" +
        '<span class="num" data-label="£1,000 buys">' + money(1000 * cur.v, "INR") + "</span></div>";
    }).join("");
  }

  /* ==================================================================
     WORLD RANKING
     ================================================================== */

  function worldChanges() {
    return CODES.map((c) => {
      const r = GLOBAL.rates[c];
      /* Rates are units per 1 USD, so a currency's own value is 1/rate:
         change = start/end - 1. (changePct(end, start) would give the dollar's view.) */
      return { code: c, name: CURRENCY_NAMES[c] || c, change: (r[0] / r[r.length - 1] - 1) * 100, start: r[0], end: r[r.length - 1] };
    }).sort((a, b) => b.change - a.change);
  }

  function renderWorld() {
    const rows = worldChanges();
    const gain = rows.filter((r) => r.change > 0);
    const lost = rows.filter((r) => r.change < 0);
    const med = median(rows.map((r) => r.change));
    const gbpRank = rows.findIndex((r) => r.code === "GBP") + 1;
    const inrRank = rows.findIndex((r) => r.code === "INR") + 1;

    $("worldStats").innerHTML = [
      { lab: "Gained value", val: gain.length + " of " + rows.length, sub: "against the US dollar" },
      { lab: "Strongest", val: rows[0].code + " " + signed(rows[0].change, 1), sub: rows[0].name },
      { lab: "Pound", val: signed(rows[gbpRank - 1].change, 1), sub: "rank " + gbpRank + " of " + rows.length, cls: rows[gbpRank - 1].change >= 0 ? "up" : "down" },
      { lab: "Rupee", val: signed(rows[inrRank - 1].change, 1), sub: "rank " + inrRank + " of " + rows.length, cls: rows[inrRank - 1].change >= 0 ? "up" : "down" }
    ].map((s) =>
      '<div class="stat"><div class="lab">' + s.lab + '</div><div class="val ' + (s.cls || "") + '">' + s.val +
      '</div><div class="sub">' + s.sub + "</div></div>").join("");

    $("gainers").innerHTML = gain.slice(0, 6).map((r) =>
      '<div class="gainer"><div class="c">' + r.code + '</div><div class="n">' + r.name + "</div>" +
      '<div class="v">' + signed(r.change, 1) + "</div>" +
      '<div class="unit">1 ' + r.code + " = " + (1 / r.end).toFixed(4) + " USD</div></div>").join("") ||
      '<p class="small">No currency gained against the dollar in this window.</p>';

    const maxAbs = Math.max.apply(null, rows.map((r) => Math.abs(r.change))) || 1;

    $("worldTable").innerHTML =
      '<div class="wrow head"><span>Code</span><span>Currency</span><span class="barcol">Six-month move</span><span style="text-align:right">Change</span></div>' +
      rows.map((r) => {
        const hl = r.code === "GBP" || r.code === "INR";
        const pos = r.change >= 0;
        const w = Math.abs(r.change) / maxAbs * 100;
        return '<div class="wrow' + (hl ? " hl" : "") + '">' +
          '<span class="code">' + r.code + (r.code === "GBP" ? '<span class="mark">pound</span>' : r.code === "INR" ? '<span class="mark">rupee</span>' : "") + "</span>" +
          '<span class="nm">' + r.name + "</span>" +
          '<span class="barcol"><span class="wbar"><i class="' + (pos ? "pos" : "neg") + '" style="width:' + w.toFixed(1) + '%"></i></span></span>' +
          '<span class="chg ' + (pos ? "up" : "down") + '">' + signed(r.change, 2) + "</span>" +
        "</div>";
      }).join("");

    $("worldNote").textContent = "Median move " + signed(med, 2) + " · " + gain.length + " up, " +
      lost.length + " down · " + longDate(GLOBAL.dates[0]) + " → " + longDate(GLOBAL.dates[GLOBAL.dates.length - 1]);
  }

  /* ==================================================================
     WIRING
     ================================================================== */

  function showTab(name) {
    state.tab = name;
    document.querySelectorAll(".tab").forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === "panel-" + name));
  }

  function init() {
    $("stampDate").textContent = longDate(DATA.gbpInr.end);

    /* tabs */
    document.querySelectorAll(".tab").forEach((t) => {
      t.addEventListener("click", () => showTab(t.dataset.tab));
    });

    /* send */
    $("sendAmount").value = group(state.amount);
    $("sendAmount").addEventListener("input", (e) => {
      state.amount = parseAmount(e.target.value);
      renderSend();
    });
    $("sendAmount").addEventListener("blur", (e) => {
      e.target.value = state.amount ? group(state.amount, 2) : "";
    });
    $("sendChips").addEventListener("click", (e) => {
      const b = e.target.closest("[data-amount]");
      if (!b) return;
      state.amount = Number(b.dataset.amount);
      $("sendAmount").value = group(state.amount);
      renderSend();
    });
    document.querySelectorAll(".dir").forEach((b) => {
      b.addEventListener("click", () => {
        state.dir = b.dataset.dir;
        document.querySelectorAll(".dir").forEach((d) => d.classList.toggle("active", d === b));
        state.amount = state.dir === "out" ? 1000 : 100000;
        $("sendAmount").value = group(state.amount);
        renderSend();
      });
    });

    /* tax */
    $("salary").value = group(state.salary);
    $("salary").addEventListener("input", (e) => {
      state.salary = parseAmount(e.target.value);
      renderTax();
    });
    $("salary").addEventListener("blur", (e) => {
      e.target.value = state.salary ? group(state.salary) : "";
    });
    $("salaryUnit").addEventListener("change", (e) => {
      const toINR = e.target.value === "INR";
      const wasGBP = state.salaryUnit === "GBP";
      if (toINR === wasGBP) {
        state.salary = toINR ? state.salary * RATE : state.salary / RATE;
        state.salaryUnit = e.target.value;
        $("salary").value = group(state.salary);
      }
      renderTax();
    });
    $("salaryChips").addEventListener("click", (e) => {
      const b = e.target.closest("[data-salary]");
      if (!b) return;
      state.salary = Number(b.dataset.salary);
      $("salary").value = group(state.salary);
      renderTax();
    });

    renderSend();
    renderTax();
    renderRates();
    renderWorld();
  }

  init();
})();
