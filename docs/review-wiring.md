# Review: wiring (src/net/*, src/audio/*, src/main.ts)

## Progress
- [x] net/ read  - [x] audio/ read  - [x] main.ts read (frame loop, sessions, screens)
- [x] fixes + tools/review/wiring.ts (passes)
- [x] suites run: tsc, all 21 test: suites, NET_SEEDS=6, review file, build - all pass

## Fixes
1. LOW-MED main.ts toTitle: music stayed muffled on the title after QUIT from a single-player pause menu (or a session ending with the map open): the title returns before the sound section. Now `music.muffle(false)` in toTitle.
2. LOW main.ts adopt: `danger` carried into the next world (up to 6 s of combat music on a new/loaded game). Reset in adopt.
3. LOW net/transport.ts joinRtc: the RTCPeerConnection leaked when the join failed (offer refused, no answer, channels never open). Whole join wrapped; pc closed on failure.
4. LOW net/session.ts hello: an out-of-range hull index fell back to hulls[0], though HostOptions says the second is the default (as the host's own). Now hulls[1] ?? hulls[0].

## Cleanups
- Removed dead Music.hatsLately, Music.barSeconds, no-op Engine.update and its 4 calls in main.ts (~16 lines).

## Not touched (noted)
- GuestSession `asked` port callbacks are never dropped if the host's rate limiter drops the request (small leak, menu waits); the pause menu does not muffle the music in a session (paused stays false there) - possibly intended.
