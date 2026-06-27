// Pure tax-arithmetic primitives. No knowledge of "salary" or "F&O" here —
// just: given a taxable income and a regime's parameters, what is the tax?
// Everything is a pure function so it can be unit-tested to the rupee.

const round = (n) => Math.round(n);

// Progressive slab tax. slabs = [{upTo, rate}] in ascending order.
export function slabTax(income, slabs) {
  let tax = 0;
  let prev = 0;
  for (const s of slabs) {
    if (income <= prev) break;
    const sliceTop = Math.min(income, s.upTo);
    const taxable = sliceTop - prev;
    if (taxable > 0) tax += (taxable * s.rate) / 100;
    prev = s.upTo;
  }
  return tax;
}

// Build old-regime slabs from the age-based basic exemption.
export function oldRegimeSlabs(basicExemption, higherSlabs) {
  const slabs = [{ upTo: basicExemption, rate: 0 }];
  for (const s of higherSlabs) {
    if (s.upTo > basicExemption) slabs.push(s); // drop bands swallowed by exemption
  }
  return slabs;
}

// Section 87A rebate, including new-regime marginal relief near the limit.
// Returns { rebate, marginalRelief } where tax-after-rebate = baseTax - rebate.
export function applyRebate(baseTax, taxableIncome, rebateCfg) {
  if (taxableIncome <= rebateCfg.incomeLimit) {
    return { rebate: Math.min(baseTax, rebateCfg.maxRebate), marginalRelief: 0 };
  }
  if (rebateCfg.marginalRelief) {
    // Tax just above the limit must not exceed the income above the limit.
    const excessIncome = taxableIncome - rebateCfg.incomeLimit;
    if (baseTax > excessIncome) {
      return { rebate: 0, marginalRelief: baseTax - excessIncome };
    }
  }
  return { rebate: 0, marginalRelief: 0 };
}

// Surcharge with marginal relief at the entry threshold of the applicable band.
// baseSlabsForRelief lets us recompute tax at the threshold income for relief.
export function applySurcharge(taxAfterRebate, totalIncome, bands, slabsForRelief) {
  let rate = 0;
  let threshold = 0;
  let prevRate = 0;
  for (const b of bands) {
    if (totalIncome > b.above) {
      prevRate = rate;
      rate = b.rate;
      threshold = b.above;
    }
  }
  if (rate === 0) return { surcharge: 0, rate: 0, marginalRelief: 0 };

  let surcharge = (taxAfterRebate * rate) / 100;

  // Marginal relief: (tax + surcharge) on actual income must not exceed
  // (tax + surcharge at threshold using the previous band's rate) + (income - threshold).
  const taxAtThreshold = slabTax(threshold, slabsForRelief);
  const surchargeAtThreshold = (taxAtThreshold * prevRate) / 100;
  const cap = taxAtThreshold + surchargeAtThreshold + (totalIncome - threshold);
  const totalNow = taxAfterRebate + surcharge;
  let marginalRelief = 0;
  if (totalNow > cap) {
    marginalRelief = totalNow - cap;
    surcharge = Math.max(0, surcharge - marginalRelief);
  }
  return { surcharge, rate, marginalRelief };
}

// Full tax for one regime, given the taxable income (already net of deductions).
export function taxForRegime(taxableIncome, regimeParams, opts = {}) {
  const slabs = opts.slabs ?? regimeParams.slabs;
  const base = slabTax(taxableIncome, slabs);
  const { rebate, marginalRelief: rebateMR } = applyRebate(base, taxableIncome, regimeParams.rebate);
  const afterRebate = base - rebate - rebateMR;

  const { surcharge, rate: surchargeRate, marginalRelief: surchargeMR } =
    applySurcharge(afterRebate, taxableIncome, regimeParams.surchargeBands, slabs);

  const cess = ((afterRebate + surcharge) * (opts.cessRate ?? 4)) / 100;
  const total = afterRebate + surcharge + cess;

  return {
    taxableIncome,
    baseTax: round(base),
    rebate: round(rebate),
    rebateMarginalRelief: round(rebateMR),
    taxAfterRebate: round(afterRebate),
    surcharge: round(surcharge),
    surchargeRate,
    surchargeMarginalRelief: round(surchargeMR),
    cess: round(cess),
    totalTax: round(total),
  };
}
