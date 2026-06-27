// Top-level orchestrator. Ties income aggregation + tax math together, runs
// BOTH regimes, compares them, and nets off taxes already paid. This is the
// object an MCP tool / UI would surface.

import { taxConfig } from "./config/tax-fy2025-26.js";
import { buildTaxableIncome } from "./income.js";
import { taxForRegime } from "./regime.js";

const round = (n) => Math.round(n);

/**
 * @param {Object} args
 * @param {string} args.fy                "2025-26"
 * @param {Object} args.income            head-wise income
 * @param {Object} args.deductions        chapter VI-A figures
 * @param {Object} args.taxesPaid         { tds, advanceTax, selfAssessment }
 * @param {Object} args.opts              { ageCategory }
 */
export function computeReturn(args) {
  const cfg = taxConfig(args.fy);
  const inc = buildTaxableIncome(args.income, args.deductions, cfg, args.opts || {});

  const newR = {
    ...inc.newRegime,
    ...taxForRegime(inc.newRegime.taxableIncome, cfg.newRegime, {
      slabs: inc.newRegime.slabs,
      cessRate: cfg.cessRate,
    }),
  };
  const oldR = {
    ...inc.oldRegime,
    ...taxForRegime(inc.oldRegime.taxableIncome, cfg.oldRegime, {
      slabs: inc.oldRegime.slabs,
      cessRate: cfg.cessRate,
    }),
  };

  const paid =
    (args.taxesPaid?.tds || 0) +
    (args.taxesPaid?.advanceTax || 0) +
    (args.taxesPaid?.selfAssessment || 0);

  const settle = (r) => {
    const net = r.totalTax - paid; // +ve => payable, -ve => refund
    return { ...r, taxesPaid: round(paid), payable: round(Math.max(0, net)), refund: round(Math.max(0, -net)) };
  };

  const newSettled = settle(newR);
  const oldSettled = settle(oldR);
  const recommended = newSettled.totalTax <= oldSettled.totalTax ? "newRegime" : "oldRegime";
  const saving = Math.abs(newSettled.totalTax - oldSettled.totalTax);

  return {
    fy: cfg.fy,
    ay: cfg.ay,
    act: cfg.act,
    newRegime: newSettled,
    oldRegime: oldSettled,
    recommendation: {
      regime: recommended,
      taxSaved: round(saving),
      note:
        recommended === "oldRegime"
          ? "Old regime is cheaper here, but business-income filers must opt via Form 10-IEA, and that choice has lock-in. Verify eligibility."
          : "New regime is cheaper (and is the default).",
    },
  };
}
