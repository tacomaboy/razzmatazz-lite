# Hosting Razzmatazz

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

   `npx wrangler whoami` shows the account Wrangler is logged in to.

4. **Deploy**:

   ```
   npx wrangler deploy
   ```

   Wrangler uploads `dist/` and the Worker, creates the signaling rooms' Durable Object, and prints the
   game's address, `https://razzmatazz-lite.<subdomain>.workers.dev`, where `<subdomain>` is the
   account's workers.dev subdomain (Workers & Pages in the dashboard shows it, and can change it).
   This account's is `razzmatazz-lite`, so the game is at
   https://razzmatazz-lite.razzmatazz-lite.workers.dev (first deployed 21 November 2026, commit
   b3cbfa8).

   Wrangler keeps some local state in a `.wrangler/` folder in the project; git ignores it.

   Right after the first deployment on a new account, the address takes a little while to answer.
   For about three minutes, until Cloudflare has issued its certificate, browsers report a
   secure-connection error. A home router that looked the name up before it existed keeps saying it
   does not exist for up to 30 minutes (workers.dev lets routers remember that answer that long): wait,
   or try from a phone on mobile data.

5. **Check the live game**:

   - Open the address: the title screen appears and the browser console shows no errors.
   - The security headers are on the page: `curl -I https://razzmatazzgame.com/` lists
     Content-Security-Policy, X-Frame-Options and the others from public/_headers.
   - The signaling API refuses other sites: `curl -H "Origin: https://example.com"
     "https://razzmatazzgame.com/signal/answer?code=ABCDEF&id=00000000"` answers 403 with
     {"error":"wrong site"}.
   - Host a session on one device and join it from another on a different network (for example a
     phone on mobile data).

## The game's own domain

The game is at **https://razzmatazzgame.com**. The domain was registered on Cloudflare Registrar on
21 November 2026 (auto-renew on; the registrar asks for the contact email to be verified within 15
days of registering, or it suspends the domain). A domain has to be on Cloudflare to be attached.

- `wrangler.toml` attaches `razzmatazzgame.com` and `www.razzmatazzgame.com` to the Worker as custom
  domains (`routes`), so `npx wrangler deploy` creates their DNS records and certificates (they
  answered within a minute). A router that looked the name up before it was registered remembers
  that it does not exist for up to 15 minutes (the .com registry's limit).
- A redirect rule sends `www.` to the plain address (dashboard: razzmatazzgame.com > Rules >
  Redirect Rules > the template "Redirect from WWW to root"). Saved games live in the browser under
  the address they were made on, so one address keeps every player's saves in one place.
- **Always Use HTTPS** is on (razzmatazzgame.com > SSL/TLS > Edge Certificates). Without it the game
  is also served unencrypted at `http://`; the redirect rule above only covers `https://`.
- The workers.dev address is off (`workers_dev = false` and `preview_urls = false` in
  `wrangler.toml`, since 21 November 2026): one address keeps the saves together, and nothing gets
  round a rate-limiting rule on the domain. A fresh setup without a domain needs `workers_dev = true`
  and no `routes`.

To update the game later: `npm run build`, then `npx wrangler deploy` again. Sessions open at that
moment are dropped (the rooms live in memory); players host again.

Deploy only committed work: if `git status` shows changes in `src/` or `public/` that are not finished,
build from the last commit instead (for example `git archive HEAD` into a temporary folder that links
to the project's `node_modules`, then build and deploy from there).

`npx wrangler deployments list` shows past deployments, and `npx wrangler rollback` puts the previous
one back.

`npx wrangler delete` takes the game offline (it deletes the Worker).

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
- **Nothing secret ships.** The build holds no keys; the ElevenLabs key is only used by
  tools on the development machine. Source maps are not published.
- Player names and chat are filtered to letters, digits and punctuation and drawn on the canvas, so
  they cannot inject anything into the page.

Optional extra layer, once the game is on your own domain: Cloudflare's free plan includes one WAF
rate-limiting rule. One on the path `/signal/` (for example 300 requests per 10 seconds per IP) stops
floods before they reach the Worker. WAF rules belong to a domain (zone) on your Cloudflare account;
the workers.dev address is in Cloudflare's own zone, where they cannot be added.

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

- **The ships and the jump gate** are this game's own builds in Blender (the gate since commit
  8c7f968, which replaced one generated with Tencent Hunyuan3D-2, whose licence excluded the EU, UK
  and South Korea; the fleet since commit 0039c2e, which replaced ships made with Meshy).
- **Stations** are this game's own Blender builds too, all eight types (since commit c4d90a0,
  which replaced the original game's models, some of which may have been made with Meshy). No
  Meshy-made model is left in the game.
- **Sound effects made with ElevenLabs.** Every shipped sound was generated on 21 November 2026 under
  a paid subscription (Creator), whose commercial licence covers sound effects used in a game and
  stays with content made while subscribed (ElevenLabs help centre: "Can I publish the content I
  generate?"). The free plan, with or without pay-as-you-go credits, is non-commercial only, so the
  earlier free-plan takes and the original Razzmatazz's sounds are not used (`make_sfx.py
  --licensed`, see the README). The ElevenCreative Terms (Exhibit 4, Sound Effects) forbid
  distributing the sounds on their own, as a pack, sample or library: they ship inside the game only,
  so keep this repository private, or take `public/sfx/` out before publishing it.
- The music is synthesized by the game's own code. The credits say that the sound effects are
  AI-generated (they are the only AI-generated assets left).
- **No third-party code or fonts ship.** The game has no runtime dependencies (`package.json` lists
  build tools only), so the bundle is entirely its own code and owes no licence notices. Text is
  drawn with fonts already on the player's device (Consolas, Arial Black and fallbacks); no font
  files are shipped.

The game is © 2026 Jason Diaz, all rights reserved (`LICENSE`); the notice is on the title screen and
in the credits.
