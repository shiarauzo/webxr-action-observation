"""Simulate sequence-learning data. No real participants exist yet."""

from __future__ import annotations

import numpy as np

GROUPS = ("observe", "practice", "control")


def exp_curve(t: np.ndarray, start: float, asymptote: float, rate: float) -> np.ndarray:
    return asymptote + (start - asymptote) * np.exp(-np.clip(rate, 0, None) * t)


def simulate(
    true_model: str,
    n_per_group: int = 8,
    n_seq: int = 10,
    noise: float = 0.04,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Return a table with columns group, participant, t, what, how.

    what: sequence-order error rate (0–1), lower is better.
    how: composite kinematic cost (higher = slower, more error, more jerk).
    true_model: "A" (observation updates what and how) or "B" (what only).
    """
    if true_model not in {"A", "B"}:
        raise ValueError("true_model must be A or B")
    rng = rng or np.random.default_rng(0)
    start_w, asy_w, k_w = 0.62, 0.08, 0.35
    start_h, asy_h, k_h = 1.0, 0.42, 0.28
    rows = []
    pid = 0
    t = np.arange(n_seq, dtype=float)
    for g in GROUPS:
        for _ in range(n_per_group):
            if g == "control":
                what = np.full(n_seq, start_w)
                how = np.full(n_seq, start_h)
            elif g == "practice":
                what = exp_curve(t, start_w, asy_w, k_w)
                how = exp_curve(t, start_h, asy_h, k_h)
            else:
                what = exp_curve(t, start_w, asy_w, k_w)
                if true_model == "A":
                    how = exp_curve(t, start_h, asy_h, k_h)
                else:
                    how = np.full(n_seq, start_h)
            what = np.clip(what + rng.normal(0, noise, n_seq), 0, 1)
            how = np.clip(how + rng.normal(0, noise, n_seq), 0, None)
            for i in range(n_seq):
                rows.append((g, pid, t[i], what[i], how[i]))
            pid += 1
    return np.array(rows, dtype=object)


def to_arrays(table: np.ndarray):
    groups = table[:, 0].astype(str)
    t = table[:, 2].astype(float)
    what = table[:, 3].astype(float)
    how = table[:, 4].astype(float)
    return groups, t, what, how
