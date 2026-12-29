# Plan

## The three jobs

1. **Get in quickly and fairly.** Scanning keeps working when the network does not, and a pass cannot be shared.
2. **Know what is on.** Schedule, map and changes on every phone, even with no signal.
3. **Give people something to do together.** Squads, the crowd-sized Dhol battle, a trail around campus.

## Built

| Area      | What works now                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts  | Emailed codes, browser check, profile, delete my account                                                                              |
| Passes    | Night passes only, for hostel residents and guests on the admin list. Day events need none. Move to a new phone                       |
| Gate      | Camera, USB scanner or typed code, in and out of the night arena, live head count, offline checks with later sync, reused-pass report |
| Help desk | Wristband linking, name fixes, cancel and restore passes                                                                              |
| Events    | 39 events from 2026, search, filters, your plan, clash warnings, squads, entries, results, leaderboard                                |
| Map       | Campus drawn from OpenStreetMap, your position, walking time, what is on where                                                        |
| Games     | Dhol battle with a big-screen page (`/stage`), Where in BIT?, stamp trail with printable posters                                      |
| Creative  | An animal for everyone, all of them together on the wall                                                                              |
| Alerts    | News from the admin page, and event starts sent by themselves, to open pages and closed phones. An inbox behind the bell              |
| Admin     | Settings, people, night pass list, event edits, results, entry lists as CSV, printing, change log                                     |
| App       | Installable site and an Android app                                                                                                   |

## Before the fest

| When           | What                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| Now            | Send one real sign-in from a BIT mailbox and check that the code does not land in spam                  |
| 8 weeks before | Agree the web address with the college. Set dates and help email. Replace the 2026 line-up              |
| 6 weeks before | Upload the hostel list and open night passes, so the servers and the help desk meet a small crowd first |
| 4 weeks before | Add guests, artists and alumni to the night pass list                                                   |
| 2 weeks before | Print wristbands and stamp posters. Train gate crew with the steps in [RUNBOOK.md](RUNBOOK.md)          |
| 1 week before  | Full rehearsal at the real gates, with mobile data switched off for half of it                          |

## Next, in this order

1. **Google sign-in** for BIT accounts. It removes the wait for an email and most of the email cost.
2. **Hindi** for the attendee pages.
3. **Paid passes** through Razorpay, only if the fest decides to charge for nights. It needs a registered account in the college's name.
4. **Stalls and a wallet.** It worked at BOSM, but it is real money handling. Do it only with a team to run it.
5. **NFC wristbands.** The gate already accepts anything that types a code, so a USB NFC reader can come later without a redesign.
6. **App stores.** Play Store needs a developer account and two weeks of testing. On iPhones the installed site already covers passes and alerts.

## Choices worth knowing

- **One Worker for everything.** No server to run, no bill that depends on staying under a hosting quota, and one thing to deploy.
- **A site first, an app second.** Visitors will not install an app at a gate. The Android app is the same site, so there is one version to fix.
- **Signed codes over a database lookup.** The code proves itself, so a gate with no network still tells a real pass from a fake one.
- **No prizes for Where in BIT?** The answers are in this public repo. Points there are for fun.
