# Changelog

What changed on the site (Summit), newest first. Each entry says what a student or the owner can now do. The entries before 2026-12-13 are written from the project's merge history, so they are short.

Update this file in every pull request. Put the entry under a new dated heading, and name the pull request.

What students see is also written, in plain words, in the site's **What's new** tab: add a release at the top of `WHATS_NEW` in `index.html` (section `whatsNew.js`) for any change a student would notice, and leave out anything behind the scenes. The newest release also pops up once for every student when they next open the site. `node tests/whatsnew.test.mjs` checks the list.

## 2026-12-31 (PR 77)

### Physics: key definitions, derivations and graphs

- **A 26-page set of notes is in Extra Questions for Physics**, under Revision and open-ended questions: the definitions of each unit, seven derivations, three examples of combining formulae, and the graphs to know. It opens and is marked page by page like the other PDFs.
- **In the question book (owner copy)** its pages are filed under their topics, and the pages that mix topics are cut to the ones ticked.

## 2026-12-31 (PR 76)

### A daily target for every subject

- **The Today box on the home page has a target for Physics, Maths and Mechanics**, and the line under the greeting lists the same three. It used to follow only the next exam, and a question from any subject counted towards it. Now a question counts only towards its own subject, whether it is from a past paper, a Past Paper Style question or an Extra Questions PDF.
- **Each target** is the subject's past paper questions not done before today, shared over the days until its exam. A subject leaves the box when its exam has passed.
- Nothing saved has changed: the list of questions marked today already said which question each one was, so the counts, the streak and what follows the account are as before.
- The tutorial video still shows the old box.

## 2026-12-31 (PR 75)

### Extra Questions look and open like the past papers

- **A category shows its PDFs as cards like the past papers**: the PDF's front page, a ring with how much is done, and headings for questions, worked solutions and notes. Worked solutions are on the page of their questions, as marking instructions are.
- **A PDF opens on a page of its own**, like a past paper: buttons for the questions and the worked solutions, and a row for each page.
- **Start page by page** opens the question page: the PDF's page, somewhere to write, Show answer, and Correct, Wrong or Revisit. This was only in the owner's question book before, and the marks are shared with it.
- `node tools/build-extra.mjs covers` draws the front pages into `covers/extra/`.

## 2026-12-31 (PR 74)

### No email code when signing up

- **New students are logged in as soon as they create an account.** The code sent by email is no longer asked for. This is the **Confirm email** switch in Supabase, so the page itself has not changed. `docs/accounts-setup.md` says what it means and how to switch it back on.

## 2026-12-28 (PR 73)

### The Tutor is a book on the home page (owner copy only)

- **The Tutor stands on the shelf with the other books**, with a light bulb on its cover. It shows how many of the 60 topics are marked as understood, and opens the Tutor page. The list beside the shelf has a Tutor line too. Students still see eight books.

## 2026-12-28 (PR 72)

### Tutor: ask it questions, targets to hit, and links back from wrong answers (owner copy only)

- **Ask the tutor** at the end of every lesson. The answer is written with the lesson in front of it, and knows where you left the sliders. It uses the same AI and the same owner login as Mark my working, so the same free daily allowance.
- **Wrong or Revisit on a question** shows which part of the lesson explains it, a worked example like it, and the slip people usually make there. The Failed page has the same links, and a wrong answer in Check yourself has a button back to the right part.
- **Try to break it**: 57 targets to hit with the sliders, for example clearing a wall or finding the slowest speed round a loop. Each says how far off you are and why it works once you hit it.
- **I understand this is saved in your account**, so it is there on every device. After three weeks the topic asks if you still do, on Home and on the Tutor page, and waits longer each time you say yes. Topics marked before are moved over.
- On a phone the sliders come straight after the drawing.

## 2026-12-28 (PR 71)

### Tutor: every topic explained, with experiments to change (owner copy only)

- **A Tutor tab** explains all 60 topics of Maths, Physics and Mechanics: the idea in a sentence, the explanation, worked examples one step at a time, where people lose marks, how SQA has asked it (each question opens), how it could be asked next, and a few questions to check yourself.
- **66 experiments with sliders**, for example the angle of projection, the angles of two strings, a ball on a vertical circle, or an electron beam between plates. The drawing, the numbers and the written working all change with the sliders, and each one has things to guess before looking.
- **Explain this topic** on a topic's page opens its lesson. **I understand this** marks a topic, and is kept in the browser it was pressed in.
- The Tutor needs the internet: it is not kept for offline use.

## 2026-12-27 (PR 70)

### Question book: several topics at once, no solutions among the boxes, and pages cut to your topics (owner copy only)

- **Tick as many topics of a subject as you like**, for the PDF and for Answer them here. A question on two of them is there once.
- **Pages of solutions have no numbered box any more**, in Extra Questions of all three subjects. Show answer opens the PDF at the page where the answers to that page start. Working and marks saved on the other pages stay where they were.
- **A page of Extra Questions that mixes topics shows only the questions on the topics ticked**, on the site and in the PDF. **Show the whole page** brings the rest back. Pages of solutions are not cut.
- Some pages were filed under the wrong topics, or were blank, and are put right.

## 2026-12-25 (PR 69)

### More space in full screen

- **+ More space is under the pad in full screen** on questions and flashcards. It makes the page longer and moves on to the new space, so there is no need to leave full screen for it. Space that is not written on is not kept on the page afterwards. On a phone held sideways it makes way for the answer while that is open.

## 2026-12-25 (PR 68)

### Full screen on the sketch pad: the buttons stay, and one way to scroll

- **The buttons of a question are at the bottom of the screen in full screen** (Show answer, Correct, Wrong, Revisit, Note, Next), and the answer opens above them with the working still in view. Next stays in full screen.
- **Flashcards too** (owner copy only): the card is above the pad and Show answer, Know, Skip and Don't know are at the bottom. The last card leaves full screen, so the summary shows.
- **A scroll bar beside the pad**, the same one as on the Sketch tab, and in full screen it is the only thing that scrolls: not a finger, two fingers, the wheel over the pad, or the Hand tool, which is put away there. This holds for the Sketch tab as well. Whiteboards in Notes are as they were.
- In full screen there is always more page below the writing. That room is not kept as empty space on the page afterwards.
- `node tests/browser/fullpad-ui.mjs` checks all of this on a phone and a computer screen.

## 2026-12-25 (PR 67)

### Mark my working shows proper maths instead of symbols (owner copy only)

- **The feedback and the re-check are set out properly**: fractions, powers and roots are drawn as they are on the flashcards, the headings are headings, and there is no `#`, `$` or `\frac` in the text. Nothing half-written shows while the feedback is still arriving.
- **"Is this what you wrote?" is in ordinary characters**, for example 3x²/4 and √(x+1), so it can be read and corrected.
- The marker is now asked for maths in LaTeX, because the free model sent it anyway when asked not to. `markText.js` in `index.html` reads that, and also markdown and the other ways of writing LaTeX. Maths that cannot be drawn is written in ordinary characters. `node tests/marktext.test.mjs` checks it with a shortened copy of feedback the free model sent.

## 2026-12-24 (PR 66)

### The question book by topic, without flashcards (owner copy only)

- **One PDF of every question on one topic**: choose a subject and a topic on the Question book page, for example Kinematic relationships in Physics, and it has the topic's questions from past papers, the Past Paper Style Questions, the Grade A Challenge and Extra Questions, with the answers. Each past paper question says which paper it is from. Whole subjects can still be made into one PDF.
- **The same topic can be answered on the site**: "Answer them here" opens it like a past paper, with a row of boxes for each source. The question page of the book has a Topic list too.
- The PDFs of Extra Questions are not cut into questions, so each of their pages has its topics in `EXTRA_TOPICS` in `index.html`, written by reading the pages. A page with several topics goes in whole. A new PDF needs a line there; `node tests/questionbook.test.mjs` says when it is missing.
- **Flashcards are no longer in the question book.** They are for the Flashcards tab. Their pictures (`card/`, 13 MB) and `tools/build-cards.mjs` are gone.
- 17 Maths PDFs of worked solutions are the same pages as the back of another PDF, so a PDF of whole subjects now has those pages once.

## 2026-12-24 (PR 65)

### A question book with every question on the site (owner copy only)

