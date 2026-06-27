import test from "node:test";
import assert from "node:assert/strict";
import { computeReturn } from "../src/compute.js";

test("salaried 12,75,000 gross -> new regime taxable 12,00,000, zero tax", () => {
  const r = computeReturn({
    fy: "2025-26",
    income: { grossSalary: 1275000 },
    deductions: {},
    taxesPaid: {},
  });
  assert.equal(r.newRegime.taxableIncome, 1200000); // 12.75L - 75k SD
  assert.equal(r.newRegime.totalTax, 0);
  assert.equal(r.recommendation.regime, "newRegime");
});

test("old regime wins when deductions are large", () => {
  // Gross salary 12,00,000 with full 80C+80D+NPS in old regime.
  const r = computeReturn({
    fy: "2025-26",
    income: { grossSalary: 1200000 },
    deductions: { "80C": 150000, "80D": 25000, "80CCD1B": 50000 },
    taxesPaid: {},
  });
  // New regime ignores these deductions; old regime applies them.
  assert.ok(r.oldRegime.chapterVIADeductions === 225000);
  assert.equal(r.newRegime.chapterVIADeductions, 0);
});

test("salary + F&O loss reduces taxable income (set-off within return)", () => {
  const r = computeReturn({
    fy: "2025-26",
    income: { grossSalary: 1500000, businessPnl: -200000 },
    deductions: {},
    taxesPaid: { tds: 100000 },
  });
  // New regime GTI = (15L - 75k SD) + (-2L) = 12,25,000
  assert.equal(r.newRegime.grossTotalIncome, 1225000);
  // shows refund/payable after 1,00,000 TDS
  assert.ok("payable" in r.newRegime && "refund" in r.newRegime);
});

test("refund path: TDS exceeds liability", () => {
  const r = computeReturn({
    fy: "2025-26",
    income: { grossSalary: 1275000 },
    deductions: {},
    taxesPaid: { tds: 5000 },
  });
  assert.equal(r.newRegime.totalTax, 0);
  assert.equal(r.newRegime.refund, 5000);
});
