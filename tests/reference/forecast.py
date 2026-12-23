"""An independent version of the projection method, in Python and NumPy.

It shares no code with src/lib/forecast.ts and is built differently: whole arrays instead
of lists of cases. It reads a frozen sample of WHO series (tests/fixtures/series.json) and
writes the results that the website's own code must match (tests/fixtures/forecast-reference.json).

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
STRETCH = [1 + i / 10 for i in range(21)]
SHARE, FEWEST = .5, 40
# A line to test chances against: at most this rate, or at least this coverage.
LINES = {"log": 25, "logit": 90}


def scales(kind):
    if kind == "log":
        return (lambda v: np.log(np.maximum(v, 1e-3)), np.exp)

    def f(v):
        p = np.clip(np.asarray(v) / 100, .005, .995)
        return np.log(p / (1 - p))
    return f, (lambda z: 100 / (1 + np.exp(-z)))


def run(series, kind):
    f, g = scales(kind)
    isos = list(series)
    years = np.array(sorted({y for s in series.values() for y, _ in s}))
    Y = np.full((len(isos), len(years)), np.nan)
    for r, c in enumerate(isos):
        for y, x in series[c]:
            Y[r, np.searchsorted(years, y)] = np.nan if kind == "log" and x == 0 else x
    Z, C, T = f(Y), len(isos), len(years) - 1
    H = GOAL - years[T]
    O = np.arange(5, T - H + 1)

    # Yearly paces: rows are countries, columns are years, one table for 3 and one for 5 years.
    pace = {k: np.full(Z.shape, np.nan) for k in (3, 5)}
    for k in pace:
        for o in [*O, T]:
            y0 = years[o] - k
            y0 = 2019 if y0 in (2020, 2021) else y0
            a = np.searchsorted(years, y0)
            first = Z[:, a].copy()
            if a > 0:
                around = Z[:, a - 1:a + 2]
                whole = ~np.isnan(around).any(axis=1)
                first[whole] = np.median(around[whole], axis=1)
            pace[k][:, o] = (Z[:, o] - first) / (years[o] - years[a])
    centre = {k: np.nanmedian(p, axis=0) for k, p in pace.items()}
    usable = ~np.isnan(Z) & ~np.isnan(pace[3]) & ~np.isnan(pace[5])
    step = {(w, v, k): np.where(usable, w * np.nan_to_num(pace[k]) + v * centre[k], np.nan) for w, v, k in GRID}
    P = {s: Z[:, O] + H * step[s][:, O] for s in GRID}            # where each blend put each country
    E = {s: Z[:, O + H] - P[s] for s in GRID}                     # how far off, on the working scale
    M = {s: np.abs(g(P[s]) - Y[:, O + H]) for s in GRID}          # and in the measure's own unit

    def keep(known):
        use = {s: M[s][:, known] for s in GRID}
        average = {s: np.nanmean(use[s]) for s in GRID}
        best = min(GRID, key=average.get)
        out = []
        for s in GRID:
            d = np.nanmean(use[s] - use[best], axis=1)
            d = d[~np.isnan(d)]
            if s == best or d.mean() <= 2 * d.std(ddof=1) / np.sqrt(len(d)):
                out.append(s)
        return out

    # In the live outlook a past case is replayed year by year, so every year on the way needs a figure.
    whole_way = np.array([~np.isnan(Z[:, o:o + H + 1]).any(axis=1) for o in O]).T

    def futures(known, blends, target, level, start, live=False):
        """All past errors of similar countries, added to every blend's own prediction."""
        away = np.abs(Z[:, O[known]] - level)
        away[np.isnan(E[GRID[0]][:, known])] = np.inf
        if live:
            away[~whole_way[:, known]] = np.inf
        away[target] = np.inf
        flat = np.sort(away[np.isfinite(away)])
        m = max(FEWEST, int(np.ceil(len(flat) * SHARE)))
        like = away <= (flat[m - 1] + 1e-9 if m < len(flat) else flat[-1])
        return np.concatenate([start[s] + E[s][:, known][like] for s in blends])

    def stretch(r):
        return next((k for k in STRETCH if np.mean([m + (lo - m) * k <= y <= m + (hi - m) * k for m, lo, hi, y in r]) >= .8), STRETCH[-1])

    rows = []
    line = f(LINES[kind])
    for j, o in enumerate(O):
        known = np.where(O + H <= o)[0]
        if not len(known):
            continue
        blends = keep(known)
        earlier = [r["box"] for r in rows if O[r["j"]] + H <= o]
        k = stretch(earlier) if earlier else 1.
        for i in np.where(~np.isnan(E[GRID[0]][:, j]))[0]:
            v = futures(known, blends, i, Z[i, o], {s: P[s][i, j] for s in blends})
            m, lo, hi = np.quantile(v, [.5, .1, .9])
            y, act = Z[i, o + H], Y[i, o + H]
            wide = m + (v - m) * k
            q = np.arange(1, 20) / 20
            x = g(np.quantile(wide, q))
            pinball = np.where(act < x, (1 - q) * (x - act), q * (act - x))
            rows.append({"j": j, "i": i, "box": (m, lo, hi, y), "raw": lo <= y <= hi, "in": m + (lo - m) * k <= y <= m + (hi - m) * k,
                         "miss": abs(g(m) - act), "none": abs(Y[i, o] - act), "crps": 2 * pinball.mean(),
                         "said": np.mean(wide <= line if kind == "log" else wide >= line)})
    of = lambda key: np.array([r[key] for r in rows], float)
    inside, who = of("in"), of("i")
    c = inside.mean()
    clusters = np.array([(inside[who == i] - c).sum() for i in np.unique(who)])
    m = len(clusters)
    variance = (clusters ** 2).sum() / len(rows) ** 2 * m / (m - 1)

    # The live outlook for three countries: middle, 80% range and the chance of halving the gap.
    blends, k = keep(np.arange(len(O))), stretch([r["box"] for r in rows])
    live = {}
    for name in ("ZMB", "NGA", "ETH"):
        i = isos.index(name)
        v = futures(np.arange(len(O)), blends, i, Z[i, T], {s: Z[i, T] + H * step[s][i, T] for s in blends}, live=True)
        mid = np.median(v)
        end = g(mid + (v - mid) * k)
        now = Y[i, T]
        half = now / 2 if kind == "log" else 100 - (100 - now) / 2
        live[name] = [float(g(mid)), *map(float, g(mid + (np.quantile(v, [.1, .9]) - mid) * k)), float(np.mean(end <= half if kind == "log" else end >= half))]
    return {"horizon": int(H), "n": len(rows), "worth": float(c * (1 - c) / variance), "ratio": float(of("miss").sum() / of("none").sum()),
            "crps": float(of("crps").sum() / of("none").sum()), "typicalMiss": float(np.median(of("miss"))), "caughtRaw": float(of("raw").mean()),
            "caught": float(c), "said": float(of("said").mean()), "blends": [list(s) for s in blends], "widen": float(k), "live": live}


if __name__ == "__main__":
    sample = json.loads((HERE / "series.json").read_text())
    out = {k: run(m["series"], m["scale"]) for k, m in sample.items()}
    (HERE / "forecast-reference.json").write_text(json.dumps(out, indent=1) + "\n")
    for k, v in out.items():
        print(k, {a: b for a, b in v.items() if a != "live"})
