# Oubli mobile

Oubli mobile (app name Oubli) is the phone side of Oubli, the browser by Oubli AI. It is a lightweight Android browser with
Oubli's search and an AI agent panel, and it handles texts, email drafts, calls, apps, reminders and tasks on the phone
through the owner's ElevenLabs agents. It has no robot; its look is Oubli Editorial (`docs/design/OUBLI_DESIGN.md`). It was Emrys until 2026-11-12.

The app connects straight to two ElevenLabs agents (text and voice) with the official ElevenLabs Android SDK and answers
their client tools on the phone. Gemini, NVIDIA NIM and Mistral are optional Strands agents on the owner's workspace VM
(https://rivet.ron-ai.dev). The phone and Oubli desktop (`ImRonAI/TheBrowser`) each serve an MCP server through Oubli's hub
on that VM and call each other through it.

`AGENTS.md` holds the rules and the commands; `docs/agents-reference.md` is the source of truth for how it works, its
status and the remaining work. Read `AGENTS.md` first.

## Repository

```
android/   Kotlin/Compose app (minSdk 29, targetSdk 36): the browser, the agent panel, widgets, assistant overlay
  web/       the app's bundled pages (Vite): Cato and Oubli's robot, Oubli desktop's search page, the agent panel's chat
deploy/vm/ the workspace VM: compose.yaml, Caddyfile, computer/ (Desktop Commander over HTTP, background-task hooks),
           gemini/ (the Strands agents), hub/ (Oubli's hub), search/ (Oubli's search), laptop/ (OpenCode config),
           toolbox/ (pinned developer tools)
docs/      design/ (the OUBLI logotype)
```

## Build

See `android/README.md`. In short, with JDK 21, the Android SDK and Node 22:

```bash
cd android
python3 tools/build_icon.py --check
./gradlew testDebugUnitTest lintDebug assembleRelease
```
