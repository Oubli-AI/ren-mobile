# AGENTS.md — Oubli mobile

Guidance for any AI agent (or person) working in this repository. Read this first, then `android/README.md`.

Oubli mobile (app name **Oubli**, `com.hiron.ren`; Emrys until 2026-11-12, Rivet before that) is the phone side of ren, the
browser built by Oubli AI (founder Tim Hunter, https://oubliai.com, tim@oubliai.com). It is a lightweight Android
browser with Oubli's search and an AI agent panel, and it still does everything Emrys did: texts, email drafts, calls,
apps, reminders and tasks on the phone through the owner's ElevenLabs agents. Oubli desktop is the Electron browser in
`ImRonAI/TheBrowser` (the owner's checkout is `RonBrowserRebuild`). It has no robot: Cato was taken out of the app at
the owner's word on 2026-12-03 (see "Bold minimalism" in the reference).

The ElevenLabs agents still call themselves Emrys: their prompts, the webhook tool `call_as_emrys` and the VM's wire
names (`emrys-computer`, `EMRYS_*`, `/opt/emrys`) are unchanged, and the sections on them in the reference say Emrys.

## The full reference

Everything else this file used to hold is in `docs/agents-reference.md`, word for word: how each feature works, what
was checked live, the status, the remaining work and the history. It is not loaded into every session, to keep the
instructions short. Before you change a part of the app, read that part's section there. When you change commands,
boundaries or how a feature works, update the reference too. Its sections:

- Oubli mobile, 2026-11-12
- How it works
- Status (2026-10-31)
- Rules that always apply
- Repository map
- Everything Emrys can do today
- Remaining work
- Before launch (checklist)
- Key documents
- History

## Rules that always apply

- **Zero custom wrappers.** There are to be absolutely zero custom wrappers in any implementation. All implementations
  are direct, unless the specific SDK itself provides the wrapper as its native way.
- **Zero harness.** Connect the app to the ElevenLabs session and handle client tools. Don't write orchestration
  layers, backends between the phone and the agents, wrappers, mock runtimes, simulated paths or LLM pipes. A new
  on-device action is a new client tool.
- **The ElevenLabs agents' configuration belongs to the owner.** Never change their model, backups, prompt, tools, MCP
  servers, secrets or overrides, and never run sessions that override their settings. Reading it is fine.
- **Models are the owner's choice, in the dashboard.** The text agent and the Task agent run `claude-opus-5-5` (owner,
  2026-11-03: the task needs the most capable model). The voice agent is in Realtime mode on Eleven Realtime v1 Max
  (`realtime_model: eleven_realtime_v1_max`), which manages its LLM, so its stored `gpt-6-astra` isn't used (read
  2026-11-04). Don't add Claude or
  Anthropic models anywhere else in the product.
- **No live side effects without the owner's approval:** sends, calls, purchases, Telnyx writes, DNS changes, real
  email. Deploying committed changes to the workspace VM doesn't need a separate OK (owner, 2026-10-31).
- **Never commit secrets.** `android/ren.local.properties` (the baked answering number and the VM token) is gitignored; the VM's env
  files and `code-token` stay on the VM.
- **No fakes, stubs or simulations in the product.** Test the real feature in the real app (emulator or phone) before
  calling it done.
- **Branches:** branch from `main` and merge through PRs; don't push to `main`.
- **Match the surrounding code:** naming, comment density, evergreen comments with no "previously" or "now".
  Commits use conventional commit messages.
