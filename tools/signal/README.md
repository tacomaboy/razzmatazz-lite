# Signaling service

Multiplayer sessions connect browser to browser (WebRTC). The only server involved is this small
signaling service, which turns a 6-character session code into a connection: a guest leaves its
connection offer under the code, the host (with the token it got when it opened the room) collects it
and leaves an answer, and from then on the two browsers talk directly. No game traffic passes through it.

- `rooms.ts`: the rooms, in memory, with their rules (host token, no reopening a live code, limits per
  caller). Shared by both versions below. `npm run test:signal` checks the rules.
- **Dev:** the Vite dev server (and `npm run preview`) serves the API at `/signal` (see
  `vite.config.ts`), so sessions work between tabs on this machine, or between machines on the same
  network that open the dev server's address. Nothing to set up.
- **Internet:** `worker.ts` is the hosted game: one Cloudflare Worker serving the built game and the
  same API at `/signal/*`, with the rooms in one Durable Object. `wrangler.toml` is at the repository
  root; see `docs/hosting.md` for deploying it.

When the service is not on this machine or home network, the game adds public STUN servers, so players
behind home routers can reach each other. A few router pairs cannot connect that way and would need a
TURN relay (a paid service); that is not set up.
