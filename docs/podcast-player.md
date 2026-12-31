# Podcast inbox and timestamped listening clips

## Use

- Open Podcasts, paste a public HTTPS RSS feed, and subscribe. The newest ten playable items enter New episodes; nothing is automatically queued.
- All subscriptions are checked automatically once per day around 6 a.m. Eastern, with daylight-saving adjustments. Manual Refresh and Refresh all feeds remain available. The direct RSS reader returns the latest ten playable items from the first fifteen complete items per refresh, with rss2json as fallback. If a feed publishes more than ten episodes between checks, older missed episodes are not backfilled. Reader caching and availability can delay new items; errors keep existing episodes unchanged.
- Queue or archive an episode. Queuing atomically records its state and appends it once; archiving removes it from the queue. Restore returns an archived item to the inbox. Refresh never resets curation.
- Unsubscribe to stop refreshing; existing episodes and clips remain. Feed URL plus publisher GUID deduplication survives re-subscription. Existing Planet Money imports are linked to their subscription and preserved.
- Drag the queue grip with a mouse or touch; up/down buttons are keyboard alternatives. Reordering uses the existing private Cloud listening state. The root player remains mounted through navigation.
- Tap Clip in the persistent player after audio metadata loads. It stores the audio element's source-time marker to millisecond precision, independent of playback speed. An uncertain save retries the same capture and timestamp.
- Open Clips to replay from fifteen seconds before the marker through thirty seconds afterward, clamped to available duration. Or play continuously from the exact timestamp. Add a private thought/blog idea or remove the clip.

## Boundaries

- Server functions verify `requireRadioOwner`; Cloud policies also check owner identity and user ownership. Clips can reference only an episode owned by the caller.
- Owner-initiated subscriptions and subscribed-feed refreshes read the public HTTPS RSS host directly first, with a plain User-Agent/RSS Accept header and no cookies or credentials. Up to five redirects are followed manually, validating each destination with `publicPodcastUrl`. One 20-second timeout covers the direct request, redirects and body. IP literals, private/local hostnames, credentials and non-HTTPS destinations are refused. The existing validator does not resolve DNS; published-runtime private-network behavior is not verified.
- The reader streams at most 3,000,000 bytes or fifteen complete `<item>` elements, cancels the body, discards incomplete items and closes the XML. Large total feeds are not rejected. XML parsing rejects DOCTYPE/ENTITY, supports CDATA and attributed GUIDs, and respects publication timezones. Cleaning/limits use `parsePodcastResponse`; original subscription URL and trimmed GUID remain the deduplication identity after redirects.
- If direct reading fails, the server uses the fixed `https://api.rss2json.com/v1/api.json` reader; the web keeps its existing browser fallback if both server reads fail. No private credential is sent to either service.
- Enclosures are validated public HTTPS audio links played by the browser, never fetched or copied by the server. Publisher ads/tracking may occur. Images and descriptions are untrusted data: descriptions render as plain text and artwork is lazy with reserved dimensions.
- Reads are paginated in thirty-row pages; feed listings cap at 200 and queue persistence at 500. Referenced queued/current episodes are loaded even outside the newest 500 account episodes. Clip pages load their source episodes independently, so older markers remain usable.
- Podcast durations come from publisher metadata or actual browser-loaded audio metadata; missing durations are not estimated. Only manually queued podcasts may enter automatic drive selection; new or archived podcasts cannot be silently chosen.
- Clipping saves a marker, not a copied audio file. If publisher audio disappears or changes, replay may be unavailable or refer to different content.
- `podcast-player.*` owns ingestion and curation, `listening-clips.*` owns private markers, and `episode-mapping.server.ts` signs private audio for collection reads. The root RadioProvider alone owns the audio element, precise seek and preview-stop state.

## Daily refresh operations

