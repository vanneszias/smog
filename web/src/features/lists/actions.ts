import { env } from "cloudflare:workers";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "../../session";
import { addFavorites, addToList, isMine, removeFavorite } from "./lists";
import { Slugs } from "./rules";

// What more than one page can do.

export const saveFavorites = createServerFn({ method: "POST" })
  .validator(Slugs)
  .handler(async ({ data }) => {
    await addFavorites(env.DB, (await requireUser()).id, data);
  });

export const dropFavorite = createServerFn({ method: "POST" })
  .validator(z.string())
  .handler(async ({ data }) => {
    await removeFavorite(env.DB, (await requireUser()).id, data);
  });

export const saveToList = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), slug: z.string() }))
  .handler(async ({ data: { id, slug } }) => {
    await addToList(env.DB, isMine((await requireUser()).id), id, slug);
  });
