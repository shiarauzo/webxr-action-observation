import numpy as np

from analysis.fit import aic, bic, compare
from analysis.simulate import simulate


def test_aic_bic_formula():
    assert aic(100, 10, 3) < aic(100, 20, 3)
    assert bic(100, 10, 3) > aic(100, 10, 3)


def test_recovers_model_a():
    table = simulate("A", n_per_group=10, n_seq=12, noise=0.03, rng=np.random.default_rng(7))
    result = compare(table)
    assert result["winner_aic"] == "A"
    assert result["winner_bic"] == "A"
    assert result["delta_aic"] < 0


def test_recovers_model_b():
    table = simulate("B", n_per_group=10, n_seq=12, noise=0.03, rng=np.random.default_rng(11))
    result = compare(table)
    assert result["winner_aic"] == "B"
    assert result["winner_bic"] == "B"
    assert result["delta_aic"] > 0
