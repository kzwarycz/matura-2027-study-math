"""Calendar tests, asserting against the fixtures the Bun suite also reads."""

from __future__ import annotations

import pytest
from helpers import load

from matura_study_math.calendar_2027 import (
    SESSION_2027,
    SUBJECT_EXAM_DATE,
    days_between,
    days_until,
    study_days_remaining,
    subject_exam_date,
)

GOLDEN = load("calendar")


def test_official_2027_dates() -> None:
    assert SESSION_2027["writtenStart"] == "2027-05-04"
    assert SESSION_2027["writtenEnd"] == "2027-05-24"
    assert SESSION_2027["oralStart"] == "2027-05-06"
    assert SESSION_2027["oralEnd"] == "2027-05-31"
    assert SESSION_2027["results"] == "2027-07-09"


def test_constants_match_the_shared_fixture() -> None:
    assert SESSION_2027 == GOLDEN["session"]
    assert SUBJECT_EXAM_DATE == GOLDEN["subjectExamDate"]


@pytest.mark.parametrize("case", GOLDEN["daysUntil"], ids=lambda c: f"{c['reference']}->{c['milestone']}")
def test_days_until(case: dict) -> None:
    assert days_until(case["reference"], case["milestone"]) == case["expected"]


def test_days_until_rejects_unknown_milestone() -> None:
    with pytest.raises(ValueError, match="unknown milestone"):
        days_until("2027-01-01", "wyniki")


@pytest.mark.parametrize(
    "case", GOLDEN["studyDaysRemaining"], ids=lambda c: f"{c['reference']}->{c['target']}"
)
def test_study_days_remaining(case: dict) -> None:
    got = study_days_remaining(case["reference"], case["target"], case["blackout"])
    assert got == case["expected"]


def test_study_days_window_boundaries() -> None:
    assert study_days_remaining("2027-05-01", "2027-05-02") == 1
    assert study_days_remaining("2027-05-01", "2027-05-01") == 0


def test_subject_exam_date() -> None:
    assert subject_exam_date("polski") == "2027-05-04"
    assert subject_exam_date("matematyka") == "2027-05-05"
    with pytest.raises(ValueError, match="no published exam date"):
        subject_exam_date("filozofia")


def test_date_parsing_is_strict_and_dst_free() -> None:
    with pytest.raises(ValueError):
        days_between("2027-01-01", "4 maja 2027")
    with pytest.raises(ValueError):
        days_between("2027-01-01", "2027-13-01")
    # 2027-03-28 is the European clock change; the gap must still be one day.
    assert days_between("2027-03-27", "2027-03-28") == 1
