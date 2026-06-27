# itr-engine

A config-driven, law-version-aware income-tax computation core for **FY 2025-26
(AY 2026-27)** — salaried + F&O, old vs new regime, with the **44AB audit
determination** that drives the trader form path. Same architecture as the
GST/TDS server: pure functions, versioned config, unit-tested to the rupee.

```
npm test        # 18 tests, all deterministic
```

## What's in it

```
src/
  config/tax-fy2025-26.js   slabs, 87A rebate, surcharge bands, cess — ALL params here
  regime.js                 slab tax, rebate (+ marginal relief), surcharge (+ MR), cess
  income.js                 head-wise income -> taxable income, per regime
  fno.js                    trade classification, absolute-profit turnover, 44AB call
  compute.js                orchestrator: both regimes, compare, net off TDS, recommend
test/                       regime / fno / compute suites
```

## What is CORRECT and tested (trust this layer)

- New-regime slabs & the ₹60,000 / ₹12L 87A rebate, **including marginal relief**
  just above ₹12L (₹12,10,000 → tax capped at ₹10,000).
- Old-regime slabs, ₹12,500 / ₹5L rebate, age-based basic exemption
  (incl. super-senior dropping the 5% band).
- Surcharge band selection **with marginal relief**, and the new-regime **25% cap**
  (vs old-regime 37%).
- 4% cess on (tax + surcharge); old-vs-new comparison and recommendation.
- F&O = non-speculative, intraday = speculative, delivery = capital gains;
  **absolute-profit turnover** (not net, not premium); 44AB(a) ₹10cr/₹1cr digital
  threshold and the 44AD(4) loss-trap trigger.

## What is SIMPLIFIED and NOT yet filing-grade (build these next)

The tax arithmetic is right; the **income aggregation in `income.js` is a
scaffold** and omits rules a CA must enforce before this touches a real return:

1. **Special-rate capital gains.** STCG u/s 111A and LTCG u/s 112A are taxed at
   special rates (and 112A has the ₹1.25L exemption), **not** at slab rates.
   This engine currently folds `capitalGains` into slab income — fine for a
   salary-only demo, wrong the moment real CG exists. Next: a separate
   special-rate block, and surcharge on CG capped at 15%.
2. **Inter-head set-off rules.** Speculative loss can only set off against
   speculative gains; non-speculative (F&O) business loss cannot set off against
   **salary**; house-property loss set-off is capped at ₹2L. The scaffold simply
   sums heads — it does not enforce these restrictions or carry-forward.
3. **Section 288B rounding** (tax to nearest ₹10), 234A/B/C interest, and AMT
   are not modelled.

Treat the current output as a **preparer estimate with a human in the loop**,
exactly like the GST tool — not an auto-filer.

## Filing layer (the return-package boundary)

The engine's numbers now flow into a clean, stop-at-the-handoff filing layer:

```
src/return-package.js   engine output + taxpayer info -> canonical ITR-3 package
src/validate.js         portal-style pre-submission checks (the anti-rejection layer)
src/itr-json.js         ITR JSON emitter + guided-upload handoff
```

- **`validate.js`** catches what the portal would reject — invalid PAN, refund
  with no bank/IFSC, business income on the wrong form, opting out of the new
  regime without Form 10-IEA, arithmetic that doesn't tie, missing verification
  — and warns on audit-pending and the speculative-loss set-off the engine
  doesn't enforce. Errors block; warnings need a human call.
- **`itr-json.js`** emits the ITR envelope and a handoff: a summary, the blockers,
  and the portal upload steps. Filing is **Route A** (generate JSON → guided
  upload → submit → e-verify). The act of filing is always a confirmed,
  taxpayer-authorised step — never automatic.

### The one honest seam

The ITD ITR JSON has an **exact, AY-specific schema** (field names, nesting,
SchemaVer) that changes yearly. The emitter produces a faithful *structural*
skeleton and marks the single `mapField()` seam where the official leaf names
must be plugged in. Download the authoritative schema + validation rules from
**incometax.gov.in → Downloads → Income Tax Returns → (your AY) → "JSON Schema"
and "Schema Validation Rules"**, then complete that mapping. Until then the JSON
is a structured draft, not a portal-ready file — I won't fabricate schema field
names, because a guessed schema is exactly what gets an upload rejected.

### Can it file directly?

No silent/auto filing — by design and by ITD rule. True in-app submission needs
**Type-2 ERI** API access (registration + approval), and even then submission
needs the taxpayer's consent and e-verification (OTP to *their* number). The
license-free path this layer implements is **prepare + validate + guided
upload**, with the human authorising the irreversible submit.

## Why it's shaped for the 2025-Act transition

Config is keyed by FY. When Tax Year 2026-27 (Income-tax Act, 2025) arrives, you
add a sibling `tax-ty2026-27.js` with the new slabs/forms and the engine code is
untouched. The law-version is data, not logic — that's the architecture that
survives the transition without a rewrite.