- **Question book, in the menu and among the tools on the home page**, has every question on the site with its answer: 1,297 past paper questions, the 600 Past Paper Style Questions, the 120 of the Grade A Challenge, all 187 PDFs of Extra Questions (2,164 pages) and 1,177 flashcard questions. Only the Zeta textbook is missing, because it is on another website.
- **It opens like a past paper**, one book for each subject: a box for each question at the top, the question, the sketch pad, Mark my working below the pad, Show answer, and Correct, Wrong or Revisit. Three lists above the boxes choose the subject, the source, and the paper, topic or PDF. Marks and working are the same ones as on the rest of the site.
- **It can also be made into one PDF**, with the answers under each question or all at the back, and bookmarks. Subjects and sources can be left out. The PDF is made in the browser and nothing is sent anywhere. All of it is several thousand pages, so it takes some minutes and works best on a computer.
- The PDFs of Extra Questions are not cut into questions, so there each box is one page. Their answers open beside them: the PDF of worked solutions, or the back of the same PDF.
- `tools/build-cards.mjs` draws the flashcards as pictures in `card/`. Run it after changing a flashcard; `node tests/questionbook.test.mjs` says when that was forgotten.

### A harder set in the Past Paper Style Questions book: the Grade A Challenge (owner copy only)

- **120 long questions for a student aiming at nearly full marks**: 42 for Maths, 38 for Physics and 40 for Mechanics, 2 for every topic, worth 1,121 marks in all, with 59 drawings. They have their own page in the book (**Grade A Challenge**, beside the switch between subjects, and in the sidebar and on the home page) and their own count.
- They were written for this site with AI after reading how past papers ask each topic, and the course reports from 2019 to 2026 that could be found. None is taken from a past paper. Many use a second topic or another subject.
- **Show answer** gives marking instructions mark by mark, a note on why the question is hard, and the other topics it uses.
- They work like the other questions of the book: space for working, Correct, Wrong and Revisit, search, the Failed list, the sketch pad and offline use.
- The text is in `tools/hard/` (see its README). `check.py` works out the answers of 126 parts again. Explanations and derivations have no such check: they were only read through. `tools/build-hard.mjs` draws the pictures in `hard/`, and with `--pdf` it writes the set as PDFs to print.

## 2026-12-23 (PR 64)

### A new book: Past Paper Style Questions

- **An eighth book on the home page has 600 new questions**: 210 for Maths, 190 for Physics and 200 for Mechanics, 10 for every topic of each subject. They were written for this site with AI, in the style of an exam. None is taken from a past paper, a textbook or another site, and the page and the footer say so.
- **The book opens on a list of topics**, numbered like the chapters of the textbook, with a switch between the three subjects. A topic opens the usual question page: the question as a picture, space for working, **Show answer** for the mark scheme, and Correct, Wrong or Revisit. The questions are also in the search box, the Failed list, the sketch pad and the pictures saved for offline use.
- They are counted by themselves. The number of past paper questions done, the topic statistics and the worksheet builder are unchanged.
- The questions are kept as text in `tools/style/` (see its README). `check.py` works out the answers again, 552 checks in all, and `tools/build-style.mjs` draws the pictures in `style/`. Explanations and derivations have no such check: they were only read through.

### The Maths Textbook opens in a new tab

- **Pressing the textbook on the home page opens the Zeta Maths ebook straight away**, in a new tab, on both copies. The Textbook page under Maths still lists the 26 chapters and their pages.
- The owner's own textbook pages from PR 59 are gone from the site. Files that were added there are still in the owner's Notes.

### The tutorial video

- It has a new part about Past Paper Style Questions, and shows the textbook as it is now. The whole video was drawn again.

## 2026-12-23 (PR 63)

### Flashcards from the owner's own cards, and a sketch pad under every card, on the owner copy only

- **A sketch pad is under the card while studying.** The sketch stays when the card turns over, so it can be compared with the answer. It is rough paper: the next card starts with a clean page (Undo brings the last one back) and nothing is saved. It is the question page's pad (`inkPad`), with `roughPaper()` in place of the student's saved working.
- **The answer buttons are Know, Skip and Don’t know** (keys 1, 2 and 3), in place of Again, Hard, Good and Easy. A card marked Don’t know comes round again in the session. A skipped card is not counted and is there again next time.
- **29 new Physics cards** from the owner's handwritten ones: the definitions of angular motion, torque and magnetic induction, Millikan's experiment in two steps, how magnets are made and unmade, the least speed and height for a loop, and more. Mechanics shares the four about circular motion.
- **A card for every unit in the Physics relationships** (29 cards in Units, prefixes and scientific notation), one quantity or pair to a card, with how to work a forgotten unit out from its formula. Units printed on the data sheet get no card of their own.
- **Field sketches are one or two to a card** where they were three, with new ones for the Earth's field, opposite poles, unequal masses, and dots and crosses.

## 2026-12-23 (PR 62)

### The ebook's access code is off the site

- The Textbook tab no longer shows the school's access code for the Zeta Maths ebook, on either copy. It says that the ebook asks for one. The code is also out of the page source, because the repository and the site are public. It was painted out of the tutorial video too (108 to 110 seconds). It is still in the repository's older commits.

## 2026-12-23 (PR 61)

### A tutorial video, shown once to everyone

- **A video of about three minutes shows how to use every part of the site**: the home page, search, past papers, answering a question, the timer and formula sheet, Questions by Topic, the textbook, the worksheet builder, the sketch pad, Notes, Tracker, Failed, accounts and using the site on a phone. It has no sound; everything is written on the screen.
- **It opens by itself, once.** Closing it is what is remembered, on that device, so it comes back only if the page is left with the video still open. The What's new window waits until the video is closed, and both wait for the entry password.
- **The Tutorial tab in the sidebar** has the video to watch again, with a list of its parts to jump to.
- Flashcards are not in the video, because only the owner copy has them.
- The video is made from the real site by `tools/tutorial/render.mjs`, so it can be drawn again when the site changes. See `tools/tutorial/README.md`.

## 2026-12-23 (PR 60)

### Every flashcard can be changed or deleted, on the owner copy only

- **Edit and Delete are on every card**, not only on the ones you wrote, in a topic's list and (Edit, with Delete inside it) while studying. A card with several examples is changed one example at a time, and one example or the whole card can be deleted.
- **Nothing is lost for good.** Deleted cards are listed at the bottom of their topic with a Put back button, and a changed card has Put back the original. A card you wrote yourself is still deleted for good.
- Changes are kept with the flashcard progress, in the browser and in the account (`edits` in the same `user_cards` document, so no SQL needs to be run). They are for the person who made them, and do not change the card for anybody else.

## 2026-12-23 (PR 59)

### Textbook chapters open inside the site, on the owner copy only

- **The owner can add their pages of the Zeta Maths textbook and read a chapter like a past paper** (`#maths/textbook/zeta-1` to `zeta-26` on `owner.html`): each page as a picture, the sketch pad under it with its own saved working, and Show answer. Pages are added as pictures or a PDF to each chapter (and to its answers), or as one PDF of the whole book, which is split by the book's page numbers.
- **No page of the book is in this repository or in any file of the site, and none may be added: the repository and both copies of the site are public.** The pages are files of the owner's account (category "Zeta Maths" in Notes), in the private `note-files` bucket, where the row rules of `supabase/notes-v2.sql` let only the login that added them read them. `owner.html` is a public address, so somebody else can open it, but they find no pages. Adding needs the marking service to say the login is the owner's.
- Nothing to set up: it uses the Notes storage and its limits (100 MB a file, 600 MB and 60 files in all).
- The student copy is unchanged: its Textbook tab still opens the ebook in a new tab.
- New `textbookPages.js` section; checks in `tests/textbook.test.mjs` and `tests/browser/textbook-ui.mjs`.

## 2026-12-23 (PR 58)

### Every sketching flashcard shows the sketch, on the owner copy only

- **Every card whose answer is a sketch, or says to draw one, now has it on the card.** 20 new sketches: sin x and cos x, the exact-value triangles, which way a velocity points, arguments of complex numbers, even and odd functions, |f(x)|, inverse functions, an example of a full curve sketch, a momentum diagram and a river crossing.
- The card asking for a sketch of tan x is gone, so the N5/Higher deck has 33 cards.

## 2026-12-23 (PR 57)

### 16 more N5/Higher flashcards, on the owner copy only

