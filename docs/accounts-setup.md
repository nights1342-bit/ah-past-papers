# Accounts: what to switch on in Supabase

The site's logins, email confirmation and Notes all use the same Supabase project (the address and the public key are already in `index.html`).
Nothing here needs code changes. It is a list of settings to make in the Supabase dashboard, in order.

Menu names in the dashboard move around from time to time. The names in **bold** below are the setting names to look for; if a menu is not where it says, search the dashboard for the setting name.

## 1. Email confirmation when someone signs up

**Switched off on 31 December 2026, at the owner's request.** New students are logged in as soon as they create an account, with no code. The switch is **Authentication → Sign In / Providers → User Signups → Confirm email**.

What that means while it is off:

- Anyone can sign up with a made-up address, or with somebody else's.
- A student who mistypes their email cannot reset a forgotten password, because the reset link goes to the wrong address.
- An account made earlier and still waiting for verification stays that way: logging in to it shows the code screen.

The page handles both settings, so it needs no change either way. The rest of this section is for switching confirmation back on.

With confirmation on, the page asks the new student for a code sent to their email, and does not log them in until it is confirmed. The page cannot enforce that by itself, because the page is public. **Supabase enforces it**, and it only does so when this switch is on:

1. **Authentication → Sign In / Providers → User Signups → Confirm email: ON**, then **Save changes**.
   While this is off, Supabase logs people in at sign-up without checking the email, and the page can do nothing about it.
2. Leave **Email provider: enabled** and **Secure email change** as they are.

### The email text (important)

Supabase's standard email only contains a link. A link is fragile: many school and university mail systems open links automatically to scan them, which uses the link up before the student clicks it. A typed code does not have that problem, so the page asks for the code and the email must contain it.

**Authentication → Emails → Templates → Confirm sign up.** Subject: `Your confirmation code`. Replace the body with:

```html
<h2>Confirm your email</h2>
<p>Your confirmation code is:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Type it into the site to finish creating your account.</p>
<p>If you are on the same device you signed up on, you can instead <a href="{{ .ConfirmationURL }}">press here to confirm</a>.</p>
<p>If you did not sign up, ignore this email.</p>
```

`{{ .Token }}` is the code and `{{ .ConfirmationURL }}` is the link. The page handles both: a student can type the code, or come back through the link and be logged in.

Code length and lifetime are settings on the same Email page (**Email OTP Length**, **Email OTP Expiration**). The page accepts 6 to 10 digits, so either works; the standard values are 6 digits and one hour. If you change the lifetime, change nothing else: the page's messages say "has run out" without naming a time.

### Sending to real students needs your own mail service

This is the part most likely to catch you out. Supabase's built-in email sender is for trying things out: it only delivers to people who are members of your Supabase organisation, and allows only a couple of emails per hour. With it, a student who is not you will sign up and **never receive a code**.

