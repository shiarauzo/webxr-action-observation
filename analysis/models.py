"""Two learning models.

A: observation updates the same internal model as practice (what and how).
B: observation only teaches the goal / order (what), not the kinematics (how).
"""

from __future__ import annotations

import numpy as np

from .simulate import exp_curve


def predict_what(groups: np.ndarray, t: np.ndarray, start: float, asy: float, rate: float) -> np.ndarray:
    y = np.empty(t.shape, dtype=float)
    learn = exp_curve(t, start, asy, rate)
    for i, g in enumerate(groups):
        y[i] = start if g == "control" else learn[i]
    return y


def predict_how(
    groups: np.ndarray,
    t: np.ndarray,
    start: float,
    asy: float,
    rate: float,
    observe_learns_how: bool,
) -> np.ndarray:
    y = np.empty(t.shape, dtype=float)
    learn = exp_curve(t, start, asy, rate)
    for i, g in enumerate(groups):
        if g == "practice" or (g == "observe" and observe_learns_how):
            y[i] = learn[i]
        else:
            y[i] = start
    return y


def predict_model(name: str, groups: np.ndarray, t: np.ndarray, params: dict) -> tuple[np.ndarray, np.ndarray]:
    what = predict_what(groups, t, params["start_w"], params["asy_w"], params["k_w"])
    how = predict_how(
        groups,
        t,
        params["start_h"],
        params["asy_h"],
        params["k_h"],
        observe_learns_how=(name == "A"),
    )
    return what, how


PARAM_KEYS = ("start_w", "asy_w", "k_w", "start_h", "asy_h", "k_h")


def pack(params: dict) -> np.ndarray:
    return np.array([params[k] for k in PARAM_KEYS], dtype=float)


def unpack(theta: np.ndarray) -> dict:
    return dict(zip(PARAM_KEYS, theta, strict=True))
