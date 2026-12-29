# Security

To report a problem, use [a private report on GitHub](https://github.com/playlikeboy/bitotsav/security/advisories/new). Please do not open a public issue.

## How a pass is protected

A pass QR code holds a certificate and a live signature.

- The server signs the certificate with a P-256 key: pass code, name, expiry and the phone's public key.
- The phone signs the current 15-second step with a private key that the browser will not export.
- The gate checks both with the server's public key, so it needs no network.

| Attack                                   | What happens                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------- |
| Screenshot or video of a code            | Refused after about 45 seconds                                                    |
| Made-up or edited code                   | Fails the signature                                                               |
| Copying the certificate to another phone | That phone cannot make the live signature                                         |
| Same pass at two gates at once           | One database transaction admits exactly one                                       |
| Same pass at two gates with no signal    | Both may admit. It is reported to admins when the gates reconnect                 |
| Deleting an account to get a second pass | The old pass stays refused, and the same inbox waits 4 days                       |
| Making a pass without being on the list  | Refused by the server, which checks the list each time. Leaving it ends the pass  |
| Lending a phone or a wristband           | Only a person can stop this: the screen shows the name to match with a college ID |

## Accounts and data

- Sign-in codes last 10 minutes, allow 5 guesses, work once, and only in the browser that asked. Sends are limited by browser, inbox and day.
- Sessions, codes and the emails on the night pass list are stored as keyed hashes. A copy of the database cannot be used to sign in.
- Cookies are `__Host-`, `HttpOnly`, `Secure` and `SameSite=Lax`. Every write and socket must come from the site itself.
- The content security policy allows no inline code. Input is checked with schemas, and all SQL is parameterised.
- Push alerts are encrypted for each phone (RFC 8291), so Google, Apple and Mozilla carry them unread.
- Alerts work without an account. A phone is stored once its push service has accepted a message, so made-up addresses never get in. Each network is rate limited, and 20,000 signed-out phones is the most we keep.
- An alert can only open a page on this site. The server checks that when it is written, and the phone checks it again when it is tapped.
- Phone numbers, roll numbers, scans and the night pass list are erased 90 days after the fest.
- Changes made by admins are logged.

## Known limits

- The answers to Where in BIT? can be read in this repo. Do not attach prizes.
- Stamp codes can be photographed and shared. Do not attach prizes of value to those either.
- Someone who passes the browser check ten times in an hour can use up another person's sign-in emails for that hour. The help desk can still let that person in.
- Gate phones keep pass codes with first names and one initial for offline use. Signing out removes them. A lost gate phone should have its role removed in the admin page.
- An offline typed code or wristband is checked against a saved list, not against a live signature. The night arena refuses both while offline.

## How it is tested

Unit and API tests cover the rules above, including races, replays, forged codes, other-site requests, role checks and rate limits. Browser tests cover hostile names, headers, offline gates and accessibility (WCAG A and AA). They run on every push.

A second workflow, `security.yml`, runs on every push and every Monday. It scans the code with CodeQL, the whole git history for secrets, and every package for known holes and missing signatures. On Mondays it also asks the live site whether its security headers are there and its admin, crew and pass addresses still turn strangers away.