1. Get SMTP details from a mail service (examples: Resend, Brevo, Postmark, Amazon SES; all have a free or cheap tier). You will need a sender address on a domain you control, and the service will ask you to add a few DNS records (SPF, DKIM) so the emails do not land in spam.
2. **Authentication → Emails → SMTP Settings → Enable custom SMTP**, then enter the host, port, username, password, sender address and a **sender name** (this is what students see as the sender, so it is a good place for the site's name).
3. After saving, Supabase raises the hourly email limit (to 30 an hour at the time of writing; the **Rate Limits** page lets you change it). Check that number against how many students might sign up at once, for example a whole class in the same lesson.

The page also waits 60 seconds between "send a new email" presses for the same address, which matches Supabase's own pause.

### Where the link takes them

**Authentication → URL Configuration.**

- **Site URL:** the address of the site, for example `https://nights1342-bit.github.io/<site-folder>/`.
- **Redirect URLs:** add the same address with `**` on the end, for example `https://nights1342-bit.github.io/<site-folder>/**`, and add your own test address if you test from a different one (for example `http://localhost:8000/**`).

If the address the student signed up from is not on this list, Supabase sends the link to the Site URL instead. If you rename the site's folder or add a custom domain (see `docs/site-name-and-url.md`), change these two settings at the same time.

### Accounts that already exist

Turning **Confirm email** on does not affect accounts that were already confirmed. Under **Authentication → Users**, anyone who shows as waiting for verification will now be asked for a code the next time they log in; the page shows the code screen with a button to send a new email.

## 2. The notes table

Notes for logged-in students live in their own table, separate from the tracker data.

1. Supabase dashboard → **SQL Editor → New query**.
2. Paste the whole of `supabase/notes.sql` and press **Run**. It is safe to run again.

What it sets up: one row per note, **row rules** so that each student can only read, change and delete their own rows (and a visitor who is not logged in can do nothing at all), size limits, and a cap of 1,000 notes per student.

Until this is done, the Notes tab still works: students' notes are saved on their device, and the page says in words that the account cannot store notes yet.

Whiteboards, imported pictures and PDFs, and units and categories need a second file, `supabase/notes-v2.sql`, run the same way after `notes.sql`. It is described, with the limits and the checks to do, in `docs/notes-setup.md`.

### Working, question notes and daily counts

Run `supabase/working.sql` the same way. It makes one table, `user_work`, with a row for each question a student has written on and one row for their daily counts and last set. Limits: 4 MB a question, 60 MB and 5,000 rows a student. Until it is run, working stays on the device and the question page says "Saved on this device".

## 3. The flashcards table

Flashcard progress, and cards a student writes, live in one more small table. For now only the owner copy of the site shows flashcards.

1. Supabase dashboard → **SQL Editor → New query**.
2. Paste the whole of `supabase/flashcards.sql` and press **Run**. It is safe to run again, and it does not touch the notes or the tracker.

What it sets up: one row per student, row rules so that each student can only reach their own row, and a size limit. The row goes when the login is deleted.

Until this is done, flashcards still work: progress, own cards and changes to the other cards are saved on the device, and the page says so in words. Whatever is on the device is sent to the account the first time the page is opened after the table exists.

To check it: log in, study a few cards, wait three seconds, and look in **Table Editor → user_cards** for one row with your user id. Open Flashcards on a second device with the same login; the same cards should count as known.

## 4. Check that it works

These are the checks I could not run for you. Do them once, in a private browser window so nothing is left over from your own login.

Checks 1 to 4 apply only while **Confirm email** is on. While it is off, signing up should log you in at once with no code.

1. **Confirmation.** Sign up with an email address that is not yours (a second address you own is fine). Expect an email with a 6-digit code within a minute or two. Check the spam folder as well; if there is nothing after five minutes, the mail service in section 1 is the first thing to look at (Supabase's **Logs → Auth** shows the send attempt and any error).
2. Before entering the code, try to log in with that email and password. Expect: not logged in, and the code screen appears.
3. Type the code. Expect: logged in, and a short "email address is confirmed" message.
4. **Wrong code.** Try `000000`. Expect: a plain refusal, still not logged in.
5. **Notes.** Open the Notes tab, write a note, wait three seconds. The banner should say the notes are saved to your account. In Supabase → **Table Editor → user_notes** there should be one row with your user id.
6. **Two devices.** Log in as the same student on a phone; the note should be there. Edit it on the phone, go back to the first device and reload the page, then open Notes: the new text should show.
7. **Privacy.** Log in as a second student. Expect: an empty Notes list. (The row rules in `notes.sql` are why. If this ever shows somebody else's notes, stop and tell me.)
8. **Deleting an account.** In the Account dialog, delete the test account. Then look in **Table Editor → user_notes**: that student's rows should be gone. They go automatically when the login is deleted. If your `delete_my_account` function only clears the tracker table and does not remove the login itself, add `delete from public.user_notes where user_id = auth.uid();` to it.

## Not covered here

- The `user_docs` table (the tracker's data) and the `delete_my_account` function were set up earlier, outside this repository, so their SQL is not in it. Notes do not depend on them being changed.
- Email confirmation was written from Supabase's documentation (`POST /auth/v1/verify` with the code, and `POST /auth/v1/resend`), not tried against your project. Step 1 and 3 of the checks above are where that gets tested for real.
