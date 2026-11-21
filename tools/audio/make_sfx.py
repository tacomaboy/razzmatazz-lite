"""
Make Razzmatazz Lite's sound effects: generate takes with ElevenLabs, judge every take with a
local audio model, re-take what the judge rejects, and write the winners to public/sfx/.

THE JUDGE is CLAP (laion/clap-htsat-unfused, run locally on the GPU): it puts audio and text
in one space, so it can say how well a take matches a plain description of what it should be.
A take is scored on
  match     similarity to its own caption ("a laser gun shot, pew")
  impostor  similarity to things it must not be (noise, silence, speech, music...), subtracted
  identity  whether, of all the game's captions, its own is among the closest (a laser that
            sounds more like "coins clinking" than like a laser loses points)
  craft     clipping, dead air, and for one-shots a clear attack; for loops, a steady level
Takes from the original Razzmatazz (its own ElevenLabs set) compete as seeds. A sound whose
best take scores under the bar gets more takes with a firmer prompt, for up to --rounds rounds.

Every paid response is kept untouched in tools/audio/raw/, and every processed take in
tools/audio/takes/<name>/, so a re-run judges what it already has before buying more.

Run with the original game's audio environment (torch, transformers, soundfile, scipy):
  "../Razzmatazz/tools/.audiocraft_env/Scripts/python.exe" tools/audio/make_sfx.py [--only a,b] [--rounds 3] [--dry]

The shipped set must be commercially licensed: run with --licensed on a paid ElevenLabs plan (only
takes bought there can win, and public/sfx is replaced only when every sound has one), with
--max-buys as a credit budget. See docs/hosting.md.
"""
import argparse
import glob
import json
import os
import sys
import time

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
ORIGINAL = os.path.abspath(os.path.join(ROOT, "..", "Razzmatazz"))
ORIG_AUDIO = os.path.join(ORIGINAL, "Assets", "Resources", "Audio")
TAKES = os.path.join(HERE, "takes")
OUT = os.path.join(ROOT, "public", "sfx")
RATE = 48000

sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ORIGINAL, "tools"))
from sounds import ALSO, NEGATIVES, S  # noqa: E402
import generate_game_sfx as gen  # noqa: E402  (the original's ElevenLabs client and clean-up; read-only)

# Paid responses are kept here, never in the original project.
gen.RAW_DIR = os.path.join(HERE, "raw")

FIRMER = " Clean isolated high quality game sound effect, no music, no voices, no background noise."


def to_rate(x, sr):
    if sr == RATE:
        return x.astype(np.float32)
    from math import gcd
    from scipy.signal import resample_poly
    g = gcd(int(sr), RATE)
    return resample_poly(x, RATE // g, int(sr) // g).astype(np.float32)


def process(x, sr, spec):
    """Trim, level, fade and bring to 48 kHz, the same for every source."""
    x = to_rate(np.asarray(x, dtype=np.float32), sr)
    if not spec["loop"]:
        x = gen.trim_to_onset(x, RATE, spec["seconds"])
        # Cut the dead tail: end shortly after the level falls away for good.
        hop = int(0.01 * RATE)
        n = x.size // hop
        if n > 4:
            env = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(axis=1))
            live = np.nonzero(env > env.max() * 0.004)[0]
            if live.size:
                x = x[: min(x.size, (live[-1] + 4) * hop)]
    x, _ = gen.finish(x.copy(), RATE, spec["loop"], seamless=spec["loop"])
    return x


class Judge:
    def __init__(self):
        import torch
        from transformers import ClapModel, ClapProcessor
        self.torch = torch
        self.model = ClapModel.from_pretrained("laion/clap-htsat-unfused").to("cuda").eval()
        self.proc = ClapProcessor.from_pretrained("laion/clap-htsat-unfused")
        names = list(S)
        self.names = names
        # Every caption of every sound; a sound is scored by its best one.
        texts, self.owner = [], []
        for n in names:
            for c in [S[n]["caption"]] + ALSO.get(n, []):
                texts.append(c)
                self.owner.append(n)
        self.owner = np.array(self.owner)
        self.cap = self.text(texts)
        self.neg = self.text(NEGATIVES)

    def text(self, texts):
        with self.torch.no_grad():
            t = self.proc(text=texts, return_tensors="pt", padding=True).to("cuda")
            e = self.model.get_text_features(**t)
            e = e if isinstance(e, self.torch.Tensor) else e.pooler_output
        return self.torch.nn.functional.normalize(e, dim=-1)

    def audio(self, x):
        with self.torch.no_grad():
            a = self.proc(audio=[x], sampling_rate=RATE, return_tensors="pt").to("cuda")
            e = self.model.get_audio_features(**a)
            e = e if isinstance(e, self.torch.Tensor) else e.pooler_output
        return self.torch.nn.functional.normalize(e, dim=-1)

    def score(self, name, x, loop):
        a = self.audio(x)
        sims = (a @ self.cap.T)[0].cpu().numpy()
        negs = (a @ self.neg.T)[0].cpu().numpy()
        # Best caption per sound, then where this sound stands among all of them.
        caps = np.array([sims[self.owner == n].max() for n in self.names])
        i = self.names.index(name)
        match, impostor = float(caps[i]), float(negs.max())
        rank = int((caps > caps[i]).sum())                 # 0 = its own description is the closest
        identity = 0.06 if rank == 0 else 0.03 if rank < 3 else 0.0 if rank < 8 else -0.04
        craft = craft_score(x, loop)
        total = match - 0.4 * max(0.0, impostor - 0.1) + identity + craft
        return dict(total=round(total, 4), match=round(match, 4), impostor=round(impostor, 4), rank=rank, craft=round(craft, 4))


