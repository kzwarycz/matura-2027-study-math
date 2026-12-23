"""Negative-marking expected-value tests against the shared fixtures."""

from __future__ import annotations

import pytest
from helpers import close, load

from matura_study_math.guessing import (
    break_even_probability,
    effective_options,
    expected_value_of_guessing,
    fair_penalty,
    guess_decision,
)

GOLDEN = load("guessing")


@pytest.mark.parametrize("case", GOLDEN["thresholds"], ids=lambda c: f"K{c['options']}")
def test_break_even_is_one_over_k(case: dict) -> None:
    assert close(fair_penalty(case["options"]), case["fairPenalty"])
    assert close(break_even_probability(case["fairPenalty"]), case["breakEvenProbability"])
    # The whole point: with a fair penalty the break-even probability is 1/K.
    assert close(case["breakEvenProbability"], 1 / case["options"])


@pytest.mark.parametrize("k", [2, 3, 4, 5])
def test_blind_guessing_breaks_even_exactly(k: int) -> None:
    assert close(expected_value_of_guessing(1 / k, fair_penalty(k)), 0)


def test_just_above_the_threshold_is_positive() -> None:
    assert expected_value_of_guessing(0.26, fair_penalty(4)) > 0
    assert expected_value_of_guessing(0.24, fair_penalty(4)) < 0


@pytest.mark.parametrize(
    "case", GOLDEN["decisions"], ids=[f"{i}" for i in range(len(GOLDEN["decisions"]))]
)
def test_guess_decision(case: dict) -> None:
    got = guess_decision(
        case["options"],
        eliminated=case.get("eliminated", 0),
        penalty=case.get("penalty"),
        p=case.get("p"),
    )
    for key, want in case["expected"].items():
        if isinstance(want, bool):
            assert got[key] is want
        else:
            assert close(float(got[key]), want)


def test_elimination_flips_a_break_even_item() -> None:
    assert guess_decision(4)["shouldGuess"] is False
    assert guess_decision(4, eliminated=1)["shouldGuess"] is True


def test_no_penalty_means_always_guess() -> None:
    assert guess_decision(5, penalty=0)["shouldGuess"] is True
    assert break_even_probability(0) == 0


def test_effective_options_keeps_the_correct_answer() -> None:
    assert effective_options(4, 3) == 1
    with pytest.raises(ValueError, match="correct one stays"):
        effective_options(4, 4)


def test_input_validation() -> None:
    with pytest.raises(ValueError, match=">= 1"):
        effective_options(0)
    with pytest.raises(ValueError, match="non-negative"):
        effective_options(4, -1)
    with pytest.raises(ValueError, match="at least 2"):
        fair_penalty(1)
    with pytest.raises(ValueError, match="0-1"):
        expected_value_of_guessing(1.2, 0.5)
    with pytest.raises(ValueError, match=">= 0"):
        expected_value_of_guessing(0.5, -1)
