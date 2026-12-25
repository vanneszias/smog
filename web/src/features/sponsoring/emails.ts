import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { html } from "hono/html";
import { user } from "../../db/schema";
import { sendEmail } from "../../email";
import type { Locale } from "../../locales";
import { logError } from "../../log";
import { siteUrl } from "../../site-url";
import { emailTexts } from "./email-texts";
import { type Found, getPayment, ofPayment, type Payment } from "./find";
import { formatDate, formatDateTime, formatMoney } from "./format";
import { paymentUrl } from "./payment-links";

// These come after a change of money. A failed email goes in the log, and never undoes
// or repeats that change.

const adminUrl = () => siteUrl("/admin/sponsorships");

async function send(
  to: string,
  locale: Locale,
  subject: string,
  lines: (string | false | null)[],
): Promise<boolean> {
  const shown = lines.filter((line) => line !== false && line !== null);
  try {
    const parts = shown.map((line) =>
      line.startsWith("https://") || line.startsWith("http://")
        ? html`<p><a href="${line}">${line}</a></p>`
        : html`<p>${line}</p>`,
    );
    await sendEmail({
      to,
      subject,
      text: shown.join("\n\n"),
      html: String(
        await html`<!DOCTYPE html><html lang="${locale}"><body>${parts}</body></html>`,
      ),
    });
    return true;
  } catch (error) {
    logError("[sponsoring] Failed to send an email:", error);
    return false;
  }
}

/** One email for each admin, in their own language. */
async function sendAdmins(
  db: D1Database,
  write: (locale: Locale) => Promise<[string, (string | false | null)[]]>,
) {
  const admins = await drizzle(db)
    .select({ email: user.email, locale: user.locale })
    .from(user)
    .where(eq(user.role, "admin"));
  await Promise.all(
    admins.map(async ({ email, locale }) =>
      send(email, locale, ...(await write(locale))),
    ),
  );
}

const names = (rows: Found[]) => rows.map((row) => row.gesture.name).join(", ");

/** Loads what an email needs. Something wrong there? Then the change still stands. */
async function safely(write: () => Promise<unknown>) {
  try {
    await write();
  } catch (error) {
    logError("[sponsoring] Failed to write an email:", error);
  }
}

async function paymentRows(db: D1Database, id: string, locale: Locale) {
  const rows = await ofPayment(db, id, locale);
  const [first] = rows;
  if (!first?.payment) throw new Error("This payment has no sponsorship");
  const { payment, sponsorship } = first;
  return { payment, rows, sponsorName: sponsorship.displayName };
}

/** The same, in the language of the sponsor. */
async function forSponsor(db: D1Database, id: string) {
  const { locale } = (await getPayment(db, id)) ?? {};
  if (!locale) throw new Error("This payment does not exist");
  return { ...(await paymentRows(db, id, locale)), t: emailTexts[locale] };
}

/** To the sponsor, and to the admins when they have something to do. */
export const mailPaymentTaken = (db: D1Database, id: string) =>
  safely(async () => {
    const { payment, rows, t } = await forSponsor(db, id);
    const { locale } = payment;
    const going = rows.filter((row) => row.sponsorship.status !== "ended");
    const toCheck = going.filter((row) => row.sponsorship.slot === "current");
    const renewed = going.filter((row) => row.sponsorship.slot === "next");
    // Old imported gestures of one payment can end on other days.
    const byDate = Map.groupBy(renewed, (row) => row.sponsorship.startsAt);
    const needsRefund = payment.status === "refund_needed";
    if (!going.length && !needsRefund) return; // the money is back already
    await send(payment.email, locale, t.receivedSubject, [
      t.hello(payment.name),
      toCheck.length > 0 && t.received(names(toCheck)),
      toCheck.length > 0 && t.receivedNext,
      ...[...byDate.values()].map((same) =>
        t.renewed(
          names(same),
          formatDate(same[0]?.sponsorship.startsAt ?? 0, locale),
          formatDate(same[0]?.sponsorship.endsAt ?? 0, locale),
        ),
      ),
      needsRefund && t.receivedRefund(formatMoney(payment.refundCents, locale)),
      going.length > 0 && t.thanks,
      // The law wants this in the email itself, not only behind a link.
      ...(going.length > 0
        ? [
            t.withdrawRight,
            t.withdrawHere,
            paymentUrl("withdraw", id),
            t.withdrawByMessage,
            siteUrl("/terms"),
            t.withdrawMoney,
          ]
        : []),
    ]);
    if (toCheck.length > 0) await mailNewSponsorship(db, id);
    if (renewed.length > 0 && payment.vatNumber) await mailInvoice(db, id);
    if (needsRefund) await mailRefundNeeded(db, id);
  });

const contactLines = (payment: Payment, locale: Locale) => {
  const { name, email, company, invoiceName, invoiceEmail, vatNumber } =
    payment;
  const t = emailTexts[locale];
  return [
    t.contact(name, email),
    company && t.company(company),
    invoiceName &&
      invoiceEmail &&
      vatNumber &&
      t.invoice(invoiceName, invoiceEmail, vatNumber),
    payment.mollieId && t.mollieId(payment.mollieId),
  ];
};

const mailNewSponsorship = (db: D1Database, id: string) =>
  sendAdmins(db, async (locale) => {
    const t = emailTexts[locale];
    const { payment, rows, sponsorName } = await paymentRows(db, id, locale);
    const going = rows.filter((row) => row.sponsorship.status !== "ended");
    const money = formatMoney(payment.amountCents, locale);
    return [
      t.checkSubject(sponsorName),
      [
        t.check(sponsorName, names(going), money),
        adminUrl(),
        ...contactLines(payment, locale),
      ],
    ];
  });

