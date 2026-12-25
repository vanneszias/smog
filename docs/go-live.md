# Go live

Everything that must be done before people get the new SMOG. Tick it off here.

## Only the owner can do this

- [ ] **Logos.** 23 sponsored gestures paid for a logo, but it only exists inside the old video. Ask the sponsors for the file. Upload it after the last import, on `/admin/sponsorships`. Until then only the name shows.
      Gestures: appel, bed, dag-groet, dank-u, ezel, feest, frietjes, geven, groeien, groep, helpen, maan, mama, papa, praten, sinaasappel, spelen, vakantie, vlinder, vogel, wandelen, werken, wijn.
- [ ] Upload one iPhone video on staging, to see that Cloudflare can convert it.
- [ ] Videos for `bellen`, `verdriet` and `warm-voorwerpen`. Without one they stay hidden.
- [ ] Update the old 2.1.0 app to the new one on a real iPhone and a real Android phone, and see that the favorites are still there.
- [ ] Let someone read the English and French gestures and texts.
- [ ] New terms and privacy texts. See [features](features.md#before-launch).
- [ ] App icons.
- [ ] Turn on Associated Domains for `be.zias.smog` at developer.apple.com (team `96XKP6MU2A`), and build with new profiles.
- [ ] The Android upload key from EAS.
- [ ] The live key of Mollie. It starts with `live_`.

## Still to build or set up

- [ ] Sign in with Google and Apple, and a way in for people who used Apple on Android.
- [ ] Production: its own database, storage and `SITE_URL`, the `media` binding, and all secrets. See the [web README](../web/README.md).
- [ ] The KV for guests. In `web/`: `bunx wrangler kv namespace create smog-web-guests`, and put the id in `wrangler.jsonc`. Let `move/options.ts` know production. The guests must be in KV before the apps are released.
- [ ] `/.well-known/assetlinks.json`, so links open in the Android app. It needs the fingerprint of Play's signing key, from the Play Console. Compare it with the old file: `git show old-app:apps/site/public/.well-known/assetlinks.json`.
- [ ] The address that sends our email, and a higher daily limit at Cloudflare. Sign-in codes depend on it.
- [ ] Look at everything once on an iPad, a Mac, a tablet and a ChromeBook, and with a screen reader.

## The day itself

1. Test import on staging. Testers update from 2.1.0, not a clean install.
2. Put the new server on its own production address with a few demo gestures. Send the apps to both stores, set to "release by hand".
3. Both apps approved? Pick a quiet day.
4. Stop writes on the old system. Its Mollie webhook answers 503, so Mollie tries again later.
5. Remove the demo gestures. Make a fresh export of Convex and of the WorkOS users. Run the import, copy the videos and load the guests in KV (`move/guests.ts`), as in the README of `move/`.
6. Point the domain to the new site, with the new terms and privacy texts. Test one old QR code, one shared list and one payment.
7. Release the apps the same day. The Mac app comes along, or later if it is not good enough yet.
8. Switch off the old system.

## After

- [ ] Delete the Convex backup, the WorkOS export and `move/out/`. They hold personal data. The guests are on the server by then.
- [ ] Delete the folder `move/`.
- [ ] Some weeks later, when most people have updated: add `/lists/*` to `web/src/app-links.ts`. Then shared lists open in the iPhone app. The old app cannot show them.
