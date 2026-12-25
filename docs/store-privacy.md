# Privacy forms of the stores

What to fill in at the App Store and Google Play. It must say the same as the [privacy text](../web/src/features/legal/privacy.nl.md). Changed what we keep? Change both.

Checked in the code on 25 December 2026.

## The same for both

- Privacy text: `https://app.smog.vlaanderen/privacy`. The app links to it on the account screen.
- Tracking: no. Ads: no. Statistics: no. No code of others that sends data.
- Data sold or shared: no. Cloudflare only works for us, so it does not count as sharing.
- Paying happens on the site, in the browser. So there is no payment data in the app.

## App Store

"Linked" means: we know whose it is. The purpose is always "App Functionality".

| Data | Collected | Linked | What it is |
|---|---|---|---|
| Name | yes | yes | Not required. Can come from Google or Apple |
| Email address | yes | yes | To sign in |
| User ID | yes | yes | The number of the account, here and at Google or Apple |
| Other user content | yes | yes | Favorites, and lists with their names and notes. With an account. After an update from 2.1.0 the app also sends the old guest id, to get favorites and lists back |
| Other diagnostic data | yes | yes | The log of the server, at most 7 days. It has an IP address, so we say yes to be safe |
| Search history | no | | The server answers and keeps nothing. The app sends them in the query, and the log leaves that out |
| Everything else | no | | |

## Google Play

| Question | Answer |
|---|---|
| Is everything encrypted on its way? | Yes, always https |
| Can people make an account? | Yes: email with a code, Google or Apple |
| Can people ask to delete their data? | Yes, in the app and on `https://app.smog.vlaanderen/account` |

| Data | Collected | Required | Why |
|---|---|---|---|
| Name | yes | no | Account management |
| Email address | yes | no, only with an account | Account management |
| User IDs | yes | no, only with an account | Account management |
| Other user-generated content | yes | no | App functionality: favorites, lists and notes |
| In-app search history | yes, but "processed ephemerally" | yes | App functionality |
| Diagnostics | yes | yes | App functionality, and fraud prevention and security |
| Everything else | no | | |

## Look at this again before you send it

- The log leaves out the query because of `redact_query_string` in `web/wrangler.jsonc`. On the site a search word can still be in the `Referer` header. Look at one real line on staging.
- Google Play also asks for which ages the app is. Pick an age under 13, and stricter rules for children count.
- Apple wants a file `PrivacyInfo.xcprivacy` in the app, because `API.swift` reads `UserDefaults`. It is not there yet.
