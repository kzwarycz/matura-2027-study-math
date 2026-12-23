# matura-2027-study-math

Planning mathematics for the Polish Matura session of 2027, in TypeScript and
Python. Four independent pieces: a countdown over the official CKE calendar, a
composite recruitment index, a marginal study-ROI ranking, and the expected
value of guessing under negative marking, plus an FSRS-5 projection of daily
review load up to exam day.

The package contains planning mathematics only. There is no exam content in it:
no questions, no excerpts, no answer keys. The one exam-adjacent number here is
`QUESTION_BANK_SIZE = 78951`, a bare count.

Zero runtime dependencies on both sides. TypeScript needs Bun (or any runner
that imports `.ts` directly); Python needs the standard library and 3.11+.

## Layout

```
src/                       TypeScript: calendar.ts, recruitment.ts, guessing.ts, fsrs.ts, index.ts
tests/                     bun test
python/matura_study_math/  Python: calendar_2027.py, recruitment.py, guessing.py, fsrs.py
python/tests/              python3 -m pytest
fixtures/*.json            golden inputs and outputs, read by both test suites
```

Entry points: `src/index.ts` and `import matura_study_math`.

Both suites read the same four fixture files, so a formula that drifts in one
language fails in the other. Run them from the package root:

```
bun test
python3 -m pytest
```

Floating-point comparisons use a relative tolerance of `1e-9`; integer outputs
(day counts, intervals, review counts) are compared exactly.

## 1. Exam calendar and countdown

Dates for the 2027 session, per the CKE communiqué of 20 August 2026:

| Milestone      | Key            | Date range                |
| -------------- | -------------- | ------------------------- |
| Written exams  | `writtenStart` / `writtenEnd` | 4-24 May 2027 (2027-05-04 to 2027-05-24) |
| Oral exams     | `oralStart` / `oralEnd`       | 6-31 May 2027 (2027-05-06 to 2027-05-31) |
| Results        | `results`      | 9 July 2027 (2027-07-09)  |

Per-subject slots on the opening days:

| Subject      | Key           | Date       |
| ------------ | ------------- | ---------- |
| Polish       | `polski`      | 2027-05-04 |
| Mathematics  | `matematyka`  | 2027-05-05 |
| Foreign language | `jezyk-obcy` | 2027-05-06 |

`subjectExamDate` / `subject_exam_date` raises for any other subject rather than
inventing a date; only these three slots are fixed by the communiqué.

Every function takes the reference date as an argument. Nothing reads the system
clock, so a given input always produces the same output.

```ts
import { daysUntil, studyDaysRemaining } from "./src/index.ts";

daysUntil("2026-12-23", "writtenStart"); // 132
studyDaysRemaining("2026-12-23", "2027-05-04", ["2026-12-25", "2026-12-26", "2027-01-01"]); // 129
```

```python
from matura_study_math import days_until, study_days_remaining

days_until("2026-12-23", "writtenStart")  # 132
study_days_remaining("2026-12-23", "2027-05-04", ["2026-12-25", "2026-12-26", "2027-01-01"])  # 129
```

`studyDaysRemaining` counts the half-open window `(reference, target]`: the
reference day is assumed to be already underway and is excluded, the target day
is included. Blackout dates outside the window, and duplicates, are ignored.
Dates are parsed as UTC calendar dates, so no clock change can shift a count.

## 2. Composite recruitment index

Polish universities score a candidate as a weighted sum of Matura percentage
results:

```
S = sum_i (w_i * x_i)
```

where `x_i` is the percentage result in subject `i` and `w_i` the faculty weight.
Extended-level ("rozszerzony") subjects normally carry a higher weight than
basic level, which is expressed by giving the extended entry a larger weight.

Faculties publish weights on whatever scale they like - some sum to 1, some to
100, some to nothing in particular - so the index is normalised by the weight
sum:

```
S_norm = sum_i (w_i * x_i) / sum_i w_i
```

