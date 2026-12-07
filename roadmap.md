# MickeyRadio current work

## Clip follow-along and saved moment
- [x] Approximate word highlighting tied to root playback and exact millisecond marker with jump control; eight tests and desktop/mobile browser fixtures passed. Real owner podcast alignment remains unverified; existing transcripts have no word timings.

## Whole-book Chapter Walk listening
- [x] Book picker with Normal/Deep, remembered chapter restart and missing-recording warnings.
- [x] Root-owned ordered book playback without adding/replacing manual queue entries, using podcast speed.
- [x] Owner-private Cloud book positions, regression tests and desktop/mobile fixture checks; real source audio duration reads passed.
- [ ] Real owner playback after publication (sandbox Google-owner sign-in was refused); separate Android book controls are not part of this web update.

## Single-recording drives and manual queue
- [x] Preparation and Play no longer add queue entries; shared drive selection leaves queue/cursor/progress untouched. Browser fixtures verified drive and Daily Mix preparation, station Play and explicit Add.
- [ ] Save each chosen drive as one recording (waiting for owner's choice: assemble existing audio or narrate one new program).
- [ ] Update Android and home-worker contracts as needed once the recording format is chosen.

## Shared web / Android drive
- [x] Shared owner-scoped selection and transactional non-takeover queue prepend; rolled-back Cloud verification checks passed.
- [x] Web button, listener route and contract; drive/listener regression and isolated browser checks passed, including same-writer queue refresh without interrupting audio.
- [ ] Publish and physical Android drive playback (requires owner device).

## Exact playback handoff
- [x] Atomic queue/current-track/source-millisecond saves with stale-device protection; transactional migration checks verified queue preservation, independent positions, backward seeks and rejection of the previous writer.
- [x] Private live web notifications and foreground refresh; save pause, seek, track changes and backgrounding, with five-second playing checkpoints.
- [x] Android handoff contract and 78 regression tests passed; two isolated browser sessions verified exact positions, queue order, foreground handoff, reload and returning to an earlier track.
- [ ] Publish/reload and verify real device/realtime delivery. Android must adopt the documented takeover/progress protocol in its own app; native source is not in this project.

## Queue preservation repair
- [x] All program-start controls prepend through the root player using the latest queue; 26 regression tests passed. Isolated browser checks exercised station playback, fallback drive, reload and explicit clearing.
- [x] Restored the four owner-confirmed podcasts and verified all four appear as Queued in the podcast inbox. Real Google-session playback could not be checked with the sandbox session.

## Android queue and audio-link signing
- [x] Owner-authenticated queue endpoint with queue ordering, unqueued current episode, stale/sample/foreign exclusion and the existing episode response format.
- [x] Shared batched six-hour audio signing with owner path validation; queue/signing and listener regression tests passed.
- [ ] Publish and check queue retrieval and playback on the physical Android client.

## Automatic web queue downloads
- [x] Automatically download queued audio to this browser, use local playback, and show download availability; no offline app-shell cache or Android changes.
- [x] Remove fully played downloads after seven days while protecting clipped episodes, selected audio and unplayed files; sign-out clears local downloads.
- [x] Unit tests and browser fixtures checked owner isolation, failed downloads, clip protection, seven-day cleanup, disconnected local playback, saved speed, navigation and sign-out clearing.
- [ ] Publish and check real publisher download permissions and installed-browser storage behavior on the owner's device.

## Daily 6 a.m. podcast checks
- [x] Secure DST-aware daily launch and per-subscription bounded dispatch, with duplicate prevention and existing curation preserved.
- [x] Timing/DST and ingestion regression tests passed; live Cloud checks covered daily task deduplication, owner isolation, invalid/expired/consumed credentials and lease completion. Managed credentials, off-window skipping and unauthenticated/unknown-token denial checked through the local routes. Daily managed schedule is active.
- [ ] Publish and observe the first real automatic 6 a.m. Eastern feed checks.

## Automatic 4 a.m. programming
- [x] Durable owner-only daily preparation with per-source leases, bounded follow-up and DST-aware managed schedule (four daily callbacks; only Eastern 4/4:15 does work); service-scoped preload jobs reuse the home worker.
- [x] Separate private saved daily mix and up-to-20-minute drive; real duration/speed budgets and event-driven audio readiness leave the active queue untouched.
- [x] Timing/owner/duplicate rule tests, live Cloud claim/budget/audio-refresh fixtures, managed schedule inspection, browser pending/ready/play/queue/mobile controls and actual anonymous/non-Google denial passed. Published-runtime waitUntil smoke check passed.
- [ ] Publish and observe the first real 4 a.m. run, home-worker completion and owner-session playback; schedule is active but its new callback needs publication.

## Chapter Walk retrieval
- [x] Owner-only book/palace/chapter browsing and existing-recording import/play/queue, with safe missing-audio states; live 66-book library, Mark chapter and normal/deep audio reads passed.
- [x] Replace outdated station and integration messages; privacy, deduplication, measured durations and passenger-safe exclusion tested. Browser fixtures exercised browsing, missing audio, import/play/queue, navigation retention and mobile layout; real anonymous/non-Google functions denied.
- [ ] Publish and import/play a real Chapter Walk recording in the owner’s Google session; the sandbox session correctly cannot pass the Google-only server gate.

## Private Android listener API
- [x] Station catalogue in registry order, empty/unknown stations and separate Podcasts group; device-scoped Cloud totals, filtered paging and unknown-ID denial. Live HTTP tests and backwards-compatibility/owner-isolation tests passed; Android contract updated. Physical car browsing awaits publication and the Android client's adoption of these endpoints.
- [x] Owner-only Chrome linking, separate hashed listener credentials, approved per-IP link limit and Settings unlink controls; browser fixtures and live Cloud revocation/code concurrency checks passed.
- [x] Owner-scoped browsing/progress/home-worker enqueue and bounded idempotent car/phone capture; no changes to worker API/tokens. Rule checks passed.
- [x] Durable MickeyNotes delivery and web statuses/retry; secure capture key saved and managed 15-minute schedule configured (production endpoint starts working after publication). Live Cloud delivery leases/backoff/24-hour checks passed.
- [x] Contract in docs/android-listener-api.md, rule/integration tests and desktop/mobile browser fixtures checked; secret hashes verified unreadable by browsers.
- [ ] Publish and test Chrome app handoff, real AAC car capture, Android Auto browsing/playback/progress and real note delivery on the owner’s physical Android device.

## Podcast player and listening clips
- [x] Browser-reader fallback for subscribe, refresh and refresh-all checked with the real Tech Talk Y'all feed and simulated private saves; snapshot identity/size/URL validation and actual unauthorized denial passed. Real owner save still requires publication and the owner's Google session.
- [x] Manual public RSS subscriptions; latest 10 episodes per new feed and bounded refresh, with a unified new/queued/archived inbox.
- [x] Private atomic archive-or-queue curation; drag reorder with native touch and keyboard alternatives checked in the browser.
- [x] One-tap source-time clips for all playable audio, private thoughts, exact replay and 15-second-before/30-second-after contextual replay; browser fixture confirmed 123.456-second marker and playback stopping.
- [x] Rule tests and real public Planet Money feed reading passed; anonymous/non-Google handlers denied, desktop/mobile fixture controls verified.
- [ ] Publish and check real subscription, curation persistence and publisher playback in the owner's confirmed Google session; sandbox credentials correctly cannot perform those private actions.

## Global voice notes
- [x] Root microphone shortcut, bounded in-app recording, owner-only transcription and durable private kept notes.
- [x] Native browser recorder and fixture capture flow checked on desktop/mobile; microphone-denied fallback and navigation retention passed. Real non-personal speech transcription passed. Cloud fixture persistence and same-ID retry verified; fixture removed. Anonymous/non-Google private calls denied.
- [x] Connect the published MickeyNotes create-only endpoint with its separate key; preserve private drafts and capture IDs on retries, keep the read-only connection unchanged, and verify production authentication without creating notes plus delivery/retry browser fixtures.
- [ ] Publish MickeyRadio and save a real note in the owner's Google session; sandbox identity is correctly refused by the private delivery handler.
- [ ] Native Android Auto capture remains future work, not delivered by the web microphone.

## Ripple Recall controls
- [x] Add owner-only subscribed-deck and due-content browsing with bounded pagination and text-only answers.
- [x] Real decks and due reads passed; read-only rules and anonymous/non-Google denial checked. Browser fixtures verified selection, answer disclosure, pagination, refresh and mobile layout.
- [ ] Owner's Google-session browsing check and publication remain pending; the sandbox session correctly cannot pass the Google-only gate.

## Real daily mix
- [x] Fix the reproduced published-runtime rejection of redirect:error across Calendar, weather, news, MickeyNotes and podcasts; manual mode and explicit redirect rejection verified in workerd, real Calendar/weather/news reads passed.
- [x] Owner approved publishing the verified request-mode fix; deployment requested.
- [ ] After deployment, full Google-owner daily mix and audio completion need the owner's live retry; testing sessions do not pass the Google-only gate.
- [x] Calendar and named meeting guests lead, weather follows, news capped to one headline; live Calendar and capped-news retrieval checked, 73 tests pass.
- [x] Automatically prepare private MickeyNotes context for up to four exact, unambiguous named Calendar guests; matching, missing outcomes, guest filtering and passenger-safe exclusion tested; real read-only people preparation checked. The next full mix still needs the owner's listening check.
- [x] Natural briefing formatting removes retrieval/publication timestamps and feed entities; useful appointment dates remain conversational. All 72 tests pass; corrected real headlines retrieved.
- [ ] Relay Worker has claimed the corrected technology remake; replacement completion and the owner's listening check remain pending.
- [x] Replace sample playback with fresh connected-source briefings, reuse each day's edition, and send audio jobs to Relay Worker; 69 tests pass and fixture controls checked.
- [x] Real technology briefing retrieved and queued; the owner's Relay Worker completed an 83-second MP3 in private storage.
- [x] Owner confirmed playback worked and Relay Worker audio sounded good; content formatting needed improvement.

## Private access
- [x] Require Google sign-in and permanently restrict access to the verified owner account.
- [x] Anonymous access blocked on all listening pages; worker endpoints still require their tokens; route and owner-verification tests pass.
- [x] Owner's confirmed Google identity and pinned access verified after their first sign-in.


## Home PC audio worker
- [x] Secure, revocable worker token and atomic priority/lease/retry job API.
- [x] Private signed MP3 uploads and duplicate-safe completion.
- [x] Home-worker settings, episode states, Play now, automatic playback, and queue preloading; no cloud TTS.
- [x] API contract in docs/worker-api.md; 52 tests pass, including live transactional checks; real HTTP upload and automatic playback checked on a test listener.
- [x] Owner connected Relay Worker; real home-PC Kokoro job claim, rendering, upload and completion verified with the daily technology briefing.

## Personal content integrations
- [x] MickeyNotes note/people search and detail controls, bounded pagination, private review-first drafts; real read-only calls and fixture browser flows checked.
- [x] Telegram webhook remains on MickeyNotes; signed/unsigned forwarding checked, single-use pairing and duplicate delivery covered by tests.
- [ ] Owner must try a real draft save in their Google session; sandbox sign-in is not a Google OAuth session and is correctly rejected. Real Telegram pairing/messages await owner sending `/radio` and a text message.
- [x] Gmail and Calendar: linked, live retrieval checked without printing content; owner-only access and private reviewable scripts.
- [x] Marietta, GA weather and Ars Technica headlines: live pulls and saved drafts checked in the app.
- [x] Telegram: linked shared bot; secure forwarding receiver, owner pairing and outbound sending prepared; existing MickeyNotes webhook preserved.
- [x] Privacy rules and integration screen: 26 tests pass; temporary listener denied personal content; unsigned forwarding denied; desktop/mobile checked.

## Waiting on owner or source projects
- [x] MickeyNotes sharing is deployed and its key is verified through the existing private connection.
- [x] Chapter Walk sharing is deployed; saved key and real library/recordings verified, retrieval and manual existing-audio playback connected. Real owner-session import awaits publication.
- [x] Ripple Recall sharing is published; private connection and read-only identity check verified.
- [ ] Verify shared Telegram pairing/sending/receiving after MickeyNotes forwarding is deployed; not exercised end-to-end yet.
- [ ] Verify source-draft narration in the owner's account after their Relay Worker connects; cloud narration is disabled.
- Integration contracts and exact forwarding instructions are in docs/content-integration-handoff.md.

## Deferred full-prompt features
- Durable scheduled generation, research automation and spending budgets.
- Expanded podcast subscriptions/discovery, saved drive templates, offline audio and native Android.
- Real-device installation and background playback validation.

## Automatic Chapter Walk learning
- [ ] Extend Chapter Walk's owner-only sharing with real learning progress and due-review recommendations; its current API only exports library content and recordings.
- [ ] Use those recommendations for automatic private Chapter Walk programming after the source API is published; owner chose a separate daily station lineup from due reviews and current learning, without changing the active queue. This waits on Chapter Walk’s sharing extension.
- [x] Brain Gym daily episode
- [x] Curiosity Radio daily episode
