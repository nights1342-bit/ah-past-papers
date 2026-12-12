# Notes: typed notes, whiteboards and imported files

## What students get

- **Typed notes** with a Write and a Preview view. Preview understands a small, safe part of Markdown: `# headings`, `**bold**`, `*italic*`, `- lists`, `1. numbered lists`, `> quotes`, `` `code` `` and `https://` links. Buttons add the marks for a student who has never seen Markdown. A row of maths and physics symbols is there as before.
- **Whiteboards**: a white page that grows downwards as it is used. Pen, highlighter, eraser, shapes (line, arrow, rectangle, oval, triangle), a **ruler** you can move and turn (start a pen or shape on one of its edges and the line comes out straight along it), an angle snap, a live readout of length and angle, plain / squared / lined paper, undo and redo, and Save PNG. One finger draws, two fingers scroll, and once a stylus is seen fingers stop drawing so a resting hand does nothing. Lengths are shown in board units (the board is 100 wide), not centimetres: the page cannot know how big the screen really is.
- **Import**: text and Markdown files (`.txt`, `.md`) become typed notes; pictures (`.png`, `.jpg`, `.webp`, `.gif`) and PDFs are kept as notes with the file inside and a caption box. Several files at once, or drop them on the list. Word and PowerPoint files and HEIC photos are refused with a sentence that says what to do instead (save as PDF, or choose "Most Compatible" in the camera settings).
- **Organising**: every note has a subject, a **unit** (the course's own units are suggested once a subject is chosen; a student can type their own) and a **category** (suggestions: Summary, Formulae, Worked examples, Mistakes to fix, Homework; any word works). The list can be grouped by subject and unit, by category, by type, or not at all, and filtered by subject, unit, category and type, and searched. A new note starts in whatever unit or category the list is filtered to.

Where it is saved: **not logged in**, in this browser only (text in localStorage, files in the browser's IndexedDB). **Logged in**, in the student's account (a table row for the text and details, a file in a private storage bucket for a whiteboard, picture or PDF), with a copy kept in the browser so notes open at once and can be edited offline. Nothing is sent until a student is logged in. Notes made before logging in stay on the device until the student chooses to add them to the account (the same choice as before).

## Limits

| What | Limit | Enforced by |
| --- | --- | --- |
| One picture or PDF | 5 MB | the page (pictures are shrunk to fit, PDFs refused when bigger) **and** the bucket |
| One whiteboard's drawing | 3 MB (thousands of strokes; the page says when it is full) | the page |
| Files per student, in total | 50 MB | the page and the database (from the sizes written on the rows; see below) |
| Notes with a file or drawing, per student | 60 | the page and the database |
| Notes per student | 500 | the page (the table itself allows 1,000) |
| A note's text | 50,000 characters | the page and the table |
| A text file to import | 2 MB | the page |
| A picture to import | up to 30 MB in, then shrunk to at most 5 MB and 2,200 pixels on the longest side | the page |

The database and bucket limits hold even if somebody skips the page and talks to Supabase directly. The 50 MB total is the one exception: it is counted from the size the page writes on each row, so someone talking to the bucket directly could upload files without a row. What really bounds the bucket is the 5 MB per file and the rule that a student can only write inside their own folder. If storage ever matters, *Storage → note-files* in the dashboard shows who uses what.

## What you have to do: run one SQL file

The table for typed notes (`supabase/notes.sql`) is already live. Whiteboards, imports, units and categories need one more file:

1. Supabase dashboard → **SQL Editor → New query**.
2. Paste the whole of `supabase/notes-v2.sql` and press **Run**. It only adds things and is safe to run again.

What it does: adds the new columns to `user_notes` (kind, unit, category and the file's details) with checks on them; makes the **private** bucket `note-files` (5 MB per file, only the file types listed in the file); adds the bucket's row rules so a logged-in student can read, add, replace and delete only files in a folder named after their own user id, and nobody who is not logged in can do anything; and repeats the "no extra default grants" step that `notes.sql` does, for the new columns.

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
7. **Delete.** Delete a whiteboard and an imported file. The rows and the files should disappear from the dashboard within a few seconds.
8. **No connection.** In airplane mode make a whiteboard. Expect it to stay on the screen and the banner to say it will be sent later; switch the connection back on and press **Try again** if it has not gone by itself.

## Known limits (so they are not a surprise)

- Two devices editing the **same whiteboard** at the same time: the last one to save wins, a whole whiteboard at a time. Different notes never collide.
- A whiteboard is saved about a second after the last stroke, and at once when leaving it or pressing **Save now**. Closing the browser in that second can lose the last stroke.
- The page cannot read inside a PDF, so PDFs are kept and shown, not searched. Search covers titles, text, captions, units, categories and file names.
- Pictures bigger than 5 MB or wider than 2,600 pixels are turned into a smaller JPEG; a transparent picture gets a white background.
- The ruler's numbers are board units, as above.

## What was tested

- The note store (saving, offline, two devices, file-before-note ordering, limits, adding device notes to an account) with a faked account: `node tests/notes.test.mjs`.
- The whiteboard's geometry and file format, the Markdown reader and the import helpers: `tests/whiteboard.test.mjs`, `tests/notefiles.test.mjs`.
- `supabase/notes-v2.sql` on a local PostgreSQL 16 with stand-ins for Supabase's `auth` and `storage` schemas, twice in a row, with 40 checks of the new rules: `bash tests/sql/check-notes-sql.sh`. **Not** on the real Supabase project.
- The whole screen in headless Chromium against a stand-in for the account service that enforces the same rules: `node tests/browser/notes-ui.mjs` (needs Playwright; typed notes, whiteboard drawing with the mouse, touch and stylus events, ruler, import, drag and drop, organising, logged in and out, offline, a table that is still version 1).
- **Not tested:** the real Supabase Storage (an upload through the real API), a real phone or tablet, a real stylus, PDFs shown inside a page on iOS or Android, Safari.
