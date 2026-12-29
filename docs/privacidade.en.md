# Nicska privacy policy

*Last updated: 2026-12-29.*

Nicska is a free, open-source (MIT) shot timer app for sport shooting. This policy says what it does with your data: **almost nothing leaves your device**.

## What the app stores, and where
- **Attempts, drills, history, scores and preferences:** only in the device storage (the app's IndexedDB and `localStorage`).
- **Attempt audio** (recorded while the timer listens, to detect the beep and the shots) and, if you turn on the "Audio + video" mode, **attempt video**: only on the device, kept out of the Android backup and of the JSON backup file. You can delete them at any time, and retention by space and age (Settings → Retention) deletes old ones.
- **Shooter nickname and avatar** (optional): only on the device.

## What the app does NOT do
- No account, login, ads, trackers or usage analytics.
- **It does not access the internet**: the app does not declare the `INTERNET` permission. Nothing is sent to Nicska servers (there are none).
- It does not read contacts, location or files other than the ones you choose to open.

## Permissions
- **Microphone** (`RECORD_AUDIO`): to hear the beep and the shots during an attempt; a foreground service keeps listening with the screen locked and shows a notification meanwhile.
- **Foreground service** (`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE` and `FOREGROUND_SERVICE_MEDIA_PLAYBACK`): to keep listening and play the beep with the app in the background or the screen locked.
- **Camera** (`CAMERA`): only in the "Audio + video" mode, when you tap Standby.
- **Notifications** (`POST_NOTIFICATIONS`): to show the notification while the timer listens. **Keeping the device awake** (`WAKE_LOCK`) and **audio settings** (`MODIFY_AUDIO_SETTINGS`): so the beep and the listening do not fail during an attempt.
- **Vibration** (`VIBRATE`) and **motion sensor** (no permission): vibration cues and the optional start by tapping the phone.

## When something leaves the device
Only when **you** tap share or export (audio, video, JSON backup or caption) and choose the destination app in the system sheet; from then on that app's rules apply.

## Filming and recording
When you record audio or video at the range, other people may appear or be heard. Tell those nearby and follow the club rules and the local laws on image and voice.

## Children
The app does not collect data from anyone. Its subject (sport shooting) is aimed at adults.

## This website
nicska.app uses no cookies, ads or analytics. Like any web server, ours logs the IP address, date and requested page, for security and diagnostics.

## Contact and changes
Questions or requests: <contato@nicska.app>. App problems can also be reported at <https://github.com/HyakoV3/nicska/issues> (without personal data). Changes to this policy appear on this page, with the date at the top.
