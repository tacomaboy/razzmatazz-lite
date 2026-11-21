/**
 * The pipes between a host and its guests. A session is a star: each guest has one link to the
 * host, and the host has one per guest. A link carries two kinds of message: reliable and ordered
 * (events, requests, chat) and unreliable and unordered (snapshots and controls, where only the
 * newest matters and a late one is worse than none).
 *
 * Two transports with the same shape:
 * - local: a BroadcastChannel between tabs of one browser, for building and testing on one machine
 *   with no network at all (everything is reliable there);
 * - rtc: WebRTC data channels, browser to browser, set up through a small signaling service that
 *   turns the session code into a connection (see signal.ts). ICE is not trickled: each side waits
 *   for its candidates and sends one description, which keeps the signaling to two messages.
 *
 * Messages are JSON values; the protocol on top decides what they are.
 */
import { makeCode, makePeerId } from './code';
import { CodeInUse, Signal } from './signal';

export interface Link {
  /** The peer at the other end (a guest's id on the host; 'host' on a guest). */
  readonly peer: string;
  readonly open: boolean;
  send(msg: unknown, reliable?: boolean): void;
  onMessage: ((msg: unknown) => void) | null;
  onClose: (() => void) | null;
  close(): void;
}

export interface Host {
  /** The session's code (over WebRTC, possibly not the one asked for: that one was in use). */
  readonly code: string;
  /** The signaling service's secret for that code (WebRTC only), so a reloaded host can take the code back. */
  readonly token?: string;
  /** A guest has connected; the protocol takes it from here. */
  onJoin: ((link: Link) => void) | null;
  /** How often to look for guests knocking (ms): often in the lobby, less once the session is under way. */
  pace?(ms: number): void;
  close(): void;
}

export type TransportKind = 'local' | 'rtc';

// --------------------------------------------------------------------------------------------
// Local (BroadcastChannel)
// --------------------------------------------------------------------------------------------

interface Envelope { from: string; to: string; kind: 'hello' | 'welcome' | 'msg' | 'bye'; data?: unknown }

class LocalLink implements Link {
  open = true;
  onMessage: ((msg: unknown) => void) | null = null;
  onClose: (() => void) | null = null;
  constructor(readonly peer: string, private self: string, private ch: BroadcastChannel, private drop: () => void) {}
  send(msg: unknown): void {
    if (this.open) this.ch.postMessage({ from: this.self, to: this.peer, kind: 'msg', data: msg } satisfies Envelope);
  }
  close(): void {
    if (!this.open) return;
    this.ch.postMessage({ from: this.self, to: this.peer, kind: 'bye' } satisfies Envelope);
    this.ended();
  }
  /** The other end went away (or we closed). */
  ended(): void {
    if (!this.open) return;
    this.open = false;
    this.drop();
    this.onClose?.();
  }
}

export function hostLocal(code: string): Host {
  const ch = new BroadcastChannel(`razz-net-${code}`);
  const links = new Map<string, LocalLink>();
  const host: Host = {
    code,
    onJoin: null,
    close() {
      for (const l of [...links.values()]) l.close();
      ch.close();
    },
  };
  ch.onmessage = (ev: MessageEvent<Envelope>) => {
    const e = ev.data;
    if (!e || (e.to !== 'host' && e.to !== '*')) return;
    if (e.kind === 'hello' && !links.has(e.from)) {
      const l = new LocalLink(e.from, 'host', ch, () => links.delete(e.from));
      links.set(e.from, l);
      ch.postMessage({ from: 'host', to: e.from, kind: 'welcome' } satisfies Envelope);
      host.onJoin?.(l);
    } else if (e.kind === 'msg') links.get(e.from)?.onMessage?.(e.data);
    else if (e.kind === 'bye') links.get(e.from)?.ended();
  };
  return host;
}

export function joinLocal(code: string, timeoutMs = 4000): Promise<Link> {
  const ch = new BroadcastChannel(`razz-net-${code}`);
  const me = makePeerId();
  return new Promise((resolve, reject) => {
    let link: LocalLink | null = null;
    const timer = setTimeout(() => {
      if (link) return;
      ch.close();
      reject(new Error('NO HOST WITH THAT CODE'));
    }, timeoutMs);
    ch.onmessage = (ev: MessageEvent<Envelope>) => {
      const e = ev.data;
      if (!e || e.from !== 'host' || e.to !== me) return;
      if (e.kind === 'welcome' && !link) {
        clearTimeout(timer);
        link = new LocalLink('host', me, ch, () => ch.close());
        resolve(link);
      } else if (e.kind === 'msg') link?.onMessage?.(e.data);
      else if (e.kind === 'bye') link?.ended();
    };
    ch.postMessage({ from: me, to: 'host', kind: 'hello' } satisfies Envelope);
  });
}

// --------------------------------------------------------------------------------------------
// WebRTC
// --------------------------------------------------------------------------------------------

