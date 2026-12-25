import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getLegalText } from "../features/legal/legal";
import { LegalText } from "../features/legal/page";
import { legalLinks } from "../features/legal/texts";
import { getLocale } from "../locale";

const loadPrivacy = createServerFn().handler(async () => {
  const locale = await getLocale();
  return {
    title: `${legalLinks[locale].privacy} | SMOG`,
    ...getLegalText("privacy", locale),
  };
});

export const Route = createFileRoute("/privacy")({
  loader: () => loadPrivacy(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: loaderData.title }],
  }),
  component: Privacy,
});

function Privacy() {
  return <LegalText {...Route.useLoaderData()} />;
}
