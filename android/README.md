# Oubli mobile for Android

## Build

Needs JDK 21, the Android SDK (platform 36, build-tools 36) and Node 22 with npm (Gradle builds the app's web pages).

```bash
cd android
echo "sdk.dir=$ANDROID_HOME" > local.properties
./gradlew testDebugUnitTest lintDebug assembleRelease
# app/build/outputs/apk/release/app-release.apk: the finished app (minified, arm64-v8a only, packed again with zipalign's
# Zopfli and signed with the release key ren.local.properties names; without that key, app-release-unsigned.apk, not packed again)
```

`ren.local.properties` (gitignored, next to this file) bakes defaults into the build: `answeringNumber`,
`braveSearchKey`, `braveAnswersKey` and `geminiToken` (the workspace VM's bearer token, for Oubli's hub, Oubli's search and
the Strands agents). Without it they start empty and stay editable in Settings.

### The bundled pages (`web/`)

Oubli's pages (search, the destinations, the agent panel's chat, the Context widget) are a Vite + React project in `web/`. Gradle's `webInstall` (`npm ci`) and `webBuild`
(`npm run build`) build them into `app/src/main/assets/ren/web/` before every build; that folder is not in git.

- `src/ren/` is Oubli desktop's search results page and its agent panel's components, with everything they import, byte
  for byte, with its Tailwind config. `npm run check:ren` verifies it against `SHA256SUMS`; `SOURCE.txt` says how the
  file list is made. `src/search/` is the phone's page around the search page, and `src/panel/` the agent panel's
  chat on those components.
- `src/phone.css` gives Oubli's pages the app's bold-minimal scale at phone width, over Oubli's own CSS.

The launcher icon, notification icon and wordmark are generated from the "ren." logotype
(`../docs/design/oubli-logotype.json`) by `python3 tools/build_icon.py`; `--check` fails if they are stale.

## Install (sideload)

1. Copy the APK to the phone and open it, allowing installs from that source; or `adb install app-release.apk`.
2. Open Oubli and go through the power-on screen: the talk key, the default assistant and phone access. The app
   connects to the ElevenLabs agents by their ids, so there is nothing to sign in to.
3. Grant what Oubli can use under Settings › What Oubli can use:
   - Texts, Contacts, Calendar, Phone, Notifications: tap **Allow**.
   - **Android 13+ first**: App info › ⋮ › *Allow restricted settings* (sideloaded apps need this for the next two).
   - Notification access: turn Oubli on (reading and replying to messages in any app).
   - App operator: Accessibility › Oubli app operator › on.
   - Call screening: accept the role prompt.
   - Default assistant: Default apps › Digital assistant app › Oubli (long-press Home/Power opens Oubli's overlay over
     the app you are in).
4. Settings › Permissions sets each `perm_*` action to "Always allowed" or "Asks you first" from the next conversation.

## On-device checklist

These are checked on a real phone:

- [ ] The browser: pages load over Secure DNS (Cloudflare default, falling back to system DNS when DoH is unreachable),
      Shields blocks trackers with per-site toggle, normal and private tabs open/close/reopen, site permissions prompt
      and persist per origin, history/bookmarks/omnibox/find-in-page work, a download saves, and a search opens Oubli's
      results page.
- [ ] Opening the app attaches the phone to Oubli's hub; Settings › Remote tools shows it and whether Oubli desktop is attached.
- [ ] A typed question reaches the text agent and the answer appears; the voice disc asks for the microphone and
      starts a voice session with the voice agent.
- [ ] Each phone tool from a live agent: `sms_list`, `sms_send`, `contacts_search`, `calls_recent`, `phone_call`,
      `calendar_list`, `calendar_create`, `notifications_list`, `notification_reply`, `reminder_create`,
      `reminders_list`, `reminder_cancel`, `notify_user`, `email_draft`, `apps_list`, `app_open`, `device_status`, `screen_read`,
      `screen_act`.
- [ ] `request_approval` (once the owner attaches it to an agent): the approval sheet, Approve behind biometrics,
      Deny, "Always allow", and the notification while Oubli is in the background.
- [ ] A reminder arrives on time, also while the phone sleeps, and survives killing the app and a restart.
- [ ] The default-assistant overlay listens over another app and sends to the text agent; it is locked out on a
      secured lock screen.
- [ ] The search-bar and panel widgets and the launcher shortcuts open the right screens.
