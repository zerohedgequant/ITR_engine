// Tax parameters for FY 2025-26 (AY 2026-27), governed by the Income-tax
// Act, 1961. EVERYTHING that a Finance Act can change lives here, keyed by
// year + regime, so the engine logic never changes when slabs do. When you
// add Tax Year 2026-27 (new Act), you add a sibling file — the engine code
// is untouched. That law-version dimension is the whole point.
//
// >>> Verify every figure against the Finance Act 2025 before production. <<<

export const FY_2025_26 = {
  fy: "2025-26",
  ay: "2026-27",
  act: "Income-tax Act, 1961",
  cessRate: 4, // Health & Education Cess on (tax + surcharge)

  newRegime: {
    standardDeduction: 75000,
    // Chapter VI-A largely disallowed; only employer NPS 80CCD(2) etc. survive.
    allowsChapterVIA: false,
    slabs: [
      { upTo: 400000, rate: 0 },
      { upTo: 800000, rate: 5 },
      { upTo: 1200000, rate: 10 },
      { upTo: 1600000, rate: 15 },
      { upTo: 2000000, rate: 20 },
      { upTo: 2400000, rate: 25 },
      { upTo: Infinity, rate: 30 },
    ],
    // 87A: taxable income up to 12,00,000 -> rebate up to 60,000 (with marginal relief above).
    rebate: { incomeLimit: 1200000, maxRebate: 60000, marginalRelief: true },
    // New regime caps top surcharge at 25%.
    surchargeBands: [
      { above: 5000000, rate: 10 },
      { above: 10000000, rate: 15 },
      { above: 20000000, rate: 25 },
    ],
  },

  oldRegime: {
    standardDeduction: 50000,
    allowsChapterVIA: true,
    // Basic exemption varies by age; slabs are built from it at runtime.
    basicExemptionByAge: { below60: 250000, senior: 300000, superSenior: 500000 },
    higherSlabs: [
      { upTo: 500000, rate: 5 },
      { upTo: 1000000, rate: 20 },
      { upTo: Infinity, rate: 30 },
    ],
    // 87A: taxable income up to 5,00,000 -> rebate up to 12,500 (no marginal relief band).
    rebate: { incomeLimit: 500000, maxRebate: 12500, marginalRelief: false },
    surchargeBands: [
      { above: 5000000, rate: 10 },
      { above: 10000000, rate: 15 },
      { above: 20000000, rate: 25 },
      { above: 50000000, rate: 37 },
    ],
  },
};

export const TAX_CONFIG = { "2025-26": FY_2025_26 };

export function taxConfig(fy) {
  const c = TAX_CONFIG[fy];
  if (!c) throw new Error(`No tax config for FY ${fy}`);
  return c;
}
