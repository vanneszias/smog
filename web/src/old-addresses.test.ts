import { expect, test } from "vitest";
import { newAddress } from "./old-addresses";

const from = (address: string) =>
  newAddress(new URL(address, "https://app.smog.vlaanderen"));

test.each([
  ["/login", "/sign-in"],
  ["/Login/", "/sign-in"],
  ["/callback?code=secret&state=x", "/"],
  ["/lists", "/my-lists"],
  ["/sponsors", "/sponsor"],
  ["/sponsors/", "/sponsor"],
  ["/sponsors?gestureId=k57abc", "/sponsor?gesture=k57abc"],
  ["/sponsor?gestureId=aap", "/sponsor?gesture=aap"],
  ["/sponsors/success?paymentId=1", "/sponsor"],
  ["/success?paymentId=1", "/sponsor"],
  ["/sponsor/success", "/sponsor"],
  ["/sponsor/edit?token=x", "/sponsor"],
  ["/sponsors/re-edit?token=x", "/sponsor"],
  ["/sponsors/renew?token=x", "/sponsor"],
  ["/gestures", "/"],
  ["/gestures?q=hallo%20daar", "/?q=hallo+daar"],
  ["/gestures?category=Eten%20%26%20drinken,Dieren", "/?category=eten-drinken"],
  ["/gestures?category=!", "/"],
])("%s goes to %s", (old, now) => {
  expect(from(old)).toBe(now);
  expect(from(now)).toBeUndefined(); // never in a circle
});

test.each([
  "/",
  "/favorites",
  "/gestures/aap",
  "/lists/token",
  "/sponsor",
  "/sponsor?gesture=aap",
  "/sponsor/renew?id=1&key=2",
  "/sponsor/renew?token=old",
  "/webhooks/mollie",
])("%s stays", (path) => expect(from(path)).toBeUndefined());

test.each([
  "/sponsors//evil.example",
  "/sponsors/%2F%2Fevil.example",
  "/sponsors?gestureId=//evil.example",
  "/sponsors?gestureId=%0d%0aLocation:%20https://evil.example",
  "/gestures?category=https://evil.example",
  "/gestures?q=//evil.example",
  "/callback?back=https://evil.example",
  "/login?back=//evil.example",
])("%s never leaves our site", (path) => {
  const { origin, pathname } = new URL(
    from(path) ?? "",
    "https://app.smog.vlaanderen",
  );
  expect(origin).toBe("https://app.smog.vlaanderen");
  expect(["/", "/sponsor", "/sign-in"]).toContain(pathname);
});
