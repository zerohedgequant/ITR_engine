// Return-package assembler.
//
// Turns the engine's computation + the taxpayer's identity/bank/verification
// details into ONE canonical object organised by ITR-3 schedules. This is the
// internal representation that (a) the validator checks and (b) the JSON
// emitter serialises. Keeping it separate from the ITD wire-schema means the
// schema can change (new AY, new Act) without disturbing the engine.

const round = (n) => Math.round(n);

/**
 * @param {Object} computed  output of computeReturn()
 * @param {Object} trading   output of classifyTrades() (optional, for F&O)
 * @param {Object} audit     output of auditDetermination() (optional)
 * @param {Object} taxpayer  { pan, name, dob, aadhaar, address, email, mobile,
 *                             residentialStatus, bankAccount, verification }
 * @param {Object} opts      { regime: 'newRegime'|'oldRegime', returnType, section }
 */
export function assembleReturn(computed, trading, audit, taxpayer, opts = {}) {
  const regimeKey = opts.regime ?? computed.recommendation.regime;
  const r = computed[regimeKey];
  const optingNew = regimeKey === "newRegime";

  const hasBusiness =
    !!trading &&
    (trading.nonSpeculative.tradeCount > 0 || trading.speculative.tradeCount > 0);

  return {
    meta: {
      fy: computed.fy,
      ay: computed.ay,
      act: computed.act,
      form: hasBusiness ? "ITR-3" : "ITR-2/1 (no business income)",
      regimeOpted: regimeKey,
      schemaVersionTarget: opts.schemaVersion ?? "VERIFY-against-official-AY-schema",
    },
    personal: {
      pan: taxpayer.pan ?? null,
      name: taxpayer.name ?? null,
      dob: taxpayer.dob ?? null,
      aadhaar: taxpayer.aadhaar ?? null,
      address: taxpayer.address ?? null,
      email: taxpayer.email ?? null,
      mobile: taxpayer.mobile ?? null,
      residentialStatus: taxpayer.residentialStatus ?? "RESIDENT",
    },
    filingStatus: {
      returnType: opts.returnType ?? "Original",
      section: opts.section ?? "139(1)",
      optingNewRegime: optingNew,
      // Business-income filers opting OUT of the new regime need Form 10-IEA.
      form10IEARequired: hasBusiness && !optingNew,
    },
    income: {
      salary: { afterStandardDeduction: r.salaryAfterStandardDeduction ?? 0 },
      businessProfession: trading
        ? {
            nonSpeculativePnl: trading.nonSpeculative.netPnl,
            speculativePnl: trading.speculative.netPnl,
            turnover: trading.businessTurnover,
          }
        : null,
      capitalGains: trading ? trading.capitalGains.netPnl : 0,
      grossTotalIncome: r.grossTotalIncome,
    },
    deductions: { chapterVIA: r.chapterVIADeductions },
    totalIncome: r.taxableIncome,
    taxComputation: {
      baseTax: r.baseTax,
      rebate: r.rebate,
      surcharge: r.surcharge,
      cess: r.cess,
      totalTax: r.totalTax,
    },
    taxesPaid: { total: r.taxesPaid },
    settlement: {
      payable: r.payable,
      refund: r.refund,
      bankAccount: taxpayer.bankAccount ?? null,
    },
    audit: audit ?? null,
    verification: taxpayer.verification ?? { capacity: "Self", place: null, date: null },
  };
}
