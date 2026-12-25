import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { safeBack } from "../back";
import { sendCode, signIn } from "../features/account/account";
import { readyProviders } from "../features/account/provider";
import {
  Code,
  Email,
  type SignInError,
  signInErrors,
} from "../features/account/rules";
import { LegalLine } from "../features/legal/page";
import { getLocale } from "../locale";
import { sendCookies } from "../session";
import { pageTitle, useTexts } from "../texts";
import { goTo, useAction } from "../use-action";

const loadProviders = createServerFn().handler(() => readyProviders());

const askCode = createServerFn({ method: "POST" })
  .validator(Email)
  .handler(async ({ data: email }) => {
    const ip = getRequestHeader("cf-connecting-ip") ?? "";
    await sendCode(email, await getLocale(), ip);
  });

const enterCode = createServerFn({ method: "POST" })
  .validator(z.object({ email: Email, code: Code }))
  .handler(async ({ data: { email, code } }) => {
    const ip = getRequestHeader("cf-connecting-ip") ?? "";
    const { headers } = await signIn(email, code, await getLocale(), ip);
    sendCookies(headers);
  });

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search: {
    back?: string;
    error?: string;
  }): { back?: string; error?: SignInError } => ({
    back: search.back,
    error: signInErrors.find((error) => error === search.error),
  }),
  loader: () => loadProviders(),
  head: ({ matches }) => ({ meta: [pageTitle(matches, (t) => t.signIn)] }),
  component: SignIn,
});

function SignIn() {
  const { back = "/favorites", error } = Route.useSearch();
  const providers = Route.useLoaderData();
  const t = useTexts();
  const { run, message } = useAction();
  const [email, setEmail] = useState("");
  const [isSent, setIsSent] = useState(false);
  const code = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isSent) code.current?.focus();
  }, [isSent]);

  return (
    <main>
      <h1>{t.signIn}</h1>
      {isSent ? (
        <form
          key="code" // else React keeps the email address in the field
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            const code = String(new FormData(event.currentTarget).get("code"));
            run(async () => {
              await enterCode({ data: { email, code } });
              await goTo(safeBack(back, window.location.href));
            });
          }}
        >
          <p id="sent">{t.codeSent(email)}</p>
          <p>
            <label htmlFor="code">{t.code}</label>{" "}
            <input
              ref={code}
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              aria-describedby="sent"
            />{" "}
            <button type="submit">{t.signIn}</button>
          </p>
          <p>
            <button type="button" onClick={() => setIsSent(false)}>
              {t.otherEmail}
            </button>
          </p>
        </form>
      ) : (
        <form
          key="email"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            const email = String(
              new FormData(event.currentTarget).get("email"),
            );
            run(async () => {
              await askCode({ data: email });
              setEmail(email);
              setIsSent(true);
            });
          }}
        >
          <p>{t.signInIntro}</p>
          <p>
            <label htmlFor="email">{t.email}</label>{" "}
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              defaultValue={email}
              required
            />{" "}
            <button type="submit">{t.sendCode}</button>
          </p>
        </form>
      )}
      {!isSent &&
        providers.map((provider) => (
          <form key={provider} action={`/sign-in/${provider}`}>
            <input type="hidden" name="back" value={back} />
            <button type="submit">{t.continueWith[provider]}</button>
          </form>
        ))}
      <LegalLine at="signIn" />
      <p role="alert">
        {message ||
          (!isSent && error && { ...t.refused, ...t.signInErrors }[error])}
      </p>
    </main>
  );
}
