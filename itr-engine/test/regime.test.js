import test from "node:test";
import assert from "node:assert/strict";
import { taxConfig } from "../src/config/tax-fy2025-26.js";
import { slabTax, oldRegimeSlabs, taxForRegime } from "../src/regime.js";

const cfg = taxConfig("2025-26");
const taxNew = (ti) => taxForRegime(ti, cfg.newRegime, { slabs: cfg.newRegime.slabs, cessRate: cfg.cessRate });
const oldSlabs = oldRegimeSlabs(cfg.oldRegime.basicExemptionByAge.below60, cfg.oldRegime.higherSlabs);
const taxOld = (ti) => taxForRegime(ti, cfg.oldRegime, { slabs: oldSlabs, cessRate: cfg.cessRate });

test("NEW regime: 12,00,000 taxable -> base tax 60,000, fully rebated to 0", () => {
  const r = taxNew(1200000);
  assert.equal(r.baseTax, 60000);
  assert.equal(r.rebate, 60000);
  assert.equal(r.totalTax, 0);
});

test("NEW regime: 16,00,000 taxable -> 1,20,000 + 4% cess = 1,24,800", () => {
  const r = taxNew(1600000);
  assert.equal(r.baseTax, 120000);
  assert.equal(r.rebate, 0);
  assert.equal(r.cess, 4800);
  assert.equal(r.totalTax, 124800);
});

test("NEW regime: 12,10,000 taxable -> marginal relief caps tax at the 10,000 excess", () => {
  const r = taxNew(1210000);
  // base tax = 61,500; income over 12L = 10,000 -> tax capped at 10,000 + cess
  assert.equal(r.baseTax, 61500);
  assert.equal(r.taxAfterRebate, 10000);
  assert.equal(r.cess, 400);
  assert.equal(r.totalTax, 10400);
});

test("OLD regime: 10,00,000 taxable -> 1,12,500 + 4% cess = 1,17,000", () => {
  const r = taxOld(1000000);
  assert.equal(r.baseTax, 112500);
  assert.equal(r.cess, 4500);
  assert.equal(r.totalTax, 117000);
});

test("OLD regime: 5,00,000 taxable -> 12,500 rebated to 0", () => {
  const r = taxOld(500000);
  assert.equal(r.baseTax, 12500);
  assert.equal(r.rebate, 12500);
  assert.equal(r.totalTax, 0);
});

test("OLD regime: 60,00,000 -> 10% surcharge band, cess on tax+surcharge", () => {
  const r = taxOld(6000000);
  assert.equal(r.baseTax, 1612500);
  assert.equal(r.surchargeRate, 10);
  assert.equal(r.surcharge, 161250);
  assert.equal(r.cess, round((1612500 + 161250) * 0.04));
  assert.equal(r.totalTax, round(1612500 + 161250 + (1612500 + 161250) * 0.04));
});

test("NEW regime surcharge capped at 25% even above 5cr", () => {
  const r = taxNew(60000000); // 6 crore
  assert.equal(r.surchargeRate, 25); // not 37
});

test("slabTax primitive: 8,00,000 new slabs = 20,000", () => {
  assert.equal(slabTax(800000, cfg.newRegime.slabs), 20000);
});

test("superSenior old slabs: nil up to 5L, no 5% band", () => {
  const ss = oldRegimeSlabs(cfg.oldRegime.basicExemptionByAge.superSenior, cfg.oldRegime.higherSlabs);
  // 7,00,000 -> only 20% on (7L-5L)=2L = 40,000
  assert.equal(slabTax(700000, ss), 40000);
});

function round(n) { return Math.round(n); }
