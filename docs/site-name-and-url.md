# The site's name, its address and its icon

## What is in place now

- The name is a **placeholder**: `Your Site Name`. It shows in the header (next to the small icon), the browser tab title, the phone home-screen label, the install prompt and the link preview.
- The icon is a **placeholder**: a plain document glyph, drawn by `tools/make-icons.py`. It exists in every size a browser, an iPhone, an Android phone and the install prompt ask for.
- The address is whatever GitHub Pages gives this repository. I did **not** rename the repository, because that changes the address people already use (see "The address" below).

## Set the real name (one command)

```
node tools/site-config.mjs --name "The Real Name"
```

That rewrites the one real setting (the `SITE` block in `index.html`) and the plain-text copies of it that the page cannot read for itself (the `<title>`, the iPhone home-screen label and link-preview tags in the `<head>`, and `manifest.webmanifest`). It needs Node.js only.

- The same command rebuilds the owner copy of the site (`owner.html` and `owner.webmanifest`, see `docs/owner-and-student-sites.md`) so it keeps the new name too. Commit those two files with the rest.
- A shorter label under the home-screen icon: add `--short "Short"`. Phones cut it off at about 12 characters, and the tool warns when it is longer. Without `--short`, it is the same as the name.
- Change the line that describes the site (the part after the name in the tab title, and the name stand-in when there is no name): `--descriptor "..."`.
- **No brand at all**, as it was before: `node tools/site-config.mjs --blank`. The header shows no name, and the descriptor stands in everywhere.
- `node tools/site-config.mjs` on its own shows the current name and whether every file agrees. `node tools/site-config.mjs --check` exits with an error if one does not; `tests/site.test.mjs` runs the same check.

Then commit and push as usual. The tab title and header change on the next visit. A phone that already has the site on its home screen may keep the old label until the app is removed and added again.

## Set the real icon

Give it one square picture, PNG, JPG or WebP, at least 512 x 512 (1024 x 1024 is best), as a plain full square with its own background (no rounded corners: phones round or crop it themselves; keep anything important in the middle 70%).

```
pip install pillow
python3 tools/make-icons.py my-icon.png
```

It makes every size from that one picture and puts them in `icons/` (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `favicon-16.png`, `favicon-32.png`, `favicon.ico`) and keeps the picture as `icons/icon-source.png`. To go back to the placeholder: `python3 tools/make-icons.py --placeholder`.

The owner copy of the site (`owner.html`) has its own icon, so it can be told apart from the students' copy: the same file names with `owner-` in front, made from `icons/owner-icon-source.png`. Giving a picture as above also makes the owner picture again, as the same picture in shades of purple. To use a different picture for the owner copy: `python3 tools/make-icons.py --owner mine.png`. More in `docs/owner-and-student-sites.md`.

A phone that already has the site on its home screen may keep the old icon until the app is removed and added again (iPhone) or updates itself (Android). Browsers also remember tab icons for a long time, so you may need a hard refresh (Ctrl+Shift+R) to see a new one.

## The address

The address is not in any file; it comes from GitHub:

| What you want | How | What changes |
| --- | --- | --- |
| `https://nights1342-bit.github.io/<new-name>/` | GitHub, this repository, **Settings → General → Repository name** | The folder part of the address. GitHub does not reliably forward the old Pages address, so tell students the new link. |
| A custom domain, for example `https://yourname.com/` | **Settings → Pages → Custom domain**, plus the DNS record GitHub shows you | The whole address, including the origin (see below). |
| The shortest address, `https://nights1342-bit.github.io/` | Name the repository exactly `nights1342-bit.github.io` (one per account) | The folder part disappears. |

Every path inside the site (pages, pictures, icons, the manifest, the service worker) is relative, so none of these breaks anything inside the site. Four things outside the site do need to follow the new address:

1. **Supabase URL settings** (`docs/accounts-setup.md`, "Where the link takes them"): Site URL and Redirect URLs. Without this, the confirmation link in sign-up emails goes to the old address.
2. **`ALLOWED_ORIGINS`** in `worker/wrangler.toml`, if the **origin** changes. The origin is the scheme and domain only, without the folder: renaming the repository does not change it (`https://nights1342-bit.github.io` stays), a custom domain does. Then redeploy the Worker. Until then the marker and the entry password check refuse the site.
3. **Students' device-only data.** Notes and tracker progress saved without logging in live in the browser, per origin. If the origin changes (a custom domain), what a student saved on the old origin stays behind on it and does not appear on the new one. Anything saved to an account is unaffected. Renaming the repository alone keeps the origin, so nothing is lost.
4. **Installed copies on phones** point at the old address. They have to be added to the home screen again from the new one.

## Not checked

- The icons were looked at as rendered pictures (the placeholder in the header and the tab, the sizes written to disk; the purple owner icon only as a picture of the 512 px file). They were **not** seen on a real iPhone or Android home screen, nor in a real install prompt.
- `manifest.webmanifest` and the tags in `<head>` are checked by `tests/site.test.mjs` for agreement with each other, not by the install flow of a real browser.
