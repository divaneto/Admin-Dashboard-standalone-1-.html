// Financial calculation rules.
//
// SPEC.md's "Proposed data design and rules" section states these formulas
// explicitly, but also says several of them (pipeline definition, delayed/
// follow-up filters) need the owner's confirmation. The formulas below are
// implemented exactly as SPEC.md states them where it is explicit, and
// documented as an assumption inline wherever SPEC.md left it open. Treat
// every "ASSUMPTION" comment below as something to confirm with the owner.

export type VariationLike = { approval_status: string; variation_value: number | string | null };
export type StagePaymentLike = {
  status: string;
  stage_amount: number | string | null;
  amount_received: number | string | null;
  due_date: string | Date | null;
};
export type EnquiryLike = { status: string; estimated_value: number | string | null };
export type QuotationLike = { status: string; quotation_value: number | string | null };

function num(v: number | string | null | undefined): number {
  if (v === null || v === undefined) return 0;
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n) ? n : 0;
}

/** Pending variations total (approval_status = 'Pending'). */
export function pendingVariationsTotal(variations: VariationLike[]): number {
  return variations
    .filter((v) => v.approval_status === "Pending")
    .reduce((sum, v) => sum + num(v.variation_value), 0);
}

/** Approved variations total (approval_status = 'Approved'). */
export function approvedVariationsTotal(variations: VariationLike[]): number {
  return variations
    .filter((v) => v.approval_status === "Approved")
    .reduce((sum, v) => sum + num(v.variation_value), 0);
}

/** Revised contract value = original contract value + approved variations. */
export function revisedContractValue(originalContractValue: number, variations: VariationLike[]): number {
  return originalContractValue + approvedVariationsTotal(variations);
}

/**
 * Outstanding = invoiced stage balances less receipts, excluding planned stages.
 * i.e. for every stage payment NOT in 'Planned' status, sum (amount - received),
 * floored at 0 per stage so an overpaid/overrecorded stage can't go negative
 * and offset other stages' balances.
 */
export function outstandingTotal(stagePayments: StagePaymentLike[]): number {
  return stagePayments
    .filter((s) => s.status !== "Planned")
    .reduce((sum, s) => sum + Math.max(num(s.stage_amount) - num(s.amount_received), 0), 0);
}

/**
 * Overdue if an invoiced (not planned, not fully paid) stage's due date has passed.
 * ASSUMPTION: "unpaid invoiced stage past due" is read as status outside 'Planned'
 * with a remaining balance > 0 and a due_date strictly before today.
 */
export function isStageOverdue(stage: StagePaymentLike, today: Date = new Date()): boolean {
  if (stage.status === "Planned") return false;
  const balance = num(stage.stage_amount) - num(stage.amount_received);
  if (balance <= 0) return false;
  if (!stage.due_date) return false;
  return new Date(stage.due_date).getTime() < today.getTime();
}

/**
 * Pipeline value from open opportunities, without double counting.
 * ASSUMPTION (SPEC.md explicitly leaves this to the owner to define): per
 * project, prefer an active (Draft/Sent) quotation's value over the
 * enquiry's estimate if both exist, so the same opportunity isn't counted
 * twice. "Open" = enquiry status is 'New' (not yet quoted/won/lost) or
 * quotation status is 'Draft'/'Sent' (not yet accepted/rejected).
 */
export function pipelineValueForProject(
  enquiries: EnquiryLike[],
  quotations: QuotationLike[]
): number {
  const openQuoteTotal = quotations
    .filter((q) => q.status === "Draft" || q.status === "Sent")
    .reduce((sum, q) => sum + num(q.quotation_value), 0);
  if (openQuoteTotal > 0) return openQuoteTotal;
  return enquiries
    .filter((e) => e.status === "New")
    .reduce((sum, e) => sum + num(e.estimated_value), 0);
}

export function formatEUR(value: number): string {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(value);
}

/** en-IE date display, dd/mm/yyyy, per SPEC.md. Empty string for null/invalid. */
export function formatDateIE(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin" }).format(d);
}
