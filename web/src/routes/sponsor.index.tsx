import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, getRequestUrl } from "@tanstack/react-start/server";
import { useState } from "react";
import { z } from "zod";
import { getGesture } from "../features/gestures/gestures";
import { LegalLine, WithdrawLink } from "../features/legal/page";
import {
  listFreeGestures,
  startCheckout,
} from "../features/sponsoring/checkout";
import { formatMoney } from "../features/sponsoring/format";
import { canPay } from "../features/sponsoring/mollie";
import {
  maxGestures,
  maxLine,
  maxSponsorName,
  pricePerGesture,
} from "../features/sponsoring/rules";
import { sponsorTexts, useSponsorTexts } from "../features/sponsoring/texts";
import { getLocale } from "../locale";
import { useTexts } from "../texts";
import { goTo, useAction } from "../use-action";

type Search = { gesture?: string };

const loadSponsor = createServerFn()
  .validator(z.string().optional())
  .handler(async ({ data: wanted }) => {
    const locale = await getLocale();
    const isOpen = canPay();
    // An old link has the old id of a gesture.
    const found = wanted && (await getGesture(env.DB, wanted, locale));
    return {
      locale,
      title: `${sponsorTexts[locale].title} | SMOG`,
      isOpen,
      wanted: found ? found.gesture.slug : wanted,
      gestures: isOpen ? await listFreeGestures(env.DB, locale) : [],
    };
  });

/** Gives the address of Mollie. */
const checkout = createServerFn({ method: "POST" })
  .validator(z.instanceof(FormData))
  .handler(async ({ data }) =>
    startCheckout(env, data, await getLocale(), {
      ip: getRequestHeader("cf-connecting-ip") ?? "",
      here: getRequestUrl().origin,
    }),
  );

export const Route = createFileRoute("/sponsor/")({
  // A slug can look like a number.
  validateSearch: ({ gesture }: Search): Search => ({
    gesture: gesture && String(gesture),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => loadSponsor({ data: deps.gesture }),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: loaderData.title }],
  }),
  component: SponsorPage,
});

function SponsorPage() {
  const { isOpen, locale } = Route.useLoaderData();
  const t = useTexts();
  const s = useSponsorTexts();
  const price = (hasLogo: boolean) =>
    formatMoney(pricePerGesture(hasLogo), locale);
  return (
    <main>
      <p>
        <Link to="/">{t.allGestures}</Link>
      </p>
      <h1>{s.title}</h1>
      <p>{s.intro}</p>
      <p>{s.price(price(false), price(true))}</p>
      {isOpen ? <SponsorForm /> : <p>{s.noPayments}</p>}
      <p>
        {s.changedMind} <WithdrawLink />
      </p>
    </main>
  );
}

function SponsorForm() {
  const { gestures, locale, wanted } = Route.useLoaderData();
  const isWantedFree = gestures.some(({ slug }) => slug === wanted);
  const t = useTexts();
  const s = useSponsorTexts();
  const { run, message } = useAction();
  const [picked, setPicked] = useState(wanted && isWantedFree ? [wanted] : []);
  const [hasLogo, setHasLogo] = useState(false);
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const submit = async (form: FormData) => {
    if (isSending) return;
    setIsSending(true);
    for (const slug of picked) form.append("gesture", slug);
    await run(async () => goTo(await checkout({ data: form })));
    setIsSending(false);
  };

  return (
    <form
      method="post"
      encType="multipart/form-data"
      onSubmit={(event) => {
        event.preventDefault();
        submit(new FormData(event.currentTarget));
      }}
    >
      {wanted && !isWantedFree && <p>{s.notFree}</p>}
      <PickGestures picked={picked} setPicked={setPicked} />
      <p>
        <label htmlFor="sponsorName">{s.sponsorName}</label>{" "}
        <input
          id="sponsorName"
          name="sponsorName"
          maxLength={maxSponsorName}
          required
          aria-describedby="sponsorName-help"
        />{" "}
        <span id="sponsorName-help">{s.sponsorNameHelp}</span>
      </p>
      <p>
        <label htmlFor="logo">{s.logo}</label>{" "}
        <input
          id="logo"
          name="logo"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-describedby="logo-help"
          onChange={(event) => setHasLogo(!!event.target.files?.length)}
        />{" "}
        <span id="logo-help">{s.logoHelp}</span>
      </p>
      <fieldset>
        <legend>{s.contact}</legend>
        <p>{s.contactHelp}</p>
        <TextField name="name" label={s.contactName} autoComplete="name" />
        <TextField
          name="email"
          label={t.email}
          type="email"
          autoComplete="email"
        />
        <TextField
          name="company"
          label={s.company}
          autoComplete="organization"
          isOptional
        />
        <p>
          <label>
            <input
              type="checkbox"
              name="wantsInvoice"
              checked={wantsInvoice}
              onChange={(event) => setWantsInvoice(event.target.checked)}
            />{" "}
            {s.wantsInvoice}
          </label>
        </p>
        {wantsInvoice && (
          <>
            <TextField name="invoiceName" label={s.invoiceName} />
            <TextField
              name="invoiceEmail"
              label={s.invoiceEmail}
              type="email"
            />
            <TextField name="vatNumber" label={s.vatNumber} help={s.vatHelp} />
          </>
        )}
      </fieldset>
      {/* The server counts it again. */}
      <p role="status">
        {s.total(formatMoney(picked.length * pricePerGesture(hasLogo), locale))}
      </p>
      <LegalLine at="pay" />
      <button type="submit">{s.pay}</button>
      <p role="alert">{message}</p>
    </form>
  );
}

function PickGestures({
  picked,
  setPicked,
}: {
  picked: string[];
  setPicked: (slugs: string[]) => void;
}) {
  const { gestures, locale } = Route.useLoaderData();
  const s = useSponsorTexts();
  const [filter, setFilter] = useState("");
  const search = filter.trim().toLocaleLowerCase(locale);
  return (
    <fieldset>
      <legend>{s.gestures}</legend>
      <p>{s.gesturesHelp}</p>
      <p>
        <label htmlFor="filter">{s.filter}</label>{" "}
        <input
          id="filter"
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault(); // not ready to pay yet
          }}
        />
      </p>
      <p role="status">{s.picked(picked.length)}</p>
      <ul>
        {gestures
          .filter(
            ({ slug, name }) =>
              picked.includes(slug) ||
              name.toLocaleLowerCase(locale).includes(search),
          )
          .map(({ slug, name }) => {
            const isPicked = picked.includes(slug);
            return (
              <li key={slug}>
                <label>
                  <input
                    type="checkbox"
                    checked={isPicked}
                    disabled={!isPicked && picked.length >= maxGestures}
                    onChange={() =>
                      setPicked(
                        isPicked
                          ? picked.filter((other) => other !== slug)
                          : [...picked, slug],
                      )
                    }
                  />{" "}
                  {name}
                </label>
              </li>
            );
          })}
      </ul>
    </fieldset>
  );
}

function TextField(props: {
  name: string;
  label: string;
  help?: string;
  type?: "email";
  autoComplete?: string;
  isOptional?: boolean;
}) {
  const { name, label, help, type, autoComplete, isOptional } = props;
  return (
    <p>
      <label htmlFor={name}>{label}</label>{" "}
      <input
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        maxLength={maxLine}
        required={!isOptional}
        aria-describedby={help && `${name}-help`}
      />
      {help && <span id={`${name}-help`}> {help}</span>}
    </p>
  );
}
