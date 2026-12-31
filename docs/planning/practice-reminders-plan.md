# Practice reminders

Status: approved and built 2026-12-23, merged 2026-12-24. In the 2026-12-30 phone test the reminder only appeared once the app was opened, so the user approved sending reminders from the server: [server-reminders-plan.md](server-reminders-plan.md). This plan describes the app until version 1.11.0. The user decided to plan reminders ahead of payments, so they leave phase 7 of the multilingual plan and get their own build.

## Goal

A learner who asks for it gets one friendly reminder on the days they chose, at the hour they chose, unless they already met that day's goal.

## How it behaves

- **Off until the learner turns it on.** The app never opens the phone's permission dialog by surprise.
- **Asked once, at a good moment:** on the course home after the first finished lesson. "Ahora no" is respected. The setting stays available in the profile.
- **Days:** the learner taps weekdays. They start prefilled from the existing days-per-week number (5 = Monday to Friday). Changing reminder days does not change the weekly goal.
- **Time:** one time for all days, 7:00 p.m. to start with, changed in 30-minute steps. This avoids another native time-picker package.
- **At most one a day,** for the language being studied now, even if the learner studies several.
- **Skipped when today's goal is met** on this phone.
- **Stops by itself** after two weeks without opening the app. Opening it starts the reminders again.
- **Like a standard phone notification** (user decision 2026-12-29): it pops up with sound, also while the app or a lesson is open. The profile shows the next one planned.
- **Tapping it** opens the app: the course home after a cold start, or the screen the learner left.
- **Tone:** friendly, with no guilt and no streak threats (project guardrails rule out streak pressure). Short texts that rotate, in the learner's help language: Spanish, English, German and French.

Example: "🇺🇸 English — Tu meta de hoy: 10 minutos."

## How it works

- Reminders are scheduled on the phone with `expo-notifications`. They need no server or push credentials, and they work offline.
- The app schedules the next 14 days as separate one-time reminders. It rebuilds the list when the app opens, the goal is met, or the language, goal or reminder setting changes. A repeating weekly reminder could not skip a day whose goal is already met.
- The setting is stored on the phone, because the permission belongs to the phone. No backend change. A second phone has its own setting.
- Signing out or deleting the profile cancels every scheduled reminder.
- The module is looked up with `requireOptionalNativeModule`, as haptics and the camera are, so an older build hides the option and does not crash.
- iOS builds carry no push entitlement until server messages are wanted. Expo 57's plugin always adds it, so `mobile/plugins/withLocalNotificationsOnly.js` removes it.

## Known limits

- The phone's battery saving, for example Samsung's sleeping apps, can delay or block reminders. The learner can set Neoglot's battery use to "Unrestricted".
- Android may deliver a reminder some minutes late. Exact timing needs a special alarm permission that is not worth asking for here.
- Practice on another phone does not cancel this phone's reminder until the app opens here and syncs.
- After travelling to another time zone, the hour is corrected the next time the app opens.
- If the learner refuses the permission, the app can only point to the phone's settings.

## Steps

1. **Logic and texts.** A pure scheduling module (days, time, goal met, 14-day window, time-zone and clock changes), the four-language texts, and tests.
2. **Native setup.** `expo-notifications` in the version that matches Expo 57, its config plugin, a white Android notification icon, an Android channel, and the app version from 1.9.0 to 1.10.0.
3. **Screens.** The one-time offer on the course home and the reminder setting in the profile.
4. **Records.** Guardrails, roadmap, `multilingual-architecture.md` and the Jira item, in the same pull request.
5. **Android Preview build,** then the phone test.
6. **Tester builds** for Play closed testing and TestFlight, only after the user approves the Preview.

Steps 1 to 4 are one pull request.

**Version bump:** updates only reach builds of the same app version. Once `main` is 1.10.0, phones on 1.9.0 stop receiving updates until the new build is installed. Merge when the user is ready to install it. iPhone can only be tested through TestFlight.

## Phone test

- Accept and refuse the permission; turn reminders off and on again.
- Receive one with the app closed, with the phone offline, and after restarting the phone.
- Meet the goal before the hour: no reminder that day.
- Change the time, the days and the language being studied: only the new schedule remains.
- Tap a reminder with the app closed and with it open.

## Not included

- Server messages such as "new lessons are ready" (needs push credentials, stored phone tokens and a sending service).
- Weekly summaries, badges on the app icon, and custom sounds.
- Payments, which stay in phase 7.

## Decided (user, 2026-12-23)

1. Offer reminders after the first finished lesson, not during onboarding.
2. One time for all days.
3. Stop after two weeks without opening the app; opening it starts them again.
