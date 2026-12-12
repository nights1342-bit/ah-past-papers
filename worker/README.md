# The site's small server: owner-only marking and the entry password

This folder is a small server program (a Cloudflare Worker) that does two jobs the static site cannot do for itself, because anything written in the site's files is public:

1. It lets **one account, the owner's**, use "Mark my working" on the sketch pad. The Claude key lives here, as a secret that only this program can read.
2. It checks the **entry password** (the page that asks visitors for a password before showing the site). The password and the key that signs the "let me in" tokens live here, as secrets.

The two jobs are independent: each is on only when its own secrets are set. The sections below cover the marker first, then the entry password.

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

(The entry password is described in its own section, "The entry password", further down.)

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
const API_ENDPOINT = 'https://marker-api.<your-subdomain>.workers.dev';
```

That line serves both jobs and is already set to this Worker. With it empty, the page never contacts the service: no marker and no entry password page.

The marker exists only in the **owner copy** of the site, `owner.html` (made from `index.html` by `node tools/build-owner.mjs`). The student copy, `index.html`, never asks this service who the owner is and never sends a marking request; it uses the service only for the entry password. See `docs/owner-and-student-sites.md` for the two addresses and the steps. After the secrets above are set, open `owner.html`, log in as the owner and open the sketch pad: the "Mark my working" card appears under the pad. Logged out, or logged in as anyone else, it does not. Until `ANTHROPIC_API_KEY` and `OWNER_USER_ID` are both set, this service answers `/whoami` with 503 "not set up" and nobody sees the marker.

## Settings

| Name | Kind | Meaning |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | secret | the Claude key |
| `OWNER_USER_ID` | secret | Supabase user id of the owner. Compared ignoring case |
| `OWNER_EMAIL` | secret, optional | if set, the account's email must match **and be confirmed**. If both this and `OWNER_USER_ID` are set, both must match. At least one of the two is required: with neither, the service refuses everybody |
| `ALLOWED_ORIGINS` | `wrangler.toml` | the site's address (no path), for example `https://nights1342-bit.github.io`. Several can be separated with commas. Pages on other sites are refused |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | `wrangler.toml` | the site's login service. Both are already public in the page |
| `MARKER_MODEL` | optional | the Claude model. Default `claude-opus-5-5`. For a cheaper model use `claude-sonnet-5-5`. Use a Claude 5 model; older ones reject the settings used here |
| `SITE_PASSWORD` | secret, optional | the entry password. **Setting it turns the entry gate on; leaving it unset turns the gate off.** See "The entry password" |
| `GATE_SECRET` | secret, needed when `SITE_PASSWORD` is set | at least 32 random characters, used to sign the tokens that remember a visitor. Without it (or if it is shorter), the gate refuses everybody rather than letting them in |
| `GATE_DAYS` | optional | how many days a device is remembered after the right password (1 to 365, default 30) |
| `MARKER_FALLBACKS` | optional | `off` stops the "retry on another model if the first one declines" setting. On by default |

To change the key: create a new one in the Console, run `npx wrangler secret put ANTHROPIC_API_KEY` again (or edit the secret in the dashboard), then delete the old key in the Console.

## The entry password

A visitor sees a password page first. They type the password, the Worker checks it, and the browser keeps a signed token for `GATE_DAYS` days so they are not asked every time. This is separate from student accounts: nobody logs in to pass it, and a student account does not pass it by itself.

**Turn it on**

1. Make a long random signing key on your own computer. For example, with Node.js: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. Keep it to yourself; you will paste it once and never need to see it again.
2. Set the two secrets (the same two ways as the Claude key, section "Deploy"):
   ```
   npx wrangler secret put SITE_PASSWORD     # the password you will give students
   npx wrangler secret put GATE_SECRET       # the long random key from step 1
   ```
3. Make sure the `API_ENDPOINT` line in `index.html` holds this Worker's address ("Check it", above), and that `ALLOWED_ORIGINS` is the site's address. Then deploy the site.

