"""FSRS-5 scheduling maths and a daily review-load projection.

A card is described by its stability ``S`` (days at which retention has fallen
to 90%) and its difficulty ``D`` (1-10). Retrievability after ``t`` days is the
FSRS-5 forgetting curve::

    R(t) = (1 + FACTOR * t / S) ** DECAY

with ``DECAY = -0.5`` and ``FACTOR = 0.9 ** (1 / DECAY) - 1`` (19/81), so that
``R(S) = 0.9`` by construction.

Upstream reference: open-spaced-repetition/py-fsrs tag v5.0.0, commit
4daa566f7512c198cfeb8d9f8d6bac9aa6ed560d, file fsrs/fsrs.py.

This is a review-load projector, not a learner simulator: it forecasts how many
cards fall due per day under one fixed grade, not what anyone remembers.

This module implements the long-term scheduler only: initial stability and
difficulty, the recall and forget stability updates, difficulty with linear
damping and mean reversion, and the interval for a desired retention.

shortcut: no learning/relearning steps, no same-day (short-term) stability and
no interval fuzz - a load projection over months does not need them. Upgrade if
you start projecting the first day of a card's life.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

__all__ = ["DEFAULT_PARAMS", "CardState", "Fsrs", "project_review_load"]

#: FSRS-5 default parameter set (19 weights; the decay is fixed, not a weight).
#:
#: Equal to ``DEFAULT_PARAMETERS`` in py-fsrs v5.0.0 (commit 4daa566f7512), i.e. the
#: population average fitted by the open-spaced-repetition project - they are not tuned for any one
#: learner. Callers who have their own review history should optimise their own
#: parameters and pass them instead of relying on this vector.
DEFAULT_PARAMS: tuple[float, ...] = (
    0.40255,
    1.18385,
    3.173,
    15.69105,
    7.1949,
    0.5345,
    1.4604,
    0.0046,
    1.54575,
    0.1192,
    1.01925,
    1.9395,
    0.11,
    0.29605,
    2.2698,
    0.2315,
    2.9898,
    0.51655,
    0.6621,
)

#: Fixed in FSRS-5; it only became a trainable weight in FSRS-6.
DECAY = -0.5

INITIAL_STABILITY_MIN = 0.1
#: Local guard; upstream v5.0.0 has no floor after a review.
STABILITY_MIN = 0.001
DIFFICULTY_MIN = 1.0
DIFFICULTY_MAX = 10.0


@dataclass
class CardState:
    """Stability in days and difficulty on the 1-10 scale."""

    stability: float
    difficulty: float


def _js_round(value: float) -> int:
    """Round half away from zero upward, as JavaScript's Math.round does."""
    return math.floor(value + 0.5)


class Fsrs:
    """FSRS-5 long-term scheduler. Grades: 1 again, 2 hard, 3 good, 4 easy."""

    def __init__(self, params: tuple[float, ...] | list[float] = DEFAULT_PARAMS) -> None:
        params = tuple(float(w) for w in params)
        if len(params) != 19:
            raise ValueError(f"FSRS-5 takes 19 parameters, got {len(params)}")
        if not all(math.isfinite(w) for w in params):
            raise ValueError("all FSRS parameters must be finite")
        self.params = params
        self.decay = DECAY
        self.factor = 0.9 ** (1 / self.decay) - 1

    def retrievability(self, stability: float, elapsed_days: float) -> float:
        """Probability of recall ``elapsed_days`` after the last review."""
        if stability <= 0:
            raise ValueError(f"stability must be > 0, got {stability}")
        t = max(0.0, float(elapsed_days))
        return (1 + self.factor * t / stability) ** self.decay

    def interval(self, stability: float, desired_retention: float = 0.9) -> int:
        """Whole-day interval that lands on ``desired_retention``, at least 1 day."""
        if not 0 < desired_retention < 1:
            raise ValueError(
                f"desired_retention must be in (0, 1), got {desired_retention}"
            )
        days = (stability / self.factor) * (desired_retention ** (1 / self.decay) - 1)
        return max(1, _js_round(days))

    def initial_state(self, grade: int) -> CardState:
        """Stability and difficulty of a card seen for the first time."""
        _assert_grade(grade)
        return CardState(
            stability=max(self.params[grade - 1], INITIAL_STABILITY_MIN),
            difficulty=self._initial_difficulty(grade),
        )

    def _initial_difficulty(self, grade: int) -> float:
        raw = self.params[4] - math.exp(self.params[5] * (grade - 1)) + 1
        return _clamp(raw, DIFFICULTY_MIN, DIFFICULTY_MAX)

    def next_difficulty(self, difficulty: float, grade: int) -> float:
        """Difficulty after a review: linear damping, then mean reversion to easy."""
        _assert_grade(grade)
        delta = -(self.params[6] * (grade - 3))
        damped = difficulty + (10 - difficulty) * delta / 9
        reverted = (
            self.params[7] * self._initial_difficulty(4) + (1 - self.params[7]) * damped
        )
        return _clamp(reverted, DIFFICULTY_MIN, DIFFICULTY_MAX)

    def next_stability(self, state: CardState, grade: int, r: float) -> float:
        """Stability after a review at retrievability ``r``."""
        _assert_grade(grade)
        s, d = state.stability, state.difficulty
        if grade == 1:
            nxt = self._forget_stability(d, s, r)
        else:
            nxt = self._recall_stability(d, s, r, grade)
        return max(nxt, STABILITY_MIN)

    def _recall_stability(self, d: float, s: float, r: float, grade: int) -> float:
        hard_penalty = self.params[15] if grade == 2 else 1
        easy_bonus = self.params[16] if grade == 4 else 1
        return s * (
            1
            + math.exp(self.params[8])
            * (11 - d)
            * s ** -self.params[9]
            * (math.exp((1 - r) * self.params[10]) - 1)
            * hard_penalty
            * easy_bonus
        )

    def _forget_stability(self, d: float, s: float, r: float) -> float:
        long_term = (
            self.params[11]
            * d ** -self.params[12]
            * ((s + 1) ** self.params[13] - 1)
            * math.exp((1 - r) * self.params[14])
        )
        short_term = s / math.exp(self.params[17] * self.params[18])
        return min(long_term, short_term)

    def review(
        self,
        state: CardState,
        grade: int,
        elapsed_days: float,
        desired_retention: float = 0.9,
    ) -> dict[str, object]:
        """One long-term review: new state plus the interval it earns."""
        r = self.retrievability(state.stability, elapsed_days)
        nxt = CardState(
            stability=self.next_stability(state, grade, r),
            difficulty=self.next_difficulty(state.difficulty, grade),
        )
        return {
            "retrievability": r,
            "state": nxt,
            "interval": self.interval(nxt.stability, desired_retention),
        }


