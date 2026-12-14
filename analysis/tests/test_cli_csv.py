import csv
from pathlib import Path

from analysis.cli import trials_csv_to_table


def test_csv_aggregation(tmp_path: Path):
    path = tmp_path / "ao_trials.csv"
    cols = [
        "group",
        "participant_code",
        "sequence_rep",
        "order_error",
        "movement_time_ms",
        "endpoint_error",
        "path_ratio",
        "smoothness_jerk",
    ]
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=cols)
        w.writeheader()
        for step in range(8):
            w.writerow(
                {
                    "group": "practice",
                    "participant_code": "ABC123",
                    "sequence_rep": 1,
                    "order_error": 0 if step < 7 else 1,
                    "movement_time_ms": 500,
                    "endpoint_error": 0.02,
                    "path_ratio": 1.2,
                    "smoothness_jerk": 10,
                }
            )
    table = trials_csv_to_table(path)
    assert table.shape[0] == 1
    assert table[0, 0] == "practice"
    assert abs(float(table[0, 3]) - 0.125) < 1e-9
