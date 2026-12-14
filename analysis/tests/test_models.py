import numpy as np

from analysis.models import predict_model, unpack
from analysis.simulate import exp_curve, simulate, to_arrays


def test_exp_curve_endpoints():
    t = np.array([0.0, 20.0])
    y = exp_curve(t, 1.0, 0.2, 0.5)
    assert y[0] == 1.0
    assert abs(y[1] - 0.2) < 0.01


def test_model_a_observe_matches_practice_on_how():
    table = simulate("A", n_per_group=1, n_seq=6, noise=0.0, rng=np.random.default_rng(1))
    groups, t, _what, how = to_arrays(table)
    params = unpack(np.array([0.62, 0.08, 0.35, 1.0, 0.42, 0.28]))
    _w, h = predict_model("A", groups, t, params)
    obs = h[groups == "observe"]
    prac = h[groups == "practice"]
    assert np.allclose(obs, prac)
    ctrl = h[groups == "control"]
    assert np.allclose(ctrl, ctrl[0])


def test_model_b_observe_how_is_flat():
    table = simulate("B", n_per_group=1, n_seq=6, noise=0.0, rng=np.random.default_rng(1))
    groups, t, what, how = to_arrays(table)
    params = unpack(np.array([0.62, 0.08, 0.35, 1.0, 0.42, 0.28]))
    w, h = predict_model("B", groups, t, params)
    assert np.allclose(h[groups == "observe"], h[groups == "control"])
    assert not np.allclose(w[groups == "observe"], w[groups == "control"])
    assert how[groups == "observe"][0] > 0
