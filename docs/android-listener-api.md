# MickeyRadio Android listener API

For the sideloaded `com.mickeyradio.android` client. Production base: `https://mickeyradio.com/api/public/listener/v1`. Publish MickeyRadio before using these new endpoints. The home-worker API and `rmw_` credentials are unchanged.

## Link in Chrome, not a WebView

1. The Android Link button opens `https://mickeyradio.com/link-device` in Chrome. The owner gate sends signed-out users to `/auth?redirect=%2Flink-device`; Google sign-in returns there. Only the confirmed Google owner passing `is_radio_owner` may issue codes.
2. Tap **Connect Android app**. The authenticated server creates 32 cryptographically random bytes encoded as 43 base64url characters, stores only SHA-256, and sets a ten-minute expiry.
3. Chrome navigates to `mickeyradio-app://link?code=<code>`. Register this scheme/host in the Android package. A visible **Open MickeyRadio app** fallback link allows a second direct user gesture if Chrome blocks asynchronous scheme navigation. Treat the code as a credential: never log it or include it in analytics.
4. Android exchanges it immediately with `POST /link`, `Content-Type: application/json`:

```json
{ "code": "<one-time code from Chrome>", "device_name": "Mickey's phone" }
```

Device name: 1–80 trimmed characters. Unknown fields rejected. Response 200: `{ "ok": true, "token": "rml_<64 hex>", "device_id": "<UUID>" }`. The credential is returned only once; store it securely with Android Keystore-backed storage. A lost exchange response requires a new Chrome link, never a reused code. Code burn and device creation happen in one transaction, so simultaneous exchanges produce one device. Invalid/expired/used code: 400 `{ "ok": false, "error": "Invalid, expired or used link code." }`.

Link attempts are limited to ten per ten-minute IP window in Cloud. The trusted Cloudflare client-IP header is hashed; arbitrary forwarded headers are ignored. Unknown/local clients share a fallback bucket. All attempts, including invalid bodies, count. 429 means wait ten minutes. IP hashes expire after a day and are cleaned on later attempts. This is an explicitly approved ad-hoc limit, not a platform-wide rate limiter.

Settings → **Linked devices** lists name, linked time, last used; **Unlink → Confirm unlink** sets revocation. The next credential authentication answers 401. Only the owner can list/unlink; browsers cannot read stored token hashes.

## Common authenticated contract

All following endpoints require `Authorization: Bearer rml_<64 lowercase hex>`; worker and MickeyNotes credentials are not accepted. Missing, invalid, revoked or no-longer-owner credential: 401 `{ "ok": false, "error": "Unauthorized" }`. Authentication updates last-used time and derives ownership solely from the linked device, never request input.

Responses carry `Cache-Control: private, no-store`. Do not log authorization, private descriptions/transcripts, capture codes, signed audio URLs or upstream bodies. Authentication/storage failures are safe generic 503/500 responses. Malformed fields/JSON: 400; unsupported content type: 415; oversize body: 413. JSON bodies are bounded to 40,000 bytes. These native endpoints do not need browser CORS.

### GET /whoami

200 `{ "ok": true, "device_id": "<UUID>", "device_name": "Mickey's phone" }`.

### GET /episodes?limit=60

Integer limit 1–100, default 60; invalid values answer 400. Same owner-private non-sample episode collection as Listen, newest `created_at` first, limited to the requested count. No script or storage path is returned.

```json
{
  "ok": true,
  "current_episode_id": "<UUID or null>",
  "queue_ids": ["<UUID>"],
  "episodes": [{
    "id": "<UUID>", "title": "...", "description": "...",
    "station_id": "morning", "station_name": "The Morning Brief",
    "station_artwork_url": "https://...",
    "publisher": null, "artwork_url": null,
    "duration_seconds": 90, "created_at": "<ISO time>",
    "audio_status": "ready", "audio_url": "https://...",
    "position_seconds": 12.345, "completed": false, "saved": false
  }]
}
```

Status is `ready`, `waiting`, `making`, `failed` or `none`; `none` means no playable audio and no pending/failed job. Audio URL is existing HTTPS publisher audio, otherwise a six-hour signed private `radio-audio` URL for the owner's audio path, otherwise null. Refresh before using an expired signed URL. Artwork uses the shared web station registry, only absolute HTTPS URLs (unusable episode artwork becomes null). Progress/completion/bookmarks are owner-scoped. Current/queue IDs are validated against owner non-sample episodes, so stale foreign references are never returned; IDs can refer to older episodes outside this newest page.

### POST /progress

JSON `{ "episode_id": "<UUID>", "position_seconds": 123.456, "completed": false }`. Position finite and non-negative (safety bound 10,000,000 seconds); completion must be boolean. Atomically upserts private playback progress and changes current episode in listening state, preserving queue order. 200 `{ "ok": true }`; 404 if episode is unavailable/not owned/sample. Client should save periodically and on playback transitions, not every audio tick.

### POST /episodes/{id}/make-audio

