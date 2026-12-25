import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import type { RefusedCode } from "./features/refused";
import { useTexts } from "./texts";

/** Runs a change, loads the page again, and says what happened. `run` gives true when it worked. */
export function useAction() {
  const t = useTexts();
  const router = useRouter();
  const [message, setMessage] = useState("");

  const run = async (change: () => Promise<unknown>, done = "") => {
    setMessage("");
    try {
      await change();
      await router.invalidate();
      setMessage(done);
      return true;
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setMessage(t.refused[code as RefusedCode] ?? t.failed);
      return false;
    }
  };
  return { run, message };
}

/** A full page load, because the person changed. Never ends, so `run` waits for it. */
export function goTo(href: string): Promise<never> {
  window.location.replace(href);
  return new Promise(() => {});
}