- **Validate before handing over an APK:** `./gradlew testDebugUnitTest lintDebug assembleRelease`, then pack the release
  APK again with Android's own tools, which takes off about 0.8 MB more: `zipalign -f -z 4 app-release.apk <name>.apk`
  (Zopfli, some 5 minutes; https://developer.android.com/tools/zipalign), then `apksigner sign --v1-signing-enabled false
  --v3-signing-enabled false` with the release key, since repacking drops the signature (v2 alone, as Gradle signs it).
  Review the screenshots in `android/build/screens/`, check the packed APK (`apksigner verify`, `aapt2 dump badging`), and
  run one real conversation on the emulator.
- **APKs from a cloud session:** release APKs are signed with Oubli's release key (owner, 2026-12-18; cert SHA-256
  `6e0cac…f118`), so password managers can recognise Oubli as a browser. The keystore and its passwords stay out of
  git; `ren.local.properties` names them (`releaseStoreFile`, `releaseStorePassword`, `releaseKeyAlias`,
  `releaseKeyPassword`), and without them the release APK comes out unsigned. Debug builds sign with
  `REN_DEBUG_KEYSTORE` (a keystore, base64) when it is set. The build bakes
  `REN_GEMINI_TOKEN`, `REN_BRAVE_SEARCH_KEY`, `REN_BRAVE_ANSWERS_KEY` and `REN_ANSWERING_NUMBER` when
  `ren.local.properties` is absent; `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` reach the web build from the
  environment. All seven are the owner's cloud environment variables, which he enters himself. A container has no
  Android SDK: install the command-line tools from dl.google.com, then `sdkmanager "platforms;android-36"
  "build-tools;36.0.0"`, and point `android/local.properties` at it (`sdk.dir=`). Check the APK's signer with
  `apksigner verify --print-certs` before handing it over.

## Repository map

```
android/   Kotlin/Compose app (minSdk 29, targetSdk 36): the browser, the agent panel, widgets, assistant overlay
  web/       the app's bundled pages, built by Vite into assets/ren/web by Gradle (webInstall, webBuild; needs Node):
             src/ren (Oubli desktop's search page and agent panel
             components, unmodified), src/search (the phone's mount of the page), src/panel (the agent panel's chat)
deploy/vm/ the workspace VM: compose.yaml, Caddyfile, computer/ (Desktop Commander over HTTP), hub/ (Oubli's
           hub), globe/ (God's Eye View, unmodified, in Oubli's network: its globe and MCP server for every
           agent; see "God's Eye View" in the reference), browser/ (Oubli's own browser: Oubli desktop's window on the server desktop, for every agent not started on the desktop), ren/ (Oubli desktop's backend, the one Oubli for the phone and the desktop), quickwit/ (the search engine's index
           configs and loader; see "Oubli's search engine" in the reference), laptop/ (OpenCode config, workspace AGENTS.md),
           host/ (the VM's Docker daemon, image prune timer, journald size and the deploy hook), jobs/ (what a cloud
           session runs on the server through the deploy hook; see "Deploying to the server" in the reference)
docs/      design/ (OUBLI_DESIGN.md: Oubli Editorial on the phone; oubli-logotype.json)
scripts/   dev-install.sh (install dev builds in place with adb install -r, exempt from restricted settings on updates)
.github/   CI: android.yml (tests, lint, release build)
```

Commands:
```bash
cd android && python3 tools/build_icon.py --check
JAVA_HOME=<JDK 21> ./gradlew testDebugUnitTest lintDebug assembleRelease   # builds android/web first (npm ci, npm run build)
cd android/web && npm run build   # the pages alone: hash checks, tsc, Vite
./scripts/dev-install.sh          # install dev builds in place with adb install -r (exempt from restricted settings on updates)
uvx --python 3.12 --with fastmcp==4.1.0 --with elevenlabs==2.75.0 mypy --config-file deploy/vm/computer/mypy.ini   # the VM's Python
uvx --python 3.12 --with fastmcp==3.4.0 --with mcp==1.26.0 --with uvicorn==0.54.0 --with websockets==15.0.1 mypy --config-file deploy/vm/hub/mypy.ini
cd deploy/vm/hub && uvx --python 3.12 --with fastmcp==3.4.0 --with mcp==1.26.0 --with uvicorn==0.54.0 --with websockets==15.0.1 --with pytest --with anyio pytest test_hub.py
```

## Before launch (checklist)
1. **Release signing:** done 2026-12-18 (Oubli's release key, above). Google Password Manager's list of privileged
   browsers (developer.android.com/identity/sign-in/privileged-apps) is applied for with that key (the owner submits Google's form).
2. **ElevenLabs agents locked down (owner):** as of 2026-10-29 both agents had `enable_auth` off and webhook tools
   that use the owner's ElevenLabs key; public agents can be started by anyone with the agent id.
3. **The workspace VM's service account:** swap the Compute Engine default account for one with no roles.
4. **Secrets hygiene:** rotate the keys that were pasted into chat sessions.
5. **Store compliance (Play Store, if used):** SMS and call-log permissions need a permitted use case; Accessibility
   needs a disclosure. Sideloading avoids this.