- **The N5/Higher deck goes from 18 cards to 34**, with the National 5 and Higher maths that Advanced Higher questions use without teaching it: the sine and cosine rules, completing the square, dividing polynomials, the discriminant, surds, perpendicular gradients, trig identities and equations, equations with e and ln, graphs of e^x, ln x and tan x, powers of x, and nature tables. Four of them have a sketch.
- There is a new topic, "Algebra and straight lines", and "Indices, solids and graphs" is now "Indices, shapes and graphs".

## 2026-12-23 (PR 56)

### Questions are no longer cut off on phones

- **The question picture fits the width of the card** on screens up to 40rem wide. It used to be 37rem wide and slide sideways inside the card, which hid both ends of every line. The line saying that pressing the picture enlarges it is shown there too.
- **The question card no longer clips its picture.** Safari on iPhone drew the rounded clip in the wrong place after the card had been slid, which left a black strip beside the question. The canvas has the rounded corners itself.

### Every question picture checked

- All 1,297 were looked at. **13 Physics pictures had a line of print sliced by the edge**, mostly the total marks: 2002 Q4, 2003 Q4 and Q5, 2004 Q12, 2005 Q1, 2008 Q7, 2010 Q4 and Q5, 2011 Q5, 2013 Q4 and Q13, 2014 (traditional) Q10, 2015 Q12. The missing print was put back from the papers (`EDGES` in `tools/pictures/recut_spec.py`).
- Two Mechanics pictures showed a sliver of what comes next (2009 A11, 2011 B1). It is trimmed off.
- `OFFLINE_VERSION` is 4: people who saved the site for offline use are asked to save it again.

## 2026-12-23 (PR 55)

### An N5/Higher deck of flashcards, on the owner copy only

- **A fourth deck, N5/Higher** (`#flashcards/n5-higher`), holds the 18 cards that are in none of the three Advanced Higher course specifications: 17 from Maths and one from Physics. They have left the Maths, Physics and Mechanics decks. The moved cards keep their ids, so progress on them is kept.
- Its topics are `BASICS_TOPICS` in the `flashcardsView.js` section. They have no papers or questions, so they are not in `DATA.topics`.

## 2026-12-23 (PR 52)

### Flashcards, on the owner copy only

- **Only `owner.html` shows them.** `CARDS_ON` in the `ownerMarker.js` section is true on the owner copy and false on the student one, which has no Flashcards tab, links, search results or What's new entry. Make it `true` (and add a What's new release) to give them to students.
- **624 ready-made cards** covering all 60 topics, grouped the same way as the questions. The Maths cards were remade from the owner's class notes and checked against handwritten notes and flashcards: they use f and g, leave out formulas that are on the formula sheet, and their examples change each time. The Mechanics cards were remade the same way, from the owner's notes, the course specification and past papers, with sketches of the forces, graphs and velocity triangles. Where Mechanics overlaps with Maths or Physics it uses the same cards, so one method is learned once and an answer counts in both subjects.
- **A Flashcards tab** (`#flashcards`): the three subjects, their topics, and every card of a topic. A card flips over and is marked Again, Hard, Good or Easy (keys: Space, 1 to 4, U to undo). Cards come back when they are due, never later than half the days left before that subject's exam. Own cards can be written in any topic.
- Progress is kept in the browser. **To keep it in the account, run `supabase/flashcards.sql` once** (`docs/accounts-setup.md`, section 3).
- Maths on the cards is drawn by KaTeX 0.16.47, copied into `vendor/`.
- New checks: `tests/flashcards.test.mjs`, `tests/browser/flashcards-ui.mjs`, `tests/sql/check-flashcards-sql.sh`.

## 2026-12-22 (PR 51)

### One sketch pad everywhere, with marking under it

- **Every pad has the same toolbar, foot and black page** (new `padBar.js` section): the question page, the Sketch tab, whiteboards, and the owner's PDFs in Notes. Tools: pen, highlighter, eraser, shapes, ruler, hand, five colours with 24 more and a hex code behind the sliders button, sizes, undo, redo, clear, finger drawing, paper, save as a picture, full screen. The choices (`boardPrefs`) are shared, so the pen follows from pad to pad. Extra buttons a pad needs (solution, shortcuts, formulae, add page) sit on a second row.
- **The question page gains** shapes, ruler, hand, more colours, full screen, Save as a picture and two-finger scrolling. **The Sketch tab and whiteboards gain** the highlighter (`hi`, key I) that was taken out before. New sheets start on lined paper.
- **Clear is one press and Undo brings it back** on every pad. The two-press Clear and the whiteboard's question are gone.
- **Old drawings are not changed.** Ink too dark for black is shown lighter (`screenInk`), and saved pictures and the pictures sent for marking are dark ink on white (`printInk`). PDF pages are shown light on dark.
- **Owner copy: Mark my working is under every pad.** On a question page it knows the question and sends its picture. On a whiteboard the question is typed. On a PDF it marks the page on show and sends that page. In full screen, Go to marking leads out to it. The student copy still has no marker.

## 2026-12-22 (PR 50)

### Working, question notes and daily counts follow the account
- **What syncs now**: the writing and the note under each question, the questions-per-day counts (and so the streak), and the last set opened. Marks, failed questions and the Notes tab already did.
- **Two devices**: a save names the revision it was made from, and a newer one on the account is joined with it stroke by stroke, so writing on both keeps both (`mergeWork` in the new `workSync.js` section).
- **Offline**: everything is kept in the browser first and sent when there is a connection. After logging out, the browser's copy goes once the account has it.
- **Working from before logging in** stays on the device. The home page and the question page ask whether to add it to the account.
- **Needs `supabase/working.sql` run once** (see `docs/accounts-setup.md`). Until then working stays on the device and the page says so.
- `tests/worksync.test.mjs`, `tests/browser/sync-ui.mjs` and `tests/sql/check-working-sql.sh` cover it.

## 2026-12-22 (PR 46)

### The site rebuilt to look like the owner's reference video

