# Native listener and capture rules
- Android listener access uses independent hashed tokens and atomic one-use linking; trusted device resolution owns every data scope. Why: native clients must not reuse worker credentials or accept caller-selected owners.
- Voice delivery uses immutable capture IDs, Cloud leases and bounded managed retry callbacks; preserve original capture timestamps and status-only errors. Why: web/phone retries must not duplicate notes or retranscription.
- Podcast imports and refreshes use the fixed rss2json reader with browser fallback only after a server reader failure; revalidate snapshot byte limits, feed identity and safe metadata before owner-scoped writes. Why: tolerate reader hosting blocks without fetching arbitrary hosts or weakening access.
