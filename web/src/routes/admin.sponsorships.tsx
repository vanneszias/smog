import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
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
  reject,
  stop,
} from "../features/sponsoring/review";
import { Reason, SponsorName } from "../features/sponsoring/rules";
import { getLocale } from "../locale";
import { requireAdmin } from "../session";
import { useAction } from "../use-action";

const loadPage = createServerFn().handler(async () => {
  const { sponsorships } = await openAdminPage("/admin/sponsorships");
  const locale = await getLocale();
  const rows = await findSponsorships(env.DB, locale);
  // One payment can be for more gestures. Those stay together, at the most urgent place.
  const groups = Map.groupBy(
    rows,
    (row) => row.payment?.id ?? row.sponsorship.id,
  );
  return { title: sponsorships, locale, groups: [...groups.values()] };
});

const doApprove = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await approve(env.DB, (await requireAdmin()).id, id);
  });

const doReject = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), reason: Reason }))
  .handler(async ({ data: { id, reason } }) => {
    await reject(env.DB, (await requireAdmin()).id, id, reason);
  });

const doStop = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data: id }) => {
    await stop(env.DB, (await requireAdmin()).id, id);
  });

const Fix = z
  .instanceof(FormData)
  .transform((form): unknown => Object.fromEntries(form))
  .pipe(
    z.object({
      id: z.string(),
      name: SponsorName,
      logo: z.instanceof(File).optional(),
      dropLogo: z.string().optional(),
    }),
  );

const doFix = createServerFn({ method: "POST" })
  .validator(Fix)
  .handler(async ({ data: { id, name, logo, dropLogo } }) => {
    await fixSponsorship(env, (await requireAdmin()).id, id, {
      name,
      file: logo?.size ? logo : undefined, // an empty field sends an empty file
      dropLogo: Boolean(dropLogo),
    });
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

export const Route = createFileRoute("/admin/sponsorships")({
  loader: () => loadPage(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: `${loaderData.title} | SMOG` }],
  }),
  component: Sponsorships,
});

function Sponsorships() {
  const { groups, locale } = Route.useLoaderData();
  const a = useAdminTexts();
  const s = useSponsorAdminTexts();
  const { run, message } = useAction();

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
      <p role="status">{message}</p>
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
