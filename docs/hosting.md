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

Each deploy adds its entry to the in-game CHANGELOG first: a new top entry in `src/data/changelog.ts`
(date, a short name, what was added, changed and fixed, in plain words for players; its rules are at
the top of that file), committed with the build that goes live; `npm run test:changelog` checks it.

`npx wrangler deployments list` shows past deployments, and `npx wrangler rollback` puts the previous
one back.

`npx wrangler delete` takes the game offline (it deletes the Worker).

## Watching the live game

**Without any setup**, the Cloudflare dashboard shows:

- razzmatazzgame.com > **Analytics & Logs**: visitors, requests and countries, counted at Cloudflare's
  edge (ad blockers cannot hide them).
- Workers & Pages > razzmatazz-lite > **Metrics**: calls to the multiplayer service and its errors.
  **Observability** there holds Workers Logs: the Worker's own failures and every play report below
  (crashes at the error level), kept 3 days, searchable (`npx wrangler tail` shows them live too).

**The game reports how it is played** (`src/net/pulse.ts`, format and checks in
`tools/signal/pulse.ts`) to `/signal/pulse` on its own address:

- `start` once it has loaded: load time, window size, controls (keys, mouse, touch, pad);
- `beat` every five minutes while it is played: scene (title, opening, flight sim, space, docked,
  aboard...), single player, host or guest, sector, pilots in the session, frame rate, and whether a
  control was touched in those five minutes;
- `error` for a crash in the page: its message and where (at most five different ones a page, none
  from browser extensions).

Each carries a random id made when the page opens and never stored, so beats can be counted per page.
There are no cookies and nothing is stored on the player's device. The Worker adds the country and
the browser family from the request and keeps no address. Reports go to Workers Analytics Engine
(dataset `razzmatazz_play`, kept 3 months, 100,000 a day free), and each is also written to Workers
Logs as one structured line (kept 3 days, 200,000 lines a day free): `pulse` (start, beat or error),
`page`, `build`, `scene`, `mode`, `controls`, `country`, `browser`, `os`, `screen`, `minutes`,
`active`, `sector`, `pilots`, `fps`, and `load` for a start, `error` and `where` for a crash.
Analytics Engine has to be switched on once for the account (dashboard > Workers & Pages >
Analytics Engine > Enable; free) before the first deploy with this binding, or `npx wrangler deploy`
fails with code 10089 and the live game stays as it was.
Workers Logs keeps only what the Worker writes (`invocation_logs = false` in `wrangler.toml`), not a
line for every request.

**A dashboard inside Cloudflare: "Razzmatazz players"** (razzmatazzgame.com > Observability >
Dashboards; set up 21 November 2026). Its charts read the dataset *Workers Observability - Logs*:

- **Active players** (timeseries, 5-minute buckets): beats (`pulse` = beat) with `active` = 1, by
  `mode`. Each player sends one beat every five minutes, so at 5-minute buckets a bar's height is the
  number of players then (single player, hosts and guests).
- **Games opened** (stat): `pulse` = start.
- **Controls** (doughnut) and **Countries** (top list): starts by `controls` and by `country`.
- **Errors** (top list): `pulse` = error, by `error` and `build`.

Limits of these dashboards: a chart can only count log lines (or time the Worker), not count distinct
values or average a field, so exact distinct players, median frame rate and load time are in the
Query Builder (Workers & Pages > razzmatazz-lite > Observability: Count Distinct of `page`, P50 of
`fps`) or on the stats page. The country map only takes Cloudflare's own country field, so countries
are a list. A field can be picked only once a log line has carried it. It needs no token or sign-in
setup, but it reaches back only 3 days, as far as the logs are kept; the stats page below reads the 3
months in Analytics Engine. (One labelled test crash, "TEST - dashboard setup (ignore)", build
`test`, was sent on 21 November to make the `error` field selectable.)

**The stats page**, https://razzmatazzgame.com/stats (`tools/signal/stats.ts`): playing now, visits
and hours played a day for 30 days, controls, browsers, countries, where the time goes, frame rate
and load time, and the crashes of the last 7 days grouped by message and build. It reads the reports
with the SQL API and runs no script. Until the setup below is done it says it is not set up. Setup,
once:

1. **A read-only API token.** Dashboard > My Profile > API Tokens > Create Token > Custom token:
   permission *Account > Account Analytics > Read*, on this account only. Then, in the project:

   ```
   npx wrangler secret put STATS_TOKEN
   ```

   and paste the token when asked. It is stored encrypted with the Worker; it is never in the
   repository.
