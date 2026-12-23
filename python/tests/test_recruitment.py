"""Recruitment-index and ROI tests against the shared fixtures."""

from __future__ import annotations

import pytest
from helpers import close, load

from matura_study_math.recruitment import composite_index, marginal_roi, normalise_weights

GOLDEN = load("recruitment")
PROFILES = GOLDEN["profiles"]
SCORES = GOLDEN["scores"]


@pytest.mark.parametrize("case", GOLDEN["compositeIndex"], ids=lambda c: c["profile"])
def test_composite_index(case: dict) -> None:
    assert close(composite_index(SCORES, PROFILES[case["profile"]]), case["expected"])


def test_composite_index_is_scale_invariant() -> None:
    a = composite_index(SCORES, PROFILES["stem-politechnika"])
    b = composite_index(SCORES, PROFILES["stem-politechnika-x100"])
    assert close(a, b)


def test_composite_index_stays_on_the_0_100_scale() -> None:
    weights = PROFILES["stem-politechnika"]
    assert close(composite_index({k: 100 for k in weights}, weights), 100)
    assert composite_index({k: 0 for k in weights}, weights) == 0


def test_extended_subject_outweighs_basic() -> None:
    weights = {"matematyka-rozszerzona": 0.7, "polski-podstawowy": 0.3}
    strong_math = composite_index(
        {"matematyka-rozszerzona": 90, "polski-podstawowy": 50}, weights
    )
    strong_polish = composite_index(
        {"matematyka-rozszerzona": 50, "polski-podstawowy": 90}, weights
    )
    assert strong_math > strong_polish


def test_composite_index_validation() -> None:
    with pytest.raises(ValueError, match=">= 0"):
        composite_index({"a": 50}, {"a": -1})
    with pytest.raises(ValueError, match="positive"):
        composite_index({"a": 50}, {"a": 0, "b": 0})
    with pytest.raises(ValueError, match="0-100"):
        composite_index({"a": 101}, {"a": 1})
    with pytest.raises(ValueError, match="no score"):
        composite_index({"b": 50}, {"a": 1})


@pytest.mark.parametrize("case", GOLDEN["normaliseWeights"], ids=lambda c: c["profile"])
def test_normalise_weights(case: dict) -> None:
    shares = normalise_weights(PROFILES[case["profile"]])
    for subject, share in case["expected"].items():
        assert close(shares[subject], share)
    assert close(sum(shares.values()), 1)


@pytest.mark.parametrize(
    "case", GOLDEN["marginalRoi"], ids=[f"{i}-{c['profile']}" for i, c in enumerate(GOLDEN["marginalRoi"])]
)
def test_marginal_roi(case: dict) -> None:
    rows = marginal_roi(PROFILES[case["profile"]], case["hoursPerPoint"])
    assert [r["subject"] for r in rows] == [r["subject"] for r in case["expected"]]
    for row, want in zip(rows, case["expected"]):
        assert close(float(row["pointsPerPercent"]), want["pointsPerPercent"])
        if "pointsPerHour" in want:
            assert close(float(row["pointsPerHour"]), want["pointsPerHour"])
        else:
            assert "pointsPerHour" not in row


def test_derivative_is_the_normalised_weight() -> None:
    weights = PROFILES["med-biol-chem"]
    shares = normalise_weights(weights)
    base = composite_index(SCORES, weights)
    for row in marginal_roi(weights):
        subject = str(row["subject"])
        slope = float(row["pointsPerPercent"])
        assert close(slope, shares[subject])
        # A +1 point gain in one subject moves the index by exactly that share.
        bumped = dict(SCORES, **{subject: SCORES[subject] + 1})
        assert close(composite_index(bumped, weights) - base, slope)


def test_roi_ranks_by_points_per_hour_when_every_cost_is_known() -> None:
    rows = marginal_roi({"a": 1, "b": 1}, {"a": 4, "b": 1})
    assert [r["subject"] for r in rows] == ["b", "a"]


def test_roi_rejects_non_positive_cost() -> None:
    with pytest.raises(ValueError, match="> 0"):
        marginal_roi({"a": 1}, {"a": 0})