- **Home is a shelf of seven books** (`BOOKS` and `bookShelf()` in the new `library.js` section): past papers and topics for each subject, and the Maths textbook. The book that is out is lit, its details sit under the shelf, and the light behind the page (`--glow`, `--glow-x`) moves to it in its colour. Opening a book flies it to the middle and swings the cover open before its page appears; people who ask for reduced motion go straight there. On a touch screen the first press takes a book out and the second opens it.
- **The covers are the site's own drawings**: `tools/build-art.mjs` makes seven faceted 3D models and writes `art/*.jpg`. `sw.js` saves `art/` on first use.
- **Under the shelf**: Today (what is left of the next exam's questions, shared over the days until it), the three exam dates, questions done, accuracy, streak, to redo, the last 14 days, the topics that need work, and the whole library as cards. The daily quote, which PR 44 had dropped, is back.
- **A question page** (`practice.js`, `#maths/practice/<paper or topic id>/<question>`): number strip, question picture, writing space, Correct / Wrong / Revisit, a note, the marking instructions, and a side panel with the counts and neighbouring sets. Marks use the existing lists, so they follow the account: Correct is the done tick, Wrong is the tick and the Failed list, Revisit is the Failed list alone. Working and notes are kept in this browser only (IndexedDB `ah-practice-v1`), as is the count of questions per day (`ah-activity-v1`).
- **A page for each paper** (`#maths/papers/<paper id>`): its front page, links, difficulty and questions. **This changes what pressing a paper does**: it used to open the PDF at once; now the PDF is the Question paper button on that page.
- **Past papers, topics, textbook chapters and extra questions are grids of ring cards** under a header card. The past paper shelf from PR 41 is gone; the real front pages are now the thumbnails.
- **The sidebar** lists the tools first, then each subject with its topics and how much of it is done. It can be hidden. **Every page has one top bar** with back, breadcrumb, timer and a search over topics, papers and all the question summaries. On a phone the header is two rows instead of three.
- Pictures of questions and marking instructions are shown light on dark (a CSS filter; the enlarged view is as printed).
- `tests/browser/library-ui.mjs` covers all of this.

## 2026-12-22 (PR 47)

### The marking scheme audit, finished
Every marking scheme from 2001 to 2026 was read beside its question in all three subjects, and compared with the official PDF where one could be downloaded.
- **Wrong solutions replaced.** Mechanics 2007 A4, A10 and A11 had wrong answers; they now come from the paper's linked worked solutions. Maths 2023 (both papers) showed an older draft of the marking instructions; it now shows the current one.
- **Marking pictures recut** where something was missing: Physics 2001 and 2002 (all), 2003 Q1, 2004 Q7, 2013 (both), 2014 Q7, 2016 Q16; Maths 2002 A6 and 2011 Q10; Mechanics 2004 C1 to C9 and the 2015 specimen Q11 and Q12. Four pictures ran on into the next question (Physics 2012 Q9, 2015 Q9, Mechanics 2010 B4, 2013 B3).
- **Garbled symbols** in Physics 2014 (both) and 2015 (Revised) marking are drawn properly (`tools/marking/fix_symbol_font.py`).
- **Question pictures.** Mechanics 2014, 2015, 2018, 2019, 2021, 2023, 2024 and 2026 had lost the marks in the right margin; they are cut again. In 19 other papers the top of a formula, or the word Marks, sat at the foot of the question before.
- **Misprints in the originals** are pointed out above the picture (`MARKING_NOTES`), and so are five lines cut off in our copy of Mechanics 2006.
- **Marks** filled in for Physics 2013 and 2015 (Revised). **Ten question descriptions** corrected; Mechanics 2023 Q7 and 2024 Q6 moved to the differentiation topic. Notes on Mechanics 2005 to 2007 corrected.
- **Not compared with an original**: Mechanics 2005 and 2006, whose SQA file is no longer online. They were read through instead.
- `tools/pictures/recut.py` and `recut_spec.py` record every picture cut by hand. `OFFLINE_VERSION` is 3, so saved copies refresh.

## 2026-12-22 (PR 45)

### Fixes from a check of every page and every outside link
- **A second copy when a paper's site is down.** `blogs.glowscotland.org.uk`, which holds 22 Physics papers and Maths 2017 to 2019, was down for maintenance, so none of them opened. The data already listed copies on other sites (`paper.extraLinks`) that nothing showed. The reader now has a "Try the copy on ..." button (`otherCopy`, `useOtherCopy`) wherever there is one. Copies for Physics 2013 to 2015 were added from jabchem.org.uk, so every paper on the Glow site now has one.
- **The last 26 covers.** `tools/build-covers.mjs` falls back to the same copies, so all 91 papers now show their own front page.
- **Two dead course report links removed**: Maths 2023 and Physics 2023 now answer 404 on sqa.org.uk.
- **Formula sheets on phones and tablets** are drawn by the site's own page-by-page reader instead of Google's viewer, so they scroll, and work offline once opened. The Formula List page does the same.
- **Back closes an open paper** (and any other window) instead of changing the page underneath it.
- **Keyboard and screen readers.** After changing page the focus goes to the new page instead of being lost. Up and Down move along the sidebar. Sketch, Notes, Tracker, Failed and What's new have a main heading (`h1`) like the other pages.
- **The Maths page's Textbook card** says 26 chapters in a new tab; it said 21, opened on this site. `#physics/textbook` and `#mechanics/textbook` go to the subject's page instead of showing past papers under the name Textbook.
- **A page left open overnight** draws its countdowns and Daily Question again the next day.
- **Covers are kept for offline use** once they have been seen (`sw.js`).

### Workflow
- **Tests run on every pull request** (`.github/workflows/tests.yml`): the plain checks, the Worker's checks and the browser checks. Until now they ran only when someone remembered to.
- **DATA in `index.html` is one line for each paper** instead of one line of 338 KB, so changes to different papers no longer conflict and a diff can be read. `tools/site-data.mjs` reads and writes it; the tools and tests use it.
- New checks: `tests/data.test.mjs` and `tests/browser/site-ui.mjs`.

## 2026-12-22 (PR 44)

### A sidebar-and-dashboard redesign to match the reference app

This is the full redesign PR 41 and PR 43 said was still out of scope: the site now follows the layout of the reference revision app in the request (a persistent left sidebar and a dashboard home), while staying the same single-file vanilla-JS app.

- **A dashboard home page.** `homeView()` was rebuilt from the old hero-and-subjects page into a dashboard: a greeting that reads the time of day and, when signed in, the student's first name out of their email local part (`greetName`, e.g. `andrew.science@…` → "Andrew", `nights1342@…` → "Nights"), a countdown chip to the nearest upcoming exam, the three subjects as library cards, a "Jump back in" row of quick links (sketch pad, notes, tracker, worksheet maker) and a "Key dates" list of every exam date. The greeting is live: sign-in can resolve after the home first paints, so it follows a new module-level `accountStateHub` (fed from the account bar's `onAccount`) and repaints until the home leaves the page, then unsubscribes.
- **A left sidebar on a computer.** A new `@media (min-width: 861px)` block turns the top bar into a fixed sidebar down the left (`body` gains a left padding; `.site-header` becomes a fixed full-height column; the tabs stack as pills with the open one filled in; the account bar pins to the bottom; the exam timer chip shifts right to clear it). Below 861px nothing changes — phones and tablets keep the horizontal top bar exactly as before, so the mobile layout is untouched. The old `@media (min-width: 721px)` top-bar rules are now scoped to `721–860px` so they do not fight the sidebar.
- **Each subject keeps its existing overview**, now sitting beside the sidebar with its breadcrumb and the Timer/Formulae chips.
- **The whiteboard keeps enough width.** The sidebar narrows the content column, which narrowed the in-page board. The drawing checks are calibrated to the old width, and the ruler's start-snap (`RULER_SNAP`, a fraction of the board's width) began catching a stroke that was meant to start clear of it, because a fixed pixel offset is a larger fraction of a narrower board. The notes list pane was trimmed from `21rem` to `18rem` max so the board stays above ~620px wide, and both canvas `resize()` functions now floor the backing-resolution multiplier at 1.75 so a narrower board still draws crisp, opaque strokes. In full screen the board and sketch roots now hide the fixed sidebar (`html.board-full .site-header`, `html.pad-full .site-header`) so it cannot sit over the drawing surface and swallow the pen.
- **What's new 1.20** says so, in plain words, for students.

## 2026-12-22 (PR 43)