2. **Cloudflare Access in front of `/stats`.** Dashboard > Zero Trust (the first time: choose the Free
   plan, $0 for up to 50 users; the checkout asks to accept the terms and keeps the card on file for
   use beyond the free limits) > Access controls > Applications > Create new application > Self-hosted.
   Domain `razzmatazzgame.com`, path `stats`. Policy: Allow, Include > Emails > your own email. The
   sign-in is a one-time code by email. Save.
3. **Tell the Worker which Access application to trust:** the team's domain and the application's
   *Application Audience (AUD) Tag* (the application's Additional settings), as Worker secrets so no
   code deploy is needed:

   ```
   npx wrangler secret put ACCESS_TEAM
   npx wrangler secret put ACCESS_AUD
   ```

   Neither is really secret; secrets simply apply to the live Worker at once and survive every
   deploy. (Never also define them under `[vars]` in `wrangler.toml`: the names would clash.) The
   page checks Access's signed pass itself as well, so it stays shut even if Access is ever switched
   off.

   As set up on 21 November 2026: the Access application "Razzmatazz stats page" with the policy
   "Only Jason (stats page)", team domain `wandering-forest-f468.cloudflareaccess.com` (the name
   Cloudflare gave the team; it can be renamed under Zero Trust settings, and then `ACCESS_TEAM`
   must follow).

Each view of the page makes six queries and it refreshes every five minutes: an open tab uses about
1,700 of the 10,000 reads a day the free plan allows.

**Turning a crash location into a source line.** Locations are in the minified build
(`assets/index-<hash>.js:1:482113`). `npm run build` keeps each build's source map in `.sourcemaps/`
(git ignores it; the maps never go into `dist/`, so they are not published), and

```
node tools/signal/where.mjs "assets/index-DoGZ-gWz.js:1:482113"
```

names the file, line and function. A build made in a temporary export (see above) keeps its map in
that folder's `.sourcemaps/`: copy it into the project's before deleting the export. The stats page's
*Builds running* table says which build each crash came from.

## Player feedback

The FEEDBACK item in the game's menus (`src/ui/feedback.ts`) posts a bug report, an idea or anything
else, with an optional way to reach the player and the game's context (build, scene, mode, sector,
controls, screen, browser), to `/signal/feedback`. The Worker (`tools/signal/feedback.ts`) checks it,
allows 5 an hour from one address and 40 a day from everyone together (429 beyond, so a flood never
reaches the inbox), writes a copy to Workers Logs, and emails it:

- Subject `[Razzmatazz] BUG: <first line>`, from `feedback@razzmatazzgame.com`. The player's contact is
  the Reply-To only when it is one plain email address, so replying reaches them.
- The address it goes to is never in the game, the repository or a reply: it is the Worker secret
  `FEEDBACK_TO`, and Cloudflare only delivers to addresses verified in the account (free on every
  plan for verified addresses).
