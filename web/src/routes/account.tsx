import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import {
  deleteAccount,
  signOut,
  updateUser,
} from "../features/account/account";
import { AccountChanges, maxName } from "../features/account/rules";
import { cookieHeaders, getUser, requireUser, sendCookies } from "../session";
import { pageTitle, texts, useTexts } from "../texts";
import { goTo, useAction } from "../use-action";

const loadAccount = createServerFn().handler(async () => {
  const user = await getUser();
  if (!user) throw redirect({ to: "/sign-in", search: { back: "/account" } });
  return { email: user.email, name: user.name, locale: user.locale };
});

const saveAccount = createServerFn({ method: "POST" })
  .validator(AccountChanges)
  .handler(async ({ data }) => {
    await updateUser((await requireUser()).id, data);
  });

const leave = createServerFn({ method: "POST" }).handler(async () => {
  sendCookies(await signOut(cookieHeaders()));
});

const removeAccount = createServerFn({ method: "POST" }).handler(async () => {
  await deleteAccount(await requireUser());
  sendCookies(await signOut(cookieHeaders()));
});

export const Route = createFileRoute("/account")({
  loader: () => loadAccount(),
  head: ({ matches }) => ({ meta: [pageTitle(matches, (t) => t.account)] }),
  component: Account,
});

function Account() {
  const { email, name, locale } = Route.useLoaderData();
  const t = useTexts();
  const { run, message } = useAction();
  return (
    <main>
      <h1>{t.account}</h1>
      <p>
        {t.email}: {email}
      </p>
      <form
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const data = AccountChanges.parse(
            Object.fromEntries(new FormData(event.currentTarget)),
          );
          run(() => saveAccount({ data }), t.saved);
        }}
      >
        <p>
          <label htmlFor="name">{t.name}</label>{" "}
          <input
            id="name"
            name="name"
            autoComplete="name"
            maxLength={maxName}
            defaultValue={name}
          />
        </p>
        <p>
          <label htmlFor="locale">{t.chooseLanguage}</label>{" "}
          <select id="locale" name="locale" defaultValue={locale}>
            {Object.entries(texts).map(([code, { language }]) => (
              <option key={code} value={code} lang={code}>
                {language}
              </option>
            ))}
          </select>
        </p>
        <button type="submit">{t.save}</button>
      </form>
      <p role="status">{message}</p>
      <p>
        <button
          type="button"
          onClick={() => run(() => leave().then(() => goTo("/")))}
        >
          {t.signOut}
        </button>
      </p>
      <details>
        <summary>{t.deleteAccount}</summary>
        <p>{t.deleteAccountHelp}</p>
        <button
          type="button"
          onClick={() => run(() => removeAccount().then(() => goTo("/")))}
        >
          {t.deleteAccountSure}
        </button>
      </details>
    </main>
  );
}