That keeps the result on the same 0-100 scale as the inputs, so two faculties'
profiles are directly comparable. Weights must be finite and non-negative, and
at least one must be positive. A weighted subject with no score is an error, not
a silent zero.

### Worked example

Profile (a STEM faculty) and results:

| Subject                | Weight | Share of index | Result |
| ---------------------- | ------ | -------------- | ------ |
| matematyka-rozszerzona | 0.5    | 0.50           | 72     |
| fizyka-rozszerzona     | 0.3    | 0.30           | 64     |
| polski-podstawowy      | 0.1    | 0.10           | 81     |
| angielski-podstawowy   | 0.1    | 0.10           | 90     |

```
S_norm = 0.50*72 + 0.30*64 + 0.10*81 + 0.10*90
       = 36.0 + 19.2 + 8.1 + 9.0
       = 72.3
```

The same weights written as 50 / 30 / 10 / 10 give the same 72.3, which is what
normalisation buys.

## 3. Marginal study ROI

`dS/dx_m` is the partial derivative of the composite index with respect to one
subject's percentage result. The index is linear in every score, so that
derivative is simply the normalised weight of subject `m`. There is nothing more
to it, and the code says so in a comment.

The useful output is therefore not the derivative but the ranking, optionally
divided by a caller-supplied estimate of the study hours needed to gain one
percentage point in each subject:

```
points per study hour = w_m_normalised / hours_per_point_m
```

### Worked ranking

With the profile above and these hour estimates:

| Rank | Subject                | dS/dx | Hours per point | Points per hour |
| ---- | ---------------------- | ----- | --------------- | --------------- |
| 1    | matematyka-rozszerzona | 0.50  | 2.5             | 0.2000          |
| 2    | fizyka-rozszerzona     | 0.30  | 3.0             | 0.1000          |
| 3    | angielski-podstawowy   | 0.10  | 1.5             | 0.0667          |
| 4    | polski-podstawowy      | 0.10  | 4.0             | 0.0250          |

Without hour costs the ranking is just the weight order, and Polish and English
tie at 0.10. Adding the cost breaks the tie and separates them by a factor of
almost three: cheap English points are worth chasing, expensive Polish points
are not. Ranked by raw weight those two subjects look identical; ranked by
return per hour they are not.

Ties are broken by subject name so the ordering is identical in both languages.

## 4. Negative-marking expected value

An item has `K` options, one correct. A correct answer scores `+1`, a wrong
answer `-penalty`, and a blank `0`. With `p` the probability of answering
correctly:

```
EV(guess)   = p - (1 - p) * penalty
EV(abstain) = 0
```

so guessing beats abstaining exactly when

```
p > penalty / (1 + penalty)
```

The classic fair penalty is `1 / (K - 1)`, chosen so that blind guessing breaks
even. Substituting it gives a break-even probability of exactly `1 / K`, which
is the familiar `p > 1/K` rule:

| K | Fair penalty 1/(K-1) | Break-even p = penalty/(1+penalty) | = 1/K  |
| - | -------------------- | ---------------------------------- | ------ |
| 2 | 1.0000               | 0.5000                             | 0.5000 |
| 3 | 0.5000               | 0.3333                             | 0.3333 |
| 4 | 0.3333               | 0.2500                             | 0.2500 |
| 5 | 0.2500               | 0.2000                             | 0.2000 |

Eliminating `n` distractors does not change the marking scheme; it changes the
odds. The blind-guess rate rises from `1/K` to `1/(K - n)`, which is what
`effectiveOptions` / `effective_options` returns. On a 4-option item with the
fair penalty of `1/3`, a blind guess has `EV = 0` - exactly break-even. Eliminate
one distractor and `p` rises to `1/3`, giving `EV = 1/3 - (2/3)(1/3) = 1/9`, so
the item is now worth answering. Eliminate two and `EV = 1/3`.

When the penalty is 0, the break-even probability is 0 and answering is never
worse than a blank.

