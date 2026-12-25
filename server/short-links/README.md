# Short links, the server part

For whoever puts it on the website. The app makes `https://clankbox.app/s/k7x2ab9q#key`. The song is locked in the browser with a key that stands only behind the `#`. The server keeps the locked packet and can never open it.

## Files

| File | What |
|---|---|
| `worker.js` | The script, without any other package |
| `wrangler.example.jsonc` | The lines that `wrangler.jsonc` needs |
| `local.mjs` | The same script on your own computer: `node server/short-links/local.mjs`, then open the address it shows |

The tests are `test/short-link.test.js` for the script and `test/short-links.mjs` for the whole way in a browser.

## Paths

| Path | What it does |
|---|---|
| `POST /api/s` | Keeps a packet of at most 100 KB. Answers 201 with `{"id":"k7x2ab9q"}` |
| `GET /api/s/<ID>` | Gives the packet back, or 404 |
| `GET /s/<ID>` | Shows `/studio/` at this address, without a redirect |

The script must run for these paths only, see `run_worker_first`. It sends its own safety headers, since `_headers` does not count for its answers. If the studio page has a Content-Security-Policy, `connect-src` must allow `'self'`.
Any page may use the two paths under `/api/s`, because the app also runs from a downloaded file. There are no cookies, and the script writes no logs and no addresses.

## Switches and limits

- **Stop new links:** set the variable `STORING` to `off`. Links that exist go on working, and the app makes long links.
- **Against flooding:** the binding `LIMIT` allows ten new links a minute from one address. It gets the address of the sender to count with, and nothing keeps it. Cloudflare's pages do not say whether the free plan has this binding. Without it the script runs too.
- **Free plan:** 1,000 writes, 1,000 lists and 100,000 reads a day. A new link takes one write and one list. Above that Cloudflare gives an error, and the app makes a long link.
- **Delete a song:** delete the key with that ID in the storage `SONGS`. Ask people only for the part before the `#`.

A test address works with the same `index.html`: a studio that was served under `/studio/` or `/s/` asks its own address.
