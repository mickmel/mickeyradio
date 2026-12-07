# Podcast inbox and timestamped listening clips

## Use

- Open Podcasts, paste a public HTTPS RSS feed, and subscribe. The newest ten playable items enter New episodes; nothing is automatically queued.
- Refresh one feed or all subscriptions when desired. The public reader returns the latest ten items per refresh. If a feed publishes more than ten episodes between checks, older missed episodes are not backfilled. Reader caching and availability can delay new items; errors keep existing episodes unchanged.
- Queue or archive an episode. Queuing atomically records its state and appends it once; archiving removes it from the queue. Restore returns an archived item to the inbox. Refresh never resets curation.
- Unsubscribe to stop refreshing; existing episodes and clips remain. Feed URL plus publisher GUID deduplication survives re-subscription. Existing Planet Money imports are linked to their subscription and preserved.
- Drag the queue grip with a mouse or touch; up/down buttons are keyboard alternatives. Reordering uses the existing private Cloud listening state. The root player remains mounted through navigation.
- Tap Clip in the persistent player after audio metadata loads. It stores the audio element's source-time marker to millisecond precision, independent of playback speed. An uncertain save retries the same capture and timestamp.
- Open Clips to replay from fifteen seconds before the marker through thirty seconds afterward, clamped to available duration. Or play continuously from the exact timestamp. Add a private thought/blog idea or remove the clip.

## Boundaries

- Server functions verify `requireRadioOwner`; Cloud policies also check owner identity and user ownership. Clips can reference only an episode owned by the caller.
- Arbitrary user feed hosts are never fetched on MickeyRadio's server. `readPublicPodcast` contacts only `https://api.rss2json.com/v1/api.json`, a public RSS reader documented at https://rss2json.com/docs. The public feed address is sent to that service, not any private credential. Private/password feeds and non-public URLs are refused; no fallback bypasses this boundary.
- Enclosures are validated public HTTPS audio links played by the browser, never fetched or copied by the server. Publisher ads/tracking may occur. Images and descriptions are untrusted data: descriptions render as plain text and artwork is lazy with reserved dimensions.
- Reads are paginated in thirty-row pages; feed listings cap at 200 and queue persistence at 500. Referenced queued/current episodes are loaded even outside the newest 500 account episodes. Clip pages load their source episodes independently, so older markers remain usable.
- Podcast durations come from publisher metadata or actual browser-loaded audio metadata; missing durations are not estimated. Only manually queued podcasts may enter automatic drive selection; new or archived podcasts cannot be silently chosen.
- Clipping saves a marker, not a copied audio file. If publisher audio disappears or changes, replay may be unavailable or refer to different content.
- `podcast-player.*` owns ingestion and curation, `listening-clips.*` owns private markers, and `episode-mapping.server.ts` signs private audio for collection reads. The root RadioProvider alone owns the audio element, precise seek and preview-stop state.

## Verification

- Rule tests cover latest-ten import, unsafe URLs/enclosures, stable feed/GUID identity, unknown durations, archive/queue decisions, reorder conservation, duplicate refresh/state preservation, source-time clipping, replay boundaries, and exclusion of uncurated podcasts from drive selection.
- The real Planet Money feed was read through the fixed reader (ten playable items); no extra feeds or episodes were added to the owner's account during tests.
- Browser development fixtures exercised subscribe, archive/queue, pointer and native touch dragging, accessible move buttons, exact 123.456-second clip storage, contextual replay/stop, exact-moment replay, thought save, and desktop/mobile layout.
- Actual private handlers denied anonymous and non-Google sandbox requests. Owner production subscription writes and real publisher audio playback remain for a confirmed Google-session check; fixture data was network-local only.
