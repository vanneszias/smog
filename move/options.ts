import type { Mask } from "./mask";
import { Stop } from "./read";

type Place = { local?: boolean; "persist-to"?: string; env?: string };
type Typed = Place & {
  backup?: string;
  users?: string;
  mask?: boolean;
  real?: boolean;
  keep?: string[];
};
type Options = { database: string; where: string[]; mask: Mask };

/** Where to write: your own computer or staging. */
export function readPlace(typed: Place) {
  if (Boolean(typed.local) === Boolean(typed.env)) {
    throw new Stop("Give --local or --env staging.");
  }
  if (typed.env && typed.env !== "staging")
    throw new Stop("The only --env is staging.");
  if (typed.env && typed["persist-to"])
    throw new Stop("--persist-to is for --local.");
  return typed.env
    ? { database: "smog-web-staging", where: ["--remote", "--env", "staging"] }
    : {
        database: "smog-web",
        where: [
          "--local",
          ...(typed["persist-to"] ? ["--persist-to", typed["persist-to"]] : []),
        ],
      };
}

/**
 * Staging is masked, unless you say `--real`. Will production come here? Then refuse
 * `--again` for it: that deletes people.
 */
export function readOptions(typed: Typed): Options {
  if (!typed.backup || !typed.users)
    throw new Stop("Give --backup and --users.");
  const place = readPlace(typed);
  if (typed.mask && typed.real)
    throw new Stop("Give --mask or --real, not both.");
  const isMasked = typed.mask || (Boolean(typed.env) && !typed.real);
  if (typed.keep && !isMasked) throw new Stop("--keep only works with a mask.");
  const keep = typed.keep?.map((email) => email.trim().toLowerCase());
  return {
    ...place,
    mask: isMasked ? { keep: new Set(keep) } : undefined,
  };
}