class RtcLink implements Link {
  onMessage: ((msg: unknown) => void) | null = null;
  onClose: (() => void) | null = null;
  private closed = false;
  constructor(readonly peer: string, private pc: RTCPeerConnection, private rel: RTCDataChannel, private unrel: RTCDataChannel) {
    const recv = (ev: MessageEvent): void => {
      try { this.onMessage?.(JSON.parse(ev.data as string)); } catch { /* a malformed message is dropped */ }
    };
    rel.onmessage = recv;
    unrel.onmessage = recv;
    const down = (): void => this.ended();
    rel.onclose = down;
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') down();
    };
  }
  get open(): boolean {
    return !this.closed && this.rel.readyState === 'open';
  }
  send(msg: unknown, reliable = true): void {
    const ch = reliable || this.unrel.readyState !== 'open' ? this.rel : this.unrel;
    if (ch.readyState !== 'open') return;
    // An unreliable channel that has fallen behind drops the message rather than queue it.
    if (!reliable && ch.bufferedAmount > 64 * 1024) return;
    ch.send(JSON.stringify(msg));
  }
  close(): void {
    if (this.closed) return;
    try { this.rel.close(); this.unrel.close(); this.pc.close(); } catch { /* already down */ }
    this.ended();
  }
  private ended(): void {
    if (this.closed) return;
    this.closed = true;
    try { this.pc.close(); } catch { /* already down */ }
    this.onClose?.();
  }
}

/** Public STUN servers for players behind home routers (not needed between tabs on one machine). */
export const PUBLIC_STUN: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

function rtcConfig(iceServers: RTCIceServer[]): RTCConfiguration {
  return { iceServers };
}

/** Wait until ICE gathering is complete (or a short timeout: whatever was found by then goes). */
function gathered(pc: RTCPeerConnection, ms = 2500): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') { clearTimeout(t); resolve(); }
    });
  });
}

function channelOpen(ch: RTCDataChannel, ms: number): Promise<void> {
  if (ch.readyState === 'open') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('CONNECTION TIMED OUT')), ms);
    ch.addEventListener('open', () => { clearTimeout(t); resolve(); });
  });
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Host a session over WebRTC: register the code (another, if that one is in use), then answer every
 * guest's offer. `token`: what the service gave this host for that code before, to take it back.
 */
export async function hostRtc(code: string, signal: Signal, iceServers: RTCIceServer[] = [], token = ''): Promise<Host> {
  for (let tries = 0; ; tries++) {
    try { token = await signal.open(code, token || undefined); break; } catch (e) {
      if (!(e instanceof CodeInUse) || tries >= 4) throw e;
      code = makeCode();
    }
  }
  let running = true, after = 0, every = 700;
  const links = new Set<RtcLink>();
  const host: Host = {
    code,
    token,
    onJoin: null,
    pace(ms: number) { every = Math.max(300, ms); },
    close() {
      running = false;
      for (const l of [...links]) l.close();
      void signal.close(code, token).catch(() => undefined);
    },
  };
  const accept = async (id: string, sdp: string): Promise<void> => {
    const pc = new RTCPeerConnection(rtcConfig(iceServers));
    const chans: Record<string, RTCDataChannel> = {};
    const got = new Promise<void>((resolve) => {
      pc.ondatachannel = (ev) => {
        chans[ev.channel.label] = ev.channel;
        if (chans.r && chans.u) resolve();
      };
    });
    await pc.setRemoteDescription({ type: 'offer', sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    await signal.answer(code, id, pc.localDescription!.sdp, token);
    await got;
    await Promise.all([channelOpen(chans.r, 15000), channelOpen(chans.u, 15000)]);
    const link = new RtcLink(id, pc, chans.r, chans.u);
    links.add(link);
    const was = link.onClose;
    link.onClose = () => { links.delete(link); was?.(); };
    host.onJoin?.(link);
  };
  // Poll for offers while the session is open.
  void (async () => {
    while (running) {
      try {
        const offers = await signal.offers(code, after, token);
        for (const o of offers) {
          after = Math.max(after, o.n);
          void accept(o.id, o.sdp).catch(() => undefined);
        }
      } catch { /* the signaling service blinked: try again */ }
      await sleep(every);
    }
  })();
  return host;
}

/** Join a session over WebRTC: offer, wait for the host's answer, open the two channels. */
export async function joinRtc(code: string, signal: Signal, iceServers: RTCIceServer[] = [], timeoutMs = 20000): Promise<Link> {
  const pc = new RTCPeerConnection(rtcConfig(iceServers));
  const rel = pc.createDataChannel('r', { ordered: true });
  const unrel = pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 });
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const id = makePeerId();
  await signal.offer(code, id, pc.localDescription!.sdp);
  const until = performance.now() + timeoutMs;
  let sdp: string | null = null;
  while (!sdp && performance.now() < until) {
    sdp = await signal.answerFor(code, id).catch(() => null);
    if (!sdp) await sleep(500);
  }
  if (!sdp) { pc.close(); throw new Error('THE HOST DID NOT ANSWER'); }
  await pc.setRemoteDescription({ type: 'answer', sdp });
  await Promise.all([channelOpen(rel, Math.max(1000, until - performance.now())), channelOpen(unrel, Math.max(1000, until - performance.now()))]);
  return new RtcLink('host', pc, rel, unrel);
}

// --------------------------------------------------------------------------------------------
// Either
// --------------------------------------------------------------------------------------------

/**
 * Where the signaling service lives: /signal on the game's own address (the dev server's, or the
 * deployed Worker's), unless VITE_SIGNAL_URL names another at build time.
 */
export function defaultSignal(): Signal {
  const url = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SIGNAL_URL;
  return new Signal(url || '/signal');
}

export async function host(kind: TransportKind, code: string, token = ''): Promise<Host> {
  if (kind === 'local') return hostLocal(code);
  const sig = defaultSignal();
  return hostRtc(code, sig, sig.isLocal ? [] : PUBLIC_STUN, token);
}

export async function join(kind: TransportKind, code: string): Promise<Link> {
  if (kind === 'local') return joinLocal(code);
  const sig = defaultSignal();
  return joinRtc(code, sig, sig.isLocal ? [] : PUBLIC_STUN);
}
