import { Link } from "@tanstack/react-router";
import type { Locale } from "../../locales";
import { useTexts } from "../../texts";
import { useAdminTexts } from "../admin/texts";
import { useSponsorAdminTexts } from "./admin-texts";
import type { Found, Payment } from "./find";
import { formatDate, formatMoney } from "./format";
import { maxReason, maxSponsorName } from "./rules";

/** The id is that of the payment, or of an old sponsorship without one. Each gives true when it worked. The page says how it went. */
export type SponsorActions = {
  approve: (id: string) => Promise<boolean>;
  reject: (id: string, reason: string) => Promise<boolean>;
  stop: (id: string) => Promise<boolean>;
  fix: (form: FormData, done: string) => Promise<boolean>;
  markPaid: (id: string) => Promise<boolean>;
  markRefunded: (id: string, cents: number) => Promise<boolean>;
};

type Props = { locale: Locale; actions: SponsorActions };

/** One payment with its gestures. An admin decides for all of them at once. */
export function PaymentCard({
  rows,
  locale,
  actions,
}: Props & { rows: Found[] }) {
  const s = useSponsorAdminTexts();
  const has = (status: Found["sponsorship"]["status"]) =>
    rows.some((row) => row.sponsorship.status === status);
  // They share one name and logo. An ended one can still have the old ones.
  const going = rows.find((row) => row.sponsorship.status !== "ended");
  const shown = going ?? rows[0];
  if (!shown) return null;
  const { payment } = shown;
  const { displayName: name, logo } = shown.sponsorship;
  const id = payment?.id ?? shown.sponsorship.id;
  return (
    <article>
      <h3>{name}</h3>
      {logo ? (
        <p>
          <img
            loading="lazy"
            src={`/${logo}`}
            alt={s.logoAlt(name)}
            height={96}
          />
        </p>
      ) : (
        <p>{s.noLogo}</p>
      )}
      {payment ? (
        <PaymentInfo payment={payment} locale={locale} actions={actions} />
      ) : (
        <p>{s.noPayment}</p>
      )}
      <ul>
        {rows.map((row) => (
          <li key={row.sponsorship.id}>
            <GestureItem row={row} locale={locale} />
          </li>
        ))}
      </ul>
      {has("review") && (
        <>
          <button type="button" onClick={() => actions.approve(id)}>
            {s.approve(name)}
          </button>
          <RejectForm id={id} name={name} reject={actions.reject} />
        </>
      )}
      {going && (
        <FixForm
          key={`${name} ${logo}`}
          id={id}
          name={name}
          logo={logo}
          fix={actions.fix}
        />
      )}
      {has("approved") && (
        <details>
          <summary>{s.stop(name)}</summary>
          <p>{s.stopHelp}</p>
          <button type="button" onClick={() => actions.stop(id)}>
            {s.stopSure}
          </button>
        </details>
      )}
    </article>
  );
}

function PaymentInfo({
  payment,
  locale,
  actions,
}: Props & { payment: Payment }) {
  const s = useSponsorAdminTexts();
  const { id, status, mollieId, refundCents, chargedBackAt } = payment;
  return (
    <>
      <p>
        {s.paid}: {formatMoney(payment.amountCents, locale)},{" "}
        {s.payment[status]}, {formatDate(payment.createdAt, locale)}
        {payment.markedPaidAt && ` (${s.byHand})`}
        {mollieId && (
          <>
            {", "}
            <a href={`https://my.mollie.com/dashboard/payments/${mollieId}`}>
              Mollie {mollieId}
            </a>
          </>
        )}
      </p>
      <p>
        {s.contact}: {payment.name}, {payment.email}
        {payment.company && `, ${payment.company}`}
      </p>
      {payment.vatNumber && (
        <p>
          {s.invoice}: {payment.invoiceName}, {payment.invoiceEmail},{" "}
          {payment.vatNumber}
        </p>
      )}
      {chargedBackAt && (
        <p>
          <strong>
            {s.chargedBack} {formatDate(chargedBackAt, locale)}
          </strong>
        </p>
      )}
      {status === "refund_needed" && (
        <>
          <p>
            <strong>{s.refund(formatMoney(refundCents, locale))}</strong>{" "}
            {s.refundHelp}
          </p>
          <button
            type="button"
            onClick={() => actions.markRefunded(id, refundCents)}
          >
            {s.markRefunded}
          </button>
        </>
      )}
      {(status === "open" || status === "failed") && (
        <details>
          <summary>{s.notPaid}</summary>
          <p>{s.markPaidHelp}</p>
          <button type="button" onClick={() => actions.markPaid(id)}>
            {s.markPaid}
          </button>
        </details>
      )}
    </>
  );
}

function GestureItem({
  row: { sponsorship, gesture },
  locale,
}: {
  row: Found;
  locale: Locale;
}) {
  const s = useSponsorAdminTexts();
  const a = useAdminTexts();
  const { status, endReason, slot, startsAt, endsAt } = sponsorship;
  return (
    <p>
      {gesture.published ? (
        <Link to="/gestures/$slug" params={{ slug: gesture.slug }}>
          {gesture.name}
        </Link>
      ) : (
        `${gesture.name} (${a.unpublished})`
      )}
      : {s.status[status]}
      {endReason && ` (${s.endReason[endReason]})`}
      {slot === "next" && status !== "ended" && ` (${s.waits})`}
      {startsAt &&
        endsAt &&
        `. ${s.period(formatDate(startsAt, locale), formatDate(endsAt, locale))}`}
    </p>
  );
}

function RejectForm(props: {
  id: string;
  name: string;
  reject: SponsorActions["reject"];
}) {
  const s = useSponsorAdminTexts();
  const field = `reason-${props.id}`;
  return (
    <details>
      <summary>{s.reject(props.name)}</summary>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const reason = new FormData(event.currentTarget).get("reason");
          props.reject(props.id, String(reason));
        }}
      >
        <p>{s.rejectHelp}</p>
        <p>
          <label htmlFor={field}>{s.reason}</label>{" "}
          <textarea id={field} name="reason" maxLength={maxReason} required />
        </p>
        <button type="submit">{s.rejectSure}</button>
      </form>
    </details>
  );
}

function FixForm(props: {
  id: string;
  name: string;
  logo: string | null;
  fix: SponsorActions["fix"];
}) {
  const { id, name, logo } = props;
  const t = useTexts();
  const s = useSponsorAdminTexts();
  return (
    <details>
      <summary>{s.fix(name)}</summary>
      <form
        method="post"
        encType="multipart/form-data"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          form.set("id", id);
          props.fix(form, t.saved);
        }}
      >
        <p>
          <label htmlFor={`name-${id}`}>{t.name}</label>{" "}
          <input
            id={`name-${id}`}
            name="name"
            maxLength={maxSponsorName}
            defaultValue={name}
            required
          />
        </p>
        <p>
          <label htmlFor={`logo-${id}`}>{s.newLogo}</label>{" "}
          <input
            id={`logo-${id}`}
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
          />
        </p>
        {logo && (
          <p>
            <label>
              <input type="checkbox" name="dropLogo" /> {s.dropLogo}
            </label>
          </p>
        )}
        <button type="submit">{t.save}</button>
      </form>
    </details>
  );
}
