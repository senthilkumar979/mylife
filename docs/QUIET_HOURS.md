# Routine quiet hours

## Behaviour

- Quiet hours are optional and disabled by default.
- Default editable window: 22:00–07:00.
- Times use the device's current local wall clock and 24-hour `HH:mm` format.
- Start is inclusive; end is exclusive.
- A same-day range (for example 13:00–14:00) suppresses reminders from 13:00 through 13:59.
- An overnight range (for example 22:00–07:00) suppresses reminders from 22:00 through 06:59.
- Equal start and end values are rejected when quiet hours are enabled.
- A routine reminder scheduled inside the quiet window is skipped, not moved to the end of quiet hours.
- Quiet hours filter scheduled routine reminders only. They do not silence unrelated iOS notifications.
- Changes take effect when saved and the routine notification schedule is reconciled.
- Quiet-hour preferences are stored in the existing SQLite `app_meta` table.

## Timezone policy

Quiet hours use the device's current local timezone, matching routine reminders. When the device timezone changes, the app must be opened to reconcile repeating notifications with the new local timezone. iOS delivery and timezone transitions remain subject to OS behaviour and require physical-device validation.

## Validation cases

| Enabled | Start | End | Reminder | Expected |
|---|---:|---:|---:|---|
| No | 22:00 | 07:00 | 23:00 | Allowed |
| Yes | 22:00 | 07:00 | 21:59 | Allowed |
| Yes | 22:00 | 07:00 | 22:00 | Suppressed |
| Yes | 22:00 | 07:00 | 02:30 | Suppressed |
| Yes | 22:00 | 07:00 | 07:00 | Allowed |
| Yes | 13:00 | 14:00 | 13:30 | Suppressed |
| Yes | 13:00 | 14:00 | 14:00 | Allowed |
| Yes | 08:00 | 08:00 | 08:00 | Invalid configuration |

## Not included

- Delaying a suppressed reminder until quiet hours end.
- Per-routine quiet-hour overrides.
- Muting other apps or changing iOS Focus settings.
- Background observers that guarantee immediate rescheduling after timezone changes.
