import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getLegalText } from "../features/legal/legal";
import { LegalText } from "../features/legal/page";
import { legalLinks } from "../features/legal/texts";
import { getLocale } from "../locale";

const loadTerms = createServerFn().handler(async () => {
  const locale = await getLocale();
  return {
    title: `${legalLinks[locale].terms} | SMOG`,
    ...getLegalText("terms", locale),
  };
});

export const Route = createFileRoute("/terms")({
  loader: () => loadTerms(),
  head: ({ loaderData }) => ({
    meta: loaderData && [{ title: loaderData.title }],
  }),
  component: Terms,
});

function Terms() {
  return <LegalText {...Route.useLoaderData()} />;
}
