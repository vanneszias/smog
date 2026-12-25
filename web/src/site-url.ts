import { env } from "cloudflare:workers";

/** An address on our site, for emails, Mollie and the apps. A job has no request, so then SITE_URL must be set. */
export const siteUrl = (
  path: string,
  here: string | URL = "http://localhost:5173",
) => new URL(path, env.SITE_URL || here).href;
