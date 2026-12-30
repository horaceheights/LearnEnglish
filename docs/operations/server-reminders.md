# Practice reminders from the server

The server sends practice reminders through Expo's push service, which passes them
to Google or Apple. Code: `backend/app/reminders.py`. Plan and decisions:
[server-reminders-plan.md](../planning/server-reminders-plan.md).

## Render settings

| Variable | Meaning |
| --- | --- |
| `REMINDER_PUSH_ACCOUNTS` | Empty or missing: nobody (the default). A comma-separated list of Clerk user IDs: only those accounts. `all`: everyone. |
| `EXPO_PUSH_ACCESS_TOKEN` | Optional. Needed only if "Enhanced security for push notifications" is turned on in Expo. |

Changing a setting restarts the server, which then applies it. **To stop all sending,
empty `REMINDER_PUSH_ACCOUNTS`.** Each phone learns the change the next time the app
opens and goes back to its own alarms, so expect up to that gap without reminders.

## How it behaves

- `PUT /api/account/reminder` saves a phone and answers `{"sending", "next"}`. With
  `sending: false` the app must keep the phone's own alarms.
- `POST /api/reminders/remove` forgets a phone by its token, without a session.
- One background thread sleeps until the next reminder is due. It looks again after
  ten minutes when the server starts, and at least every six hours.
- A reminder is marked as handled before it is sent, so two copies of the server
  during a deploy cannot both send it. If Expo refuses the batch, it is tried again
  every minute for up to an hour. If the outcome is unknown, it is not repeated.
- Receipts are read 15 minutes later. A phone without the app is deleted. Pending
  receipts live in memory, so a restart skips that check.
- Phones are deleted when the learner turns reminders off, signs out or deletes the
  account, and after 60 days without opening the app.

## If reminders do not arrive

Look in the Render log or Sentry for `Reminder not delivered` or `Reminder not accepted`.
The token is never logged.

- `InvalidCredentials` or `MismatchSenderId`: the Firebase or Apple key in Expo is missing or belongs to another project.
- `Expo refused a reminder batch with status 401`: Expo's enhanced security is on and `EXPO_PUSH_ACCESS_TOKEN` is missing or wrong.
- Nothing in the log: check `REMINDER_PUSH_ACCOUNTS`, then the phone's battery settings.
