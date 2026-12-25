# Go live

Everything that must be done before people get the new SMOG. Tick it off here.

## Only the owner can do this

- [ ] **Logos.** 23 sponsored gestures paid for a logo, but it only exists inside the old video. Ask the sponsors for the file. Upload it after the last import, on `/admin/sponsorships`. Until then only the name shows.
      Gestures: appel, bed, dag-groet, dank-u, ezel, feest, frietjes, geven, groeien, groep, helpen, maan, mama, papa, praten, sinaasappel, spelen, vakantie, vlinder, vogel, wandelen, werken, wijn.
- [ ] Upload one iPhone video on staging, to see that Cloudflare can convert it.
- [ ] Videos for `bellen`, `verdriet` and `warm-voorwerpen`. Without one they stay hidden.
- [ ] Update the old 2.1.0 app to the new one on a real iPhone and a real Android phone, and see that the favorites are still there.
- [ ] Let someone read the English and French gestures and texts.
- [ ] A lawyer, or someone who knows privacy law, reads the [privacy text](../web/src/features/legal/privacy.nl.md) and the [terms](../web/src/features/legal/terms.nl.md).
- [ ] Check the promises in both texts: all money back within 14 days, nothing back after that, a parent helps under 13, and our address, email and phone number.
- [ ] Ask the bookkeeper: is 50 or 60 euro the full price, what goes on an invoice, and do we keep payments 7 or 10 years?
- [ ] Pick the ages for Google Play. The other store answers are in [store privacy](store-privacy.md).
- [ ] The keys of Google and Apple, and the check in WorkOS. See [keys](keys.md).
- [ ] App icons.
- [ ] Turn on Associated Domains for `be.zias.smog` at developer.apple.com (team `96XKP6MU2A`), and build with new profiles.
- [ ] Turn off "Email preview" at Cloudflare for the domain that sends our email. Else it keeps our emails for about 7 days, codes included.
- [ ] Tell sponsors who came along without a payment, or whose gesture is hidden, that their year ends. They get no email from us.
- [ ] The Android upload key from EAS.
- [ ] The live key of Mollie. It starts with `live_`. In `web/`: `bunx wrangler secret put MOLLIE_API_KEY --config wrangler.jsonc --env production`. Until then sponsoring stays closed there.

## Still to build or set up

- [ ] Try signing in with Google and Apple on staging, on the site and in both apps.
- [ ] A button to withdraw from a sponsorship within 14 days, and that right in the email after paying. Belgian law asks for both when a consumer pays online.
- [ ] Delete requests that were never paid, and old sponsor data when we no longer have to keep it.
- [ ] Let the apps for the stores use the production server and `https://app.smog.vlaanderen`: in `API.swift`, and with `-PsmogApi` and `-PsmogSite`.
- [ ] Check if Apple wants a `PrivacyInfo.xcprivacy` file in the iPhone app.
- [x] Production: its own database and storage in the EU, on https://smog-web.zias.workers.dev. It has six example gestures and no people. Search engines stay out.
- [x] The KV for guests of production. Load it before the apps are released.
- [ ] `/.well-known/assetlinks.json`, so links open in the Android app. It needs the fingerprint of Play's signing key, from the Play Console. Compare it with the old file: `git show old-app:apps/site/public/.well-known/assetlinks.json`.
- [ ] The address that sends our email, and a higher daily limit at Cloudflare. Sign-in codes depend on it.
- [ ] Look at everything once on an iPad, a Mac, a tablet and a ChromeBook, and with a screen reader.

## The day itself

1. Test import on staging. Testers update from 2.1.0, not a clean install.
2. The new server has a few demo gestures on its own address. Send the apps to both stores, set to "release by hand".
3. Both apps approved? Pick a quiet day.
4. Stop writes on the old system. Its Mollie webhook answers 503, so Mollie tries again later.
5. Remove the demo gestures. Make a fresh export of Convex and of the WorkOS users. Run the import, copy the videos and load the guests in KV (`move/guests.ts`), as in the README of `move/`.
6. Point the domain to the new site. Set `SITE_URL` to `https://app.smog.vlaanderen` and `NOINDEX` to `false` for production in `web/wrangler.jsonc`, and deploy, with the new terms and privacy texts. Put that day in `web/src/features/legal/legal.ts`. Test one old QR code, one shared list and one payment.
7. Release the apps the same day. The Mac app comes along, or later if it is not good enough yet.
8. Switch off the old system.

## After

- [ ] Delete the Convex backup, the WorkOS export and `move/out/`. They hold personal data. The guests are on the server by then.
- [ ] Delete the folder `move/`.
- [ ] Some weeks later, when most people have updated: add `/lists/*` to `web/src/app-links.ts`. Then shared lists open in the iPhone app. The old app cannot show them.
