import type { Locale } from "../../locales";
import { useTexts } from "../../texts";
import { useSponsorAdminTexts } from "./admin-texts";
import type { Found } from "./find";
import { daysBetween, formatDate, formatDateTime, formatMoney } from "./format";
import { withdrawDays } from "./rules";
import type { OpenWithdrawal } from "./withdraw";

/** The page says how it went. */
export type WithdrawalActions = {
  link: (id: string, paymentId: string) => void;
  refund: (paymentId: string) => void;
  close: (id: string) => void;
};

const names = (rows: Found[]) => rows.map((row) => row.gesture.name).join(", ");

/** One that waits for an admin. `paid` holds the payments they can pick from. */
export function WithdrawalCard({
  withdrawal,
  paid,
  locale,
  actions,
}: {
  withdrawal: OpenWithdrawal;
  paid: Found[][];
  locale: Locale;
  actions: WithdrawalActions;
}) {
  const s = useSponsorAdminTexts();
  const t = useTexts();
  const { id, name, email, about, createdAt, rows } = withdrawal;
  const payment = rows[0]?.payment;
  const days = payment?.paidAt && daysBetween(payment.paidAt, createdAt);
  return (
    <article>
      <h3>{name}</h3>
      <p>
        {formatDateTime(createdAt, locale)}, {email}
      </p>
      {about && (
        <p>
          {s.wrote}: {about}
        </p>
      )}
      {payment && typeof days === "number" && (
        <>
          <p>
            {names(rows)}: {formatMoney(payment.amountCents, locale)},{" "}
            {s.payment[payment.status]},{" "}
            {formatDate(payment.paidAt ?? 0, locale)}, {payment.name},{" "}
            {payment.email}
          </p>
          <p>
            <strong>
              {days <= withdrawDays ? s.inTime(days) : s.tooLate(days)}
            </strong>{" "}
            {days > withdrawDays && s.tooLateHelp}
          </p>
          <p>
            {payment.vatNumber
              ? s.hasVat(payment.vatNumber)
              : payment.company
                ? s.hasCompany(payment.company)
                : s.noVat}
          </p>
          <details>
            <summary>{s.refundAll(name)}</summary>
            <p>{s.refundAllHelp}</p>
            <button type="button" onClick={() => actions.refund(payment.id)}>
              {s.refundAllSure}
            </button>
          </details>
        </>
      )}
      {about && (
        <form
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            const picked = new FormData(event.currentTarget).get("payment");
            actions.link(id, String(picked));
          }}
        >
          {!payment && <p>{s.noMatch}</p>}
          <label htmlFor={`payment-${id}`}>{s.pickPayment}</label>{" "}
          <PickPayment
            id={`payment-${id}`}
            email={email}
            paid={paid}
            picked={payment?.id}
            locale={locale}
          />{" "}
          <button type="submit">{t.save}</button>
        </form>
      )}
      <details>
        <summary>{s.close(name)}</summary>
        <p>{s.closeHelp}</p>
        <button type="button" onClick={() => actions.close(id)}>
          {s.closeSure}
        </button>
      </details>
    </article>
  );
}

/** Those with the same email address come first. */
function PickPayment(props: {
  id: string;
  email: string;
  paid: Found[][];
  picked?: string;
  locale: Locale;
}) {
  const { id, email, paid, picked, locale } = props;
  const s = useSponsorAdminTexts();
  const isSame = (rows: Found[]) => rows[0]?.payment?.email === email;
  const groups = [
    { label: s.sameEmail, payments: paid.filter(isSame) },
    { label: s.others, payments: paid.filter((rows) => !isSame(rows)) },
  ];
  return (
    <select id={id} name="payment" defaultValue={picked ?? ""} required>
      <option value="" />
      {groups.map(({ label, payments }) => (
        <optgroup key={label} label={label}>
          {payments.map((rows) => {
            const payment = rows[0]?.payment;
            return (
              payment && (
                <option key={payment.id} value={payment.id}>
                  {formatDate(payment.paidAt ?? 0, locale)}, {payment.name},{" "}
                  {payment.email}, {names(rows)}
                </option>
              )
            );
          })}
        </optgroup>
      ))}
    </select>
  );
}
