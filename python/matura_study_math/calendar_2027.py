"""CKE 2027 Matura session calendar and countdown arithmetic.

All functions take the reference date as an argument; none of them reads the
system clock, so results are reproducible.

Dates are ISO ``YYYY-MM-DD`` strings, matching the TypeScript side and the
shared fixtures.
"""

from __future__ import annotations

from datetime import date

__all__ = [
    "SESSION_2027",
    "SUBJECT_EXAM_DATE",
    "days_between",
    "days_until",
    "study_days_remaining",
    "subject_exam_date",
]

#: Official 2027 session dates (CKE communique of 2026-08-20).
#: Written: 4-24 May 2027. Oral: 6-31 May 2027. Results: 9 July 2027.
SESSION_2027: dict[str, str] = {
    "writtenStart": "2027-05-04",
    "writtenEnd": "2027-05-24",
    "oralStart": "2027-05-06",
    "oralEnd": "2027-05-31",
    "results": "2027-07-09",
}

#: First-day subject slots of the written session that the CKE communique fixes
#: explicitly. Only these three are published as a stable per-subject mapping;
#: any other subject raises rather than guessing a date.
SUBJECT_EXAM_DATE: dict[str, str] = {
    "polski": "2027-05-04",
    "matematyka": "2027-05-05",
    "jezyk-obcy": "2027-05-06",
}


def _parse(value: str) -> date:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError) as exc:  # pragma: no cover - message only
        raise ValueError(f"expected YYYY-MM-DD, got {value!r}") from exc


def days_between(reference: str, target: str) -> int:
    """Whole days from ``reference`` to ``target``; negative once it has passed."""
    return (_parse(target) - _parse(reference)).days


def days_until(reference: str, milestone: str) -> int:
    """Whole days from ``reference`` to a named 2027 milestone."""
    if milestone not in SESSION_2027:
        raise ValueError(f"unknown milestone: {milestone}")
    return days_between(reference, SESSION_2027[milestone])


def study_days_remaining(
    reference: str, target: str, blackout: list[str] | tuple[str, ...] = ()
) -> int:
    """Study days left in ``(reference, target]`` minus the blackout list.

    The reference day itself is excluded - it is assumed to be already underway -
    and the target day is included. Blackout dates outside the window, and
    duplicates, are ignored. Returns 0 once the target has passed.
    """
    start = _parse(reference)
    end = _parse(target)
    if end <= start:
        return 0
    blocked = {d for d in (_parse(b) for b in blackout) if start < d <= end}
    return (end - start).days - len(blocked)


def subject_exam_date(subject: str) -> str:
    """Published exam date for a subject, or raise if it has no fixed slot."""
    if subject not in SUBJECT_EXAM_DATE:
        known = ", ".join(SUBJECT_EXAM_DATE)
        raise ValueError(f"no published exam date for {subject}; known: {known}")
    return SUBJECT_EXAM_DATE[subject]
