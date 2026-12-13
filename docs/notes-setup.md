# Notes: typed notes, whiteboards and imported files

## What students get

- **Typed notes** with a Write and a Preview view. Preview understands a small, safe part of Markdown: `# headings`, `**bold**`, `*italic*`, `- lists`, `1. numbered lists`, `> quotes`, `` `code` `` and `https://` links. Buttons add the marks for a student who has never seen Markdown. A row of maths and physics symbols is there as before.
- **Whiteboards**: a white page that grows downwards as it is used. Pen, highlighter, eraser, shapes (line, arrow, rectangle, oval, triangle), a **ruler** you can move and turn (start a pen or shape on one of its edges and the line comes out straight along it), an angle snap, a live readout of length and angle, plain / squared / lined paper, undo and redo, and Save PNG. One finger draws, two fingers scroll, and once a stylus is seen fingers stop drawing so a resting hand does nothing. **Full screen** (a button in the toolbar, Escape to leave) fills the window the same way the sketch pad does and freezes the page behind it, so the pen can no longer make the page scroll; on a touch screen a board opens in full screen by itself, until the student has pressed Exit full screen once. Lengths are shown in board units (the board is 100 wide), not centimetres: the page cannot know how big the screen really is.
- **Import**: text and Markdown files (`.txt`, `.md`, up to 5 MB) become typed notes, and a text too long for one note is **split into several notes in order** ("Title (part 1 of 4)", cut at a blank line where it can);  pictures (`.png`, `.jpg`, `.webp`, `.gif`) and PDFs (up to 25 MB each) are kept as notes with the file inside and a caption box. Several files at once, or drop them on the list. Word and PowerPoint files and HEIC photos are refused with a sentence that says what to do instead (save as PDF, or choose "Most Compatible" in the camera settings).
- **Organising**: every note has a subject, a **unit** (the course's own units are suggested once a subject is chosen; a student can type their own) and a **category** (suggestions: Summary, Formulae, Worked examples, Mistakes to fix, Homework; any word works). The list can be grouped by subject and unit, by category, by type, or not at all, and filtered by subject, unit, category and type, and searched. A new note starts in whatever unit or category the list is filtered to.

Where it is saved: **not logged in**, in this browser only (text in localStorage, files in the browser's IndexedDB). **Logged in**, in the student's account (a table row for the text and details, a file in a private storage bucket for a whiteboard, picture or PDF), with a copy kept in the browser so notes open at once and can be edited offline. Nothing is sent until a student is logged in. Notes made before logging in stay on the device until the student chooses to add them to the account (the same choice as before).

## Limits

| What | Limit | Enforced by |
| --- | --- | --- |
| One picture or PDF | 25 MB | the page (pictures are shrunk to fit, PDFs refused when bigger) **and** the bucket |
| One whiteboard's drawing | 3 MB (thousands of strokes; the page says when it is full) | the page |
| Files per student, in total | 100 MB | the page and the database (from the sizes written on the rows; see below) |
| Notes with a file or drawing, per student | 60 | the page and the database |
| Notes per student | 500 | the page (the table itself allows 1,000) |
| A note's text | 100,000 characters (a longer imported text is split into several notes) | the page and the table |
| A text file to import | 5 MB (about 50 notes' worth) | the page |
| A picture to import | up to 30 MB in, then shrunk to at most 25 MB and 2,200 pixels on the longest side | the page |
| **The owner:** one PDF | 100 MB (sent in parts of at most 24 MB) | the owner copy of the site, **and** the database (the `note_owners` table, below) |
| **The owner:** files in total | 600 MB | the page and the database |

The database and bucket limits hold even if somebody skips the page and talks to Supabase directly. The 100 MB total is the one exception: it is counted from the size the page writes on each row, so someone talking to the bucket directly could upload files without a row. What really bounds the bucket is the 25 MB per file and the rule that a student can only write inside their own folder.

## The owner's bigger files (up to 100 MB each)

The owner account (and nobody else) can import a PDF of up to 100 MB, and keeps up to 600 MB of files. Everybody else is held to the table above.

- **Why parts.** Supabase's free plan allows at most 50 MB for one upload (*Storage → Files → Settings* shows "Free Plan has a fixed upload file size limit of 50 MB"; only the paid Pro plan can raise it). So a file over 25 MB is not sent as one object. The page cuts it into parts of at most 24 MB, sends them one after the other, and puts them back together when the note is opened. 70 MB is three parts. Each part is still an ordinary object that the bucket accepts, so the bucket's own 25 MB limit and every row rule stay as they were for everybody. A big file's path says how many parts it has (`<your id>/<note>-<revision>x3.pdf`, parts `….pdf.p1` to `.p3` next to it); deleting the note or replacing the file removes every part.
- **Who counts as the owner.** The owner copy of the site (`owner.html`) asks the marking service whether the signed-in account is the owner's, the same question that decides who sees "Mark my working". Only a "yes" switches the bigger limits on; the student copy never asks and never switches them on. That is the page. The **database** also refuses anything bigger than 25 MB (and 100 MB in all) for any account that is not listed in the table `public.note_owners`, so editing the page in a browser does not help anybody.
- **Making an account the owner** (once, in the SQL Editor; the user id is not in the repository because the repository is public). Use the same account the marker's `OWNER_USER_ID` secret names:

  ```sql
  insert into public.note_owners (user_id)
  select id from auth.users where email = 'the-owner@example.com'
  on conflict do nothing;
  ```

  Check it with `select count(*) from public.note_owners;` (1). Nobody logged in through the site can read or change that table (row security is on, with no policy, and the permissions are taken away). Running `supabase/notes-v2.sql` again never changes the list.
- **Space.** The free plan keeps 1 GB of files for the whole project. The owner's 600 MB is a large share of it, so students' files and the owner's share the rest. To change the owner's numbers, edit `OWNER_FILE_LIMITS` in `index.html`, the three numbers `104857600` / `629145600` in `user_notes_file_limits` in `supabase/notes-v2.sql`, run `node tools/build-owner.mjs`, and run the SQL file again.
- **Speed.** A 70 MB file is read from the device into the browser's file store at once, so the note appears straight away, and is then sent to the account in the background: the status line says "saving" until the last part is up. On a slow connection that can take minutes. Closing the page part-way leaves it on the device, and it is sent the next time the site is opened.
- **Not checked for real:** a 70 MB upload to the real Supabase (the browser test sends one to a stand-in that applies the same size rules), and a very large PDF in a phone's browser, where memory is smaller than on a computer.

**Space on Supabase's free plan.** The free plan gives the whole project 1 GB of file storage and allows files up to 50 MB, so the 25 MB limit fits, but ten students who each fill their 100 MB would use all of the 1 GB. If storage ever matters, lower `totalFileBytes` in `NOTE_LIMITS` (and the matching number in `supabase/notes-v2.sql`) and re-run the file. If storage ever matters, *Storage → note-files* in the dashboard shows who uses what.

## How a PDF is shown

- **A browser that can show a PDF inside a page** (Chrome, Edge, Firefox and Safari on a computer) uses its own viewer, as before. Two buttons switch between it and the reader below: *Read page by page* and *Use the browser's viewer*.
- **A browser that cannot** (Chrome and other browsers on Android, and every browser on an iPhone or iPad, which show only the first page of a PDF in a frame or offer to download it) gets a **built-in page-by-page reader**: the pages one under another, each drawn as it comes near the screen and let go when it has gone (at most eight at a time, so a long scan does not fill a tablet's memory), a *Page 3 of 40* counter, and + and - buttons (100%, 150%, 200%, 300%; a page canvas never gets more than 8 million pixels). *Open in a new tab* is not offered there, because it would only download the file; *Download the file* always is. The words in a PDF cannot be selected or searched in the reader.
- The reader is [PDF.js](https://mozilla.github.io/pdf.js/) (Mozilla, Apache-2.0), copied into `vendor/pdfjs-6.5.438/` (about 3 MB; see its `README.md`). It is loaded only when a PDF is read this way, and the service worker keeps it after the first use, so a PDF already on the device opens offline too. The version is in the folder name so that a new version gets new addresses.
- A PDF the reader cannot open (locked with a password, damaged) says so and offers the download.

## What you have to do: run one SQL file

The table for typed notes (`supabase/notes.sql`) is already live. Whiteboards, imports, units and categories need one more file:

1. Supabase dashboard → **SQL Editor → New query**.
2. Paste the whole of `supabase/notes-v2.sql` and press **Run**. It is safe to run again. Supabase may warn that the query "drops" something: that is the file replacing its own earlier size rules with the new ones, and it is expected.

**Run it again whenever this file changes.** The 25 MB per file, 100 MB per student, the owner's bigger limits and 100,000 characters per note limits above are written in it; until it has been run again on the project, the bucket still refuses files over its old 5 MB limit and the page keeps the file on the device it came from.

What it does: adds the new columns to `user_notes` (kind, unit, category and the file's details) with checks on them; makes the **private** bucket `note-files` (25 MB per file, only the file types listed in the file); adds the bucket's row rules so a logged-in student can read, add, replace and delete only files in a folder named after their own user id, and nobody who is not logged in can do anything; and repeats the "no extra default grants" step that `notes.sql` does, for the new columns.

**Until you run it, nothing breaks.** Typed notes keep saving to the account as before. Whiteboards, imported files, units and categories stay on the device they were made on, and the Notes tab says in plain words that the notes storage has not been fully set up. Once the file has been run, the next time a student opens the page they are sent up by themselves.

## Files of deleted accounts

Deleting a student's login removes their note rows automatically, but **not their files in the bucket** (Supabase keeps files until they are removed through its Storage tools; deleting rows from the storage table with SQL leaves the stored bytes behind, so I deliberately did not add that). Files left behind belong to nobody and cost only space. To see them, run this in the SQL Editor (it only reads):

```sql
select o.name, o.created_at, (o.metadata ->> 'size')::bigint as bytes
from storage.objects o
where o.bucket_id = 'note-files'
  and not exists (select 1 from auth.users u where u.id::text = (storage.foldername(o.name))[1])
order by o.created_at;
```

To remove them, open *Storage → note-files* in the dashboard, open the folder named in the result and delete it.

## Check that it works

I could not run these (they need your Supabase project and real devices). Do them once, in a private window so nothing is left over from your own login.

1. **The bucket.** After running the SQL: *Storage*. `note-files` should be listed and marked **Private**.
2. **A whiteboard.** Log in, Notes → **+ Whiteboard**, draw, wait for "Saved." under the board. In the dashboard, *Storage → note-files* should show a folder named with your user id and a `.json` file in it, and *Table Editor → user_notes* a row with `kind` = `board`.
3. **Two devices.** Log in on a phone: the whiteboard should be in the list and open with the drawing on it. Draw one more line on the phone, reopen it on the first device after reloading the page: the line should be there.
4. **Imports.** Import a photo from the phone's gallery (a big one, a few MB), a PDF, a `.md` file. The photo should show; the PDF should show or, on a phone that cannot show a PDF inside a page, open with **Open in a new tab**. This is the part most likely to differ from one phone to another.
5. **Privacy.** Log in as a second student. Expect an empty list. (If you ever see someone else's note or file, stop and tell me.)
6. **A stylus.** On a tablet with a pen: draw with the pen, then rest your hand on the screen. Expect nothing from the hand and a short message that fingers are off. The **Fingers** button turns them back on.
7. **Full screen.** On a phone or tablet, open a whiteboard. Expect it to fill the screen by itself and to stay put while you draw with a pen or a finger (the page behind it must not move). Press **Exit full screen**, then open another whiteboard: it should stay in the page this time. On a computer, press **Full screen** and then Escape.
8. **A big import.** Import a PDF of about 20 MB and a text file of a few hundred thousand characters. Expect the PDF to show up in *Storage → note-files* and the text to arrive as several notes, "part 1 of N" and so on, in order.
9. **Delete.** Delete a whiteboard and an imported file. The rows and the files should disappear from the dashboard within a few seconds.
10. **No connection.** In airplane mode make a whiteboard. Expect it to stay on the screen and the banner to say it will be sent later; switch the connection back on and press **Try again** if it has not gone by itself.

## Known limits (so they are not a surprise)

- Two devices editing the **same whiteboard** at the same time: the last one to save wins, a whole whiteboard at a time. Different notes never collide.
- A whiteboard is saved about a second after the last stroke, and at once when leaving it or pressing **Save now**. Closing the browser in that second can lose the last stroke.
- The page cannot read inside a PDF, so PDFs are kept and shown, not searched. Search covers titles, text, captions, units, categories and file names.
- Pictures bigger than 25 MB or wider than 2,600 pixels are turned into a smaller JPEG; a transparent picture gets a white background.
- A very large file (above about 6 MB) is sent in one piece. Supabase recommends its resumable upload for big files; a slow connection may fail more often, and the page keeps the file on the device and tries again, but this has not been tried with a real 20 MB file.
- A text split into parts is cut at a blank line when there is one in the second half of the part, otherwise at a line end, otherwise in the middle of a line. Headings are not repeated in each part.
- The ruler's numbers are board units, as above.

## What was tested

- The note store (saving, offline, two devices, file-before-note ordering, limits, adding device notes to an account) with a faked account: `node tests/notes.test.mjs`.
- The whiteboard's geometry and file format, the Markdown reader and the import helpers: `tests/whiteboard.test.mjs`, `tests/notefiles.test.mjs`.
- `supabase/notes-v2.sql` on a local PostgreSQL 16 with stand-ins for Supabase's `auth` and `storage` schemas, twice in a row, and again on top of the earlier 5 MB version with a note already in it, with 42 checks of the rules: `bash tests/sql/check-notes-sql.sh`. **Not** on the real Supabase project by this script.
- The whole screen in headless Chromium against a stand-in for the account service that enforces the same rules: `node tests/browser/notes-ui.mjs` (needs Playwright; typed notes, whiteboard drawing with the mouse, touch and stylus events, ruler, full screen on a mouse and a touch screen, import including a 650,000-character text split into parts and a 24 MB PDF, drag and drop, organising, logged in and out, offline, a table that is still version 1). `ONLY="large imports" node tests/browser/notes-ui.mjs` runs just the checks whose name contains that text.
- The reader's page maths (which pages stay drawn, page sizes, zoom steps, which browsers need it): `node tests/pdfreader.test.mjs`. The reader itself in headless Chromium, which like Chrome on Android says it has no PDF viewer: a 12-page PDF with one landscape page drawn page by page while scrolling, zoom, download, a damaged PDF, switching viewers on a desktop browser, a file that arrives after the note was opened, and a 39,914,720-byte PDF kept in two parts and read on a second device (page 1 on screen in about 2 seconds): in `tests/browser/notes-ui.mjs`.
- **Not tested:** the real Supabase Storage (an upload through the real API, above all a 20 MB one), a real phone or tablet, a real stylus, full screen on a real phone (the browser test imitates a touch screen), PDFs shown inside a page on iOS or Android, Safari. **The page-by-page reader has not been tried on a real tablet or phone**, nor with a 40 MB scan on a tablet's memory, nor with a password-protected PDF (only its message is checked).
