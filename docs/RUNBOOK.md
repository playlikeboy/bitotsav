# Running it

## Deploy

```sh
npm ci
npm run lint && npm run typecheck && npm run build && npm test
npm run db:migrate -w @bitotsav/api     # only when workers/api/migrations has new files
npm run deploy                          # needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID
```

To undo a bad deploy: `npx wrangler rollback` in `workers/api`. To undo a bad data change: `npx wrangler d1 time-travel restore bitotsav --timestamp=<time>`.

## Secrets

Set with `npx wrangler secret put NAME` in `workers/api`. Keep a copy somewhere safe outside the repo.

| Name                | What it is                                             | If it changes                                                                           |
| ------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `APP_SECRET`        | 32 random bytes in hex. Keys every stored hash         | Everyone is signed out. The night pass list, printed stamps and wristbands stop working |
| `PASS_SIGNING_KEY`  | 32 random bytes in hex. Signs passes                   | Phones get a new code when they next open their pass with a signal                      |
| `VAPID_PRIVATE_KEY` | 32 random bytes in hex. Signs alerts                   | Everyone must turn alerts on again                                                      |
| `TURNSTILE_SECRET`  | From the Turnstile widget for the domain               | Sign-in stops until it matches the site key                                             |
| `ADMIN_EMAILS`      | Comma-separated. The only people who can open `/admin` | It works at once, both ways. Nobody can be made an admin from the admin page            |

`EMAIL_DAILY_LIMIT` in `wrangler.jsonc` caps sign-in emails a day at 5,000. Check Cloudflare's own sending limit for the account before passes open, and ask for more if needed.

## Android app

Pushing a change under `apps/android` builds, signs and publishes `bitotsav.apk` as a release. It needs three repository secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS`.

Keep the keystore safe. Without it, phones cannot update the app and people must reinstall. The key's fingerprint is `ANDROID_CERT_SHA256` in `wrangler.jsonc`. If they differ, the app shows a browser bar.

## Moving to the college domain

1. Change `routes`, `ORIGIN`, `EMAIL_FROM` and `allowed_sender_addresses` in `wrangler.jsonc`.
2. Change `site` in `apps/android/app/build.gradle.kts`, and `APK_URL` in `apps/web/src/components/Install.tsx` if the repo moved.
3. Add the domain to the Turnstile widget and to Cloudflare Email Sending.

Everyone must sign in again and move their pass to the new address, so do this before passes open.

## The night pass list

Day events need no pass, so there is no gate for them. A night pass opens the arena, and only emails on the list can make one.

1. Open Admin, then "Night pass list". Paste the hostel residents' emails, or pick the CSV from the hostel office. Add guests the same way.
2. People on the list see "Make my night pass" on the pass page. Everyone else is told that day events are open.
3. Taking an email off the list also cancels the pass made with it. Adding it back lets them make a new one. A pass you cancelled yourself under "People" stays cancelled.

The list is stored as keyed hashes. The page can check one address but cannot show the list, so keep the original file somewhere safe.

## Alerts

Admin, then "Announcements", holds everything.

- **News you write.** Give it a headline and pick the page it opens. "Send to phones" is on by default, and the page shows how many phones that is. Untick it for news that can wait.
- **Event starts.** Phones are told 10 minutes before each event, once the first day is set. You can change the minutes or switch this off.
- **A delay.** Set the event to "delayed" and write a note. When you set it to "live", phones are told that it has started. If you give it a new time instead, they are told before that time.
- **A mistake.** "Take down" removes it from the site and stops it going to more phones. Phones that already showed it keep it, so follow up with a correction.

Phones are told 45 at a time, about once a second, so a crowd of 5,000 takes a few minutes. People with the site open see it at once.

## Gate day

**Before the gates open**

1. Sign in on each gate phone and open Gate while it has a signal. Wait for "Works with no signal."
2. Pick the direction. Start the camera and scan a volunteer's pass in and out.
3. Give each gate a power bank and one person who does nothing but read names.

**At the gate**

| Screen               | Do this                                                                              |
| -------------------- | ------------------------------------------------------------------------------------ |
| Green, "Let them in" | Let them in                                                                          |
| Green with a warning | Match the name to a college ID, then let them in                                     |
| "Already inside"     | Match the ID. If it is them, they left without a scan. If not, someone shared a pass |
| "Old code"           | Ask them to open the pass page, not a photo                                          |
| "Fake pass"          | Call the shift lead                                                                  |
| "Pass has moved"     | Ask them to open the pass page with a signal                                         |

**When a phone is dead:** type the 8-character code, or send them to the help desk for a wristband.

**When the network is down:** keep scanning codes on phones. Typed codes and wristbands only work for people going out. The phone checks codes itself and sends the scans later. Do not sign out or clear the browser until it says nothing is waiting.

**When everything is down:** check college IDs, count heads, and stop at the arena's limit.

People who leave without a scan count as outside again from 5 am.

## After the fest

Export what you need, then leave it. Personal details are erased 90 days after the last day, if the start date was set.
