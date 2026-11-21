# Signaling service

Multiplayer sessions connect browser to browser (WebRTC). The only server involved is this small
signaling service, which turns a 6-character session code into a connection: a guest leaves its
connection offer under the code, the host collects it and leaves an answer, and from then on the two
browsers talk directly. No game traffic passes through it.

- `rooms.ts`: the rooms, in memory (shared by both versions below).
- **Dev:** the Vite dev server serves the API at `/__signal` (see `vite.config.ts`), so sessions work
  between tabs on this machine, or between machines on the same network that open the dev server's
  address. Nothing to set up.
- **Internet:** `worker.ts` is the same API as a Cloudflare Worker with one Durable Object. Not
  deployed yet. To deploy it you would need a Cloudflare account (the free plan covers this):

  ```toml
  # tools/signal/wrangler.toml
  name = "razz-signal"
  main = "worker.ts"
  compatibility_date = "2026-11-01"

  [[durable_objects.bindings]]
  name = "ROOMS"
  class_name = "SignalRooms"

  [[migrations]]
  tag = "v1"
  new_classes = ["SignalRooms"]

  [vars]
  ALLOW_ORIGIN = "https://<where the game is hosted>"
  ```

  then `npx wrangler deploy` from this folder, and build the game with
  `VITE_SIGNAL_URL=https://razz-signal.<account>.workers.dev npm run build` so it calls the worker.
  The game itself is a static site (`dist/` after `npm run build`), which can go on Cloudflare Pages
  or any static host.

When the service is not on this machine the game adds public STUN servers, so players behind home
routers can reach each other. A few router pairs cannot connect that way and would need a TURN relay
(a paid service); that is not set up.
