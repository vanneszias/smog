import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { z } from "zod";
import { orNotFound } from "../features/admin/page";
import { LegalLine } from "../features/legal/page";
import { formatDate, formatMoney } from "../features/sponsoring/format";
import { canPay } from "../features/sponsoring/mollie";
import { getRenewal, startRenewal } from "../features/sponsoring/renew";
import { sponsorTexts, useSponsorTexts } from "../features/sponsoring/texts";
import { getLocale } from "../locale";
import { goTo, useAction } from "../use-action";

const RenewLink = z.object({ id: z.string(), key: z.string() });

const loadRenewal = createServerFn()
  .validator(RenewLink)
  .handler(async ({ data: { id, key } }) => {
    const locale = await getLocale();
    // A link of the old site has no key.
    const found = key
      ? await getRenewal(env.DB, id, key, locale).catch(orNotFound)
      : null;
    return {
      title: `${sponsorTexts[locale].renewTitle} | SMOG`,
      isOpen: canPay(),
      renewal: found && {
        sponsorName: found.sponsorName,
        gestures: found.gestures.map(({ gesture, endsAt }) => ({
          gesture,
          until: formatDate(endsAt, locale),
        })),
        price: formatMoney(found.amountCents, locale),
      },
    };
  });

/** Gives the address of Mollie. */
const renew = createServerFn({ method: "POST" })
  .validator(RenewLink)
  .handler(({ data: { id, key } }) =>
    startRenewal(env.DB, id, key, getRequestUrl().origin),
  );

export const Route = createFileRoute("/sponsor/renew")({
  validateSearch: (search: Record<string, unknown>) => ({
    id: String(search.id ?? ""),
    key: String(search.key ?? ""),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => loadRenewal({ data: deps }),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: loaderData.title }],
  }),
  component: Renew,
});

function Renew() {
  const { renewal, isOpen } = Route.useLoaderData();
  const link = Route.useSearch();
  const s = useSponsorTexts();
  const { run, message } = useAction();

  if (!renewal?.gestures.length) {
    return (
      <main>
        <h1>{s.renewTitle}</h1>
        <p>{renewal ? s.alreadyRenewed : link.key ? s.tooLate : s.oldLink}</p>
        {!renewal && (
          <p>
            <Link to="/sponsor">{s.title}</Link>
          </p>
        )}
      </main>
    );
  }
  const { gestures, sponsorName, price } = renewal;
  return (
    <main>
      <h1>{s.renewTitle}</h1>
      <p>{s.renewIntro(sponsorName)}</p>
      <ul>
        {gestures.map(({ gesture, until }) => (
          <li key={gesture}>{s.renewUntil(gesture, until)}</li>
        ))}
      </ul>
      <p>{s.renewSame}</p>
      {isOpen ? (
        <>
          <p>{s.total(price)}</p>
          <LegalLine at="pay" />
          <button
            type="button"
            onClick={() => run(async () => goTo(await renew({ data: link })))}
          >
            {s.pay}
          </button>
          <p role="alert">{message}</p>
        </>
      ) : (
        <p>{s.noPayments}</p>
      )}
    </main>
  );
}
