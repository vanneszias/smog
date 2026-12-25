import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { formatDateTime } from "../features/sponsoring/format";
import { maxAbout, maxLine } from "../features/sponsoring/rules";
import { getWithdrawal, sendWithdrawal } from "../features/sponsoring/withdraw";
import {
  useWithdrawTexts,
  withdrawTexts,
} from "../features/sponsoring/withdraw-texts";
import { getLocale } from "../locale";
import { useTexts } from "../texts";
import { useAction } from "../use-action";

const Link = z.object({ id: z.string(), key: z.string() });

/** A wrong link is no problem: then they type what it is about. */
const loadWithdrawal = createServerFn()
  .validator(Link)
  .handler(async ({ data: link }) => {
    const locale = await getLocale();
    return {
      title: `${withdrawTexts[locale].title} | SMOG`,
      locale,
      found: await getWithdrawal(env.DB, link, locale),
    };
  });

const withdraw = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string(),
      email: z.string(),
      about: z.string().optional(),
      link: Link.optional(),
    }),
  )
  .handler(async ({ data }) => {
    const ip = getRequestHeader("cf-connecting-ip") ?? "";
    return sendWithdrawal(env.DB, data, await getLocale(), ip);
  });

export const Route = createFileRoute("/sponsor/withdraw")({
  validateSearch: (search: {
    id?: string;
    key?: string;
  }): { id?: string; key?: string } => ({
    id: search.id && String(search.id),
    key: search.key && String(search.key),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps: { id = "", key = "" } }) =>
    loadWithdrawal({ data: { id, key } }),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: loaderData.title }],
  }),
  component: Withdraw,
});

type Typed = { name: string; email: string; about?: string };

function Withdraw() {
  const { found, locale } = Route.useLoaderData();
  const { id = "", key = "" } = Route.useSearch();
  const t = useTexts();
  const s = useWithdrawTexts();
  const { run, message } = useAction();
  const [typed, setTyped] = useState<Typed>();
  const [isChecking, setIsChecking] = useState(false);
  const [done, setDone] = useState<Awaited<ReturnType<typeof withdraw>>>();
  const isSending = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);

  // The form goes away, so the focus moves to the title of the next step.
  useEffect(() => {
    if (isChecking || done) title.current?.focus();
  }, [isChecking, done]);

  const contract = found
    ? s.payment(found.gestures, found.paidOn, found.price)
    : typed?.about;

  const confirm = async () => {
    if (!typed || isSending.current) return; // a double click
    isSending.current = true;
    const link = found ? { id, key } : undefined;
    await run(async () =>
      setDone(await withdraw({ data: { ...typed, link } })),
    );
    isSending.current = false;
  };

  if (typed && done) {
    return (
      <main>
        <h1 ref={title} tabIndex={-1}>
          {s.received(formatDateTime(done.sentAt, locale))}
        </h1>
        <p>
          {done.mail === "sent" ? s.mail.sent(typed.email) : s.mail[done.mail]}
        </p>
        <Summary typed={typed} contract={contract} />
        <p>{s.after}</p>
      </main>
    );
  }
  if (typed && isChecking) {
    return (
      <main>
        <h1 ref={title} tabIndex={-1}>
          {s.check}
        </h1>
        <Summary typed={typed} contract={contract} />
        <button type="button" onClick={confirm}>
          {s.confirm}
        </button>{" "}
        <button type="button" onClick={() => setIsChecking(false)}>
          {s.back}
        </button>
        <p role="alert">{message}</p>
      </main>
    );
  }
  return (
    <main>
      <h1>{s.title}</h1>
      <p>{s.intro}</p>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const about = form.get("about");
          setTyped({
            name: String(form.get("name")),
            email: String(form.get("email")),
            ...(about !== null && { about: String(about) }),
          });
          setIsChecking(true);
        }}
      >
        {found ? (
          <p>{contract}</p>
        ) : (
          <p>
            <label htmlFor="about">{s.about}</label>{" "}
            <input
              id="about"
              name="about"
              maxLength={maxAbout}
              defaultValue={typed?.about}
              required
              aria-describedby="about-help"
            />{" "}
            <span id="about-help">{s.aboutHelp}</span>
          </p>
        )}
        <p>
          <label htmlFor="name">{t.name}</label>{" "}
          <input
            id="name"
            name="name"
            autoComplete="name"
            maxLength={maxLine}
            defaultValue={typed?.name ?? found?.name}
            required
          />
        </p>
        <p>
          <label htmlFor="email">{s.email}</label>{" "}
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            defaultValue={typed?.email ?? found?.email}
            required
          />
        </p>
        <button type="submit">{s.next}</button>
      </form>
    </main>
  );
}

function Summary({ typed, contract }: { typed: Typed; contract?: string }) {
  const t = useTexts();
  const s = useWithdrawTexts();
  return (
    <ul>
      <li>
        {s.contract}: {contract}
      </li>
      <li>
        {t.name}: {typed.name}
      </li>
      <li>
        {t.email}: {typed.email}
      </li>
    </ul>
  );
}
