# Two copies of the site: one for students, one for you (with the AI marker)

## The short version

| | Student copy | Owner copy |
| --- | --- | --- |
| Address | `https://nights1342-bit.github.io/ah-past-papers/` | `https://nights1342-bit.github.io/ah-past-papers/owner.html` |
| File | `index.html` | `owner.html` (made from `index.html`) |
| "Mark my working" (the AI marker) | **Not in the page at all.** It never contacts the marking service. | On the sketch pad, **only after you log in as the owner account**. |
| Who it is for | Give this address to students. | Keep this address to yourself. |

(The addresses assume GitHub Pages publishes this repository from its main branch, which is what Settings → Pages shows. If that screen shows a different address, use that address and add `owner.html` for the second one.)

Both copies are built from the same code, so every other feature (notes, whiteboards, sketch pad, tracker, worksheets) is identical. The owner copy has an "Owner" label in the header, "Owner" in its tab title and its own **purple app icon** (the students' icon is dark navy), so you can tell which one you have open, in a browser tab and on a phone's home screen.

## Bigger notes files for the owner

The owner copy also lets the owner account import a PDF of up to 100 MB into Notes, and keep 600 MB of files (students: 25 MB and 100 MB). Supabase's free plan allows only 50 MB for one upload, so the page sends a big file in parts of at most 24 MB and joins them when it is opened. The database enforces the owner's limits through a table, `note_owners`, that holds the owner's user id (added by hand once, not stored in this repository). Details and the one statement to run: `docs/notes-setup.md`, "The owner's bigger files".

## Writing on PDFs

The owner copy also has **Write on this PDF** under every PDF note: it opens a whiteboard whose paper is the PDF, so you can write on it with a stylus and add or insert blank pages. The original PDF is never changed; the writing is kept in a second note that the list does not show, so the PDF stays one note, now marked *Written on*. The student copy contains the same code but never shows the button. Details and limits are in `docs/notes-setup.md` (Writing on a PDF).

## Your textbook pages

On the owner copy, Maths, Textbook shows your own pages of the Zeta Maths textbook. Log in, open a chapter and press **Add pages** (pictures, all of a chapter's at once, or a PDF) and **Add answers**. If you have the whole book as one PDF of up to 100 MB, add it on the Textbook page and set the page of the file that chapter 1 starts on. The pages are private files of your account, like a PDF in Notes (where they are listed too). They are never part of the site's own files: do not put them in the repository, because everything in it is public.

## What actually keeps students out of the marker, and off your Claude bill

Be clear about this part, because the site's files are public:

- **The owner address is not a secret.** The repository is public, so anyone who looks at the file list can see `owner.html`. Do not rely on the address staying unknown.
- **What protects the marker is the server, not the page.** Every marking request goes to the small server program in `worker/` (a Cloudflare Worker). It asks the login service (Supabase) who the login token belongs to, and compares the answer with *your* account (`OWNER_USER_ID`). Anyone else gets "403 not allowed" and nothing is sent to Claude. A student who opens `owner.html` sees the same site as in the student copy, with no marker card, and cannot make one work by editing the page, because the check is on the server. `worker/test` has a test for exactly this ("a stranger never reaches Claude").
- **By default the marker uses a free model on Cloudflare, so there is no Claude key at all.** If you switch to Claude, the key is only ever on the Worker, as a secret; it is not in the repository or in either copy of the page.
- **In the student copy the marker code is switched off**, so it does not even ask the Worker who the owner is. The only thing the student copy still asks the Worker is the entry password check, if you have that turned on.
- **Money.** The only account that can make the Worker mark anything is yours. With the free model there is nothing to pay: Cloudflare's free allowance is 10,000 "neurons" a day and, once used, marking stops until 00:00 UTC. If you switch to Claude, the real limit on what that can cost is the **monthly spend limit you set in the Claude Console** (below). The Worker also has a small brake against a runaway loop, but that is not a budget.

If you ever need the owner page itself to be private (not just the marker), that needs a different host that checks who you are before it sends any file, for example Cloudflare Pages behind Cloudflare Access. It is a bigger change; see "Later: a private address" at the end.

## What you have to do

**The free way (the default, nothing to pay).** `worker/wrangler.toml` already says `MARKER_PROVIDER = "workers-ai"` and has the `[ai]` binding. After the Worker has been deployed from this repository and `OWNER_USER_ID` is set as a Worker secret (Supabase dashboard → *Authentication* → *Users* → your row → *User UID*), open the owner address, log in as yourself, draw on **Sketch** and press **Mark my working**. The card tells you that a free, much smaller model is marking and to check every correction. If it ever says today's free allowance is used up, it comes back at midnight UTC. Quality caveats and the "tested here with a fake, not for real" note are in `worker/README.md`, "Marking for free".

**The Claude way (optional, costs money).** Do this only if the free model's marking is not good enough. In this order:

1. **Claude Console account and spend limit.** Sign in at https://platform.claude.com , add credit under billing (API use is billed separately from a claude.ai subscription), then in the Console's limits settings set a **monthly spend limit**. Set the limit *before* you create the key. Pick a number you would be happy to lose, for example £10.
2. **Create a key** (Console → *API keys*). Copy it once.
3. **Put the key on the Worker**, in one place only:
   - Cloudflare dashboard → *Workers & Pages* → `marker-api` → *Settings* → *Variables and Secrets* → add a **Secret** named `ANTHROPIC_API_KEY`, paste the key, deploy; or
   - from a computer with Node: `cd worker && npx wrangler secret put ANTHROPIC_API_KEY`.
   Never paste the key into a chat, an issue or a file in this repository.
4. **Tell the Worker who you are.** Supabase dashboard → *Authentication* → *Users* → your row → copy the **User UID**. Then add a **Secret** named `OWNER_USER_ID` with that value the same way as step 3. (You can use `OWNER_EMAIL` instead, or as well; see `worker/README.md`.)
5. **Publish this change** (merge the pull request). GitHub Pages publishes the two copies a minute or two later.
6. **Try it.**
   - Open the owner address, log in with your own account, open **Sketch**, draw something and press **Mark my working**. Expect feedback to stream in. *(This is the one check I could not run: it needs the key.)*
   - Open the student address in a private window. Expect: no marker card, ever, even logged in as you.
   - Log in as a second account on the owner address. Expect: no marker card.
7. **Check the bill** in the Console after the first day, and again after a week.

Then change `MARKER_PROVIDER` in `worker/wrangler.toml` to `claude` (or delete the line) and deploy.

To turn the marker off again at any time: with the free way, delete the `OWNER_USER_ID` secret (nobody is then the owner and the Worker refuses everybody); with Claude, delete the `ANTHROPIC_API_KEY` secret or revoke the key in the Console.

## Keeping the two copies in step

`owner.html` is **generated** from `index.html`; never edit it by hand.

```
node tools/build-owner.mjs           # rewrite owner.html and owner.webmanifest after any change to index.html
node tools/build-owner.mjs --check   # say whether they are up to date (tests/variants.test.mjs does this too)
```

`node tools/site-config.mjs` (the name and icon tool in `docs/site-name-and-url.md`) rebuilds the owner copy by itself. If you forget, `node tests/variants.test.mjs` fails with a message that says what to run. The owner copy differs from the student copy in four lines of the page (the copy word, the title, the home-screen label, the manifest link), the six places that name an icon file (the four tab and home-screen icon links in `<head>`, the logo in the header and the logo on the entry-password page, which point at the `owner-` icons instead), plus a `noindex` tag so search engines skip it. It also has its own `owner.webmanifest` so installing it on a phone makes a separate app called "… Owner", with the purple icon. The offline service worker only caches the student copy's files, so the owner page is never kept offline for anybody.

## The owner icon

The purple icon is a set of seven files in `icons/` whose names start with `owner-` (`owner-icon-192.png`, `owner-icon-512.png`, `owner-icon-maskable-512.png`, `owner-apple-touch-icon.png`, `owner-favicon-16.png`, `owner-favicon-32.png`, `owner-favicon.ico`), made from `icons/owner-icon-source.png` by `tools/make-icons.py`. The students' icon files are not touched by any of this.

- Give the site a new students' icon with `python3 tools/make-icons.py my-icon.png` and the owner icon is made from it again, as the same picture in shades of purple. Run `node tools/build-owner.mjs` afterwards only if you also changed `index.html`.
- Use a different picture for the owner copy: `python3 tools/make-icons.py --owner mine.png`.
- Go back to the plain placeholders (navy and purple): `python3 tools/make-icons.py --placeholder`.
- A phone that already has the owner copy on its home screen may keep the old icon until the app is removed and added again (iPhone) or updates itself (Android). A browser tab may need a hard refresh (Ctrl+Shift+R).
- The page's colour in the phone's status bar and the splash background (`theme_color` and `background_color` in the manifest) are still the site's dark colour on both copies; only the icon changed.

## Why the same address and not a second site

Both copies are on the same web address (the same *origin*), so:

- logins, notes saved on the device, `ALLOWED_ORIGINS` on the Worker and the Supabase redirect addresses all keep working with no changes;
- a student's account works on either copy (it is the same account service), but only your account passes the Worker's owner check.

The cost of this choice is the one named above: the owner address is not hidden. If that matters, see below.

## Later: a private address

Do this only if the owner page itself must not be reachable. One way: publish the same files to a second host that asks for your login first (for example Cloudflare Pages with Cloudflare Access, which is free for a few users). You would then add that host's address to `ALLOWED_ORIGINS` in `worker/wrangler.toml`, to Supabase's *Redirect URLs*, and remove `owner.html` from the GitHub Pages copy. Nothing in the page needs to change except which files go where. Say so if you want it done.

## Not checked

- A real call to Claude from the owner copy (no key exists yet).
- The Worker's `/whoami` and `/mark` against your real Supabase login (its tests use a stand-in login service).
- The owner copy on a real phone or as an installed app, including the purple icon: it was only looked at as a rendered picture, and the tests read its pixel colour and file sizes.
- That GitHub Pages serves `owner.html` and `owner.webmanifest` at the addresses above: the files are in the repository, and the browser checks in `tests/browser/` load them from a local server, but nobody has opened the published address.
