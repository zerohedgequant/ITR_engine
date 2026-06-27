// ITR JSON emitter + filing handoff.
//
// ============================ READ THIS ============================
// The Income Tax Department's ITR JSON has an EXACT schema that changes every
// AY (field names, nesting, SchemaVer). I will NOT fabricate those field names
// — a guessed schema is the very thing that gets your upload rejected.
//
// So this emitter produces a faithful STRUCTURAL skeleton (the right schedules
// in the right envelope) and marks the one seam where the official field-level
// mapping must be plugged in. Download the authoritative schema + validation
// rules from:  incometax.gov.in -> Downloads -> Income Tax Returns ->
// (your AY) -> "JSON Schema" and "Schema Validation Rules", then complete
// mapField() below against it. Until then, treat the output as a structured
// draft, not a portal-ready file.
// ==================================================================

const round = (n) => Math.round(n);

// >>> THE SEAM: replace these placeholder keys with the official schema keys. <<<
function mapField(pkg) {
  return {
    // Envelope shape is stable across AYs; leaf names are AY-specific (verify).
    ITR: {
      ITR3: {
        CreationInfo: {
          SWVersionNo: "1.0",
          SWCreatedBy: "itr-engine",
          JSONCreatedBy: "itr-engine",
          IntermediaryCity: pkg.verification.place ?? "",
          Digest: "TO_BE_COMPUTED",
        },
        Form_ITR3: {
          FormName: "ITR-3",
          AssessmentYear: pkg.meta.ay.replace("-", ""), // e.g. "202627" — VERIFY format
          SchemaVer: pkg.meta.schemaVersionTarget,
        },
        PersonalInfo: {
          AssesseeName: pkg.personal.name,
          PAN: pkg.personal.pan,
          Address: pkg.personal.address,
          DOB: pkg.personal.dob,
          EmailAddress: pkg.personal.email,
          MobileNo: pkg.personal.mobile,
        },
        FilingStatus: {
          ReturnFileSec: pkg.filingStatus.section,
          OptingNewTaxRegime: pkg.filingStatus.optingNewRegime ? "Y" : "N",
        },
        // --- schedules (representative; map leaves to official schema) ---
        ScheduleS: { TotalIncomeOfSalaryPerson: pkg.income.salary.afterStandardDeduction },
        ScheduleBP: pkg.income.businessProfession
          ? {
              NonSpeculativeIncome: pkg.income.businessProfession.nonSpeculativePnl,
              SpeculativeIncome: pkg.income.businessProfession.speculativePnl,
            }
          : undefined,
        ScheduleVIA: { TotalChapVIADeductions: pkg.deductions.chapterVIA },
        PartB_TI: { TotalIncome: pkg.totalIncome, GrossTotalIncome: pkg.income.grossTotalIncome },
        PartB_TTI: {
          TotalTaxPayable: pkg.taxComputation.baseTax,
          Rebate87A: pkg.taxComputation.rebate,
          Surcharge: pkg.taxComputation.surcharge,
          EducationCess: pkg.taxComputation.cess,
          GrossTaxLiability: pkg.taxComputation.totalTax,
          TaxPaid: pkg.taxesPaid.total,
          BalTaxPayable: pkg.settlement.payable,
          RefundDue: pkg.settlement.refund,
        },
        Verification: {
          Place: pkg.verification.place,
          Date: pkg.verification.date,
          Capacity: pkg.verification.capacity,
        },
      },
    },
    _schemaWarning:
      "STRUCTURAL DRAFT — leaf field names/format must be reconciled with the official ITD JSON schema for this AY before upload.",
  };
}

export function emitItrJson(pkg) {
  return mapField(pkg);
}

// Human-readable summary + the guided-upload steps (Route A handoff).
export function buildHandoff(pkg, validation) {
  const lines = [
    `ITR ${pkg.meta.form} — ${pkg.meta.fy} (AY ${pkg.meta.ay}), ${pkg.meta.act}`,
    `Regime: ${pkg.meta.regimeOpted}`,
    `Total income: ₹${pkg.totalIncome.toLocaleString("en-IN")}`,
    `Total tax: ₹${pkg.taxComputation.totalTax.toLocaleString("en-IN")}`,
    pkg.settlement.refund > 0
      ? `Refund due: ₹${pkg.settlement.refund.toLocaleString("en-IN")}`
      : `Balance payable: ₹${pkg.settlement.payable.toLocaleString("en-IN")}`,
  ];

  const blockers = validation.errors.map((e) => `   ✗ ${e.code}: ${e.msg}`);
  const cautions = validation.warnings.map((w) => `   ! ${w.code}: ${w.msg}`);

  const steps = validation.valid
    ? [
        "1. Download the generated JSON.",
        "2. Log in at incometax.gov.in → e-File → Income Tax Returns → File Return.",
        "3. Select the AY, choose 'Upload JSON', and attach the file.",
        pkg.settlement.payable > 0
          ? "4. Pay the balance tax (challan) BEFORE submitting, and enter the challan details."
          : "4. Proceed to submit.",
        "5. SUBMIT — this is the irreversible, taxpayer-authorised step.",
        "6. E-VERIFY within 30 days (Aadhaar OTP / EVC / DSC). Unverified = not filed.",
      ]
    : ["Filing blocked — resolve the ✗ items above, regenerate, and re-validate."];

  return {
    summary: lines,
    blockers,
    cautions,
    canFile: validation.valid,
    steps,
    boundary:
      "This tool prepares and validates. The act of filing (submit + e-verify) is always a confirmed, taxpayer-authorised action — never automatic.",
  };
}
