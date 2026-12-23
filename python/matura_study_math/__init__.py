"""matura_study_math - planning mathematics for the CKE 2027 Matura session.

Calendar countdown, composite recruitment index, marginal study ROI,
negative-marking expected value and FSRS-5 review-load projection.
No exam content of any kind.
"""

from .calendar_2027 import (
    SESSION_2027,
    SUBJECT_EXAM_DATE,
    days_between,
    days_until,
    study_days_remaining,
    subject_exam_date,
)
from .fsrs import DEFAULT_PARAMS, CardState, Fsrs, project_review_load
from .guessing import (
    break_even_probability,
    effective_options,
    expected_value_of_abstaining,
    expected_value_of_guessing,
    fair_penalty,
    guess_decision,
)
from .recruitment import composite_index, marginal_roi, normalise_weights

#: Size of the question bank this planning maths was written alongside, as a
#: bare statistic. No question from it appears in this package.
QUESTION_BANK_SIZE = 78951

__version__ = "0.1.0"

__all__ = [
    "SESSION_2027",
    "SUBJECT_EXAM_DATE",
    "QUESTION_BANK_SIZE",
    "DEFAULT_PARAMS",
    "CardState",
    "Fsrs",
    "break_even_probability",
    "composite_index",
    "days_between",
    "days_until",
    "effective_options",
    "expected_value_of_abstaining",
    "expected_value_of_guessing",
    "fair_penalty",
    "guess_decision",
    "marginal_roi",
    "normalise_weights",
    "project_review_load",
    "study_days_remaining",
    "subject_exam_date",
]