### Fixes to the past-paper shelf and the Maths textbook, and a wider dark theme
- **Pressing a book now opens the paper.** PR 41's past-paper covers only revealed a details card underneath the shelf; a press now also opens the question paper in the reader straight away (`bookCover`'s own click handler, not just the shared `onSelect` that updates the detail card and the selected-book outline).
- **The Maths textbook has its real chapters.** The Zeta Maths Advanced Higher ebook sits behind an access code; reading it with that code (its table of contents is plain metadata, not the book's own paid page images, which were left alone) gave its true 26 chapters and the page each starts on, now hardcoded as `ZETA_CHAPTERS` and shown instead of PR 41's stand-in (the course's own topics). It also turned out the ebook cannot open inside this page at all: Zeta's server sends `X-Frame-Options: SAMEORIGIN` on every page, which is the browser itself refusing to show that page in anyone else's frame, this site's included; there is no client-side way around a header set by the other site, so the cover now opens the real book in a new tab (`window.open`, after the same hinge animation) instead of this site's own framed reader, and the page says so plainly rather than silently trying and failing.
- **A darker, more consistent theme across the whole site, home page included.** A fixed, subtle glow (`body::before`) now sits behind every page rather than only the banners, the same on every page (not tinted by whichever subject's colour is open, so the backdrop itself stays one consistent near-black); buttons are pill-shaped, with primary buttons getting a soft gradient and glow in the page's own accent colour; the hover ring around a past-paper cover is brighter and crisper. This was a direct follow-up to a report that the shelf didn't look like the reference app's screenshots closely enough; a full redesign to that app's own layout (a persistent sidebar, a dashboard with streaks and a heatmap) is still out of scope, as PR 41 said.
- **A book's cover is now its own paper's own front page.** New `tools/build-covers.mjs` fetches each paper's own question-paper file (the same one its cover already links to and this site already shows in full through the reader) and rasterises page 1 to a small JPEG with `pdftoppm`, writing `covers/<id>.jpg` and the matching `coverPath` onto that paper in `index.html`'s own data. `bookCover()` draws it under a dark top-and-bottom scrim so the year, label and status dot stay readable, over whichever real page the scan turns out to be; a paper with no `coverPath` (not yet rendered, or its file could not be fetched) keeps PR 41's plain subject-coloured cover exactly as before, so nothing regresses. 65 of 91 papers have their real cover; the other 26 all sit on one archive site that is down for maintenance at the time of this change, and will pick up their cover the next time this script runs once it is back. The Zeta Maths textbook's own paid page images were not touched for this or anything else here, only its table of contents, as PR 43's own entry above already explains.
- **What's new 1.18 and 1.19** say so, in plain words, for students.

## 2026-12-22 (PR 41)

### Past papers, the new Textbook tab, and a visual pass over the site
- **Past papers are now a shelf of book covers, not a list.** `papersPanel` (shared by all three subjects) groups each subject's papers by year ("sitting") and draws one `.book` button per paper: a gradient cover coloured and patterned by subject, with the year, paper label, a status dot (official/archive/modified/specimen/exemplar) and the marks on its face. Hovering or focusing a cover lifts it forward with a glow and dims every other cover on the page (`wireShelfHover`, two listeners on the shelf's wrapper rather than one per book). Pressing a cover (it is a real button, so Tab and Enter/Space reach it) opens that paper's full detail underneath the shelf: the question paper, marking instructions, course report, badges and difficulty note, the same content the old row had. A header card above the shelf (`.coll-head`) shows a cover thumbnail, the paper count and year span, and a circular progress ring (new `progressRing()` helper) for how many papers are tagged. The year range, source and difficulty filters still work exactly as before and rebuild the shelf.
- **Maths has a new Textbook tab (`#maths/textbook`), Maths only.** A 3D cover (`.book-cover-3d`) for the Zeta Maths textbook opens with a book-opening (hinge rotation) animation on the first press, then loads the ebook inside the site's existing reader (the same one every past paper and PDF uses). The ebook is password-protected and on another site, so a script here cannot fill its password box across origins; the password is shown on the page instead, to type once the book has opened. Below it, "Chapters" reuses the existing `topicGrid()` function (the same one Questions by Topic renders) inside a `.chapter-list` wrapper that numbers the cards with a CSS counter: the real table of contents is behind the ebook's password and could not be read to build a true chapter/exercise breakdown, so the course's own units and topics stand in as chapters, and each links straight to that topic's tagged exam questions.
- **A visual pass over the rest of the site.** A shared pair of easing variables (`--ease-out`, `--ease-spring`); `.course-card`, `.hub-card` and `.topic-card` lift and glow on hover instead of only nudging up a few pixels; subject banners get a layered radial-gradient glow in their corners; a section's `.page` fades in (opacity only — a translate here would make `.page` a containing block for the full-screen sketch pad's `position: fixed`, which broke it in testing and is the reason this is opacity, not a slide). A new `.status-dot` and `progressRing()` are reusable wherever a small status colour or a circular stat is wanted next.
- **What's new 1.17** says so, in plain words, for students. (Bumped from 1.16 to 1.17 on merge: PR 40 took 1.16 first.)
- **Not attempted here:** a full dashboard (streaks, accuracy, a "needs work" panel, a day-by-day heatmap) and a drawing/annotation layer built into the question view — the site already has a tracker and a sketch pad that cover similar ground, and folding them together is a bigger separate change than a visual redesign.

## 2026-12-22 (PR 40)

### Mechanics (Question of the day, and everywhere a question is shown)
- **Mechanics questions from the old pure-maths elective section are now labelled.** A student reported a mechanics question's marking scheme that read exactly like a maths marking scheme. It wasn't a wrong file: several old "Applied Mathematics (Mechanics)" papers (2005–2015, plus 2004 under different letters) bundle a compulsory mechanics section with a pure-maths elective section that has no mechanics content at all (differentiation, integration, differential equations, and so on). `tools/marking/spec.py` and every marking-instruction source file were checked, subject and year, against the paper they belong to; nothing is mismatched. The actual trigger was traced to Question of the day, which is deterministic per calendar date: several recent days' picks for Mechanics (16, 17 and 18 December 2026) landed on exactly these elective questions.
- **New function `isMathsElective(p, q)`** in `index.html`: true for a Mechanics question numbered `B…` or `D…` (2004's elective letter). `questionHead` now shows a small "Maths elective" badge next to those questions, alongside the existing "Modified paper" badge. `questionHead` is shared by every place a question renders (search results, Question of the day, the failed-questions tracker, the sketch pad), so the label appears everywhere, not only on the daily card.
- What's new 1.16.

## 2026-12-13 (PR 39)

### Whiteboards and the sketch pad (the scroll bar beside them)
- **Dragging the scroll bar is slower.** Before, the thumb always stayed under the finger, so the sheet moved by (sheet height / bar height) pixels for every pixel of finger: about 2 on a new sheet but 6 or more once the sheet has grown, which flung it past. Now a drag moves the sheet half of that (`SIDE_SCROLL.dragGain`, 0.5), but never less than the finger moves it (`SIDE_SCROLL.minSpeed`, 1), so it is not sluggish, and never more than the thumb following the finger, so a sheet barely longer than the bar behaves as before. Tapping the bar still jumps straight to the place tapped, so a long way is one tap and the last bit is a drag. Wheel and keys are unchanged. The new function is `sideSpeed` in `sideScroll.js`. Both numbers are guesses that have not been tried on a tablet: raise `dragGain` for a faster bar, lower it for a slower one.
- **The scroll bar is locked to fingers and palms while someone is writing.** "Writing" is a stroke, shape or ruler move in progress (any pointer), or a stylus seen over the pad in the last second (`SIDE_SCROLL.penTailMs`, 1000): a hovering stylus counts, so a palm that lands on the bar between two strokes is turned away too. The stylus and the mouse can always use the bar, and so can the keys. A finger that is already sliding the thumb is let go of when the stylus appears. A turned-away finger makes the bar fade for 0.6 seconds (`is-locked`) so it does not look broken. The Hand tool and two-finger scrolling are not "writing", so they do not lock the bar. New functions `sideLocked` and `sideAllows`, and `createSideScroll(scroller, label, { holding })` returns `stylusSeen()`; both pads call it from the place that already notices the stylus (`penNoticed` in the sketch pad, `penSeen` in the whiteboard).

### Home page
- **New daily quotes.** The 30 study tips and signed quotes are replaced by the nine lines the owner chose, and only those: a quote comes round again after 9 days. Spelling and punctuation are corrected (full stops added, "then" changed to "than" in *It's better to shoot and miss than to let time run out and wonder what if*, curly apostrophes), and none is signed. The list is `DAILY_QUOTES` in `siteConfig.js`; `tests/site.test.mjs` now checks that it is exactly those nine, word for word, that every line starts with a capital and ends with a full stop, question mark or exclamation mark, that none is longer than 90 characters, and that none repeats.

### What's new
- Release 1.15 (three points).

## 2026-12-13 (PR 38)

### Notes (nothing changes on the site for students)
- **How the 12 files taken out in PR 37 were confirmed to be past paper material.** The check was made after the merge, by reading each removed file from the repository history and comparing it with the past paper questions the site already tags (the summaries in `index.html`, 2001 to 2026). It matches by topic and wording; it was not compared with the official PDFs, which could not be reached from the machine that did the work.
  - **Mechanics Homework 7:** the cover reads *2003 Advanced Higher, Section E (Mechanics 1)*, the pages carry the paper's own code (`[X100/701]`) and page numbers, and the last page says *end of question paper*.
  - **Maths, complex numbers booklet:** question 2 is the 2005 paper's question 9 (`z + 2i z̄ = 8 + 7i`), question 4 is 2004 question 4 (`z³ + 3z² − 5z + 25 = 0`) and question 7 is 2007 question 3 (`z³ − 18z + 108 = 0`).
  - **Maths, binomial theorem booklet:** question 3 is 2007 question 1 (expand to the form `ax⁴ + bx² + c + d/x² + e/x⁴`).
  - **Physics Rotational Motion & Astrophysics sheets** (each headed *Past Paper Homework*): Homework 2's grinder is 2004 question 3, Homework 3's yo-yo is 2004 question 2 and its disc on a rotational motion sensor is 2006 question 2, and Homework 6's Hertzsprung-Russell, black-body and Schwarzschild questions are 2017 question 6 and 2015 question 5.

## 2026-12-13 (PR 37)

### Extra Questions (past papers taken out)
- **Past papers and sets made of past paper questions are out of Extra Questions.** Every PDF was checked (its text where it has any, its cover page where it is a scan). Twelve files are removed from the site, from the repository's `extra/` folder and from the manifests: the sheet and the handwritten solutions are removed together.
  - **Mechanics: Homework 7** (2 files). The sheet was a scan of the 2003 Advanced Higher paper, Section E (Mechanics 1), questions E1 to E5. Mechanics now has 41 PDFs in 9 categories (*Mixed homework* holds 7).
  - **Physics: Homework 1, 2, 3 and 6 of Rotational Motion & Astrophysics** (8 files). Each sheet's own heading says *Past Paper Homework*. The four topics they sat in (kinematic relationships, angular motion, rotational dynamics, astrophysics) are gone from the Physics page, which now has 29 PDFs in 13 categories. Gravitation and general relativity stay under that heading.
  - **Maths: Binomial theorem and Complex numbers, "older SQA questions"** (2 files, 1 each). Their covers say *Older SQA Questions*. Maths now has 117 PDFs, still in 16 categories.
- **What stays, and why.** The Clelland prelim mock papers (their own pages say the questions were written for Clelland Maths and only modelled on past paper questions), the practice papers, the other homework sets, the booklets and the question bank. Several homework sheets reuse questions from past papers inside a teacher's own sheet, which cannot be told apart file by file, so they were left. Physics *Open-ended questions: support materials* is an SQA support document (not a past paper), so it stays too.
- **What's new 1.14** says so. The original files are still in the PR 35 and PR 36 history if they are ever needed.

## 2026-12-13 (PR 36)

### Extra Questions (Mechanics)
- **43 mechanics PDFs, sorted into 9 categories.** Extra Questions on the Mechanics page now opens a page of categories under four headings. The first three are the course units the topic list uses: *Forces, energy and momentum* (friction and inclined planes; impulse, momentum and collisions; work, power and energy), *Straight line, periodic and parabolic motion* (motion in a line, relative motion and projectiles; circular motion and gravitation; simple harmonic motion) and *Mathematical techniques for mechanics* (differentiation and partial fractions). The last heading, *Question bank and mixed homework*, holds the question bank and the mixed homework.
- **The question bank.** *Mechanics question bank (Q1–138, final answers at the back)* is one PDF with 19 topic sections, so it cannot be filed by topic. It is *Questions with answers* (its last four pages list the final answers). The five handwritten solution scans sit beside it as *Worked solutions*, each titled with the question numbers it covers and the bank's own topic names (Q1–27, Q28–39, Q40–80, Q81–124, Q125–138). Their first and last pages were checked against those ranges.
- **Homework sets are filed by the topic they mostly cover, and every title says what is in the set.** The 19 sheets are short mixed papers, so the set's title lists its topics. Each sheet is next to its handwritten solutions under one title. Homework 16 has no solutions in the folder, so it is *Questions only*. Homework 15 is pure differentiation and partial fractions. Homework 7 is a scan of the 2003 Advanced Higher paper, Section E (Mechanics 1), questions E1 to E5, and its title says so; Homework 17 to 19 mix integration or differentiation with mechanics. The mixed sets (7, 16, 17, 18, 19) are under *Mixed homework*.
- **File names did not match what was inside, so every file was opened and checked.** For example `homework1.pdf` is the solutions to Homework 1 and `homework1 (1).pdf` its questions, `homework7.pdf` has no Homework 7 cover, and `homework14_solutions.pdf` is headed just "Homework 14". Each file went where its content says. The site's file names come from the titles, not from the folder's names.
- **Left out: `Question generator.txt`.** It is not a PDF; it holds one link to an outside question generator website. Nothing was fetched from it and it is not on the site.
- **Opens like the maths and physics PDFs.** Full-screen reader, browser viewer or page by page, the mechanics formula sheet and the timer at hand. Not in the topic finder, the worksheet maker, the statistics or the topic counts. All 43 PDFs are the files that were given, byte for byte (each file's checksum is in `tools/extra/mechanics.json`, checked by the tests). Release 1.13 in What's new.
- **Note.** The footer says the PDFs under Extra Questions are not produced by Qualifications Scotland. Homework 7's question sheet is a scan of a Qualifications Scotland (SQA) paper from 2003, used as a homework set by its teacher.

## 2026-12-13 (PR 35)

### Extra Questions
- **The footer credits the authors of the Extra Questions PDFs.** It already credited Qualifications Scotland for the past papers. A new line says the PDFs under Extra Questions are not produced by Qualifications Scotland and that each one is the work of its own author.
- **The Extra Questions page no longer says the PDFs are kept as they came in.** One physics file was a Word document that had to be converted to PDF, so the page now just says they are extra practice questions as PDFs, separate from Questions by Topic.

## 2026-12-13 (PR 34)

### Extra Questions (Physics)
- **37 physics PDFs, sorted into 17 categories.** Extra Questions on the Physics page now opens a page of categories under four headings: *Rotational motion and astrophysics* (kinematic relationships, angular motion, rotational dynamics, gravitation, general relativity, astrophysics), *Quanta and waves* (introduction to quantum theory, particles from space, simple harmonic motion, waves, interference, polarisation), *Electromagnetism* (electric fields, magnetic fields, capacitors and inductors) and *Booklets and revision*. The headings are spelled as the topic list spells them.
- **Each homework sits next to its answers.** A topic holds the homework sheet (*Questions only*) and its handwritten solutions (*Worked solutions*). The gravitation homework's answers are a printed marking scheme, so they say *Marking instructions*, a new label next to the other four. The booklets category holds the three unit tutorial booklets with solutions (*Questions with answers*), the Unit 2 homework booklet, and *Tutorial questions (2024)* for all three units, which ends each section with numerical answers. The revision category holds the compendium of definitions and the open-ended questions support materials.
- **Opens like the maths PDFs.** Full-screen reader, browser viewer or page by page, the physics formula sheet and the timer at hand. Not in the topic finder, the worksheet maker, the statistics or the topic counts.
- **One file is a conversion.** *Open-ended questions: support materials* came as a Word document (`.doc`), which cannot open inside the site, so it was converted to a 44-page PDF with LibreOffice (the page count matches the Word file's). The other 36 PDFs are the originals byte for byte (each file's checksum is recorded). The manifest marks the converted one.
- **The wording on the Extra Questions page changed.** It no longer says the questions are "not from past papers" (some of the physics homework is past paper homework, as its own cover says). It now says they are kept as the PDFs they came in and are separate from Questions by Topic.

## 2026-12-13 (PR 33)

### Extra Questions (Maths)
- **The two Clelland prelim mock papers now say "Questions with answers".** They were labelled "Questions only", but each paper ends with a "Final answers" page (final answers only, not worked solutions), so they now show the same label as the other papers that carry answers. The two files are unchanged byte for byte; only their names (now ending `-qa.pdf`) and label changed.

## 2026-12-13 (PR 32)

### Extra Questions (Maths)
- **119 maths PDFs, sorted into 16 categories.** Extra Questions on the Maths page now opens a page of categories under four headings: *Calculus* (Differentiation, Integration, Differential equations), *Algebra, proof and number theory* (Partial fractions, Functions and graphs, Binomial theorem, Sequences and series, Maclaurin expansion, Number theory and proofs), *Matrices, vectors and complex numbers* (Gaussian elimination, Matrices, Vectors, Complex numbers) and *Mixed questions and practice papers* (Mixed unit practice, Practice papers, Prelim mock papers). The first three headings are the course units the topic list already uses. Each category lists its PDFs with what each one is (*Questions only*, *Questions with answers*, *Worked solutions* or *Notes and examples*), its length and its size. Each category has an address of its own, `#maths/extra/<category>`.
- **A PDF opens inside the site, as it is.** The files are the ones from the *Math EQ's* folder, byte for byte (nothing converted or compressed; each file's checksum is recorded). A PDF opens in the full-screen reader with the Timer and Formulae buttons, as a past paper does. Where the browser has its own PDF viewer it is used (with a *Read page by page* switch); where it has none (tablets, phones) the page-by-page reader draws it, so it scrolls and zooms with a finger instead of downloading. Google's viewer is never used for these. If a PDF cannot be fetched or is damaged, the reader says so and offers *Try again*.
- **Kept out of Questions by Topic.** The extra PDFs are not past paper questions: they are not in the topic finder, the worksheet maker, the statistics or the topic counts, and the Extra Questions page says so.
- **The how-it-works box on the sketch pad is hidden in full screen**, on a tablet or anywhere else, and is back when you leave full screen.
- Choices made on purpose: the *Math EQ's* folder held 120 files; one (`Proof, Logic & Number Theory (1).pdf`) is an exact copy of another, so 119 are on the site. Titles are written from each PDF's own cover page, and a title never says more than the cover does (a booklet's title names its first and last sections). Practice 1 to 9 ("mixed questions") are filed as *Mixed unit practice* because each mixes topics, with their handwritten worked solutions in the same PDF; the AH practice papers and the two Clelland prelim mocks are separate categories because that is how the folder had them. Physics and Mechanics have no extra questions yet and still say so.
- How it works: the PDFs are in `extra/<subject>/<category>/`, and the list the page shows is built into `index.html` (section `extraQuestions.js`) by `tools/build-extra.mjs` from `tools/extra/maths.json`, which records each file's original name, title, kind, pages, size and checksum. `tools/extra/README.md` says how to add a batch (Physics and Mechanics next). They are not in the offline copy (`sw.js` is unchanged), so they need a connection.
- The What's new tab has a release 1.11 for it.
- Tests: `tests/extra.test.mjs` (11 checks) and `tests/browser/extra-ui.mjs` (10 checks) are new, and `tests/browser/draw-ui.mjs` has a check for the how-it-works box (18 in all). Not tried on a real tablet.

## 2026-12-13 (PR 31)

### Whiteboards and the sketch pad
- **The sketch pad has the whiteboard's layout and tools.** Pen, Eraser, **Shapes** (line, arrow, rectangle, oval, triangle, with the length and angle or the two sides shown while dragging, and **Snap**), **Ruler** (move it, turn it by the round end, start a pen or shape on an edge and the line comes out straight along it; **Hide ruler**), Hand, **Paper** (plain, squared, lined), Finger input, Full screen, Undo, **Redo**, Clear, Save PNG, in the same groups and with the same names as the whiteboard's toolbar. What the pad had on top is still there: Show solution, Keyboard shortcuts, the Formulae and Data Sheet, the sheets for questions with the picture of the question, and the owner's marking card.
- **A colour grid instead of coloured circles, on both pads.** 24 squares in three rows of eight, and a box for a hex code: type six digits (with or without the `#`) and it is used at once, or three (`#f00`) and press Enter. A wrong code turns the box red and is put right when the box is left. The squares have one Tab stop and the arrow keys move inside the grid.
- **Keyboard shortcuts are kept.** `1` to `5` pick the first five squares (Black, Blue, Red, Green, Orange, the same colours as before); `P`, `E`, `H`, `S`, `F`, `[`, `]` and `Ctrl+Z` are as they were. New: `L` for Shapes (again for the next shape), `R` for the ruler (again to put it away), `Ctrl+Y` (and `Ctrl+Shift+Z`) for Redo. They show on their buttons and in the Keyboard shortcuts window, whose colour group is now called Colour. A shortcut someone chose themselves beats the starting shortcut of an action they never touched, so the new starting keys cannot take a key from anyone.
- **The highlighter is gone** from whiteboards. A whiteboard that already has highlighter strokes opens and shows them as before; there is just no tool to make new ones.
- **Save PNG on the sketch pad includes the paper** (squared or lined lines behind the ink). The images sent for marking are still the ink on white, with no paper and no ruler.
- Choices made on purpose: the ruler and the paper belong to one sheet (the free sketch and each question keep their own); Clear on the sketch pad still asks twice and cannot be undone (on the whiteboard it can); the sketch pad is still not saved anywhere.
- How it works: the sketch pad still keeps everything as strokes, so marking, Save PNG and the sheets are untouched. A shape is a straight-sided stroke (`shapePolyline`, flagged `straight` so it is drawn point to point, not smoothed), and one Undo takes a whole shape away. The ruler and the shape being drawn live on an overlay canvas above the ink, the paper on one below it. New in `index.html`: the section `colourPick.js` (`createColourPicker`, `blurTextEntry`), `DRAW_COLOURS` (replacing `BOARD_COLOURS`), `normaliseHex` and `shapePolyline` in `whiteboard.js`, `redo` and `canRedo` in `sketchHistory.js`, `shape`, `ruler` and `redo` in `sketchKeys.js`.
- The What's new tab has a release 1.10 for it, so every student sees it once when they next open the site.
- Tests: `tests/sketchhistory.test.mjs` (7 checks) and `tests/browser/draw-ui.mjs` (17 checks) are new; `tests/whiteboard.test.mjs` and `tests/sketchkeys.test.mjs` have new checks. Not tried on a real tablet or stylus, only in headless Chromium with mouse and touch pointer events.

## 2026-12-13 (PR 30)

### Owner copy
- **A PDF you write on stays one note.** Until now the first time you pressed *Write on this PDF* a second note, "<name> (annotated)", appeared in the list beside the PDF. Now the list shows only the PDF, with a *Written on* badge and the time of the latest change to the PDF or the writing, and opening it shows the PDF with your writing on it. The PDF's title, subject, unit and category are the note's own (under *Details*).
- **Show the original PDF** (beside *Delete*) shows the PDF alone, with the download; **Back to my writing** returns. **Delete** removes the PDF and the writing together and says so.
- How it works: the writing is still the whiteboard from PR 28, kept beside the PDF and linked by the board file's name, but the list no longer shows a board while the PDF it names is there (new `listedNotes` in the `whiteboard.js` section). A board whose PDF row has gone from the account is listed as a whiteboard again so its writing can be reached. Nothing in the database changed; the PDF's file is still never touched. The student copy lists everything as before.
- A board made by PR 28 (the "(annotated)" note you already have) is picked up as it is: it disappears from the list and its PDF shows *Written on*.
- Backstage only, so it is not in the What's new tab. Not tried on a real tablet.

## 2026-12-13 (PR 29)

### Whiteboards and the sketch pad
- **A scroll bar down the right-hand side of every whiteboard and of the sketch pad**, beside the drawing area and not on it, so a long page can be moved through with one finger instead of two. Drag the thumb, or press anywhere along the bar and the thumb jumps to the finger and follows it. It is wide enough for a finger (2.75 rem on a touch screen, 1.5 rem with a mouse), works in full screen, with the mouse wheel and with the keyboard (arrows, Page Up, Page Down, Home, End), and is a proper scroll bar for screen readers. The browser's own scroll bar on these pads is switched off, so there is only one.
- On a whiteboard written on a PDF the thumb shows exactly where you are in the PDF; on an ordinary whiteboard or the sketch pad, which keep lengthening as you scroll down, the thumb gets smaller as the page grows.
- The writing area is narrower by the width of the bar (2.75 rem on a touch screen). A whiteboard is saved as fractions of its width and the sketch pad scales the same way, so what is already drawn just scales to fit; nothing is cut off.
- The What's new tab has a release 1.9 for it, so every student sees it once when they next open the site.
- New code is the section `sideScroll.js` in `index.html` (`createSideScroll` and four plain functions for the maths), used by both pads. `tests/sidescroll.test.mjs` and `tests/browser/sidescroll-ui.mjs` are new. No database or Worker change.
- Not tried on a real tablet or stylus, only in headless Chromium with mouse and touch pointer events.

## 2026-12-13 (PR 28)

### Owner copy
- **Write on a PDF, and add pages to it.** Every PDF note in the owner copy has a **Write on this PDF** button. It opens a whiteboard whose paper is the PDF (its pages one under another), so the pens, shapes, ruler, undo and redo, and a stylus all work on the PDF itself. **Add page** puts a blank page at the end and **Insert page here** puts one after the page in view (writing on the pages below moves down with them); both can be undone. The paper choice in the toolbar is the paper of the new pages. A **Page X of N** counter shows where you are.
- The PDF itself is never changed. The writing is a second note, "<name> (annotated)", an ordinary whiteboard note that follows the account to every device; the button then reads **Open the annotated copy** and opens the same board on any device. The link is the board file's name (`pdf-<id of the PDF note>.json`), so no SQL had to be run and `supabase/notes-v2.sql` did not change.
- The board's file format is now version 2 when a PDF is behind it (`{"v":2,"paper":…,"pdf":{"note":…,"pages":[…]},"items":[…]}`); a plain whiteboard's file is byte for byte what it was. A page of the site opened before this update calls a version 2 file damaged until it is reloaded (it does not drop the PDF quietly). Limits for a PDF board: 500 pages, 12,000 strokes and shapes, 3 MB of drawing.
- A board whose PDF has been deleted still shows the writing, on blank sheets, and says so. The student copy has the same code but never shows the button (`OWNER_COPY`).
- `openPdfPages` in the PDF reader's section is a second way into PDF.js: page sizes first, then one page drawn on demand (at most five page pictures kept, two being drawn).
- Not in this change: downloading the PDF with the writing on it (next), zoom, deleting or moving a page, *Save PNG* on a PDF board (hidden). Not tried on a real tablet or stylus, only in headless Chromium with mouse and touch events.
- Backstage only, so it is not in the What's new tab.

## 2026-12-13 (PR 27)

### Notes
- **A PDF now opens inside the note on a tablet or phone.** Browsers that cannot show a PDF inside a page (Chrome on Android, and every browser on an iPhone or iPad) used to offer to download it every time the note was opened. They now get a built-in page-by-page reader: the pages one under another, a "Page 3 of 40" counter, + and - zoom buttons, and the Download button. Browsers that can show a PDF keep using their own viewer, with a *Read page by page* button to switch (and *Use the browser's viewer* to switch back). *Open in a new tab* is no longer offered where it can only download.
- **A file that is saved can no longer disappear from its note.** An older copy of the page (a tab left open from before the 100 MB limit) treated a file over 25 MB as "no file" and showed "This note has no file." although the file was in the account. File sizes are now only checked when a file is added, never when it is read back. A note whose file has not reached the page yet says so ("The file for this note has not reached this page yet...") and shows the file by itself when it arrives, instead of needing the note to be closed and opened again.
- The reader is PDF.js (Apache-2.0) copied into `vendor/pdfjs-6.5.438/`, loaded only when it is used, and kept by the service worker (`vendor/` joins `q/`, `m/` and `formulae/` there) so it works offline after the first use. Its folder name carries the version on purpose; see `vendor/pdfjs-6.5.438/README.md` to update it.
- The words in a PDF cannot be selected or searched in the reader (they are drawn as pictures); *Download the file* opens it in another app for that. Not tried on a real tablet or phone yet, only in headless Chromium.

## 2026-12-13 (PR 26)

### Owner copy
- **The owner can import much bigger PDFs into Notes: up to 100 MB each (was 25 MB), and 600 MB of files in all (was 100 MB).** Supabase's free plan allows only 50 MB for one upload, so a file over 25 MB is sent as parts of at most 24 MB and joined again when the note is opened; a 70 MB PDF is three parts. Nothing about this costs money. The import message and the usage line show the owner's numbers.
- Only the owner gets this. The owner copy asks the marking service who the signed-in account is, and only an answer of "owner" switches it on. The database holds everybody else to 25 MB and 100 MB in all, through a new table `note_owners` (empty until the owner is added by hand; the user id is not in this repository). Students, and the owner on a device with nobody logged in, are limited as before.
- `supabase/notes-v2.sql` changed (the owners table, the limits function, the per-file check now at 100 MB with the trigger holding everyone else to 25 MB). It has to be run again on the Supabase project, and the owner added once; see `docs/notes-setup.md`.
- Backstage only, so it is not in the What's new tab.

## 2026-12-13 (PR 25)

### Owner copy
- **The owner site has its own app icon**: the same document icon on a purple background (the students' icon stays dark navy). It is used for the browser tab, the logo in the header and on the entry-password page, the iPhone home screen and the Android install, so an installed "Summit Owner" app can be told apart at a glance from the students' app.
- `node tools/build-owner.mjs` points `owner.html` and `owner.webmanifest` at seven new `icons/owner-*` files, and `tools/make-icons.py` makes them (from `icons/owner-icon-source.png`; a new students' picture also remakes the owner one in purple; `--owner mine.png` uses a different picture). The students' files, page and manifest are unchanged.
- Backstage only, so it is not in the What's new tab. A phone that already has the owner site on its home screen keeps the old icon until the app is removed and added again.

## 2026-12-13 (PR 24)

### Site
- **The newest release opens in a window when the site is opened**, and stays until it is closed (Close button, Escape, or a tap outside it). Closing it is what makes the device remember that release (`ah-whatsnew-seen-v1` in the browser's storage, not in the account), so reloading without closing shows it again, and the same release never shows twice. A newer release shows once more. With the entry password page in front, it waits until the password is accepted.
- The sentence at the bottom of the window tells people that every older change log is in the What's new tab, and links to it.
- Adding a release to `WHATS_NEW` now also announces it to every student the next time they open the site, so only add changes a student would notice.

## 2026-12-13 (PR 23)

### Site
- **A What's new tab**, the last tab in the bar (address `#whatsnew`), listing the main changes since the first release as versions 1.0 to 1.8, newest first, each with a date and bullet points. It only mentions what a student sees or does: nothing about the owner copy, the servers or the database. It is on both copies of the site.

## 2026-12-13 (PR 22)

### Notes
- **Whiteboards open in full screen**, like the sketch pad. A *Full screen* button in the toolbar fills the window and freezes the page behind it, so drawing with a pen or a finger no longer scrolls the page. Escape leaves it. On a touch screen a whiteboard opens in full screen by itself, until *Exit full screen* has been pressed once.
- **Large notes can be imported.** A text or Markdown file up to 5 MB is accepted (it was 2 MB). A text too long for one note is split into several notes in order ("Title (part 1 of 4)"), cut at a blank line where possible, and the import message says so.
- **Bigger limits**: a picture or PDF up to 25 MB (was 5 MB), 100 MB of files per student (was 50 MB), 100,000 characters in one note (was 50,000).
- Fixed: a whiteboard briefly went blank when the text under it appeared or changed.

### Marker (owner only)
- **The marker now works without paying for Claude.** It uses a free model running on Cloudflare (Workers AI) by default. The owner check is unchanged and still runs first on the server, so students still cannot use it, in either copy of the site.
- The marker card tells the owner that the free model is much smaller than Claude and that every correction should be checked.
- When Cloudflare's free daily allowance is used up, the card says so and that it comes back at midnight UTC.
- Claude can still be used by setting `MARKER_PROVIDER` back to `claude` and adding an `ANTHROPIC_API_KEY` secret (this costs money).

### Needs doing on the Supabase project
- Run `supabase/notes-v2.sql` again. It raises the bucket's file limit to 25 MB and the per-student total to 100 MB. Until then, files over the old 5 MB limit stay on the device they were made on.

### Not tested in the real thing
- The free marker against the real Workers AI, a 20 MB upload through the real Supabase Storage, and whiteboard full screen on a real phone or tablet. They are covered by tests with stand-ins, and `docs/notes-setup.md` and `worker/README.md` say what to check by hand.

## 2026-12-12

- **PR 21 — Notes and the owner-only marker.**
  - Notes: typed notes with preview, whiteboards (pen, highlighter, eraser, shapes, ruler, undo and redo, save as PNG), import of text, Markdown, pictures and PDFs, organising by subject, unit and category, saved to the student's account (Supabase) and kept on the device for offline use.
  - Two copies of the site: `index.html` for students, with no marker at all, and `owner.html` for the owner, generated from it by `node tools/build-owner.mjs`. The marker runs on the Worker, which checks the login against the owner's account.
- **PR 20** — The site is named Summit.
- **PR 19** — The site is pointed at the deployed Worker, and the entry password page is on.
- **PR 18** — Site name and icon setup, the daily quote, email confirmation on sign-up, the entry password, and a first Notes tab.
- **PR 17** — Worksheet solutions, sketch solutions and sketch shortcuts, and Mechanics worked solutions.

## 2026-12-11

- **PR 16** — Marking instructions for the older papers (88 of 91 papers).
- **PR 15** — Marking instructions under each question, and a launch fade instead of the welcome screen.
- **PR 14** — Install the site on a phone and use the pictures and formula sheets offline.
- **PR 13** — Tick questions as done, a paper timer, and the sketch pad opens in full screen on touch screens.
- **PR 12** — Opens on the home page, a plain white sketch pad, eraser size, and a finger-off page lock.
- **PR 11** — A formula button in the reader, one-click formulae, cleaner pages, and fixed question cut-outs (no sliced brackets, stray barcodes or half-cut first questions).
- **PR 10** — Formula List PDFs for Maths, Mechanics and Physics.
- **PR 9** — The owner-only AI Marker, with the login checked on the server and the Claude key held by the server. (On 2026-12-13 a free model became the default.)
- **PR 8** — Redesign: home, subject hubs, Questions by Topic and the Worksheet Builder.
- Fixes: PDFs scroll on phones in the in-site reader (PR 1), and the question of the day shows its picture (PR 2).

## 2026-12-10

- The first version of the study site, with question pictures for Maths, Mechanics and Physics, SQA PDFs opened through the in-site reader, and updated credit text.
- Removed questions on topics that are no longer in the course specifications, and showed only the sections that exist in the paper files for Maths 2001 and 2003 and Mechanics 2003.
