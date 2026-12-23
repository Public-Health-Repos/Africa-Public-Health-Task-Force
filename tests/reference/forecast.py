"""An independent version of the projection method, in Python and NumPy.

It shares no code with src/lib/forecast.ts. It reads a frozen sample of WHO series
(tests/fixtures/series.json) and writes the results that the website's own code
must match (tests/fixtures/forecast-reference.json).

    python3 tests/reference/forecast.py
"""
import json
import pathlib
import warnings

import numpy as np

warnings.filterwarnings("ignore")
HERE = pathlib.Path(__file__).resolve().parent.parent / "fixtures"
GOAL = 2030
GRID = [(w, v, k) for k in (3, 5) for w in (0, .25, .5, .75, 1) for v in (0, .25, .5, .75, 1)
        if w + v <= 1 and not (w == 0 and v == 0 and k != 3)]
WIDEN = [1 + i / 10 for i in range(21)]


def scales(kind):
    if kind == "log":
        return (lambda v: np.log(np.maximum(v, 1e-3)), np.exp)
    def f(v):
        p = np.clip(np.asarray(v) / 100, .005, .995)
        return np.log(p / (1 - p))
    return f, (lambda z: 100 / (1 + np.exp(-z)))


def predict(Z, o, h, s):
    w, v, k = s
    if w == 0 and v == 0:
        return Z[:, o]
    b = (Z[:, o] - Z[:, o - k]) / k
    return Z[:, o] + h * (w * b + v * np.nanmedian(b))


def run(series, kind):
    isos = list(series)
    years = np.array(sorted({y for s in series.values() for y, _ in s}))
    Y = np.full((len(isos), len(years)), np.nan)
    for i, c in enumerate(isos):
        for y, x in series[c]:
            Y[i, np.where(years == y)[0][0]] = x
    if kind == "log":
        Y = np.where(Y == 0, np.nan, Y)
    f, g = scales(kind)
    Z, T = f(Y), len(years) - 1
    H = GOAL - years[T]
    O = list(range(5, T - H + 1))
    miss = {s: {o: np.abs(g(predict(Z, o, H, s)) - Y[:, o + H]) for o in O} for s in GRID}
    err = {s: {o: Z[:, o + H] - predict(Z, o, H, s) for o in O} for s in GRID}
    choose = lambda known: min(GRID, key=lambda s: np.nanmean(np.concatenate([miss[s][q] for q in known])))
    rows, done = [], []
    for o in O:
        known = [q for q in O if q + H <= o]
        if not known:
            continue
        s = choose(known)
        widen = 1.0
        past = [d for d in done if d[0] + H <= o]
        if past:
            for widen in WIDEN:
                if np.mean([lo * widen <= a <= hi * widen for d in past for lo, hi, a in d[1]]) >= .8:
                    break
        z = predict(Z, o, H, s)
        E = np.array([err[s][q] for q in known])
        here = []
        for i in range(len(isos)):
            y = Z[i, o + H]
            if np.isnan(y) or np.isnan(z[i]):
                continue
            e = E[:, np.arange(len(isos)) != i].ravel()
            lo, hi = np.quantile(e[~np.isnan(e)], [.1, .9])
            a = y - z[i]
            here.append((lo, hi, a))
            rows.append((lo <= a <= hi, lo * widen <= a <= hi * widen, miss[s][o][i], miss[(0, 0, 3)][o][i], lo, hi, a))
        done.append((o, here))
    r = np.array(rows, float)
    ok = ~np.isnan(r[:, 2]) & ~np.isnan(r[:, 3])
    setting = choose(O)
    widen = next((k for k in WIDEN if np.mean((r[:, 4] * k <= r[:, 6]) & (r[:, 6] <= r[:, 5] * k)) >= .8), WIDEN[-1])
    # The live outlook for three countries: middle, 80% range and the chance of halving the gap.
    live = {}
    paths = [(i, [Z[i, o + h] - predict(Z, o, h, setting)[i] for h in range(1, H + 1)]) for o in O for i in range(len(isos))]
    paths = [(i, e) for i, e in paths if not np.isnan(e).any()]
    for c in ("ZMB", "NGA", "ETH"):
        i = isos.index(c)
        end = predict(Z, T, H, setting)[i]
        e = np.array([p[1][-1] for p in paths if p[0] != i]) * widen
        now = Y[i, T]
        half = now / 2 if kind == "log" else 100 - (100 - now) / 2
        futures = g(end + e)
        live[c] = [float(g(end)), *map(float, np.quantile(futures, [.1, .9])), float(np.mean(futures <= half if kind == "log" else futures >= half))]
    return {"horizon": int(H), "n": len(rows), "ratio": float(r[ok, 2].sum() / r[ok, 3].sum()), "typicalMiss": float(np.median(r[ok, 2])),
            "caughtRaw": float(r[:, 0].mean()), "caught": float(r[:, 1].mean()), "setting": list(setting), "widen": float(widen), "live": live}


if __name__ == "__main__":
    sample = json.loads((HERE / "series.json").read_text())
    out = {k: run(m["series"], m["scale"]) for k, m in sample.items()}
    (HERE / "forecast-reference.json").write_text(json.dumps(out, indent=1) + "\n")
    for k, v in out.items():
        print(k, {a: b for a, b in v.items() if a != "live"})