- A **bug report can carry a screenshot**: the game as it was just before the menu opened (the game's
  own picture, never the rest of the player's screen), sent as a JPEG or PNG data URL in `shot`, at
  most 600 KB, only with kind BUG; the player can leave it out. It arrives as `screenshot.jpg`
  attached to the email; the log copy only notes its size. A screenshot that is not a real JPEG or
  PNG, or is too big, is dropped and the report still sent. The dev and preview servers save one to
  `.gallery/feedback/` instead.

Replies: 204 sent; 400 a bad request; 413 too long; 429 too often; 503 email not set up yet; 502 the
email could not be sent. On 503 and 502 the report is still in Workers Logs (search for `feedback`).

**Setup, once** (done on 22 November 2026; without it the form answers 503 and reports are only in
Workers Logs):

1. **Email Routing for the domain.** Dashboard > razzmatazzgame.com > Email > Email Routing: enable it
   (onboard the domain). It adds the domain's MX, SPF and DKIM records; the domain receives no other
   mail, so nothing else changes.
2. **Your address as a destination.** Email Routing > Destination addresses: add the address feedback
   should reach, then open the email Cloudflare sends and select *Verify email address* (the email of
   the Cloudflare account itself is verified at once).
3. **Tell the Worker where to send,** in the project folder, typing the same address when asked:

   ```
   npx wrangler secret put FEEDBACK_TO
   ```

4. **The binding:** the `[[send_email]]` block in `wrangler.toml` (commented out until Email Routing
   was set up, so no deploy depended on it; a deploy with it needs Email Routing on the account).

`npm run dev` and `npm run preview` take feedback too: they check and limit it the same way and print
the email they would send instead of sending it.

## What protects what

- **Session codes only let a guest knock.** Opening a room returns a random host token; collecting
  guests' offers (which carry their network addresses), answering them and closing the room all need
  it. A code that is in use cannot be opened again, so nobody can take over a live session; the one
  exception is its own host, presenting that token (a reloaded page takes its session's code back,
  and what was waiting for the old page is dropped).
- **Limits per caller address** (`tools/signal/rooms.ts`; an IPv6 caller counts by its /64 network, `tools/signal/address.ts`): 30 lookups of codes that do not exist per
  10 minutes (guessing among about a billion codes gets nowhere), 20 new rooms per 10 minutes, 900
  calls a minute. At most 5,000 rooms, 8 offers and 8 answers waiting per room (a session has at most
  three guests), and about 4 million characters of them in all rooms together (503 "busy" past that);
  stale rooms and messages expire.
- **Size limits, checked before anything is read** (`tools/signal/body.ts`): a room call's body at
  most 33 KB (an offer is 16 KB at most; a real one is about 1 KB), a play report 4 KB, feedback 1 MB.
  A body that says it is bigger is refused unread (413), and one with no stated size stops being read
  the moment it passes the limit. The rooms object only ever gets a copy cut to size, so one huge
  request (Cloudflare accepts up to 100 MB) cannot fill its memory and drop every waiting room.
- **Same site only.** The API refuses calls made from other websites' pages.
- **Security headers** on every page (`public/_headers`): a content security policy that allows only
  the game's own files, no framing, no camera, microphone or location, no referrer.
- **Nothing secret ships.** The build holds no keys; the ElevenLabs key is only used by
  tools on the development machine. Source maps are not published.
- Player names and chat are filtered to letters, digits and punctuation and drawn on the canvas, so
  they cannot inject anything into the page.

Extra layer, set up 22 Nov 2026 (security check): the free plan's one WAF rate-limiting rule,
"Signal API flood guard" (Security > Security rules): a path starting with `/signal/`, more than 120
requests in 10 seconds from one IP, blocked for 10 seconds. A host polls about 15 times in 10 seconds
and a joining guest about 20, so a household with a host and three guests joining at once still fits.
It stops floods before they reach the Worker.
That matters because the limits above answer 429 from inside the Worker, and every such answer still
counts against the 100,000 requests a day. A rule slows a flood down (a single address then needs
hours, not minutes, to use up the day's requests) but cannot make the day's budget unreachable;
only the Workers Paid plan (10 million a month) does that. WAF rules belong to a domain (zone) on your Cloudflare account;
the workers.dev address is in Cloudflare's own zone, where they cannot be added.

Also set on 22 Nov 2026 (SSL/TLS > Edge Certificates; DNS > Settings; Email > DMARC Management):
minimum TLS 1.2; HSTS on (6 months, include subdomains, no preload; turning HTTPS off now locks
visitors out for up to six months); DNSSEC on (Cloudflare Registrar adds the DS record itself); a
DMARC record `p=none` whose reports go to Cloudflare's DMARC Management (not a personal address,
since the record is public). Once those reports show the feedback emails passing, the policy can go to
`quarantine`.

## The free plan's budget

Static files cost nothing. Each `/signal` call counts once against the Workers allowance (100,000
requests a day) and once against Durable Objects (100,000 a day); both reset at midnight UTC.

- A host looks for guests every 0.7 s in the lobby, then every 3 s once the session is launched: about
  1,200 calls an hour while a session runs.
- A guest joining makes a few calls a second for the few seconds it takes.
- Play reports: about 13 calls an hour for each player (a start, a beat every five minutes, the odd
  crash). They do not touch Durable Objects.

So roughly 80 session-hours a day fit in the free plan. If it runs out, hosting and joining fail until
midnight UTC (sessions already connected play on: they no longer need the service).

## Privacy

The game sends anonymous play reports and crash reports to its own server (see "Watching the live
game"): no cookies, nothing stored on the device, no address kept, only a page id that is forgotten
when the page closes. The credits say so.

Feedback a player sends from the menu (see "Player feedback") reaches the developer by email with
whatever contact the player chose to give, and a copy is kept in Workers Logs for 3 days. It carries
the player's country and browser family, never their address. A bug report can also carry a
screenshot of the game, which may show player names or chat that were on screen; the player can
leave it out, and it goes only into the email, not the logs.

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
