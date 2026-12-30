# Practice reminders sent from the server

Status: approved by the user on 2026-12-30, with the three decisions at the end. Step 1 (server, sending switched off) and the app part of step 2 (version 1.11.0) are built; the Android build and the first message to a phone come next. Settings are in `docs/operations/server-reminders.md`.

## Why

The user asked for reminders that work "just like standard phone notifications" (2026-12-29). In the phone test on 2026-12-30, the reminder only appeared once the app was opened.

Today the app leaves an alarm on the phone, and Android may hold it back. Most other apps send from a server through Google's or Apple's notification service. This plan does the same.

The exact reason the phone held the alarm is not confirmed. That is why step 2 proves delivery on the user's phone before the rest is built.

## What the learner notices

- The reminder arrives at the chosen time with Neoglot closed, normally within a minute or so.
- Everything already approved stays: off until the learner turns it on, chosen days, one time in half-hour steps, at most one a day, no reminder once the goal is met, stop after two weeks without opening the app, friendly texts in the help language, pop-up with sound.
- **Better than now:** practice synced from another phone also cancels the day's reminder.
- **Different from now:** a phone without internet gets no reminder at that moment. If it reconnects within two hours, the reminder arrives then. After that it is dropped, so nobody gets last night's reminder in the morning.

## How it works

1. The learner turns reminders on. The app asks the phone for a notification address (a "push token") and sends it to our server with the days, time, time zone, language studied and help language.
2. When the next reminder is due, the server finds who is due, skips those who met today's goal, and hands the rest to Expo's push service.
3. Expo passes them to Google (Android) or Apple (iPhone), which deliver to the phone.

Expo's service is recommended over talking to Google and Apple directly: it is free, the app already uses Expo, and there is one connection to maintain instead of two.

### Server

- **New table `reminder_devices`:** token (unique), learner, platform, on/off, days, hour, minute, time zone name, target and help language, last time the app was opened, last reminder handled. A phone not opened for 60 days is deleted. Goal minutes come from the learner's profile, and today's minutes from `practice_days`.
- **New endpoints** to save and remove a phone's reminder. Saving needs the learner's session. Removing needs only the phone's own token, so a phone that signed out offline can still stop its reminders later.
- **Sender:** a small background task inside the existing Render service, so no new paid service. It keeps the next due time in memory and touches the database only when somebody is due, so it does not keep the database awake all day.
- **Never twice:** the server marks the reminder as handled in the database before sending. Two copies of the server running during a deploy cannot both send.
- **Restarts:** after a deploy or outage the server catches up on reminders up to 60 minutes late, and drops older ones.
- **Time zones:** the server stores the zone name, not the offset, so clock changes keep the chosen hour.
- **Errors:** short retries on temporary failures. Expo's delivery receipts are checked afterwards, and a phone that no longer has the app is removed.
- **Message settings:** high priority, two-hour lifetime, the existing `practice-reminders-popup` channel on Android, and default sound.
- **Off switch:** one Render setting, `REMINDER_PUSH_ACCOUNTS`, decides who gets server reminders: nobody, chosen accounts, or everyone. No app release is needed. The server tells each phone whether it will send, so a phone that is not included keeps its own alarms.

### App (version 1.11.0)

- Registers the phone when reminders are on, and again whenever the app opens, so the time zone, language and settings stay current.
- **Never two reminders:** the phone's own alarms are used only if the phone could not register. Once the server confirms the registration, they are cleared, and they stay off until the server says that it does not send to this phone. One rare gap remains: if the very first registration reaches the server but its answer is lost, both may remind until the app next connects.
- Turning reminders off, signing out or deleting the profile removes the phone from the server. If the phone is offline, it retries on the next connection.
- The profile line "Próximo aviso" shows the next reminder the server has planned, or the app's own calculation without a connection.
- `withLocalNotificationsOnly.js` is removed, so iPhone builds can receive server messages.
- Phones still on 1.10.0 keep today's reminders until they get the new build.

### Privacy

