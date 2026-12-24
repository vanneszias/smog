import { env } from "cloudflare:workers";
import { expect, vi } from "vitest";
import app from "./app";

/** These files are the contract with the apps. `bun run api:write` updates them. */
export const matchesFile = (value: unknown, file: string) =>
  expect(`${JSON.stringify(value, null, 2)}\n`).toMatchFileSnapshot(
    `../../../api/${file}`,
  );

export const call = (
  method: string,
  path: string,
  {
    token,
    body,
    headers,
  }: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
) =>
  app.request(
    path,
    {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );

/** Asks for a code and reads it from the console, where local email goes. */
export async function askCode(email: string, locale = "nl", ip = email) {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const response = await call("POST", "/api/sign-in/code", {
    body: { email, locale },
    headers: { "CF-Connecting-IP": ip },
  });
  const mail = log.mock.calls.map(([line]) => String(line)).join("");
  log.mockRestore();
  return { response, mail, code: mail.match(/\b\d{6}\b/)?.[0] ?? "" };
}

export const enterCode = (email: string, code: string, locale = "nl") =>
  call("POST", "/api/sign-in", {
    body: { email, code, locale },
    headers: { "CF-Connecting-IP": email },
  });

export async function signIn(email: string) {
  const { code } = await askCode(email);
  const response = await enterCode(email, code);
  return ((await response.json()) as { token: string }).token;
}