def craft_score(x, loop):
    """Small technical penalties and bonuses (scale: a few hundredths)."""
    clip = float((np.abs(x) > 0.985).mean())
    hop = int(0.01 * RATE)
    n = max(1, x.size // hop)
    env = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(axis=1)) + 1e-9
    dead = float((env < env.max() * 0.02).mean())
    s = -min(0.08, clip * 40)
    if loop:
        s += 0.04 / (1.0 + float(env.std() / env.mean())) - 0.02
    else:
        attack = float(np.max(np.diff(env, prepend=env[0]))) / float(env.max())
        s += 0.03 * min(1.0, attack * 2) - 0.05 * max(0.0, dead - 0.3)
    return s


def takes_of(name):
    d = os.path.join(TAKES, name)
    out = []
    for f in sorted(glob.glob(os.path.join(d, "*.wav"))):
        meta = f[:-4] + ".json"
        m = json.load(open(meta)) if os.path.exists(meta) else {}
        out.append((f, m))
    return out


def save_take(name, tag, x, meta):
    d = os.path.join(TAKES, name)
    os.makedirs(d, exist_ok=True)
    f = os.path.join(d, f"{tag}.wav")
    sf.write(f, x, RATE, subtype="PCM_16")
    json.dump(meta, open(f[:-4] + ".json", "w"), indent=1)
    return f


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--rounds", type=int, default=3)
    ap.add_argument("--bar", type=float, default=0.0, help="Re-take sounds whose best total is below this (0: use the seeds' median).")
    ap.add_argument("--dry", action="store_true", help="Judge seeds and existing takes only; buy nothing.")
    ap.add_argument("--rejudge", action="store_true", help="Score existing takes again.")
    ap.add_argument("--more", type=int, default=0, help="Buy this many extra takes of each sound now (with --only), whatever they have.")
    ap.add_argument("--licensed", action="store_true", help="Only takes bought from ElevenLabs can win; the original game's sounds still set the bar but are never used.")
    ap.add_argument("--takes", type=int, default=0, help="Plan at most this many takes per sound (never fewer than the takes it keeps).")
    ap.add_argument("--max-buys", type=int, default=0, help="Buy at most this many takes in this run (a credit budget: 200 credits each).")
    args = ap.parse_args()
    names = [n for n in S if not args.only or n in args.only.split(",")]

    t0 = time.time()
    judge = Judge()
    print(f"[judge] CLAP ready in {time.time() - t0:.1f}s", flush=True)
    eleven = None
    buys = 0

    def planned(n):
        s = S[n]
        return max(s["variants"], min(s["takes"], args.takes)) if args.takes else s["takes"]

    def budget_left():
        return not args.max_buys or buys < args.max_buys

    # Seeds: the original game's effects, processed the same way.
    for n in names:
        spec = S[n]
        for seed in spec["seeds"]:
            tag = f"seed_{seed}"
            if os.path.exists(os.path.join(TAKES, n, tag + ".wav")) and not args.rejudge:
                continue
            x, sr = sf.read(os.path.join(ORIG_AUDIO, seed + ".wav"), dtype="float32", always_2d=True)
            y = process(x.mean(axis=1), sr, spec)
            save_take(n, tag, y, dict(source=f"original {seed}", prompt="", **judge.score(n, y, spec["loop"])))

    if args.rejudge:
        for n in names:
            for f, m in takes_of(n):
                y, _ = sf.read(f, dtype="float32")
                m.update(judge.score(n, y, S[n]["loop"]))
                json.dump(m, open(f[:-4] + ".json", "w"), indent=1)

    # The bar: by default, what the original's own sounds score against their captions.
    # (Seeds only: counting bought takes too would raise the bar with every purchase.)
    seed_best = []
    for n in names:
        seeds = [m["total"] for _, m in takes_of(n) if m.get("source", "").startswith("original")]
        if seeds:
            seed_best.append(max(seeds))
    bar = args.bar or (float(np.median(seed_best)) if seed_best else 0.3)
    print(f"[judge] bar {bar:.3f}", flush=True)

    if args.more and not args.dry:
        eleven = gen.ElevenLabsSfx()
        for n in names:
            spec = S[n]
            eleven.label = n
            for k in range(args.more):
                if not budget_left():
                    break
                try:
                    x, sr = eleven.generate(spec["prompt"], spec["seconds"] + (0 if spec["loop"] else 0.4), spec["loop"])
                except Exception as e:  # noqa: BLE001
                    print(f"[{n}] generation failed: {e}", flush=True)
                    break
                buys += 1
                y = process(x, sr, spec)
                sc = judge.score(n, y, spec["loop"])
                save_take(n, f"el_{int(time.time() * 1000) % 10**9}_m{k}", y,
                          dict(source="elevenlabs", prompt=spec["prompt"], round=9, bought=time.strftime("%Y-%m-%d"), **sc))
                print(f"[{n}] extra take {k}: total {sc['total']:.3f} match {sc['match']:.3f} rank {sc['rank']}", flush=True)

    # Round by round across all the sounds: every sound gets its planned takes before any sound is
    # re-taken, so a --max-buys budget never runs out on re-takes while another sound has none.
    for rnd in range(args.rounds):
        for n in names:
            spec = S[n]
            have = takes_of(n)
            bought = [m for _, m in have if m.get("source") == "elevenlabs"]
            best = max((m["total"] for _, m in have if not args.licensed or m.get("source") == "elevenlabs"), default=-9)
            want = planned(n) if rnd == 0 else 2
            # Round 0 buys the planned takes; later rounds only while the best is under the bar.
            if rnd == 0 and len(bought) >= planned(n):
                continue
            if rnd > 0 and (best >= bar or len(bought) >= planned(n) + 2 * rnd):
                continue
            if args.dry:
                continue
            if eleven is None:
                eleven = gen.ElevenLabsSfx()
            eleven.label = n
            prompt = spec["prompt"] + (FIRMER if rnd > 0 else "")
            for k in range(max(0, want - (len(bought) if rnd == 0 else 0))):
                if not budget_left():
                    print(f"[{n}] --max-buys {args.max_buys} reached: buying no more", flush=True)
                    break
                try:
                    x, sr = eleven.generate(prompt, spec["seconds"] + (0 if spec["loop"] else 0.4), spec["loop"])
                except Exception as e:  # noqa: BLE001
                    print(f"[{n}] generation failed: {e}", flush=True)
                    break
                buys += 1
                y = process(x, sr, spec)
                sc = judge.score(n, y, spec["loop"])
                save_take(n, f"el_{int(time.time() * 1000) % 10**9}_{k}", y,
                          dict(source="elevenlabs", prompt=prompt, round=rnd, bought=time.strftime("%Y-%m-%d"), **sc))
                print(f"[{n}] round {rnd} take {k}: total {sc['total']:.3f} match {sc['match']:.3f} rank {sc['rank']}", flush=True)

    # Winners.
    if args.licensed:
        # A licensed set is all or nothing: until every sound has a bought take, the game keeps
        # the sounds it has.
        missing = [n for n in S if not any(m.get("source") == "elevenlabs" for _, m in takes_of(n))]
        if missing:
            print(f"[licensed] {len(missing)} sounds have no bought take yet ({', '.join(missing[:6])}"
                  f"{'...' if len(missing) > 6 else ''}): public/sfx left as it is", flush=True)
            return
    os.makedirs(OUT, exist_ok=True)
    manifest, rows = {}, []
    for n in S:
        have = sorted(takes_of(n), key=lambda fm: -fm[1].get("total", -9))
        if args.licensed:
            have = [fm for fm in have if fm[1].get("source") == "elevenlabs"]
        if not have:
            continue
        keep = have[: S[n]["variants"]]
        files = []
        for i, (f, m) in enumerate(keep):
            out = f"{n}.wav" if i == 0 else f"{n}_{i + 1}.wav"
            y, _ = sf.read(f, dtype="float32")
            sf.write(os.path.join(OUT, out), y, RATE, subtype="PCM_16")
            files.append(out)
        m0 = have[0][1]
        manifest[n] = dict(files=files, loop=S[n]["loop"], score=m0["total"])
        rows.append((n, m0["total"], m0["match"], m0["impostor"], m0["rank"], m0["source"], len(have), m0["total"] >= bar))
    json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)
    if args.licensed:
        # No file of an earlier set may ship beside the licensed one.
        written = {f for m in manifest.values() for f in m["files"]}
        for f in glob.glob(os.path.join(OUT, "*.wav")):
            if os.path.basename(f) not in written:
                os.remove(f)
                print(f"[licensed] removed {os.path.basename(f)} (not in the new set)", flush=True)

    with open(os.path.join(HERE, "report.md"), "w") as fh:
        fh.write(f"# Sound judge report\n\nJudge: CLAP (laion/clap-htsat-unfused), local. Bar: {bar:.3f} "
                 f"(median best score of the original game's own sounds).\n\n")
        fh.write("| sound | total | match | impostor | rank | winner | takes | over bar |\n|---|---|---|---|---|---|---|---|\n")
        for r in rows:
            fh.write(f"| {r[0]} | {r[1]:.3f} | {r[2]:.3f} | {r[3]:.3f} | {r[4]} | {r[5]} | {r[6]} | {'yes' if r[7] else 'NO'} |\n")
    print(f"[done] {len(manifest)} sounds written to public/sfx, report in tools/audio/report.md, "
          f"{sum(1 for r in rows if r[7])} over the bar", flush=True)


if __name__ == "__main__":
    main()
