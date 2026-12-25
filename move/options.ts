import type { Mask } from "./mask";

type Typed = {
  backup?: string;
  users?: string;
  local?: boolean;
  "persist-to"?: string;
  env?: string;
  mask?: boolean;
  real?: boolean;
  keep?: string[];
};
type Options = { database: string; where: string[]; mask: Mask };

/** Gives a text when something is wrong. Staging is masked, unless you say `--real`. */
export function readOptions(typed: Typed): Options | string {
  if (!typed.backup || !typed.users) return "Give --backup and --users.";
  if (Boolean(typed.local) === Boolean(typed.env)) {
    return "Give --local or --env staging.";
  }
  if (typed.env && typed.env !== "staging") return "The only --env is staging.";
  if (typed.env && typed["persist-to"]) return "--persist-to is for --local.";
  if (typed.mask && typed.real) return "Give --mask or --real, not both.";
  const isMasked = typed.mask || (Boolean(typed.env) && !typed.real);
  if (typed.keep && !isMasked) return "--keep only works with a mask.";
  const keep = typed.keep?.map((email) => email.trim().toLowerCase());
  return {
    ...(typed.env
      ? {
          database: "smog-web-staging",
          where: ["--remote", "--env", "staging"],
        }
      : {
          database: "smog-web",
          where: [
            "--local",
            ...(typed["persist-to"]
              ? ["--persist-to", typed["persist-to"]]
              : []),
          ],
        }),
    mask: isMasked ? { keep: new Set(keep) } : undefined,
  };
}
