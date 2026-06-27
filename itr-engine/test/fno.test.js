import test from "node:test";
import assert from "node:assert/strict";
import { classifyTrades, auditDetermination } from "../src/fno.js";

test("turnover uses absolute-profit method, not net", () => {
  const trades = [
    { segment: "fno", pnl: 100000 },
    { segment: "fno", pnl: -120000 }, // net -20,000 but turnover adds magnitudes
  ];
  const c = classifyTrades(trades);
  assert.equal(c.nonSpeculative.netPnl, -20000);
  assert.equal(c.nonSpeculative.turnover, 220000); // |100000| + |120000|
});

test("intraday equity is speculative; delivery is capital gains, out of turnover", () => {
  const c = classifyTrades([
    { segment: "fno", pnl: 50000 },
    { segment: "intraday_equity", pnl: -30000 },
    { segment: "delivery_equity", pnl: 200000 },
  ]);
  assert.equal(c.speculative.turnover, 30000);
  assert.equal(c.capitalGains.netPnl, 200000);
  assert.equal(c.businessTurnover, 80000); // fno 50k + intraday 30k, delivery excluded
});

test("audit: digital turnover above 10cr triggers 44AB(a)", () => {
  const d = auditDetermination({ businessTurnover: 110000000, netBusinessProfit: 500000, digitalTransactions: true });
  assert.equal(d.auditRequired, true);
  assert.equal(d.turnoverThresholdApplied, 100000000);
});

test("audit: the F&O-loss trap — 44AD opted, loss below deemed, income over exemption", () => {
  const d = auditDetermination({
    businessTurnover: 4000000,      // 40 lakh
    netBusinessProfit: -200000,     // a loss
    digitalTransactions: true,
    optedPresumptive44AD: true,
    totalIncome: 600000,            // above exemption
    basicExemption: 250000,
  });
  assert.equal(d.auditRequired, true);
  assert.ok(d.reasons.some((r) => /44AD/.test(r)));
});

test("audit: small trader, not presumptive, under threshold -> no audit", () => {
  const d = auditDetermination({ businessTurnover: 4000000, netBusinessProfit: -200000, digitalTransactions: true });
  assert.equal(d.auditRequired, false);
  assert.equal(d.formPath, "ITR-3");
});
