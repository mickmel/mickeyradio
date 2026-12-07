# Native listener and capture rules
- Android listener access uses independent hashed tokens and atomic one-use linking; trusted device resolution owns every data scope. Why: native clients must not reuse worker credentials or accept caller-selected owners.
- Voice delivery uses immutable capture IDs, Cloud leases and bounded managed retry callbacks; preserve original capture timestamps and status-only errors. Why: web/phone retries must not duplicate notes or retranscription.
