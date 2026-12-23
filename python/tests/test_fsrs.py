"""FSRS-5 tests against the fixtures the Bun suite also reads."""

from __future__ import annotations

import math

import pytest
from helpers import close, load

from matura_study_math.fsrs import DEFAULT_PARAMS, CardState, Fsrs, project_review_load

GOLDEN = load("fsrs")
FSRS = Fsrs()


def test_default_params_match_the_fixture() -> None:
    assert len(DEFAULT_PARAMS) == 19
    assert list(DEFAULT_PARAMS) == GOLDEN["defaultParams"]


def test_decay_and_factor() -> None:
    assert close(FSRS.decay, -0.5)
    assert close(FSRS.factor, 0.9 ** (1 / FSRS.decay) - 1)
    assert close(FSRS.decay, GOLDEN["decay"])
    assert close(FSRS.factor, GOLDEN["factor"])


def test_rejects_malformed_parameters() -> None:
    with pytest.raises(ValueError, match="19 parameters"):
        Fsrs([1, 2, 3])
    with pytest.raises(ValueError, match="finite"):
        Fsrs([math.nan] * 19)


@pytest.mark.parametrize("case", GOLDEN["retrievability"], ids=lambda c: f"t{c['elapsedDays']}")
def test_forgetting_curve(case: dict) -> None:
    assert close(FSRS.retrievability(case["stability"], case["elapsedDays"]), case["expected"])


@pytest.mark.parametrize("stability", [1, 7, 40, 500])
def test_r_of_s_is_90_percent(stability: float) -> None:
    assert close(FSRS.retrievability(stability, stability), 0.9, 1e-12)


def test_curve_starts_at_one_and_decreases() -> None:
    assert FSRS.retrievability(10, 0) == 1
    assert FSRS.retrievability(10, -5) == 1  # negative elapsed days clamp to zero
    previous = 1.0
    for t in range(1, 200, 7):
        r = FSRS.retrievability(10, t)
        assert r < previous
        previous = r


@pytest.mark.parametrize("case", GOLDEN["intervals"], ids=lambda c: f"S{c['stability']}")
def test_interval(case: dict) -> None:
    assert FSRS.interval(case["stability"], case["desiredRetention"]) == case["expected"]


def test_tighter_retention_shortens_the_interval() -> None:
    assert FSRS.interval(100, 0.95) < FSRS.interval(100, 0.9)


def test_interval_rejects_impossible_retention() -> None:
    with pytest.raises(ValueError, match=r"\(0, 1\)"):
        FSRS.interval(10, 0)
    with pytest.raises(ValueError, match=r"\(0, 1\)"):
        FSRS.interval(10, 1)


@pytest.mark.parametrize("case", GOLDEN["initialState"], ids=lambda c: f"g{c['grade']}")
def test_initial_state(case: dict) -> None:
    state = FSRS.initial_state(case["grade"])
    assert close(state.stability, case["expected"]["stability"])
    assert close(state.difficulty, case["expected"]["difficulty"])


@pytest.mark.parametrize("case", GOLDEN["review"], ids=[f"{i}" for i in range(len(GOLDEN["review"]))])
def test_review(case: dict) -> None:
    out = FSRS.review(
        CardState(case["stability"], case["difficulty"]), case["grade"], case["elapsedDays"]
    )
    want = case["expected"]
    assert close(float(out["retrievability"]), want["retrievability"])
    assert close(out["state"].stability, want["stability"])
    assert close(out["state"].difficulty, want["difficulty"])
    assert out["interval"] == want["interval"]


def test_lapse_lowers_stability_and_success_raises_it() -> None:
    state = CardState(10, 5)
    assert FSRS.review(state, 1, 10)["state"].stability < state.stability
    assert FSRS.review(state, 3, 10)["state"].stability > state.stability


def test_difficulty_stays_in_range() -> None:
    d = 5.0
    for _ in range(50):
        d = FSRS.next_difficulty(d, 1)
    assert 1 <= d <= 10
    for _ in range(50):
        d = FSRS.next_difficulty(d, 4)
    assert 1 <= d <= 10


@pytest.mark.parametrize("case", GOLDEN["projections"], ids=lambda c: c["name"])
def test_projection(case: dict) -> None:
    got = project_review_load(
        horizon_days=case["horizonDays"],
        daily_ceiling=case["dailyCeiling"],
        deck=case["deck"],
        new_per_day=case["newPerDay"],
        new_card_pool=case["newCardPool"],
    )
    assert got["firstOverloadDay"] == case["expected"]["firstOverloadDay"]
    assert got["finalBacklog"] == case["expected"]["finalBacklog"]
    assert got["newCardsNotIntroduced"] == case["expected"]["newCardsNotIntroduced"]
    assert got["days"] == case["expected"]["days"]


def test_projection_never_exceeds_the_ceiling() -> None:
    got = project_review_load(
        horizon_days=40, daily_ceiling=10, new_per_day=50, new_card_pool=1000
    )
    assert all(day["reviewed"] <= 10 for day in got["days"])
    assert got["newCardsNotIntroduced"] > 0


def test_zero_ceiling_is_unservable_on_day_one() -> None:
    got = project_review_load(
        horizon_days=5,
        daily_ceiling=0,
        deck=[{"stability": 5, "difficulty": 5, "dueDay": 1}],
    )
    assert got["firstOverloadDay"] == 1
    assert got["finalBacklog"] == 1


def test_projection_validation() -> None:
    with pytest.raises(ValueError, match="horizon_days"):
        project_review_load(horizon_days=0, daily_ceiling=10)
    with pytest.raises(ValueError, match="daily_ceiling"):
        project_review_load(horizon_days=5, daily_ceiling=-1)
