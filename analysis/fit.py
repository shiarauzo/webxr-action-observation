"""Fit models A and B; compare with AIC and BIC."""

from __future__ import annotations

import numpy as np
from scipy.optimize import minimize

from .models import PARAM_KEYS, pack, predict_model, unpack
from .simulate import to_arrays


def rss(y: np.ndarray, yhat: np.ndarray) -> float:
    return float(np.sum((y - yhat) ** 2))


def aic(n: int, rss_val: float, k: int) -> float:
    n = max(n, 1)
    rss_val = max(rss_val, 1e-12)
    return n * np.log(rss_val / n) + 2 * k


def bic(n: int, rss_val: float, k: int) -> float:
    n = max(n, 1)
    rss_val = max(rss_val, 1e-12)
    return n * np.log(rss_val / n) + k * np.log(n)


def fit_model(name: str, table: np.ndarray) -> dict:
    groups, t, what, how = to_arrays(table)
    x0 = pack(
        {
            "start_w": float(np.mean(what)),
            "asy_w": float(np.percentile(what, 20)),
            "k_w": 0.3,
            "start_h": float(np.mean(how)),
            "asy_h": float(np.percentile(how, 20)),
            "k_h": 0.3,
        }
    )
    bounds = [
        (0.0, 1.0),
        (0.0, 1.0),
        (0.0, 3.0),
        (0.0, 4.0),
        (0.0, 4.0),
        (0.0, 3.0),
    ]

    def loss(theta: np.ndarray) -> float:
        params = unpack(theta)
        w_hat, h_hat = predict_model(name, groups, t, params)
        return rss(what, w_hat) + rss(how, h_hat)

    res = minimize(loss, x0, method="L-BFGS-B", bounds=bounds)
    params = unpack(res.x)
    w_hat, h_hat = predict_model(name, groups, t, params)
    rss_w = rss(what, w_hat)
    rss_h = rss(how, h_hat)
    rss_total = rss_w + rss_h
    n = len(what) + len(how)
    k = len(PARAM_KEYS)
    return {
        "model": name,
        "params": params,
        "rss_what": rss_w,
        "rss_how": rss_h,
        "rss": rss_total,
        "aic": aic(n, rss_total, k),
        "bic": bic(n, rss_total, k),
        "success": bool(res.success),
    }


def compare(table: np.ndarray) -> dict:
    a = fit_model("A", table)
    b = fit_model("B", table)
    winner_aic = "A" if a["aic"] < b["aic"] else "B"
    winner_bic = "A" if a["bic"] < b["bic"] else "B"
    return {
        "A": a,
        "B": b,
        "winner_aic": winner_aic,
        "winner_bic": winner_bic,
        "delta_aic": a["aic"] - b["aic"],
        "delta_bic": a["bic"] - b["bic"],
    }


def group_means(table: np.ndarray) -> dict:
    groups, t, what, how = to_arrays(table)
    out = {}
    for g in ("observe", "practice", "control"):
        mask = groups == g
        ts = np.unique(t[mask])
        out[g] = {
            "t": ts,
            "what": np.array([what[mask & (t == ti)].mean() for ti in ts]),
            "how": np.array([how[mask & (t == ti)].mean() for ti in ts]),
        }
    return out