/** A renewal needs no check, but someone must make the invoice. */
const mailInvoice = (db: D1Database, id: string) =>
  sendAdmins(db, async (locale) => {
    const t = emailTexts[locale];
    const { payment, rows, sponsorName } = await paymentRows(db, id, locale);
    const going = rows.filter((row) => row.sponsorship.status !== "ended");
    const { amountCents, refundCents } = payment;
    const money = formatMoney(amountCents - refundCents, locale);
    return [
      t.invoiceSubject(sponsorName),
      [
        t.makeInvoice(sponsorName, names(going), money),
        adminUrl(),
        ...contactLines(payment, locale),
      ],
    ];
  });

export const mailRefundNeeded = (db: D1Database, id: string) =>
  safely(() =>
    sendAdmins(db, async (locale) => {
      const t = emailTexts[locale];
      const { payment } = await paymentRows(db, id, locale);
      const money = formatMoney(payment.refundCents, locale);
      return [
        t.refundSubject(money),
        [
          t.refund(money, payment.name),
          adminUrl(),
          t.refundHow,
          ...contactLines(payment, locale),
        ],
      ];
    }),
  );

export const mailChargeback = (db: D1Database, id: string) =>
  safely(() =>
    sendAdmins(db, async (locale) => {
      const t = emailTexts[locale];
      const { payment, rows } = await paymentRows(db, id, locale);
      const money = formatMoney(payment.chargedBackCents, locale);
      return [
        t.chargebackSubject(payment.name),
        [
          t.chargeback(payment.name, names(rows), money),
          adminUrl(),
          ...contactLines(payment, locale),
        ],
      ];
    }),
  );

export const mailLive = (db: D1Database, id: string) =>
  safely(async () => {
    const { payment, rows, sponsorName, t } = await forSponsor(db, id);
    const live = rows.filter((row) => row.sponsorship.status === "approved");
    const until = formatDate(live[0]?.sponsorship.endsAt ?? 0, payment.locale);
    await send(payment.email, payment.locale, t.liveSubject, [
      t.hello(payment.name),
      t.live(names(live), sponsorName, until),
      ...live.map((row) => siteUrl(`/gestures/${row.gesture.slug}`)),
      t.liveNext,
      t.thanks,
    ]);
  });

/** Without `refundCents` there is nothing to give back. */
export const mailRejected = (
  db: D1Database,
  id: string,
  reason: string,
  refundCents?: number,
) =>
  safely(async () => {
    const { payment, rows, t } = await forSponsor(db, id);
    const rejected = rows.filter(
      (row) => row.sponsorship.endReason === "rejected",
    );
    await send(payment.email, payment.locale, t.rejectedSubject, [
      t.hello(payment.name),
      t.rejected(names(rejected)),
      `"${reason}"`,
      refundCents
        ? t.rejectedRefund(formatMoney(refundCents, payment.locale))
        : null,
    ]);
  });

/** For these sponsorships of one payment. Gives true when it went out. */
export async function mailReminder(
  db: D1Database,
  id: string,
  ids: string[],
): Promise<boolean> {
  let isSent = false;
  await safely(async () => {
    const { payment, rows, t } = await forSponsor(db, id);
    const due = rows.filter((row) => ids.includes(row.sponsorship.id));
    const ends = due.map((row) => row.sponsorship.endsAt ?? 0);
    const date = formatDate(Math.min(...ends), payment.locale);
    isSent = await send(
      payment.email,
      payment.locale,
      t.reminderSubject(date),
      [
        t.hello(payment.name),
        t.reminder(names(due), date),
        paymentUrl("renew", id),
        t.reminderNext,
      ],
    );
  });
  return isSent;
}

export type Withdrawn = {
  name: string;
  email: string;
  about: string | null;
  paymentId: string | null;
  createdAt: number;
};

/** What they wrote, or what they sponsor when they used our link. */
async function contractOf(
  db: D1Database,
  { about, paymentId }: Withdrawn,
  locale: Locale,
) {
  if (!paymentId) return { about: about ?? "", contact: [] };
  const { payment, rows } = await paymentRows(db, paymentId, locale);
  return {
    about: emailTexts[locale].withdrawnPayment(
      names(rows),
      formatDate(payment.paidAt ?? 0, locale),
      formatMoney(payment.amountCents, locale),
    ),
    contact: contactLines(payment, locale),
  };
}

/**
 * The proof for who withdraws. Gives true when it went out. Never says if we found a
 * payment: the address can be of someone else.
 */
export async function mailWithdrawn(
  db: D1Database,
  withdrawn: Withdrawn,
  locale: Locale,
): Promise<boolean> {
  const { name, email, createdAt } = withdrawn;
  let isSent = false;
  await safely(async () => {
    const t = emailTexts[locale];
    const { about } = await contractOf(db, withdrawn, locale);
    isSent = await send(email, locale, t.withdrawnSubject, [
      t.hello(name),
      t.withdrawn(formatDateTime(createdAt, locale)),
      t.withdrawnContract(about),
      t.withdrawnBy(name, email),
      t.withdrawnNext,
      t.withdrawnNotYou,
    ]);
  });
  return isSent;
}

/** The notice for the admins. */
export const mailWithdrawal = (db: D1Database, withdrawn: Withdrawn) =>
  safely(() =>
    sendAdmins(db, async (locale) => {
      const t = emailTexts[locale];
      const { name, email, createdAt } = withdrawn;
      const { about, contact } = await contractOf(db, withdrawn, locale);
      return [
        t.withdrawalSubject(name),
        [
          t.withdrawal(name, email, formatDateTime(createdAt, locale)),
          t.withdrawalContract(about),
          t.withdrawalHow,
          adminUrl(),
          ...contact,
        ],
      ];
    }),
  );
