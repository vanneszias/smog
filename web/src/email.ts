import { env } from "cloudflare:workers";

// Vite and Vitest set this. It is only true on your own computer, never in a build.
declare const __LOCAL__: boolean;

export type Email = { to: string; subject: string; text: string; html: string };

/** All email goes through here. On your own computer it only goes to the console. */
export async function sendEmail(email: Email) {
  if (__LOCAL__) {
    console.log(`[email] To ${email.to}: ${email.subject}\n${email.text}`);
    return;
  }
  await env.EMAIL.send({
    ...email,
    from: { email: env.EMAIL_FROM, name: "SMOG & Co" },
  });
}
