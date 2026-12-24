import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    // Plain text in the address, so a search for 123 stays text.
    parseSearch: (search) => Object.fromEntries(new URLSearchParams(search)),
    stringifySearch: (search) => {
      const filled = Object.entries(search).filter(([, v]) => v !== undefined);
      return filled.length ? `?${new URLSearchParams(filled)}` : "";
    },
  });

  // A screen reader hears the new page, as with a normal page load.
  router.subscribe("onRendered", ({ fromLocation, pathChanged }) => {
    const heading = document.querySelector("h1");
    if (!heading || !fromLocation || !pathChanged) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
