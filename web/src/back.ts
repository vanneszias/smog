/** Never send someone to another site. Not a page of ours? Then home. */
export function safeBack(back: string, here: string): string {
  const home = new URL("/", here);
  const url = URL.parse(back, home);
  return url?.origin === home.origin ? url.href : home.href;
}
