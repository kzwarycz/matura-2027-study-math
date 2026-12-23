"""Expected value of guessing on a multiple-choice item with negative marking.

An item has ``K`` options, one of them correct. A correct answer scores +1, a
wrong answer scores ``-penalty``, and abstaining scores 0. With ``p`` the
probability of answering correctly::

    EV(guess)   = p - (1 - p) * penalty
    EV(abstain) = 0

so guessing beats abstaining exactly when::

    p > penalty / (1 + penalty)

The classic "fair" penalty is ``1 / (K - 1)``, which makes blind guessing break
even: substituting it gives a break-even probability of ``1 / K``, i.e. guessing
has positive expected value when ``p > 1 / K``.
"""

from __future__ import annotations

from math import isfinite

__all__ = [
    "fair_penalty",
    "expected_value_of_guessing",
    "expected_value_of_abstaining",
    "break_even_probability",
    "effective_options",
    "guess_decision",
]


def _assert_options(options: int) -> None:
    if not isinstance(options, int) or isinstance(options, bool) or options < 1:
        raise ValueError(f"options must be an integer >= 1, got {options}")


def fair_penalty(options: int) -> float:
    """The penalty that makes blind guessing break even on a K-option item."""
    _assert_options(options)
    if options < 2:
        raise ValueError("a fair penalty needs at least 2 options")
    return 1 / (options - 1)


def expected_value_of_guessing(p: float, penalty: float) -> float:
    """Expected score of answering with probability ``p`` of being correct."""
    if not isfinite(p) or p < 0 or p > 1:
        raise ValueError(f"p must be a probability 0-1, got {p}")
    if not isfinite(penalty) or penalty < 0:
        raise ValueError(f"penalty must be finite and >= 0, got {penalty}")
    return p - (1 - p) * penalty


def expected_value_of_abstaining() -> float:
    """Expected score of leaving the item blank. Always 0; here for symmetry."""
    return 0.0


def break_even_probability(penalty: float) -> float:
    """Probability at which guessing and abstaining have equal expected value.

    0 when there is no penalty, so any guess is then weakly better than a blank.
    """
    if not isfinite(penalty) or penalty < 0:
        raise ValueError(f"penalty must be finite and >= 0, got {penalty}")
    return penalty / (1 + penalty)


def effective_options(options: int, eliminated: int = 0) -> int:
    """Options still in play after eliminating ``eliminated`` distractors.

    Eliminating distractors raises the blind-guess success rate from 1/K to
    1/effective_options.
    """
    _assert_options(options)
    if not isinstance(eliminated, int) or isinstance(eliminated, bool) or eliminated < 0:
        raise ValueError(f"eliminated must be a non-negative integer, got {eliminated}")
    if eliminated > options - 1:
        raise ValueError(
            f"cannot eliminate {eliminated} of {options} options: the correct one stays"
        )
    return options - eliminated


def guess_decision(
    options: int,
    eliminated: int = 0,
    penalty: float | None = None,
    p: float | None = None,
) -> dict[str, float | int | bool]:
    """Whether to guess a K-option item after eliminating some distractors.

    ``penalty`` defaults to the fair penalty for the *original* K, which is what
    an exam publishes; elimination changes the odds, not the marking scheme.
    With ``p`` omitted the blind-guess rate 1/effective_options is used.
    """
    k = effective_options(options, eliminated)
    pen = fair_penalty(options) if penalty is None else penalty
    blind = 1 / k
    prob = blind if p is None else p
    ev = expected_value_of_guessing(prob, pen)
    return {
        "effectiveOptions": k,
        "blindProbability": blind,
        "breakEvenProbability": break_even_probability(pen),
        "expectedValueOfGuessing": ev,
        "shouldGuess": ev > expected_value_of_abstaining(),
    }