Never paste the password or the key into a chat, an issue or a file in this repository. If the key is not set, or is shorter than 32 characters, or `ALLOWED_ORIGINS` is empty, the Worker answers "not set up" and the page tells the visitor so instead of letting anyone in.

**Change the password.** Run `npx wrangler secret put SITE_PASSWORD` with the new one. Everybody who was let in is asked again, because every token carries a fingerprint of the password it was issued for. To throw out all tokens without changing the password, change `GATE_SECRET` instead.

**Turn it off.** Delete the `SITE_PASSWORD` secret (`npx wrangler secret delete SITE_PASSWORD`). The page then lets everyone in.

**Guessing.** Ten wrong passwords from one address within ten minutes blocks further tries from that address until the oldest of those ten is ten minutes old (right passwords are never counted). The count is kept in memory inside each running copy of the Worker; Cloudflare may run several copies and restarts them now and then, so this slows guessing down but is not a hard guarantee. Use a password that is not a dictionary word. For a hard limit, add a **rate limiting rule** for the path `/gate/unlock` in Cloudflare's dashboard (Security, WAF).

### What the entry password does, and does not, protect

It is honest to be clear about this, because the site is a set of static files on GitHub Pages:

- **It does:** stop a casual visitor from seeing or using the site in the page, give you one password you can change to lock everyone out again, and keep the password itself out of the site's code. Checking happens on the server, and a wrong password gets nothing.
- **It does not make the files secret.** Anyone who has the web address of a file can still fetch it directly, without the password: the page's own code (which holds all the paper data), the question pictures and the PDFs are all ordinary files at public addresses. The password page is a lock on the front door of a house whose walls are open.
- **It is not a login system.** There is one shared password, not one per person, so it cannot say who got in and cannot remove one person.

If the files themselves must be private, the site has to be served from somewhere that checks access before it sends any file, for example Cloudflare Access or a Cloudflare Worker that serves the site's files, instead of GitHub Pages. That is a bigger change than this one. Say so if you need it.

## What the service accepts

- `POST /whoami` returns `{"owner":true}` for the owner and `401` or `403` for everyone else.
- `POST /mark` takes `{ turns, images, tier }` only. The model, the token limit and the effort are set here, never by the page. At most 8 pictures, 12 turns, about 20 MB in total.
- `POST /gate/status`, `/gate/unlock` and `/gate/check` are the entry password: whether one is needed, trading the password for a signed token, and checking a saved token. They answer only to pages on `ALLOWED_ORIGINS`. When `SITE_PASSWORD` is not set they say no password is needed.
- A best-effort limit of 30 marking requests per 10 minutes per running copy of the Worker. Cloudflare may run several copies, so treat it as a brake on a runaway loop, not as a budget. The Console spend limit is the budget.
- Only pages on `ALLOWED_ORIGINS` may call it from a browser. The Claude artifact copy of the site is on a different address, so the marker does not appear there. Neither does it appear in the student copy of the site, which never asks for it.

## Tests

```
cd worker
npm install
npm test          # the Worker's checks, with the login service and Claude both faked, including the entry password
npm run smoke     # starts the Worker in Cloudflare's runtime locally and checks that it boots and turns callers away
```

From the repository root, `node tests/marker.test.mjs` and `node tests/gate.test.mjs` check the page side.

## Not checked yet

These were not run, because they need your accounts:

- a real call to Claude with a real key (the request shape follows the current SDK, `@anthropic-ai/sdk` 1.20, but no real request was made);
- a real Supabase login against the deployed Worker;
- the entry password on a real deployment: a real Worker with real secrets, from a phone and from a school network (the checks run the Worker's code in Cloudflare's local runtime and in the page, with the Worker's address faked);
- how the free plan's per-request compute limit copes with large drawings. If the Worker's logs show error 1102 ("exceeded CPU limit"), a paid Workers plan lifts it.
