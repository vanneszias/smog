import { DrizzleQueryError } from "drizzle-orm/errors";

/** Drizzle puts email addresses and other values in its errors. Those never go in the log. */
export function logError(where: string, error: unknown) {
  console.error(
    where,
    error instanceof DrizzleQueryError ? error.cause : error,
  );
}
