# Flashcards

Status: built from a one-line request ("a flashcard system") in the project handover. lo was told the approach in the thread but had not replied to it when it was built, so the choices below are proposals to review in the pull request, not approved decisions.

## Goals

- Ready-made cards for every topic of Maths, Physics and Mechanics, so a student can start at once, and cards of the student's own beside them.
- Each ready-made card says whether the formula is on the exam's formula sheet or has to be memorised.
- Cards come back when they are due, and always before that subject's exam.
- Works without a login, offline once opened, and by keyboard, mouse or touch.

## Approaches considered

1. **Ready-made cards and own cards, in the site, saved as one document per student (chosen).** One small table; two devices are joined card by card.
2. Own cards only. Much less to check, but an empty page on the first visit.
3. An export to Anki. Good scheduling for free, but it leaves the site, and most students would have to install something.

## How it works

- `flashcardData.js` holds the cards as text; its header explains the layout. `flashcards.js` has the rules and the store (no DOM). `flashcardsUi.js` has the pages.
- Routes: `#flashcards`, `#flashcards/<subject or topic>`, `#flashcards/study/<...>` (due cards, then up to 20 new ones), `#flashcards/all/<...>` (the whole deck, shuffled).
- Waits after a first answer: Again now, Hard 1 day, Good 3, Easy 7. After that the wait is multiplied by the card's ease (1.3 to 3), and is never more than half the days left before the exam.
- Maths is drawn by KaTeX (`vendor/katex-0.16.47/`), loaded when a card is first shown. Links and HTML are off, because students type cards.
- Storage: `ah-cards-v1` in the browser; `user_cards` in the account (`supabase/flashcards.sql`). Without that table the page says the cards are on this device only.

## How the cards were checked

Written from the three SQA course specifications. "Given" was compared with the formula sheets. Derivatives, integrals, expansions and worked examples were recomputed with sympy. All cards were read a second time. No teacher has checked them.

## Not now

Pictures on cards, sharing decks between students, Anki import and export, reminders.
