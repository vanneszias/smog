import { cleanUp } from "./features/cleanup";
import {
  endAndRenew,
  finishOldPayments,
  sendReminders,
} from "./features/sponsoring/jobs";

/** What runs when, in UTC. The same times are in wrangler.jsonc. */
export const jobs: Record<string, (env: Env) => Promise<unknown>> = {
  "0 * * * *": ({ DB }) => finishOldPayments(DB),
  "0 0 * * *": ({ DB }) => endAndRenew(DB),
  "15 3 * * *": cleanUp,
  "0 8 * * *": ({ DB }) => sendReminders(DB),
};
