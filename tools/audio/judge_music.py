"""
Judge the game's music, locally: gallery/music/<prefix>_<song>.wav (rendered by the game's own
engine, see renderSong in src/audio/music.ts) -> gallery/music/<prefix>_judge.md.

Two kinds of listening, both on this machine:
  CLAP (laion/clap-htsat-unfused, on the GPU) hears ten-second windows of each song and says
    fit         how close they sound to what the song is for ("menacing bass-heavy electronic...")
    genre       how close to the game's style (French-house electro-funk in the Daft Punk vein)
    polish      "polished professional production" against "cheap thin MIDI music", as a difference
    drift       how much the sound changes across the song (1 - similarity between windows)
    distinct    how unlike the other songs it is (1 - similarity to each other song)
  librosa measures what CLAP cannot:
    repeats     the share of 4-bar stretches that are near copies of another stretch (lower is
                better: a long song that is the same four bars sixty times scores near 1)
    low/mid/high  where the energy sits (combat should sit low), and clipping

Run with the original game's audio environment (torch, transformers, librosa):
  "../Razzmatazz/tools/.audiocraft_env/Scripts/python.exe" tools/audio/judge_music.py [--prefix base]
"""
import argparse
import glob
import json
import os

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
DIR = os.path.join(ROOT, "gallery", "music")
BPM = 116
BAR = 4 * 60 / BPM

# What each song is for: the judge scores windows against the best of these.
INTENT = {
    "title": ["an energetic French house anthem with a vocoder melody", "funky electro disco with a big drop"],
    "flight": ["mellow funky electronic groove for cruising", "laid back French house with filtered chords"],
    "combat": ["dark menacing bass-heavy electronic music", "threatening low synth bass and pounding drums", "tense aggressive electro"],
    "port": ["upbeat disco funk with clavinet and electric piano", "groovy nu-disco"],
    "bar": ["relaxed jazzy lounge music with electric piano", "smooth late night downtempo groove"],
    "boarding": ["dark tense minimal electronic music", "suspenseful ticking sci-fi ambience with low pulse"],
}
GENRE = ["electro funk music like Daft Punk", "French house music"]
GOOD = ["polished professional music production, rich and full"]
CHEAP = ["cheap thin MIDI music, amateur synth", "repetitive boring loop"]


class Clap:
    def __init__(self):
        import torch
        from transformers import ClapModel, ClapProcessor
        self.torch = torch
        self.model = ClapModel.from_pretrained("laion/clap-htsat-unfused").to("cuda").eval()
        self.proc = ClapProcessor.from_pretrained("laion/clap-htsat-unfused")

    def _norm(self, e):
        e = e if isinstance(e, self.torch.Tensor) else e.pooler_output
        return self.torch.nn.functional.normalize(e, dim=-1)

    def text(self, texts):
        with self.torch.no_grad():
            t = self.proc(text=texts, return_tensors="pt", padding=True).to("cuda")
            return self._norm(self.model.get_text_features(**t))

    def audio(self, clips):
        with self.torch.no_grad():
            a = self.proc(audio=clips, sampling_rate=48000, return_tensors="pt").to("cuda")
            return self._norm(self.model.get_audio_features(**a))


def windows(x, sr, seconds=10.0, hop=5.0):
    n, h = int(seconds * sr), int(hop * sr)
    return [x[i:i + n] for i in range(0, max(1, len(x) - n + 1), h)]


def repeats(x, sr):
    """Share of 4-bar segments that are near copies of another one, compared sixteenth by sixteenth:
    the pitch content (chroma, the bass and drums taken out by a high-pass) and the rhythm of the
    upper parts (onset strength) on the song's own grid, so a different melody over the same groove
    counts as different, and the same groove with nothing new over it counts as a copy."""
    import librosa
    from scipy.signal import butter, sosfilt
    hp = sosfilt(butter(4, 300, "highpass", fs=sr, output="sos"), x)
    step = BAR / 16
    seg = int(4 * BAR * sr)
    feats = []
    for i in range(0, len(x) - seg + 1, seg):
        y = hp[i:i + seg]
        hop = 512
        c = librosa.feature.chroma_stft(y=y, sr=sr, hop_length=hop)
        o = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
        # Average each into its sixteenth on the grid.
        n = 64
        idx = np.minimum(n - 1, (np.arange(c.shape[1]) * hop / sr / step).astype(int))
        C = np.zeros((12, n)); O = np.zeros(n); k = np.zeros(n)
        for j, b in enumerate(idx):
            C[:, b] += c[:, j]; O[b] += o[min(j, len(o) - 1)]; k[b] += 1
        k = np.maximum(k, 1)
        C /= k; O /= k
        f = np.concatenate([C.ravel() / (np.linalg.norm(C) + 1e-9), 0.5 * O / (np.linalg.norm(O) + 1e-9)])
        feats.append(f / (np.linalg.norm(f) + 1e-9))
    if len(feats) < 2:
        return 0.0, len(feats)
    F = np.array(feats)
    sim = F @ F.T
    # A segment is a repeat if it nearly copies one that came EARLIER: the score is the share of the
    # song that is repeats (a 32-bar form played twice in 64 bars scores about 0.5, not 1).
    rep = [i for i in range(1, len(F)) if sim[i, :i].max() > 0.97]
    # And how far into the song new material keeps coming: the bar of the last new segment.
    new = [i for i in range(len(F)) if i == 0 or sim[i, :i].max() <= 0.97]
    return float(len(rep) / len(F)), (max(new) + 1) * 4


