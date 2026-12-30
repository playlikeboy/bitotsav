# Bitotsav

Website, Android app and gate system for Bitotsav, the cultural fest of BIT Mesra, Ranchi.

Live: https://bitotsav.campusloop.space

The line-up shown is Bitotsav '26, labelled as such. Dates for 2027 are set in the admin page once they are announced.

## What it does

- **Accounts** with an emailed code. No passwords.
- **Day events for everyone, night passes for the list.** Hostel residents and guests the team adds can make a night pass, with a QR code that changes every 15 seconds and is signed by the phone, so a screenshot does not work. Gates check it with or without a signal.
- **Other ways in** for dead phones: an 8-character code, or a signed wristband linked at the help desk.
- **An event page like a gig.** Stage lights, a crowd that cheers when you ask it to, a ticket with when and where, the points and the rules.
- **Sound.** Music for the opening, and a small sound and a buzz for what you tap, with one switch for both.
- **Events** with search, your own plan, clash warnings, squads of up to 8 and one-tap entry.
- **Map** of the real campus, with step by step walking directions, your position and what is on at each place. Routes are worked out on the phone, so they need no signal and your position is never sent.
- **Games**: Dhol battle (the whole crowd on one screen), Where in BIT?, and a stamp trail around campus.
- **The wall**, where everyone's animal appears, drawn in the Khovar style of Hazaribagh.
- **Gate, help desk and admin** pages: scanning, wristbands, results, news, phone alerts, the night pass list, printing and a change log.
- **[Logo and theme](https://bitotsav.campusloop.space/brand)** for 2027, "Jungle ki Aag", with a day and a night look, posters and a download kit.
- Works offline, installs to the home screen, and has an [Android app](https://github.com/playlikeboy/bitotsav/releases/latest/download/bitotsav.apk).

## What is where

| Folder            | What it holds                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| `apps/web`        | React app (Vite), installable and offline-ready                                                                       |
| `apps/android`    | Android app: a full-screen Chrome tab for the site                                                                    |
| `workers/api`     | Cloudflare Worker: API, pages, live updates, database schema                                                          |
| `packages/shared` | Pass format, rules, map and event data used by both sides                                                             |
| `e2e`             | Browser tests against the real Worker                                                                                 |
| `docs`            | [Research](docs/RESEARCH.md), [plan](docs/PLAN.md), [security](docs/SECURITY.md), [running the fest](docs/RUNBOOK.md) |

## Work on it

Needs Node 22.19 or newer.

```sh
npm install
cp workers/api/.dev.vars.example workers/api/.dev.vars
npm run dev            # builds the site and starts everything on http://localhost:4787
```

In local work, sign-in emails are written to files under `workers/api/.wrangler/tmp/email`. `admin@example.com` is an admin.

```sh
npm run lint
npm run typecheck
npm test               # rules, API, Durable Objects
npx playwright install chromium && npm run test:e2e
```

The logo, icons and posters are drawn by scripts. After changing the artwork, run `python scripts/build-logo.py`, then `node scripts/build-images.mjs`.

Deploying, secrets and the Android key are covered in [docs/RUNBOOK.md](docs/RUNBOOK.md).

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. Type is Anek by Ek Type, under the [Open Font License](apps/web/src/fonts/OFL.txt). The sounds are made with [earshot](https://github.com/Leonxlnx/earshot), see [how](apps/web/sound/README.md). The drawings follow Khovar, the comb-cut wall painting made by women in Hazaribagh, Jharkhand.
