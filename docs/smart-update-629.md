# Android 6.2.9 / 62010 — V2 download correction
- Main-thread reply events; visible zero state, actual bytes and percent, speed and approximate ETA, connecting/retry/hash/signature/installer stages.
- Bounded retries (3 attempts, ten-minute absolute deadline), range resume during same operation when validated, full-file SHA-256 and installed certificate comparison. Cancel disconnects active connection. Incomplete files deleted on final failure/cancel; no persistent cross-session resume.
- Installation permission explanation; installer remains user-controlled. Local receipt confirms only when the matching build starts, not on installer launch. Server registration unchanged.
- Web runtime version unchanged; no production deployment, AppCore rules or policy writes. JS bridge/UI simulated regression plus source guards; real device and live resume acceptance still required.
