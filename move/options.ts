import type { Mask } from "./mask";
import { Stop } from "./read";

type Place = { local?: boolean; "persist-to"?: string; env?: string };
type Typed = Place & {
  backup?: string;
  users?: string;
  mask?: boolean;
  real?: boolean;
  again?: boolean;
  keep?: string[];
};
type Options = { database: string; where: string[]; mask: Mask };

const online = new Map([
  ["staging", "smog-web-staging"],
  ["production", "smog-web"],
]);

/** Where to write: your own computer, staging or production. */
export function readPlace(typed: Place) {
  if (Boolean(typed.local) === Boolean(typed.env)) {
    throw new Stop("Give --local, --env staging or --env production.");
  }
  const database = online.get(typed.env ?? "");
  if (typed.env && !database) throw new Stop("--env is staging or production.");
  if (typed.env && typed["persist-to"])
    throw new Stop("--persist-to is for --local.");
  return typed.env && database
    ? { database, where: ["--remote", "--env", typed.env] }
    : {
        database: "smog-web-local",
        where: [
          "--local",
          ...(typed["persist-to"] ? ["--persist-to", typed["persist-to"]] : []),
        ],
      };
}

/**
 * Staging is masked, unless you say `--real`. Production is never masked, and you must
 * say so. It refuses `--again`: that deletes people.
 */
export function readOptions(typed: Typed): Options {
  if (!typed.backup || !typed.users)
    throw new Stop("Give --backup and --users.");
  const place = readPlace(typed);
  if (typed.mask && typed.real)
    throw new Stop("Give --mask or --real, not both.");
  if (typed.env === "production") {
    if (typed.again) throw new Stop("--again never works on production.");
    if (!typed.real || typed.mask)
      throw new Stop("Production gets real people, so give --real.");
  }
  const isMasked = typed.mask || (Boolean(typed.env) && !typed.real);
  if (typed.keep && !isMasked) throw new Stop("--keep only works with a mask.");
  const keep = typed.keep?.map((email) => email.trim().toLowerCase());
  return {
    ...place,
    mask: isMasked ? { keep: new Set(keep) } : undefined,
  };
}
