import { env } from "cloudflare:workers";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { listGestures } from "../features/gestures/gestures";

const loadGestures = createServerFn().handler(() => listGestures(env.DB));

export const Route = createFileRoute("/")({
  loader: () => loadGestures(),
  head: () => ({ meta: [{ title: "SMOG-gebaren" }] }),
  component: Home,
});

function Home() {
  const gestures = Route.useLoaderData();
  return (
    <main>
      <h1>SMOG-gebaren</h1>
      <p>Spreken Met Ondersteuning van Gebaren</p>
      <ul>
        {gestures.map(({ slug, name }) => (
          <li key={slug}>
            <Link to="/gestures/$slug" params={{ slug }}>
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