No body required. Queues priority `now` through the existing atomic home-worker enqueue rules. The episode must belong to this owner, be non-sample, script-final, have valid spoken text, and not be a publisher podcast. A failed job with no audio uses the same retry behavior as web Play. No cloud TTS and no worker credential changes. 200 `{ "ok": true, "audio_status": "waiting" }` (or current `ready`/`making`/`failed`/`none`). Ineligible/unavailable: 400. Poll `/episodes` while waiting; don't repeatedly enqueue.

## POST /voice-notes

Generate one UUID per capture and reuse it on every retry. Both forms require original `captured_at` ISO 8601 with offset (including `Z`). Never include user IDs.

### Recognized text

`Content-Type: application/json`:

```json
{ "capture_id": "<UUID>", "captured_at": "2026-12-06T20:00:00-05:00", "source": "voice_search", "transcript": "An idea for my next blog post." }
```

Trimmed transcript 1–8,000 characters. Unknown fields rejected. Text is data, not an assistant command.

### Recorded audio

`multipart/form-data` with exactly `capture_id`, `captured_at`, `source` (`car_mic` or `phone_mic`), `audio` (nonempty `audio/mp4` AAC, at most 4 MiB, at most 120 seconds). Record an ordinary nonfragmented M4A/MP4 container with movie duration and AAC sample metadata; container duration is validated server-side before existing transcription runs. Multipart overhead capped at 16 KiB. No arbitrary media URLs accepted.

A capture lease serializes transcription. Existing transcript retries skip transcription; a simultaneous in-flight capture answers 409 `Capture in progress. Retry the same capture ID.` Do not generate a new ID for this response. A duplicate with changed text answers 409; a foreign capture UUID answers a generic conflict without exposing content. Transcription failure answers 502 `{ "ok": false, "error": "Transcription failed. Retry the same capture ID." }`, stores no half-made draft and releases the lease. Crash leases expire in three minutes; an unknown Gateway outcome can incur another transcription charge when retried.

Success 200:

```json
{ "ok": true, "capture_id": "<UUID>", "transcript": "...", "delivery": "sent" }
```

Delivery: `sent`, `pending` or `failed`. A private MickeyRadio draft is durable before sending to MickeyNotes. A pending/failed delivery is still a successfully saved capture; retry it with the original ID rather than creating a second note.

## MickeyNotes delivery and retries

Fixed create-only endpoint: `POST https://mickeynotes.com/api/public/radio-capture/v1/voice-notes`, bearer `mnc_<64 hex>`, JSON `{ capture_id, transcript, captured_at }`. The read-only MickeyNotes connection is never used for writes. Follow MickeyNotes `docs/mickeyradio-capture-api.md`:
- 201/200 validated receipt = sent, including deleted duplicate (`note: null`), never recreate it.
- Network/timeouts/unconfirmed receipts/5xx = pending, same ID/text on retry.
- Other HTTP errors, including 400/401/409/413/415 = failed with status-only error code, never automatically retry permanent errors.
- Attempts, status-only last error, original capture time, delivered time and returned note ID persist privately. Delivery leases prevent parallel sends; transcript/capture time freeze when delivery begins.
- Managed authenticated callback `/api/public/jobs/voice-note-delivery` runs every 15 minutes (96 checks/day), at most ten due notes per invocation, sequentially. Backoff 15, 30, 60, 120, 240 minutes then capped six hours. Stops automatic retries after 24 hours; failed notes show **Retry** in recent web voice notes. Manual retry after a failed window starts a new bounded delivery window. Already sent notes are never resent by the delivery service.
- Every web kept/send path uses the same durable drafts and delivery service. Existing historical captures may be safely reconciled through MickeyNotes duplicate handling.

Secret: `MICKEYNOTES_CAPTURE_KEY`, added via the secure secret form, never chat/code. It is configured in this request. For later replacement, Project Settings → Secrets → `MICKEYNOTES_CAPTURE_KEY`; enter the separate Voice notes key from MickeyNotes → Assistant → Settings → MickeyRadio. The existing `MICKEYNOTES_VOICE_NOTE_KEY` remains a compatibility fallback when the new secret is absent, preserving the already connected web capture integration. If neither exists, retain pending notes and show **MickeyNotes key not set** in Settings. New secret values reach preview immediately and production on the next publish.

## Verification / remaining device check

Tests exercise malformed/revoked/worker tokens, expired/reused/concurrent code exchanges, per-IP limit, owner isolation, capture/delivery leases, duplicate capture IDs without retranscription, immutable text, backoff/24-hour expiry, MickeyNotes 401/409/5xx and receipt handling. Real Cloud synthetic fixtures are removed after checks; no personal notes are created by tests. Browser fixtures cover Chrome linking controls, Settings dates/unlink, web delivery statuses/retry, mobile layout, and actual anonymous/non-Google server rejection. Android installation, Chrome scheme handoff, AAC capture, Android Auto playback and a real owner voice-note delivery still need the owner's physical device after publishing.
