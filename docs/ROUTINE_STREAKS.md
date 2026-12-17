# Routine streaks

## Definition

A routine earns a completed day when its completion count for a local calendar date is greater than or equal to its current `daily_target`.

- **Current streak:** consecutive completed local dates ending today if today's target is met; otherwise ending yesterday.
- **Best streak:** longest consecutive run of completed local dates in the routine's recorded history through today.
- **Last completed date:** most recent date on which the daily target was met.
- Dates before `start_date` and after `end_date` are excluded.
- Streaks are derived from `routine_completions`; no streak counters are stored.

## Calendar handling

Date arithmetic uses UTC calendar components to move between YYYY-MM-DD values. It does not add 24 hours to a local timestamp, avoiding 23/25-hour DST day errors. Completion dates are local-date values supplied by the app.

## Today grace rule

If today's target has not yet been reached, current streak calculation anchors to yesterday. This gives the user the rest of today to complete the routine without the displayed streak dropping at midnight. If yesterday was not a completed day, current streak is zero.

## Known limitation

The completion table does not snapshot the target that applied on each date. Therefore, the current routine target is used to evaluate historical dates. Editing a routine's daily target can change its historical current/best streak. If immutable historical streaks are required later, add a per-day target snapshot or routine history model through a versioned migration.

## Examples

| Date | Completion count | Target | Completed day? |
|---|---:|---:|---|
| 2026-12-14 | 1 | 1 | Yes |
| 2026-12-15 | 1 | 1 | Yes |
| 2026-12-16 | 0 | 1 | No |
| 2026-12-17 | 1 | 1 | Yes |

For 2026-12-17, current streak is 1 day; best streak is 2 days.