## 5. FSRS-5 review-load projection

This is a review-load projector, not a learner simulator: it forecasts how many
cards fall due per day under one fixed grade, not what anyone remembers.

The formulas and default weights follow
[`open-spaced-repetition/py-fsrs` tag `v5.0.0`](https://github.com/open-spaced-repetition/py-fsrs/tree/v5.0.0),
commit [`4daa566f7512c198cfeb8d9f8d6bac9aa6ed560d`](https://github.com/open-spaced-repetition/py-fsrs/blob/4daa566f7512c198cfeb8d9f8d6bac9aa6ed560d/fsrs/fsrs.py),
which implements the FSRS-5 algorithm. The golden initial states, reviews and
intervals in `fixtures/fsrs.json` were generated by running that commit. py-fsrs
v6.0.0 and later implement FSRS-6, which has 21 weights and gives different
schedules.

A card is described by its stability `S` (the interval at which retention has
fallen to 90%) and difficulty `D` on a 1-10 scale. Retrievability after `t` days
is the FSRS-5 forgetting curve:

```
R(t) = (1 + FACTOR * t / S) ^ DECAY
DECAY  = -0.5
FACTOR = 0.9 ^ (1 / DECAY) - 1 = 19/81
```

so `R(S) = 0.9` by construction. The interval that lands on a desired retention
inverts that curve:

```
I(S, R_target) = (S / FACTOR) * (R_target ^ (1 / DECAY) - 1)
```

rounded to whole days, minimum 1.

On review, stability is updated by the FSRS-5 recall formula (grades hard, good
and easy) or the forget formula (grade again), and difficulty by linear damping
towards the easy-grade initial difficulty followed by mean reversion. Both are
implemented as in the pinned commit, with difficulty clamped to `1..10`. One local
addition: stability after a review is floored at `0.001`, which upstream v5.0.0
does not do.

### Parameters

`DEFAULT_PARAMS` is the FSRS-5 default parameter vector of the pinned commit:
19 weights. The decay is fixed at -0.5 and is not one of them. These are the population-average defaults fitted
by the open-spaced-repetition project; they are not tuned for any one learner.
Callers who have their own review history should optimise their own parameters
and pass them to the constructor instead of relying on this vector.

### Projection

`projectReviewLoad` / `project_review_load` walks forward one day at a time from
a starting deck and a daily ceiling. Due cards are served oldest-first up to the
ceiling; whatever does not fit carries to the next day as backlog. New cards are
introduced only with the room left after due reviews, which is what makes the
pressure visible in two separate numbers:

- `firstOverloadDay` - the first day demand exceeded the ceiling, i.e. the day
  the schedule stopped being servable.
- `newCardsNotIntroduced` - new material that never got started because reviews
  had already filled the day.

A 133-day run to the first written exam with 200 cards already due, a ceiling of
30 reviews a day and an intake target of 40 new cards a day overloads on day 4
and leaves 1071 of the 2000 planned new cards never introduced. The same
projection with a ceiling of 120 and an intake of 20 never overloads.

The projection is deterministic: it assumes one fixed grade for every review
rather than sampling outcomes, so the same inputs always give the same table.
This is a load forecast, not a simulation of a learner.

The module implements the long-term scheduler only. Learning and relearning
steps, same-day (short-term) stability and interval fuzz are all left out, since
a projection measured in months does not need them.

## Cross-language parity

`fixtures/calendar.json`, `recruitment.json`, `guessing.json` and `fsrs.json`
hold golden inputs and outputs. Both suites parametrise over them, so any
divergence between the two implementations is a test failure rather than a
surprise in production. Two details exist purely to keep the languages in step:
Python rounds intervals with `floor(x + 0.5)` to match JavaScript's `Math.round`,
and ROI ties are broken by codepoint order rather than locale collation.

## License

MIT, copyright 2026 KZ Labs. See `LICENSE`.

Reference exam-planning math used alongside Matura na 100 (https://matura-na-100.pl).
