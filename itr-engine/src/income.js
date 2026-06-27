// Income aggregation: assemble the five heads into Gross Total Income, then
// apply deductions to get taxable income — separately per regime, because the
// standard deduction and Chapter VI-A treatment differ.
//
// Heads (simplified for the scaffold; capital gains passed through as a figure):
//   salary, houseProperty, capitalGains, business (F&O net), otherSources

import { oldRegimeSlabs } from "./regime.js";

const round = (n) => Math.round(n);

/**
 * @param {Object} income { grossSalary, houseProperty, capitalGains, businessPnl, otherSources }
 * @param {Object} deductions { "80C": n, "80D": n, "80CCD1B": n, "80CCD2": n, ... }
 * @param {Object} cfg the FY tax config
 * @param {Object} opts { ageCategory: 'below60'|'senior'|'superSenior' }
 */
export function buildTaxableIncome(income, deductions, cfg, opts = {}) {
  const age = opts.ageCategory ?? "below60";
  const i = {
    grossSalary: income.grossSalary || 0,
    houseProperty: income.houseProperty || 0, // can be negative (loss)
    capitalGains: income.capitalGains || 0,
    businessPnl: income.businessPnl || 0,
    otherSources: income.otherSources || 0,
  };

  const sumDeductions = (allowed) =>
    Object.entries(deductions || {}).reduce(
      (s, [k, v]) => s + (allowed.includes(k) ? v || 0 : 0),
      0
    );

  function forRegime(regimeKey) {
    const rp = cfg[regimeKey];
    const salaryAfterSD = Math.max(0, i.grossSalary - rp.standardDeduction);
    const gti =
      salaryAfterSD + i.houseProperty + i.capitalGains + i.businessPnl + i.otherSources;

    let chapterVIA = 0;
    if (rp.allowsChapterVIA) {
      // Old regime: all listed deductions allowed.
      chapterVIA = sumDeductions(Object.keys(deductions || {}));
    } else {
      // New regime: only employer NPS 80CCD(2) (and a few others) survive.
      chapterVIA = sumDeductions(["80CCD2"]);
    }

    const taxableIncome = Math.max(0, gti - chapterVIA);

    // Old regime slabs depend on age-based basic exemption.
    let slabs = rp.slabs;
    if (regimeKey === "oldRegime") {
      const be = rp.basicExemptionByAge[age];
      slabs = oldRegimeSlabs(be, rp.higherSlabs);
    }

    return {
      salaryAfterStandardDeduction: round(salaryAfterSD),
      grossTotalIncome: round(gti),
      chapterVIADeductions: round(chapterVIA),
      taxableIncome: round(taxableIncome),
      slabs,
    };
  }

  return { newRegime: forRegime("newRegime"), oldRegime: forRegime("oldRegime") };
}
