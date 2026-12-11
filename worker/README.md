# Owner-only marking service

This folder is a small server program (a Cloudflare Worker) that lets **one account, the owner's**, use "Mark my working" on the sketch pad.
The site is plain static pages, so it cannot hold a Claude key safely. The key lives here instead, as a secret that only this program can read.

## How it works

1. The sketch page sends the signed-in account's login token to this service. The token is the one the site's login (Supabase) already gave the browser.
2. The service asks Supabase, with that token, who the account is (`GET /auth/v1/user`). A forged, expired or signed-out token is refused by Supabase itself.
3. The service compares the answer with the owner it was configured with (`OWNER_USER_ID`, and optionally `OWNER_EMAIL`). Anyone else gets `403`.
4. Only then does it call Claude, using the key it holds, and streams the feedback back.

The page decides nothing about who the owner is. Hiding the card in the page is only tidiness; the lock is step 3, on the server. The site's code is public, so anyone can read that a marker exists, and none of them can use it.

| What | Where it lives | Secret? |
| --- | --- | --- |
| Claude key (`ANTHROPIC_API_KEY`) | Cloudflare, as a secret | **Yes** |
| Owner's Supabase user id (`OWNER_USER_ID`) | Cloudflare, as a secret | Not really, but there is no reason to publish it |
| Supabase address and public key | `wrangler.toml` (they are already in the site) | No |
| Allowed site address (`ALLOWED_ORIGINS`) | `wrangler.toml` | No |

## What you need to create yourself (about 15 minutes)

Never paste a key into a chat or into a file in this repository. Each key goes only into the place named below.

1. **A Cloudflare account** (free): https://dash.cloudflare.com/sign-up . The free Workers plan is enough to start.
2. **A Claude Console account with API credit.** Sign in at https://platform.claude.com , add credit under billing (API use is billed separately from a claude.ai subscription), then create a key under *API keys*. Also set a **monthly spend limit** in the Console's limits settings. That limit is the real cap on cost; the small limiter in this program is only a safety net.
3. **Your Supabase user id.** Supabase dashboard, your project, *Authentication*, *Users*, your row, copy the *User UID*. (You can use your email instead, see `OWNER_EMAIL` below.)

## Deploy

Two ways. Pick one.

**A. From your computer** (needs Node.js 20 or newer):

```
cd worker
npm install
npx wrangler login
npx wrangler deploy
npx wrangler secret put ANTHROPIC_API_KEY     # paste the key when it asks
npx wrangler secret put OWNER_USER_ID         # paste your Supabase user id when it asks
```

**B. From the Cloudflare dashboard, with no install:** *Workers & Pages*, *Create*, import this GitHub repository, set the root directory to `worker`, keep the default deploy command (`npx wrangler deploy`). When the first deploy has finished, open the new Worker (`marker-api`), *Settings*, *Variables and Secrets*, add two entries of type **Secret**: `ANTHROPIC_API_KEY` and `OWNER_USER_ID`. The wording of the dashboard changes now and then; the names of the two secrets are what matters.

Secrets are kept across later deploys. The plain settings in `wrangler.toml` are applied again on every deploy.

## Check it

Open `https://marker-api.<your-subdomain>.workers.dev/` in a browser. It should show `{"ok":true}`. If it does, tell the person helping you that address; it is public, not a secret. It goes into one line of `index.html`:

```js
const MARKER_ENDPOINT = 'https://marker-api.<your-subdomain>.workers.dev';
```

While that line is empty (as it is now), the site never contacts this service and nobody sees the marker. After it is set, sign in to the site as the owner and open the sketch pad: the "Mark my working" card appears under the pad. Signed out, or signed in as anyone else, it does not appear.

## Settings

| Name | Kind | Meaning |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | secret | the Claude key |
| `OWNER_USER_ID` | secret | Supabase user id of the owner. Compared ignoring case |
| `OWNER_EMAIL` | secret, optional | if set, the account's email must match **and be confirmed**. If both this and `OWNER_USER_ID` are set, both must match. At least one of the two is required: with neither, the service refuses everybody |
| `ALLOWED_ORIGINS` | `wrangler.toml` | the site's address (no path), for example `https://nights1342-bit.github.io`. Several can be separated with commas. Pages on other sites are refused |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | `wrangler.toml` | the site's login service. Both are already public in the page |
| `MARKER_MODEL` | optional | the Claude model. Default `claude-opus-5-5`. For a cheaper model use `claude-sonnet-5-5`. Use a Claude 5 model; older ones reject the settings used here |
| `MARKER_FALLBACKS` | optional | `off` stops the "retry on another model if the first one declines" setting. On by default |

To change the key: create a new one in the Console, run `npx wrangler secret put ANTHROPIC_API_KEY` again (or edit the secret in the dashboard), then delete the old key in the Console.

## What the service accepts

- `POST /whoami` returns `{"owner":true}` for the owner and `401` or `403` for everyone else.
- `POST /mark` takes `{ turns, images, tier }` only. The model, the token limit and the effort are set here, never by the page. At most 8 pictures, 12 turns, about 20 MB in total.
- A best-effort limit of 30 marking requests per 10 minutes per running copy of the Worker. Cloudflare may run several copies, so treat it as a brake on a runaway loop, not as a budget. The Console spend limit is the budget.
- Only pages on `ALLOWED_ORIGINS` may call it from a browser. The Claude artifact copy of the site is on a different address, so the marker does not appear there.

## Tests

```
cd worker
npm install
npm test          # 29 checks, with the login service and Claude both faked
npm run smoke     # starts the Worker in Cloudflare's runtime locally and checks that it boots and turns callers away
```

From the repository root, `node tests/marker.test.mjs` checks the page side.

## Not checked yet

These were not run, because they need your accounts:

- a real call to Claude with a real key (the request shape follows the current SDK, `@anthropic-ai/sdk` 1.20, but no real request was made);
- a real Supabase login against the deployed Worker;
- how the free plan's per-request compute limit copes with large drawings. If the Worker's logs show error 1102 ("exceeded CPU limit"), a paid Workers plan lifts it.