@dataclass
class _Queued:
    stability: float
    difficulty: float
    dueDay: int
    lastReviewDay: int


def project_review_load(
    horizon_days: int,
    daily_ceiling: int,
    deck: list[dict[str, float]] | tuple = (),
    new_per_day: int = 0,
    new_card_pool: int = 0,
    grade: int = 3,
    desired_retention: float = 0.9,
    scheduler: Fsrs | None = None,
) -> dict[str, object]:
    """Project daily review demand against a fixed daily ceiling.

    Reviews are served oldest-due first; anything above the ceiling carries to
    the next day as backlog. New cards are introduced only after due reviews
    have been served, which is what makes the backlog visible: the day on which
    ``firstOverloadDay`` falls is the day the schedule stops being servable, and
    everything after it compounds.

    ``deck`` entries are dicts with ``stability``, ``difficulty`` and ``dueDay``
    (an offset from day 0), matching the shared JSON fixtures.
    """
    if not isinstance(horizon_days, int) or horizon_days < 1:
        raise ValueError(f"horizon_days must be an integer >= 1, got {horizon_days}")
    if not isinstance(daily_ceiling, int) or daily_ceiling < 0:
        raise ValueError(f"daily_ceiling must be an integer >= 0, got {daily_ceiling}")
    if new_per_day < 0 or new_card_pool < 0:
        raise ValueError("new_per_day and new_card_pool must be >= 0")
    sched = scheduler or Fsrs()

    queue = [
        _Queued(
            stability=float(c["stability"]),
            difficulty=float(c["difficulty"]),
            dueDay=int(c["dueDay"]),
            lastReviewDay=int(c["dueDay"]),
        )
        for c in deck
    ]
    remaining_new = new_card_pool
    days: list[dict[str, int]] = []
    first_overload_day: int | None = None

    for day in range(1, horizon_days + 1):
        due = sorted((c for c in queue if c.dueDay <= day), key=lambda c: c.dueDay)
        pending = len(due)
        served = due[:daily_ceiling]

        for card in served:
            result = sched.review(
                CardState(card.stability, card.difficulty),
                grade,
                day - card.lastReviewDay,
                desired_retention,
            )
            state = result["state"]
            card.stability = state.stability  # type: ignore[union-attr]
            card.difficulty = state.difficulty  # type: ignore[union-attr]
            card.lastReviewDay = day
            card.dueDay = day + int(result["interval"])  # type: ignore[arg-type]

        room = max(0, daily_ceiling - len(served))
        introduced = min(room, new_per_day, remaining_new)
        remaining_new -= introduced
        for _ in range(introduced):
            state = sched.initial_state(grade)
            queue.append(
                _Queued(
                    stability=state.stability,
                    difficulty=state.difficulty,
                    dueDay=day + sched.interval(state.stability, desired_retention),
                    lastReviewDay=day,
                )
            )

        backlog = pending - len(served)
        if backlog > 0 and first_overload_day is None:
            first_overload_day = day
        days.append(
            {
                "day": day,
                "pending": pending,
                "introduced": introduced,
                "reviewed": len(served) + introduced,
                "backlog": backlog,
            }
        )

    return {
        "days": days,
        "firstOverloadDay": first_overload_day,
        "finalBacklog": days[-1]["backlog"],
        "newCardsNotIntroduced": remaining_new,
    }


def _assert_grade(grade: int) -> None:
    if grade not in (1, 2, 3, 4):
        raise ValueError(f"grade must be 1, 2, 3 or 4, got {grade}")


def _clamp(value: float, lo: float, hi: float) -> float:
    return min(max(value, lo), hi)
