"""Composite recruitment index and marginal study ROI.

Polish universities score a candidate as a weighted sum of their Matura
percentage results::

    S = sum_i (w_i * x_i)

where ``x_i`` is the percentage result in subject ``i`` and ``w_i`` the faculty
weight. Extended-level ("rozszerzony") subjects usually carry a higher weight
than basic level, which is expressed by giving the extended entry a larger
weight in the profile.

Faculties publish weights on different scales, so the index is normalised by the
weight sum::

    S_norm = sum_i (w_i * x_i) / sum_i w_i

which keeps the result on the same 0-100 scale as the inputs and makes two
profiles comparable.
"""

from __future__ import annotations

from math import isfinite

__all__ = ["normalise_weights", "composite_index", "marginal_roi"]


def _weight_sum(weights: dict[str, float]) -> float:
    total = 0.0
    for subject, w in weights.items():
        if not isfinite(w) or w < 0:
            raise ValueError(f"weight for {subject} must be finite and >= 0, got {w}")
        total += w
    if total <= 0:
        raise ValueError("at least one weight must be positive")
    return total


def normalise_weights(weights: dict[str, float]) -> dict[str, float]:
    """Weights rescaled to sum to 1: each value is the subject's index share."""
    total = _weight_sum(weights)
    return {subject: w / total for subject, w in weights.items()}


def composite_index(scores: dict[str, float], weights: dict[str, float]) -> float:
    """Normalised composite index on a 0-100 scale.

    Every weighted subject must have a score; a missing one is an error rather
    than a silent zero, because a silent zero looks like a bad result instead of
    a bad call.
    """
    index = 0.0
    for subject, share in normalise_weights(weights).items():
        if subject not in scores:
            raise ValueError(f"no score for weighted subject {subject}")
        x = scores[subject]
        if not isfinite(x) or x < 0 or x > 100:
            raise ValueError(f"score for {subject} must be a percentage 0-100, got {x}")
        index += share * x
    return index


def marginal_roi(
    weights: dict[str, float], hours_per_point: dict[str, float] | None = None
) -> list[dict[str, float | str]]:
    """Marginal ROI table, best first.

    The index is linear in every score, so the partial derivative dS/dx_m is
    just the normalised weight of subject m - there is nothing more to it. The
    useful output is therefore the ranking, not the derivative: optionally
    divided by a caller-supplied hours-per-point cost, it answers "which subject
    returns the most recruitment points per hour of study".

    Ties are broken by subject name so the order matches the TypeScript side.
    """
    costs = hours_per_point or {}
    rows: list[dict[str, float | str]] = []
    for subject, share in normalise_weights(weights).items():
        row: dict[str, float | str] = {
            "subject": subject,
            "pointsPerPercent": share,
        }
        if subject in costs:
            hours = costs[subject]
            if not isfinite(hours) or hours <= 0:
                raise ValueError(f"hoursPerPoint for {subject} must be > 0, got {hours}")
            row["hoursPerPoint"] = hours
            row["pointsPerHour"] = share / hours
        rows.append(row)

    by_hour = all("pointsPerHour" in row for row in rows)
    key = "pointsPerHour" if by_hour else "pointsPerPercent"
    rows.sort(key=lambda r: (-float(r[key]), str(r["subject"])))
    return rows
