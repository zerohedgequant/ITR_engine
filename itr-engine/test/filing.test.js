import test from "node:test";
import assert from "node:assert/strict";
import { computeReturn } from "../src/compute.js";
import { classifyTrades, auditDetermination } from "../src/fno.js";
import { assembleReturn } from "../src/return-package.js";
import { validateReturn } from "../src/validate.js";
import { emitItrJson, buildHandoff } from "../src/itr-json.js";

function sampleTaxpayer(overrides = {}) {
  return {
    pan: "AAPPU0939F",
    name: "Test Trader",
    dob: "1990-01-01",
    aadhaar: "123412341234",
    address: "Pune",
    email: "t@example.com",
    mobile: "9999999999",
    bankAccount: { accountNumber: "123456789", ifsc: "HDFC0001234" },
    verification: { capacity: "Self", place: "Pune", date: "2026-07-15" },
    ...overrides,
  };
}

function build(opts = {}) {
  const trades = [
    { segment: "fno", pnl: 300000 },
    { segment: "fno", pnl: -120000 },
    { segment: "intraday_equity", pnl: -20000 },
  ];
  const trading = classifyTrades(trades);
  const computed = computeReturn({
    fy: "2025-26",
    income: { grossSalary: 1500000, businessPnl: trading.nonSpeculative.netPnl + trading.speculative.netPnl },
    deductions: {},
    taxesPaid: { tds: 250000 },
  });
  const audit = auditDetermination({
    businessTurnover: trading.businessTurnover,
    netBusinessProfit: trading.nonSpeculative.netPnl + trading.speculative.netPnl,
    totalIncome: computed.newRegime.grossTotalIncome,
    basicExemption: 250000,
  });
  return assembleReturn(computed, trading, audit, sampleTaxpayer(opts.taxpayer), opts.assemble);
}

test("assembled package routes F&O income to ITR-3", () => {
  const pkg = build();
  assert.ok(pkg.meta.form.startsWith("ITR-3"));
  assert.ok(pkg.income.businessProfession);
});

test("a clean package validates and can file", () => {
  const pkg = build();
  const v = validateReturn(pkg);
  assert.equal(v.valid, true);
  assert.equal(v.errors.length, 0);
});

test("missing bank account on a refund blocks filing", () => {
  const pkg = build({ taxpayer: { bankAccount: null } });
  // this scenario produces a refund (TDS 2.5L >> tax)
  assert.ok(pkg.settlement.refund > 0);
  const v = validateReturn(pkg);
  assert.equal(v.valid, false);
  assert.ok(v.errors.some((e) => e.code === "BANK_MISSING"));
});

test("missing verification place/date blocks filing", () => {
  const pkg = build({ taxpayer: { verification: { capacity: "Self", place: null, date: null } } });
  const v = validateReturn(pkg);
  assert.ok(v.errors.some((e) => e.code === "VERIFICATION_INCOMPLETE"));
});

test("opting out of new regime with business income demands Form 10-IEA", () => {
  const pkg = build({ assemble: { regime: "oldRegime" } });
  assert.equal(pkg.filingStatus.form10IEARequired, true);
  const v = validateReturn(pkg);
  assert.ok(v.errors.some((e) => e.code === "FORM_10IEA"));
});

test("speculative loss raises a set-off caution (engine doesn't enforce)", () => {
  const pkg = build();
  const v = validateReturn(pkg);
  assert.ok(v.warnings.some((w) => w.code === "SPEC_LOSS_SETOFF"));
});

test("emitter outputs the ITR envelope and flags the schema seam", () => {
  const pkg = build();
  const json = emitItrJson(pkg);
  assert.ok(json.ITR.ITR3.PartB_TTI);
  assert.match(json._schemaWarning, /reconciled with the official/);
});

test("handoff blocks steps when validation fails", () => {
  const pkg = build({ taxpayer: { bankAccount: null } });
  const v = validateReturn(pkg);
  const h = buildHandoff(pkg, v);
  assert.equal(h.canFile, false);
  assert.ok(h.blockers.length > 0);
});
