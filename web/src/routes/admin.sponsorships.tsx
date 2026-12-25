import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useRef } from "react";
import { z } from "zod";
import { openAdminPage } from "../features/admin/page";
import { useAdminTexts } from "../features/admin/texts";
import {
  PaymentCard,
  type SponsorActions,
} from "../features/sponsoring/admin-card";
import { useSponsorAdminTexts } from "../features/sponsoring/admin-texts";
import { type Found, findSponsorships } from "../features/sponsoring/find";
import {
  approve,
  fixSponsorship,
  markPaid,
  markRefunded,
  readFixForm,
  reject,
  stop,
} from "../features/sponsoring/review";
import {
  closeWithdrawal,
  findOpenWithdrawals,
  linkWithdrawal,
  refundWithdrawal,
} from "../features/sponsoring/withdraw";
import {
  type WithdrawalActions,
  WithdrawalCard,
} from "../features/sponsoring/withdrawal-card";
import { getLocale } from "../locale";
import { requireAdmin } from "../session";
import { useTexts } from "../texts";
import { useAction } from "../use-action";

const loadPage = createServerFn().handler(async () => {
  const { sponsorships } = await openAdminPage("/admin/sponsorships");
  const locale = await getLocale();
  const [rows, withdrawals] = await Promise.all([
    findSponsorships(env.DB, locale),
    findOpenWithdrawals(env.DB, locale),
  ]);
  // One payment can be for more gestures. Those stay together, at the most urgent place.
  const groups = Map.groupBy(
    rows,
    (row) => row.payment?.id ?? row.sponsorship.id,
  );
  return {
    title: sponsorships,
    locale,
    groups: [...groups.values()],
    withdrawals,
  };
});

const doApprove = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await approve(env.DB, (await requireAdmin()).id, id);
  });

const doReject = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), reason: z.string() }))
  .handler(async ({ data: { id, reason } }) => {
    await reject(env.DB, (await requireAdmin()).id, id, reason);
  });

const doStop = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await stop(env.DB, (await requireAdmin()).id, id);
  });

const doFix = createServerFn({ method: "POST" })
  .validator(z.instanceof(FormData))
  .handler(async ({ data: form }) => {
    const { id: adminId } = await requireAdmin();
    const id = String(form.get("id"));
    await fixSponsorship(env, adminId, id, readFixForm(form));
  });

const doMarkPaid = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await markPaid(env.DB, (await requireAdmin()).id, id);
  });

const doMarkRefunded = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), cents: z.number() }))
  .handler(async ({ data: { id, cents } }) => {
    await markRefunded(env.DB, (await requireAdmin()).id, id, cents);
  });

const doLink = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), paymentId: z.string() }))
  .handler(async ({ data: { id, paymentId } }) => {
    await linkWithdrawal(env.DB, (await requireAdmin()).id, id, paymentId);
  });

const doRefundAll = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: paymentId }) => {
    await refundWithdrawal(env.DB, (await requireAdmin()).id, paymentId);
  });

const doClose = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await closeWithdrawal(env.DB, (await requireAdmin()).id, id);
  });

export const Route = createFileRoute("/admin/sponsorships")({
  loader: () => loadPage(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.title} | SMOG` }],
  }),
  component: Sponsorships,
});

function Sponsorships() {
  const { groups, withdrawals, locale } = Route.useLoaderData();
  const a = useAdminTexts();
  const s = useSponsorAdminTexts();
  const t = useTexts();
  const action = useAction();
  const status = useRef<HTMLParagraphElement>(null);
  const isBusy = useRef(false);

  // The button often goes away, so the focus moves to the message. Then you see it too.
  const run = async (change: () => Promise<unknown>, done: string) => {
    if (isBusy.current) return; // a double click
    isBusy.current = true;
    await action.run(change, done);
    isBusy.current = false;
    status.current?.focus();
  };

  const actions: SponsorActions = {
    approve: (id) => run(() => doApprove({ data: id }), s.status.approved),
    reject: (id, reason) =>
      run(() => doReject({ data: { id, reason } }), s.endReason.rejected),
    stop: (id) => run(() => doStop({ data: id }), s.endReason.cancelled),
    fix: (form, done) => run(() => doFix({ data: form }), done),
    markPaid: (id) => run(() => doMarkPaid({ data: id }), s.payment.paid),
    markRefunded: (id, cents) =>
      run(() => doMarkRefunded({ data: { id, cents } }), s.payment.refunded),
  };

  const withdrawalActions: WithdrawalActions = {
    link: (id, paymentId) =>
      run(() => doLink({ data: { id, paymentId } }), t.saved),
    refund: (paymentId) =>
      run(() => doRefundAll({ data: paymentId }), s.refundAllDone),
    close: (id) => run(() => doClose({ data: id }), s.closed),
  };

  const placeOf = (group: Found[]) => {
    if (group.some((row) => row.sponsorship.status === "review")) {
      return "toCheck";
    }
    return group[0]?.payment?.status === "refund_needed"
      ? "toRefund"
      : "others";
  };
  const places = Map.groupBy(groups, placeOf);

  return (
    <main>
      <p>
        <Link to="/admin">{a.admin}</Link>
      </p>
      <h1>{a.sponsorships}</h1>
      <p role="status" ref={status} tabIndex={-1}>
        {action.message}
      </p>
      {withdrawals.total > 0 && (
        <section aria-labelledby="withdrawals">
          <h2 id="withdrawals">{s.withdrawals(withdrawals.total)}</h2>
          {withdrawals.total > withdrawals.open.length && (
            <p>{s.moreWithdrawals}</p>
          )}
          {withdrawals.open.map((withdrawal) => (
            <WithdrawalCard
              key={withdrawal.id}
              withdrawal={withdrawal}
              paid={groups.filter((rows) => rows[0]?.payment?.paidAt)}
              locale={locale}
              actions={withdrawalActions}
            />
          ))}
        </section>
      )}
      {(["toCheck", "toRefund", "others"] as const).map((place) => (
        <section key={place} aria-labelledby={place}>
          <h2 id={place}>{s[place]}</h2>
          {places
            .get(place)
            ?.map((rows) => (
              <PaymentCard
                key={rows[0]?.payment?.id ?? rows[0]?.sponsorship.id}
                rows={rows}
                locale={locale}
                actions={actions}
              />
            )) ?? <p>{s.none}</p>}
        </section>
      ))}
    </main>
  );
}
