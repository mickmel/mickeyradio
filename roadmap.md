# MickeyRadio implementation checklist

## Completed core milestone
- [x] Six-station registry, original artwork, listening-first home, desktop sidebar and mobile navigation.
- [x] Persistent playback, seek/skip, speed/volume, queue editing, duration-aware and station-aware drive mixes.
- [x] Cloud account setup, private profiles/preferences, owner-scoped library and storage.
- [x] Private bookmarks and playback/queue resume verified as a temporary test listener.
- [x] Three clearly labeled generated sample narrations.
- [x] Authenticated short-script narration, private audio storage and generation job states; end-to-end tested.
- [x] Live NPR Planet Money RSS import, original publisher audio, source links and duplicate prevention; end-to-end tested.
- [x] Home-screen manifest/icons; desktop and mobile visual checks.
- [x] Listening/privacy/duration/feed tests and current API/native-handoff documentation.

## Next development phases (not part of this completed core milestone)
- Research-to-script automation, arbitrary podcast subscriptions and discovery, scheduled durable generation and cost accounting.
- Full offline PWA shell/downloads, delegated OAuth external media API and private RSS.
- Station generation modules using calendar/Gmail/weather and existing Chapter Walk, Ripple Recall, MickeyNotes and Telegram APIs.

## Input and real-world validation needed
- Personal source connections and existing application API documentation.
- User account signup/social-login verification; tests used a temporary listener, not the owner's account.
- Published home-screen installation, Android background/hardware playback and offline validation require an actual device.
- Native Android implementation is intentionally deferred.

## Known limitations
- No automatic research or proactive programming; mixes contain only currently available audio and can be shorter than the chosen drive.
- Public guests see only samples; personal episodes require an account and owner access.
- Private playback URLs expire after one hour; refresh the library for a new URL.
- Script narration is bounded, synchronous, and not yet a durable background worker; no automatic replay on uncertain results.
- No full lock-screen privacy mode or offline audio yet.
