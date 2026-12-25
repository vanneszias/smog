import { and, eq, ne } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { gesture, sponsorship } from "../../db/schema";
import type { Locale } from "../../locales";
import { logError } from "../../log";
import { listGestures } from "../gestures/gestures";
import { checkLimits, networkOf } from "../limits";
import { Refused } from "../refused";
import { getPayment } from "./find";
import { saveLogo } from "./logo";
import { canPay, createMolliePayment } from "./mollie";
import { pricePerGesture, readVatNumber, SponsorInput } from "./rules";
import { dropPayment } from "./settle";
import { sponsorTexts } from "./texts";

const maxCheckouts = 10; // per network and per day: an unpaid one holds its gestures

/** Published, and without a sponsor. An unpaid or a waiting one counts too. */
export async function listFreeGestures(db: D1Database, locale: Locale) {
  const [{ gestures }, taken] = await Promise.all([
    listGestures(db, locale),
    drizzle(db)
      .select({ slug: gesture.slug })
      .from(sponsorship)
      .innerJoin(gesture, eq(gesture.id, sponsorship.gestureId))
      .where(
        and(eq(sponsorship.slot, "current"), ne(sponsorship.status, "ended")),
      ),
  ]);
  const takenSlugs = new Set(taken.map(({ slug }) => slug));
  return gestures
    .filter(({ slug }) => !takenSlugs.has(slug))
    .map(({ slug, name }) => ({ slug, name }));
}

/** Reads the form of the page. A price in it would do nothing. */
export function readSponsorForm(form: FormData) {
  const text = (name: string) => String(form.get(name) ?? "");
  const input = SponsorInput.safeParse({
    gestures: form.getAll("gesture").map(String),
    sponsorName: text("sponsorName"),
    email: text("email"),
    name: text("name"),
    company: text("company").trim(),
    invoice: form.has("wantsInvoice")
      ? {
          name: text("invoiceName"),
          email: text("invoiceEmail"),
          vatNumber: text("vatNumber"),
        }
      : undefined,
  });
  if (!input.success) throw new Refused("bad_form");
  const file = form.get("logo");
  // An empty file field still sends a file, without a name and without bytes.
  const logo = file instanceof File && file.size > 0 ? file : undefined;
  return { input: input.data, logo };
}

export const isTaken = (error: unknown) =>
  String(error).includes("UNIQUE constraint failed: sponsorship");

/** Holds the gestures, all or none. The table refuses one that is taken. */
async function holdGestures(
  db: D1Database,
  { gestures, sponsorName, email, name, company, invoice }: SponsorInput,
  vatNumber: string | undefined,
  logo: string | undefined,
  locale: Locale,
) {
  const id = crypto.randomUUID();
  const amountCents = gestures.length * pricePerGesture(Boolean(logo));
  const rows = gestures.map((slug) => ({ id: crypto.randomUUID(), slug }));
  const [held] = await db
    .batch([
      db
        .prepare(
          `INSERT INTO payment (id, amount_cents, email, name, company, invoice_name,
            invoice_email, vat_number, locale, created_at)
          SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10
          WHERE (SELECT count(*) FROM gesture WHERE published = 1
            AND slug IN (SELECT value FROM json_each(?11))) = ?12
          RETURNING id`,
        )
        .bind(
          id,
          amountCents,
          email,
          name,
          company || null,
          invoice?.name ?? null,
          invoice?.email ?? null,
          vatNumber ?? null,
          locale,
          Date.now(),
          JSON.stringify(gestures),
          gestures.length,
        ),
      db
        .prepare(
          `INSERT INTO sponsorship (id, payment_id, gesture_id, display_name, logo)
          SELECT value ->> 'id', payment.id, gesture.id, ?3, ?4
          FROM json_each(?2)
          JOIN gesture ON slug = value ->> 'slug'
          JOIN payment ON payment.id = ?1`,
        )
        .bind(id, JSON.stringify(rows), sponsorName, logo ?? null),
    ])
    .catch((error) => {
      throw isTaken(error) ? new Refused("gesture_taken") : error;
    });
  if (!held?.results.length) throw new Refused("gesture_taken"); // or not published
  return { id, amountCents, locale };
}

/** Makes the payment at Mollie and gives the address to pay. No luck? Then nothing is held. */
export async function openCheckout(
  db: D1Database,
  payment: { id: string; amountCents: number; locale: Locale },
  description: string,
  here: string,
): Promise<string> {
  let created: Awaited<ReturnType<typeof createMolliePayment>>;
  try {
    created = await createMolliePayment(payment, description, here);
  } catch (error) {
    logError("[sponsoring] Failed to make a payment:", error);
    await dropPayment(db, payment.id);
    throw new Refused("payment_failed");
  }
  // Mollie also knows our id, so without this we still find the payment.
  await db
    .prepare(
      "UPDATE payment SET mollie_id = ?2 WHERE id = ?1 AND mollie_id IS NULL",
    )
    .bind(payment.id, created.mollieId)
    .run()
    .catch((error) =>
      logError("[sponsoring] Failed to save the id of Mollie:", error),
    );
  return created.checkoutUrl;
}

export async function startCheckout(
  { DB, FILES }: Pick<Env, "DB" | "FILES">,
  form: FormData,
  locale: Locale,
  { ip, here }: { ip: string; here: string },
): Promise<string> {
  if (!canPay()) throw new Refused("no_payments");
  const { input, logo } = readSponsorForm(form);
  const vatNumber = input.invoice && readVatNumber(input.invoice.vatNumber);
  if (input.invoice && !vatNumber) throw new Refused("bad_vat");
  await checkLimits(
    { [`checkout:${networkOf(ip)}`]: maxCheckouts },
    24 * 60,
    "too_many_checkouts",
  );
  const key = logo && (await saveLogo(FILES, logo));
  const payment = await holdGestures(DB, input, vatNumber, key, locale);
  const description = sponsorTexts[locale].payment(input.gestures.length);
  return openCheckout(DB, payment, description, here);
}

/** What the page after paying shows. Nothing about who paid. */
export async function getResult(db: D1Database, id: string) {
  const payment = await getPayment(db, id);
  if (!payment) throw new Refused("not_found");
  const [row] = await drizzle(db)
    .select({ slot: sponsorship.slot })
    .from(sponsorship)
    .where(eq(sponsorship.paymentId, id))
    .limit(1);
  return { status: payment.status, isRenewal: row?.slot === "next" };
}
