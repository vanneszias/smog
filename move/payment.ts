import {
  pricePerGesture,
  readVatNumber,
  SponsorInput,
} from "../web/src/features/sponsoring/rules";
import type { Backup, OldSponsorship, Tally } from "./read";
import type { Row } from "./sql";

/** Nothing means that we do not know the old status. */
export function stateOf(old: OldSponsorship) {
  switch (old.status) {
    case "pending_payment":
      return { status: "unpaid" };
    case "pending_approval":
    case "pending_resubmission":
      return { status: "review" };
    case "active":
      return { status: "approved" }; // the job of 00:00 ends it when its year is over
    case "expired": // also when an admin stopped it halfway
      return {
        status: "ended",
        end_reason: old.updatedAt < old.endDate ? "cancelled" : "expired",
      };
    case "cancelled": // the old app only did this when no money came
      return { status: "ended", end_reason: "unpaid" };
    case "rejected":
      return { status: "ended", end_reason: "rejected" };
  }
}

/** Empty is the same as none. */
export const mollieIdOf = (row: OldSponsorship) =>
  row.molliePaymentId?.trim() || undefined;

/** One payment for all its sponsorships. Nothing when it never had one at Mollie. */
export function paymentOf(
  group: OldSponsorship[],
  paidByHand: Backup["paidByHand"],
  problems: Tally,
  notes: Tally,
): Row | undefined {
  const [first] = group as [OldSponsorship];
  const mollieId = mollieIdOf(first);
  if (!mollieId) {
    notes.add("sponsorships without a payment");
    if (first.status === "pending_payment") {
      problems.add("sponsorships: waits for money without a payment");
    }
    return;
  }
  if (!/^tr_\w{1,64}$/.test(mollieId)) {
    problems.add("sponsorships: strange molliePaymentId");
  }
  const shared = [
    "sponsorEmail",
    "contactFullName",
    "contactCompany",
    "invoiceRequested",
    "invoiceName",
    "invoiceEmail",
    "invoiceVatNumber",
    "overlayText",
    "hasLogo",
  ] as const;
  for (const field of shared) {
    if (group.some((row) => row[field] !== first[field])) {
      problems.add(`sponsorships: one payment, but another ${field}`);
    }
  }
  for (const row of group) {
    if (row.paymentAmount !== pricePerGesture(row.hasLogo ?? false)) {
      problems.add("sponsorships: strange paymentAmount");
    }
    if (row.durationYears !== 1) problems.add("sponsorships: not one year");
  }

  const statuses = new Set(
    group.map(({ status }) =>
      status === "pending_payment"
        ? "open"
        : status === "cancelled"
          ? "failed"
          : "paid",
    ),
  );
  if (statuses.size > 1) problems.add("sponsorships: only partly paid");
  const [status = "open"] = statuses;
  const isPaid = status === "paid";
  const created_at = Math.round(first.createdAt);
  const byHand = isPaid
    ? group.flatMap(({ _id }) => paidByHand.get(_id) ?? [])
    : [];
  const marked_paid_at = byHand.length ? Math.round(Math.min(...byHand)) : null;
  if (marked_paid_at) notes.add("payments: an admin marked it paid by hand");

  const contact = SponsorInput.safeParse({
    gestures: ["-"],
    sponsorName: "-",
    email: first.sponsorEmail,
    name: first.contactFullName,
    company: first.contactCompany ?? "",
    invoice: first.invoiceRequested
      ? {
          name: first.invoiceName,
          email: first.invoiceEmail,
          vatNumber: first.invoiceVatNumber,
        }
      : undefined,
  }).data;
  const vatNumber = readVatNumber(contact?.invoice?.vatNumber ?? "");
  if (!contact || (contact.invoice && !vatNumber)) {
    problems.add("sponsorships: contact or invoice does not fit");
  }
  return {
    mollie_id: mollieId,
    status,
    amount_cents: group.reduce((sum, row) => sum + row.paymentAmount, 0),
    email: contact?.email ?? "",
    name: contact?.name ?? "",
    company: contact?.company || null,
    invoice_name: contact?.invoice?.name ?? null,
    invoice_email: contact?.invoice?.email ?? null,
    vat_number: vatNumber ?? null,
    locale: "nl",
    created_at,
    // The old app did not write down when the money came, only when they started.
    paid_at: isPaid ? (marked_paid_at ?? created_at) : null,
    marked_paid_at,
  };
}
