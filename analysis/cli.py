#!/usr/bin/env python3
"""Fit observation vs practice models on simulated or exported CSV.

Usage:
  python3 -m analysis.cli --simulate A
  python3 -m analysis.cli --csv path/to/ao_trials.csv
"""

from __future__ import annotations

import argparse
import csv
from collections import defaultdict
from pathlib import Path

import numpy as np

from .fit import compare, group_means
from .simulate import simulate


def trials_csv_to_table(path: Path) -> np.ndarray:
    """Aggregate order_error and a how-composite per participant × sequence."""
    buckets: dict[tuple, list] = defaultdict(list)
    with path.open(newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            key = (
                row["group"],
                row["participant_code"],
                int(row["sequence_rep"]) - 1,
            )
            mt = float(row["movement_time_ms"])
            err = float(row["endpoint_error"])
            ratio = float(row["path_ratio"])
            jerk = float(row["smoothness_jerk"])
            how = mt / 1000.0 + err + max(ratio - 1.0, 0.0) + jerk / 1000.0
            buckets[key].append((float(row["order_error"]), how))
    rows = []
    pid_map: dict[str, int] = {}
    next_id = 0
    for (group, code, t), items in sorted(buckets.items()):
        if code not in pid_map:
            pid_map[code] = next_id
            next_id += 1
        what = sum(i[0] for i in items) / len(items)
        how = sum(i[1] for i in items) / len(items)
        rows.append((group, pid_map[code], float(t), what, how))
    return np.array(rows, dtype=object)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--simulate", choices=["A", "B"], help="run on simulated data from this true model")
    p.add_argument("--csv", type=Path, help="trial CSV exported by the app")
    p.add_argument("--seed", type=int, default=0)
    args = p.parse_args()
    if args.csv:
        table = trials_csv_to_table(args.csv)
        source = str(args.csv)
    else:
        true = args.simulate or "A"
        table = simulate(true, rng=np.random.default_rng(args.seed))
        source = f"simulated true={true}"
    result = compare(table)
    means = group_means(table)
    print(f"source: {source}")
    print(f"winner AIC: {result['winner_aic']}  ΔAIC={result['delta_aic']:.2f}")
    print(f"winner BIC: {result['winner_bic']}  ΔBIC={result['delta_bic']:.2f}")
    for name in ("A", "B"):
        m = result[name]
        print(f"model {name}: AIC={m['aic']:.1f} BIC={m['bic']:.1f} RSS={m['rss']:.4f}")
    print("group means (what error rate at t=0 and last t):")
    for g, d in means.items():
        print(f"  {g}: what {d['what'][0]:.3f} → {d['what'][-1]:.3f}; how {d['how'][0]:.3f} → {d['how'][-1]:.3f}")


if __name__ == "__main__":
    main()
