# MickeyRadio current work

## Private access
- [x] Require Google sign-in and permanently restrict access to the verified owner account.
- [x] Anonymous access blocked on all listening pages; worker endpoints still require their tokens; route and owner-verification tests pass.
- [ ] Owner must complete first Google sign-in; the real Google round trip is not testable without that account.


## Home PC audio worker
- [x] Secure, revocable worker token and atomic priority/lease/retry job API.
- [x] Private signed MP3 uploads and duplicate-safe completion.
- [x] Home-worker settings, episode states, Play now, automatic playback, and queue preloading; no cloud TTS.
- [x] API contract in docs/worker-api.md; 52 tests pass, including live transactional checks; real HTTP upload and automatic playback checked on a test listener.
- [ ] Publish this version and configure Relay Worker with the API URL and an owner-created token; actual home-PC Kokoro execution is not available in this sandbox.

## Personal content integrations
- [x] Gmail and Calendar: linked, live retrieval checked without printing content; owner-only access and private reviewable scripts.
- [x] Marietta, GA weather and Ars Technica headlines: live pulls and saved drafts checked in the app.
- [x] Telegram: linked shared bot; secure forwarding receiver, owner pairing and outbound sending prepared; existing MickeyNotes webhook preserved.
- [x] Privacy rules and integration screen: 26 tests pass; temporary listener denied personal content; unsigned forwarding denied; desktop/mobile checked.

## Waiting on owner or source projects
- [ ] Owner must sign in with mickmel@gmail.com through Google to pin private access; no owner app account exists yet.
- [ ] MickeyNotes must add read-only note/people sharing and durable Telegram forwarding; inspected source has only LinkedIn tracking tools.
- [ ] Chapter Walk must add read-only palace/chapter and existing-audio sharing; no supported retrieval API found.
- [ ] Ripple Recall must add read-only subscribed deck/due-review sharing; no supported retrieval API found.
- [ ] Verify shared Telegram pairing/sending/receiving after MickeyNotes forwarding is deployed; not exercised end-to-end yet.
- [ ] Verify source-draft narration in the owner's account after their Relay Worker connects; cloud narration is disabled.
- Integration contracts and exact forwarding instructions are in docs/content-integration-handoff.md.

## Deferred full-prompt features
- Durable scheduled generation, research automation and spending budgets.
- Expanded podcast subscriptions/discovery, saved drive templates, offline audio and native Android.
- Real-device installation and background playback validation.
