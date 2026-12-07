# Chapter Walk in MickeyRadio

Chapter Walk Radio now browses the owner's existing books, memory palaces, chapters, and normal/deep recordings through https://chapterwalk.com/api/public/mickeyradio. The existing CHAPTER_WALK_SHARE_KEY stays server-only; the source app and its key are unchanged.

Open Chapter Walk Radio (or Integrations → Browse Chapter Walk), choose a book and chapter, then select Chapter walk recording or Deep walk recording. Play existing recording or Add existing recording to queue measures its actual duration, re-reads the chapter and audio server-side, and stores an owner-private episode in MickeyRadio. The root player handles playback across navigation, clips, queueing, and progress. Repeated imports reuse an owner/chapter/mode-stable ID.

Missing audio stays unavailable. MickeyRadio never requests Chapter Walk generation or home-worker narration for imported audio. Imported episodes are personal, non-sample, and excluded from passenger-safe drives. No source content, progress, or review state is modified. Source text is rendered as plain text, and no source images or embeds load automatically.

All reads and imports require MickeyRadio's verified Google owner via requireRadioOwner and return Cache-Control: private, no-store. Requests use fixed validated paths, bounded responses, HTTPS audio validation, timeouts and redirect rejection; the caller cannot supply content, URLs, scripts or another owner.

Existing Chapter Walk audio URLs retain their source hosting access rules (currently public to URL holders); this integration does not make those files private at the source. They are shown only inside the owner-gated MickeyRadio experience.

## Verification

Live production reads validated all 66 books, Mark’s 16 chapters, chapter details, and existing normal/deep WAV recordings; bounded range reads confirmed existing media is reachable. Rule tests cover validation, fixed GET paths, missing audio, source re-reading, measured-duration persistence, personal privacy, passenger-safe exclusion, stable owner-scoped IDs, and provider-error privacy. Browser development fixtures exercised book/chapter selection, unavailable deep audio, queue import, root playback, navigation retention and mobile layout. Both anonymous and non-Google read/import requests were denied by the real handlers.

A real owner-session episode save and playback remain unverified: the sandbox session is not a confirmed Google OAuth session and is correctly rejected. Publish MickeyRadio, then try a real recording under the owner’s Google sign-in. Source-hosted media remains under Chapter Walk’s existing access rules.
