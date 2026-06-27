// F&O / trading module — the wedge.
//
// Three things that trip up every generic ITR tool:
//   1. F&O is NON-speculative business income; intraday equity is SPECULATIVE
//      business income; delivery equity is capital gains (not business at all).
//   2. "Turnover" for audit is the absolute-profit method (sum of |profit| and
//      |loss| per scrip/contract), NOT the contract value or premium turnover.
//   3. The audit (44AB) call drives the deadline AND the form path, so it must
//      be made first. This module surfaces that determination explicitly.
//
// >>> Turnover methodology follows the ICAI Guidance Note (absolute profit).
//     Confirm against the current Guidance Note before production. <<<

const round = (n) => Math.round(n);
const absSum = (arr) => arr.reduce((s, x) => s + Math.abs(x.pnl || 0), 0);
const netSum = (arr) => arr.reduce((s, x) => s + (x.pnl || 0), 0);

// trades: [{ segment: 'fno' | 'intraday_equity' | 'delivery_equity', pnl }]
export function classifyTrades(trades) {
  const fno = trades.filter((t) => t.segment === "fno");
  const intraday = trades.filter((t) => t.segment === "intraday_equity");
  const delivery = trades.filter((t) => t.segment === "delivery_equity");

  return {
    nonSpeculative: { // F&O
      netPnl: round(netSum(fno)),
      turnover: round(absSum(fno)),
      tradeCount: fno.length,
    },
    speculative: { // intraday equity
      netPnl: round(netSum(intraday)),
      turnover: round(absSum(intraday)),
      tradeCount: intraday.length,
    },
    capitalGains: { // delivery — flagged out of business turnover
      netPnl: round(netSum(delivery)),
      tradeCount: delivery.length,
      note: "Delivery equity is capital gains, not business turnover.",
    },
    // Combined BUSINESS turnover (speculative + non-speculative) drives 44AB.
    businessTurnover: round(absSum(fno) + absSum(intraday)),
  };
}

/**
 * Audit (Section 44AB) determination — the FIRST decision, per your Q3.
 *
 * @param {Object} p
 * @param {number} p.businessTurnover  absolute-profit turnover (spec + non-spec)
 * @param {number} p.netBusinessProfit net business P&L (can be negative)
 * @param {boolean} p.digitalTransactions  cash receipts & payments <= 5% (default true)
 * @param {boolean} p.optedPresumptive44AD  is the trader declaring u/s 44AD?
 * @param {number} p.totalIncome        total income (to test basic-exemption breach)
 * @param {number} p.basicExemption     applicable basic exemption
 */
export function auditDetermination(p) {
  const digital = p.digitalTransactions !== false;
  // 44AB(a): turnover threshold — Rs 10 cr if digital (<=5% cash), else Rs 1 cr.
  const turnoverThreshold = digital ? 100000000 : 10000000;

  const reasons = [];
  let auditRequired = false;

  if (p.businessTurnover > turnoverThreshold) {
    auditRequired = true;
    reasons.push(
      `Turnover ${p.businessTurnover} exceeds 44AB(a) threshold ${turnoverThreshold} (${digital ? "digital ≤5% cash" : "non-digital"}).`
    );
  }

  // 44AB(e) r/w 44AD(4): if presumptive was opted but profit declared is below
  // the deemed rate (6% digital / 8% cash) AND total income exceeds the basic
  // exemption, audit is triggered. F&O traders with losses hit this constantly.
  if (p.optedPresumptive44AD) {
    const deemedRate = digital ? 6 : 8;
    const deemedProfit = (p.businessTurnover * deemedRate) / 100;
    const belowDeemed = (p.netBusinessProfit ?? 0) < deemedProfit;
    const breachesExemption = (p.totalIncome ?? 0) > (p.basicExemption ?? 0);
    if (belowDeemed && breachesExemption) {
      auditRequired = true;
      reasons.push(
        `Declared profit ${p.netBusinessProfit} is below deemed ${deemedRate}% (${round(deemedProfit)}) and total income exceeds basic exemption — audit u/s 44AB(e) r/w 44AD(4).`
      );
    }
  }

  if (!auditRequired) reasons.push("No 44AB trigger on the inputs provided.");

  return {
    auditRequired,
    turnoverThresholdApplied: turnoverThreshold,
    reasons,
    formPath: "ITR-3", // business income from F&O => ITR-3 regardless of audit
    note: "Audit status drives the due date; verify the current AY deadline for audit vs non-audit ITR-3.",
  };
}
