# Hosting Razzmatazz Lite

The game goes online as **one Cloudflare Worker** (free plan):

- the built game (`dist/`) as static files: free and unlimited on Cloudflare;
- the multiplayer signaling API at `/signal/*`, on the same address. It only introduces players to
  each other (a session code becomes a direct browser-to-browser WebRTC connection); no game traffic
  passes through it.

The configuration is `wrangler.toml` at the repository root; the Worker is `tools/signal/worker.ts`.

## First deployment

You need a Cloudflare account (the free plan is enough) and Node.js. Wrangler, Cloudflare's command
line tool, runs through `npx` (it is downloaded the first time).

1. **Build** the game:

   ```
   npm run build
   ```

2. **Try the build locally** first. `npm run preview` serves `dist/` at http://localhost:4181 with the
   same security headers and the same `/signal` API as the hosted game. Host a session in one tab and
   join it from another to be sure.

3. **Log in** to Cloudflare. This opens your browser to approve Wrangler:

   ```
   npx wrangler login
   ```

4. **Deploy**:

   ```
   npx wrangler deploy
   ```

   Wrangler uploads `dist/` and the Worker, creates the signaling rooms' Durable Object, and prints the
   game's address, `https://razzmatazz-lite.<your-account>.workers.dev`. That address is the game.

5. **(Optional) your own domain.** In the Cloudflare dashboard: Workers & Pages > razzmatazz-lite >
   Settings > Domains & Routes > Add > Custom domain. The domain has to be on Cloudflare.

To update the game later: `npm run build`, then `npx wrangler deploy` again. Sessions open at that
moment are dropped (the rooms live in memory); players host again.

## What protects what

- **Session codes only let a guest knock.** Opening a room returns a random host token; collecting
  guests' offers (which carry their network addresses), answering them and closing the room all need
  it. A code that is in use cannot be opened again, so nobody can take over a live session.
- **Limits per caller address** (`tools/signal/rooms.ts`): 30 lookups of codes that do not exist per
  10 minutes (guessing among about a billion codes gets nowhere), 20 new rooms per 10 minutes, 900
  calls a minute. At most 5,000 rooms, 32 guests waiting per room; stale rooms and messages expire.
- **Same site only.** The API refuses calls made from other websites' pages.
- **Security headers** on every page (`public/_headers`): a content security policy that allows only
  the game's own files, no framing, no camera, microphone or location, no referrer.
- **Nothing secret ships.** The build holds no keys; the ElevenLabs and Meshy keys are only used by
  tools on the development machine. Source maps are not published.
- Player names and chat are filtered to letters, digits and punctuation and drawn on the canvas, so
  they cannot inject anything into the page.

Optional extra layer: Cloudflare's free plan includes one WAF rate-limiting rule. One on the path
`/signal/` (for example 300 requests per 10 seconds per IP) stops floods before they reach the Worker.

## The free plan's budget

Static files cost nothing. Each `/signal` call counts once against the Workers allowance (100,000
requests a day) and once against Durable Objects (100,000 a day); both reset at midnight UTC.

- A host looks for guests every 0.7 s in the lobby, then every 3 s once the session is launched: about
  1,200 calls an hour while a session runs.
- A guest joining makes a few calls a second for the few seconds it takes.

So roughly 80 session-hours a day fit in the free plan. If it runs out, hosting and joining fail until
midnight UTC (sessions already connected play on: they no longer need the service).

## Privacy

Players connect directly, so each player's IP address is visible to the others in the session (and to
the public STUN servers that help connect through home routers). That is normal for peer-to-peer games.
Hiding it would need a TURN relay, a paid service, which is not set up. A few pairs of home routers
cannot connect without one.

## Before going public: licences of the generated content

Not legal advice; the terms below are as published in November 2026.

- **Ship models made with Meshy** (Helios, Nadir, Vex, Morvak, Dreyne and Ixara fleets). On a paid
  Meshy plan you own them. On the free plan they are CC BY 4.0: commercial use is allowed with credit
  to Meshy. The game's credits (OPTIONS > CREDITS) credit Meshy either way.
- **Sound effects made with ElevenLabs.** The free plan allows only non-commercial use; paid plans
  (Starter and up) allow commercial use.
- **The jump gate** was generated with Tencent Hunyuan3D-2, whose community licence does not cover
  the EU, UK or South Korea, and asks that machine-generated content be labelled as such.
- The Thyren, Kaelos and Ossar fleets and the stations were built in Blender; the music is
  synthesized by the game's own code.

The game is © 2026 Jason Diaz, all rights reserved (`LICENSE`); the notice is on the title screen and
in the credits.
