# Keys for Google and Apple

For the owner. About half an hour. Without these keys everything else works, and the button is just not there.

The site and both apps use the same keys, because the apps sign in through the site.

## Google

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview), and make a project "SMOG" if there is none.
2. **Branding:** name "SMOG & Co", your support email, and the links to the site, the privacy text and the terms.
3. **Audience:** External. Then "Publish app", so it is [In production](https://support.google.com/cloud/answer/15549945).
4. **Data access:** only `openid`, `userinfo.email` and `userinfo.profile`. Then Google does not have to [review the app](https://support.google.com/cloud/answer/13463073). It only checks the name and logo, if you want those on its page.
5. **Clients:** Create client, type **Web application**. Under **Authorized redirect URIs**, exactly:

   ```
   http://localhost:5173/sign-in/google/callback
   https://smog-web-staging.zias.workers.dev/sign-in/google/callback
   https://app.smog.vlaanderen/sign-in/google/callback
   ```

   Production starts on a temporary address, so add that one too: `https://smog-web.zias.workers.dev/sign-in/google/callback`. Leave "JavaScript origins" empty.
6. Leave the window with the client secret open. Google [shows it only once](https://support.google.com/cloud/answer/15549257).
7. Put the client ID in `web/wrangler.jsonc`, in `GOOGLE_CLIENT_ID`. It is not a secret.
8. Store the secret. In `web/`, this asks for it and does not show it:

   ```bash
   bunx wrangler secret put GOOGLE_CLIENT_SECRET --config wrangler.jsonc --env staging
   ```

   For production the same, with `--env production`.

A new address can take from 5 minutes to a few hours.

## Apple

At [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources), in team `96XKP6MU2A`.

1. **Identifiers, App IDs, `be.zias.smog`:** turn on Sign in with Apple, as a **primary App ID**.
2. **Identifiers, +, Services IDs:** for example `be.zias.smog.web`. The description is what people see.
3. Open it, turn on Sign in with Apple, Configure ([Apple's steps](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web)):
   - Primary App ID: `be.zias.smog`. This [groups them](https://developer.apple.com/help/account/capabilities/group-apps-for-sign-in-with-apple), so people say yes only once.
   - Domains: `app.smog.vlaanderen` and `smog-web-staging.zias.workers.dev`
   - Return URLs, exactly:

     ```
     https://app.smog.vlaanderen/sign-in/apple/callback
     https://smog-web-staging.zias.workers.dev/sign-in/apple/callback
     ```

   - Production starts on a temporary address: add `smog-web.zias.workers.dev` and `https://smog-web.zias.workers.dev/sign-in/apple/callback` too.
   - Done, Continue, **Save**.
4. **Keys, +:** turn on Sign in with Apple, choose `be.zias.smog`, Register, and download the `.p8` file. You can download it only once ([Apple's steps](https://developer.apple.com/help/account/capabilities/create-a-sign-in-with-apple-private-key)).
5. Put the Services ID in `APPLE_SERVICES_ID` and the Key ID (10 characters) in `APPLE_KEY_ID`, both in `web/wrangler.jsonc`. They are not secret.
6. Store the key. In `web/`, with the name of your file:

   ```bash
   bunx wrangler secret put APPLE_PRIVATE_KEY --config wrangler.jsonc --env staging < ~/Downloads/AuthKey_XXXXXXXXXX.p8
   ```

   Then move the file from Downloads to your password manager.
7. **Services, Sign in with Apple for Email Communication, Configure:** add the sender in `EMAIL_FROM`, now `info@smog.zias.be`, or its domain. Did the sender change? Add the new one. The domain needs SPF or DKIM ([Apple's steps](https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service)). Without this, our codes do not reach people with a hidden address.

You never have to renew anything: the server makes the short secret that Apple wants by itself.

## Before you close WorkOS

247 people have a hidden address of Apple (`@privaterelay.appleid.com`). We find their account by that address. Apple gives [the same address within one team](https://developer.apple.com/documentation/signinwithapple/communicating-using-the-private-email-relay-service), and another one in another team. **We do not know which team WorkOS used.** Look it up:

1. WorkOS dashboard, the **Production** environment, **Authentication**, **OAuth providers**, Apple ([their page](https://workos.com/docs/integrations/apple)).
2. It must say "Your app's credentials", with Team ID `96XKP6MU2A`.
3. Look at Google there too. It does not matter which client they used: we find those people by their normal address.

Another team, or the credentials of WorkOS? Then these people would get a new, empty account, and our mail cannot reach the old address either. Do not close WorkOS, and solve this first.

The best test: someone who used Apple with a hidden address in 2.1.0 signs in on the new server and sees their own lists.

## Try it

- Put the ids in, deploy staging, and sign in on `/sign-in` with both.
- Google on your own computer, in `web/`. The secret stays off the screen:

  ```bash
  read -rs GOOGLE_CLIENT_SECRET && export GOOGLE_CLIENT_SECRET
  GOOGLE_CLIENT_ID=<client id> bun run dev
  ```

- Apple does not allow `localhost`. Use staging. The tests have a small fake Google and Apple: `web/src/features/account/test-provider.ts`.
