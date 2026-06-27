// Pre-submission validator — the "never gets rejected" layer.
//
// Replicates the kinds of consistency checks the portal runs, so failures
// surface HERE (with plain-English reasons) instead of as a cryptic portal
// rejection after upload. Returns { valid, errors, warnings }. Errors block
// filing; warnings need a human decision.

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function validateReturn(pkg) {
  const errors = [];
  const warnings = [];
  const err = (code, msg) => errors.push({ code, msg });
  const warn = (code, msg) => warnings.push({ code, msg });

  // --- identity ---
  if (!pkg.personal.pan || !PAN_RE.test(String(pkg.personal.pan).toUpperCase()))
    err("PAN_INVALID", "PAN is missing or not in valid format.");
  if (!pkg.personal.aadhaar)
    warn("AADHAAR_MISSING", "Aadhaar not provided — required for Aadhaar-OTP e-verification.");
  if (!pkg.personal.mobile || !pkg.personal.email)
    warn("CONTACT_MISSING", "Mobile/email missing — OTP and intimation delivery depend on these.");

  // --- form / regime consistency ---
  const hasBusiness = !!pkg.income.businessProfession;
  if (hasBusiness && !pkg.meta.form.startsWith("ITR-3"))
    err("FORM_MISMATCH", "Business/F&O income present but form is not ITR-3.");
  if (pkg.filingStatus.form10IEARequired)
    err("FORM_10IEA", "Business-income filer opting OUT of new regime — Form 10-IEA acknowledgement number is mandatory and not captured.");

  // --- refund needs a bank account ---
  if (pkg.settlement.refund > 0) {
    const b = pkg.settlement.bankAccount;
    if (!b || !b.accountNumber) err("BANK_MISSING", "Refund due but no bank account provided.");
    else if (!b.ifsc || !IFSC_RE.test(String(b.ifsc).toUpperCase()))
      err("IFSC_INVALID", "Bank IFSC missing or invalid — refund cannot be issued.");
  }

  // --- arithmetic ties (catches an engine/assembly drift before the portal does) ---
  const c = pkg.taxComputation;
  const net = c.totalTax - pkg.taxesPaid.total;
  const expectedPayable = Math.max(0, net);
  const expectedRefund = Math.max(0, -net);
  if (Math.abs(expectedPayable - pkg.settlement.payable) > 1)
    err("MATH_PAYABLE", `Payable ${pkg.settlement.payable} doesn't reconcile (expected ${expectedPayable}).`);
  if (Math.abs(expectedRefund - pkg.settlement.refund) > 1)
    err("MATH_REFUND", `Refund ${pkg.settlement.refund} doesn't reconcile (expected ${expectedRefund}).`);

  // --- audit gating (audit returns need 3CB/3CD + UDIN, and a different deadline) ---
  if (pkg.audit?.auditRequired)
    warn("AUDIT_PENDING", "Tax audit (Form 3CB-3CD) required: attach audit report + UDIN, and use the audit due date. Return can't be filed as non-audit.");

  // --- set-off rule the engine does NOT enforce (must be reviewed by a human) ---
  const bp = pkg.income.businessProfession;
  if (bp && bp.speculativePnl < 0)
    warn("SPEC_LOSS_SETOFF", "Speculative (intraday) loss can only set off against speculative gains — confirm it wasn't netted against salary/other heads.");

  // --- verification block ---
  if (!pkg.verification.place || !pkg.verification.date)
    err("VERIFICATION_INCOMPLETE", "Verification place/date missing — return is invalid without it.");

  return { valid: errors.length === 0, errors, warnings };
}