- Managed POST `/api/public/jobs/podcast-refresh` uses the generated cron verifier, accepts only `{}`, and gates to Eastern 6 a.m. The two UTC candidates (`0 10,11 * * *`) make two lightweight daily callbacks; only one does work, within roughly 30 seconds of the scheduled minute.
- `launch_daily_podcast_refresh` resolves the singleton pinned owner and atomically dispatches each subscribed feed once per Eastern day through `net.http_post`; duplicate launches cannot create duplicate tasks. Old task metadata is pruned after 30 days during the daily launch, without a separate cleanup schedule.
- Each database webhook calls the fixed `https://mickeyradio.com/api/public/jobs/podcast-refresh-feed` with an expiring single-use random bearer credential, stored only as a hash in service-only `podcast_refresh_tasks`. No user-chosen callback host, feed URL or owner is accepted by either route. Claims re-check current owner and subscription ownership; missing, expired, consumed and invalid credentials are denied.
- The feed callback claims atomically, acknowledges immediately in the published runtime, and registers bounded ingestion with `waitUntil`. Each feed has its own invocation to avoid a long serial all-feeds request. Shared direct-reader/fallback validation, GUID deduplication and archive/queue preservation are reused; there is no browser fallback while the app is closed.
- `last_refreshed_at` advances only after a successful check. Tasks end as done/failed and record `failure_reason` as stage and optional HTTP status only (for example `direct_response:403;reader_response:429`); no URL, content or provider error body is stored. Completion remains lease-checked and service-only. The Podcasts page marks successful check times older than two days as an overdue warning; never-checked feeds are also flagged. Tasks end as done/failed; stale working tasks can indicate a delivery/runtime interruption. A failed automatic check waits for the next daily check or a manual refresh; no permanent retry polling or automatic queueing is added.
- Publish before the managed schedule can reach these new routes; verify the first real morning's task states and subscription check times afterward.

## Verification

- Daily refresh tests cover Eastern 6 a.m., standard/daylight time and DST transitions, off-window no-work behavior and reuse of owner-scoped curation-preserving ingestion. `src/test/podcast-refresh-database.sql` checks live task uniqueness, owner scope, expired/wrong/consumed tokens and lease-bound completion, then removes its temporary task metadata. Live local handlers were checked with the managed credential and denied anonymous/unknown task callers. Real daily dispatch and published background completion await publication and the first morning run.
- Rule tests cover latest-ten import, unsafe URLs/enclosures, stable feed/GUID identity, unknown durations, archive/queue decisions, reorder conservation, duplicate refresh/state preservation, source-time clipping, replay boundaries, and exclusion of uncurated podcasts from drive selection.
- The real Planet Money feed was read through the fixed reader (ten playable items); no extra feeds or episodes were added to the owner's account during tests.
- Browser development fixtures exercised subscribe, archive/queue, pointer and native touch dragging, accessible move buttons, exact 123.456-second clip storage, contextual replay/stop, exact-moment replay, thought save, and desktop/mobile layout.
- Actual private handlers denied anonymous and non-Google sandbox requests. Owner production subscription writes and real publisher audio playback remain for a confirmed Google-session check; fixture data was network-local only.

### Guarded direct reader verification

- All 121 podcast/listener regression tests passed; rollback-only Cloud checks confirmed lease-bound completion, replay refusal, safe reason validation, success clearing and service-only access. Focused tests cover public/relative redirects, private-host redirect refusal, five-hop limit, early cancellation of huge feeds, the 3 MB partial-item cap, CDATA/attributed GUIDs, real timezone dates, rss2json fallback, cross-reader deduplication and safe failure metadata.
- The local server reader returned ten episodes each for David Senra (latest 2026-12-31 13:00 UTC), 2Bobs (2026-12-30 13:10 UTC), The GaryVee Audio Experience (2026-12-30 13:00 UTC), and Office Ladies (2026-12-30 08:01 UTC), all via direct RSS. These read-only checks did not import episodes. Published Worker reads and the next automatic daily run still need publication.
- The private Podcasts-page browser check stopped at Google sign-in; overdue warning logic is covered by boundary tests, but the actual owner-page warning remains visually unverified.