def bands(x, sr):
    spec = np.abs(np.fft.rfft(x[: sr * 60])) ** 2
    f = np.fft.rfftfreq(min(len(x), sr * 60), 1 / sr)
    tot = spec.sum() + 1e-12
    return [float(spec[(f >= a) & (f < b)].sum() / tot) for a, b in ((20, 250), (250, 2500), (2500, 20000))]


def db(v):
    return round(10 * np.log10(max(v, 1e-9)), 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prefix", default="base")
    args = ap.parse_args()
    files = sorted(glob.glob(os.path.join(DIR, f"{args.prefix}_*.wav")))
    songs = [os.path.basename(f)[len(args.prefix) + 1:-4] for f in files]
    clap = Clap()
    genre_t, good_t, cheap_t = clap.text(GENRE), clap.text(GOOD), clap.text(CHEAP)
    rows, means = {}, {}
    for f, name in zip(files, songs):
        x, sr = sf.read(f, dtype="float32", always_2d=True)
        x = x.mean(axis=1)
        if sr != 48000:
            raise SystemExit(f"{f}: expected 48 kHz")
        win = windows(x, sr)
        emb = clap.audio(win)
        intent = clap.text(INTENT.get(name, GENRE))
        fit = (emb @ intent.T).max(dim=1).values.mean().item()
        genre = (emb @ genre_t.T).max(dim=1).values.mean().item()
        polish = ((emb @ good_t.T).max(dim=1).values - (emb @ cheap_t.T).max(dim=1).values).mean().item()
        sim = (emb @ emb.T).cpu().numpy()
        k = len(win)
        drift = float(1 - (sim.sum() - k) / max(1, k * k - k))
        means[name] = clap.torch.nn.functional.normalize(emb.mean(dim=0, keepdim=True), dim=-1)
        rep, fresh = repeats(x, sr)
        low, mid, high = bands(x, sr)
        clip = float((np.abs(x) > 0.99).mean())
        rows[name] = dict(seconds=round(len(x) / sr, 1), fit=round(fit, 3), genre=round(genre, 3), polish=round(polish, 3),
                          drift=round(drift, 3), repeats=round(rep, 2), new_until_bar=fresh, low=db(low), mid=db(mid),
                          high=db(high), clipping=round(clip * 100, 3))
    for a in songs:
        others = [(means[a] @ means[b].T).item() for b in songs if b != a]
        rows[a]["distinct"] = round(1 - (max(others) if others else 0), 3)
        rows[a]["closest"] = max(((means[a] @ means[b].T).item(), b) for b in songs if b != a)[1] if others else ""
    with open(os.path.join(DIR, f"{args.prefix}_judge.json"), "w") as fh:
        json.dump(rows, fh, indent=1)
    cols = ["seconds", "fit", "genre", "polish", "drift", "repeats", "new_until_bar", "distinct", "closest", "low", "mid", "high", "clipping"]
    with open(os.path.join(DIR, f"{args.prefix}_judge.md"), "w") as fh:
        fh.write(f"# Music judge: {args.prefix}\n\nCLAP fit/genre/polish (higher better), drift (how much the sound changes, higher = more varied), "
                 "repeats (share of 4-bar stretches that nearly copy an earlier one, lower better), new_until_bar (the last bar where new material starts), distinct (unlike the nearest other song, higher better), "
                 "energy by band in dB of the total (low <250 Hz, mid to 2.5 kHz, high above; a bright mix has high above about -15), clipping %.\n\n")
        fh.write("| song | " + " | ".join(cols) + " |\n|" + "---|" * (len(cols) + 1) + "\n")
        for n in songs:
            fh.write(f"| {n} | " + " | ".join(str(rows[n][c]) for c in cols) + " |\n")
    for n in songs:
        print(n, rows[n], flush=True)


if __name__ == "__main__":
    main()