The server will newly store each person's notification address, reminder days and time, and time zone. Expo, Google and Apple handle the message on its way. Its text is only the reminder: no name, email or progress.

- Update the privacy policy in both languages (`backend/app/legal.py`).
- Check the data declarations in Play Console and App Store Connect before the tester build.
- Account deletion also deletes these rows.

## What the user has to do

Passwords and keys stay with the user. Never paste the private key into chat or put it in the project folder.

**For Android, before the first build:**

1. In the [Firebase console](https://console.firebase.google.com), create a project named Neoglot. The free plan is enough and Google Analytics can stay off.
2. Add two Android apps to it: `com.gorre.spanglish.preview` and `com.gorre.spanglish`.
3. Download `google-services.json` and say where it is saved. This file is not secret and goes into the project.
4. Under Project settings, Service accounts, generate a new private key. **This file is secret.**
5. On expo.dev, open the project's Credentials and upload that private key as the "FCM V1 service account key" for both Android apps. Then delete the downloaded copy.

**For iPhone, before the TestFlight build:** sign in to Apple once through Expo's credentials tool to create the push key and refresh the app's signing profile. Exact steps will be given then.

## Cost

| Item | Cost |
| --- | --- |
| Google Firebase messaging | Free |
| Expo push service | Free (limit: 600 messages per second) |
| Apple push | Included in the existing developer membership |
| Render | No new service |
| Neon database | Small extra use; confirm the plan's allowance in step 1 |

Expected extra cost: US$0 a month.

## Steps

1. **Server.** Table, endpoints, sender, off switch and tests, merged with sending switched off. Privacy text in the same change.
2. **App 1.11.0 and proof.** Registration, the iPhone change, tests and an Android Preview build. **Checkpoint:** one test message must reach the user's phone with Neoglot closed. If it does not, stop and find out why before continuing.
3. **Turn it on for the user's account only** and run the phone test below.
4. **Turn it on for everyone in Preview.** Update the guardrails ("On the phone only" is replaced), the first reminder plan and the roadmap. The guardrail text changes in the same pull request as the behavior.
5. **Tester builds** for Play closed testing and TestFlight, only after the user approves the Preview.

**Version change:** once 1.11.0 is on `main`, phones on 1.10.0 stop receiving Preview updates until the new build is installed. Merge step 2 when the user is ready to install it.

## Phone test

- Swipe Neoglot away, lock the phone and leave it for at least an hour: the reminder arrives on time.
- With the app open: it pops up with sound, once.
- After restarting the phone, without opening Neoglot.
- Goal met before the time: no reminder.
- Airplane mode at the time, then back within two hours: it arrives on reconnecting.
- Change the time, the days and the language: only the new choice counts.
- Turn it off and sign out: nothing arrives.
- iPhone: the same through TestFlight.

## Limits that remain

- After "Force stop" in Android settings, Android delivers nothing until the app is opened again. This affects other apps too.
- Samsung's "Deep sleeping apps" list and similar battery settings can still block a closed app.
- "Do not disturb" silences it, as with any app.
- Google and Apple do not guarantee delivery or an exact minute.
- Practice done offline is unknown to the server, so that day's reminder may still arrive.

## Not included

Messages such as "new lessons are ready", weekly summaries, icon badges and custom sounds. The same connection would make them possible later, each with its own approval.

## Decided (user, 2026-12-30)

1. **Use Expo's free service** to reach Google and Apple.
2. **No reminder without internet,** with a two-hour grace period: keeping the phone's own alarm as a backup risks two reminders on the same day.
3. **Android first,** then iPhone with the TestFlight build. iPhone can only be tested there.

## Sources

- [Expo: sending notifications](https://docs.expo.dev/push-notifications/sending-notifications/)
- [Expo: cost and limits](https://docs.expo.dev/push-notifications/faq/)
- [Expo: Firebase key setup](https://docs.expo.dev/push-notifications/fcm-credentials/)
- [Firebase pricing](https://firebase.google.com/pricing)
- [Firebase: message priority](https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-priority)
