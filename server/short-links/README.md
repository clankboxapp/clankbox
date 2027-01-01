# Short links, the server part

For whoever puts it on the website. The app makes `https://clankbox.app/s/k7x2ab9q#key`. The song is locked in the browser with a key that stands only behind the `#`. The server keeps the locked packet and can never open it.

## Files

| File | What |
|---|---|
| `worker.js` | The script, without any other package |
| `wrangler.example.jsonc` | The lines that `wrangler.jsonc` needs |
| `meeting.example.toml` | The lines that `wrangler.toml` needs for the way from the phone to the computer |
| `check-meeting.mjs` | Sends a test song through the website and compares it: `node server/short-links/check-meeting.mjs https://clankbox.app` |
| `local.mjs` | The same script on your own computer: `node server/short-links/local.mjs`, then open the address it shows |

The tests are `test/meet.test.js` and `test/meet.mjs` for the way from the phone to the computer, `test/short-link.test.js` for the script and `test/short-links.mjs` for the whole way in a browser.

## Paths

| Path | What it does |
|---|---|
| `POST /api/s` | Keeps a packet of at most 100 KB. Answers 201 with `{"id":"k7x2ab9q"}` |
| `GET /api/s/<ID>` | Gives the packet back, or 404 |
| `GET /s/<ID>` | Shows `/studio/` at this address, without a redirect |

The script must run for these paths only, see `run_worker_first`. It sends its own safety headers, since `_headers` does not count for its answers. If the studio page has a Content-Security-Policy, `connect-src` must allow `'self'`.
Any page may use the two paths under `/api/s`, because the app also runs from a downloaded file. There are no cookies, and the script writes no logs and no addresses.

Once the counter is on (`COUNTING` and the part `COUNTS`), a new link counts by the same rules as the app: only from clankbox.app, and not with a privacy signal.

## From the phone to the computer

| Path | What it does |
|---|---|
| `GET /api/m?lock=…` as a WebSocket | The computer waits here. The first message is `{"code":"k7x2ab","minutes":10}` |
| `GET /api/m/<code>` | Gives the phone the open half of the computer's keys, or 404 |
| `POST /api/m/<code>` | Hands one locked song of at most 100 KB to the computer. 200 only once the computer has opened it |

The song goes straight on to the waiting computer and is never stored, and the server cannot open it. A meeting ends after one song, after ten minutes, after five packets that do not open, or when the computer leaves. While it waits it sleeps, which costs no running time on Cloudflare: so no timer and no `accept()` in the class `Meeting`. The computer sends `?` every half minute to keep the line open, and Cloudflare answers `!` without waking it.

**It is off until the variable `MEETING` is `on`.** Both the class and its lines must stay in place once they are online, see `meeting.example.toml`.

## Switches and limits

- **Stop new links:** set the variable `STORING` to `off`. Links that exist go on working, and the app makes long links.
- **Against flooding:** the binding `LIMIT` allows ten new links a minute from one address. It gets the address of the sender to count with, and nothing keeps it. Cloudflare's pages do not say whether the free plan has this binding. Without it the script runs too.
- **Free plan:** 1,000 writes, 1,000 lists and 100,000 reads a day. A new link takes one write and one list. Above that Cloudflare gives an error, and the app makes a long link.
- **Stop the meetings:** set the variable `MEETING` to `off`. Short links go on working.
- **Delete a song:** delete the key with that ID in the storage `SONGS`. Ask people only for the part before the `#`.

A test address works with the same `index.html`: a studio that was served under `/studio/` or `/s/` asks its own address.
