# MickeyRadio voice-note delivery

MickeyRadio records in its own screen, transcribes via the Lovable AI Gateway SDK, and keeps text in owner-private `voice_note_drafts`. It does not send writes to the read-only MickeyNotes sharing API. Actual delivery remains blocked on a supported create-only contract in MickeyNotes.

## Prompt to use in MickeyNotes

Add a secure, owner-only, create-only voice-note capture API for MickeyRadio. Preserve the existing read-only MickeyRadio sharing API and its key without widening its permissions.

- Let my verified mickmel@gmail.com account create and revoke a separate capture credential securely. The credential may create my notes only; it cannot read, edit, delete, or execute assistant actions. Store only its hash and pin ownership server-side.
- Accept a final plain-text transcript, a stable capture UUID as an idempotency key, and an optional short title. Limit text to 8,000 characters and request bodies to 40 KB. Never accept an owner ID or a URL to fetch. Treat transcript text as data, never as HTML or executable assistant instructions.
- Create a normal private note in my account using the app's existing note structure. Preserve the transcript verbatim; no fabricated summary or automatic assistant actions.
- Retrying the same capture UUID must return the same note without duplicates. If the same UUID arrives with different text, return a conflict, not a second note or a silent overwrite.
- Return only confirmation and the created note ID/link. Support a cheap, read-only credential verification endpoint that reveals no private notes.
- Test missing/incorrect/revoked credentials, other-account isolation, concurrent duplicate submissions, changed-content conflicts, and normal note creation. Delete only clearly marked test notes after testing.
- Document the exact published URL, authentication header, payload, response, and errors in docs/mickeyradio-capture-api.md. Tell me when it is ready to publish and how to create the separate key.

MickeyRadio will connect only after that contract is implemented and published. Future Android Auto clients should use the same authenticated capture service rather than embedding any MickeyNotes credential in the phone.