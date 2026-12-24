import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { saveFavorites } from "./actions";
import { Slugs } from "./rules";

const key = "favorites";

/** Favorites of someone without an account: slugs in this browser, newest first. */
export function readGuestFavorites(): string[] {
  try {
    return Slugs.parse(JSON.parse(localStorage.getItem(key) ?? "[]"));
  } catch {
    return [];
  }
}

export const writeGuestFavorites = (slugs: string[]) =>
  localStorage.setItem(key, JSON.stringify(slugs));

/** Moves them to the account after signing in. Did it fail? The next page tries again. */
export function useJoinGuestFavorites(isSignedIn: boolean) {
  const router = useRouter();
  useEffect(() => {
    const slugs = isSignedIn ? readGuestFavorites() : [];
    if (!slugs.length) return;
    saveFavorites({ data: slugs })
      .then(() => {
        localStorage.removeItem(key);
        return router.invalidate();
      })
      .catch((error) => console.error("[favorites] Failed to join:", error));
  }, [isSignedIn, router]);
}
