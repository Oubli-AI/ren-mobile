# AGENTS.md — Oubli mobile

Guidance for any AI agent (or person) working in this repository. Read this first, then `android/README.md`.

Oubli mobile (app name **Oubli**, `com.hiron.ren`; Emrys until 2026-11-12, Rivet before that) is the phone side of ren, the
browser built by Oubli AI (founder Tim Hunter, https://oubliai.com, tim@oubliai.com). It is a lightweight Android
browser with Oubli's search and an AI agent panel, and it still does everything Emrys did: texts, email drafts, calls,
apps, reminders and tasks on the phone through the owner's ElevenLabs agents. Oubli desktop is the Electron browser in
`ImRonAI/TheBrowser` (the owner's checkout is `RonBrowserRebuild`). It has no robot: Cato was taken out of the app at
the owner's word on 2026-12-03 (see "Bold minimalism" below).

The ElevenLabs agents still call themselves Emrys: their prompts, the webhook tool `call_as_emrys` and the VM's wire
names (`emrys-computer`, `EMRYS_*`, `/opt/emrys`) are unchanged, and the sections on them below say Emrys.

## Oubli mobile, 2026-11-12

What the overhaul added, on the branch `claude/project-thread-tnj6xo` (PR #14) and, for Oubli desktop,
`claude/ren-mcp-hub` in `ImRonAI/TheBrowser` (PR #3):

- **Design: Oubli Editorial** (owner, 2026-12-21; `docs/design/OUBLI_DESIGN.md`), as Oubli desktop's Electron code
  implements it (`DESIGN.md`, `tailwind.config.ts` and `src/index.css` there are the truth). One orange mark per view
  (`#F05206` in Light, `#FF832B` in Dark), never a fill; the main action is flat ink on paper (`#111114` on
  `#FAF9F7`), bone on obsidian (`#F5F3EF` on `#101115`); flat surfaces with no glows, 10 dp controls, 12 dp cards.
  Clash Display (display, 400 and 500), Switzer, Fragment Mono and Panchang (the wordmark) in `res/font/`. The logo is
  the OUBLI logotype with the I in orange and the O|I monogram (`docs/design/oubli-logotype.json`, copied from Oubli
  desktop's `logotype.ts`); `tools/build_icon.py`
  generates the launcher icon, the notification icon and the wordmark from it. Settings › Browser and privacy ›
  Theme picks Light, Dark, Glass or System (2026-11-20). Glass is Oubli desktop's: the window is translucent over the
  wallpaper (`Theme.Ren.Glass`), blurred on Android 12+ where the phone allows cross-window blur, the app draws Oubli's
  glass tokens (`glassPalette`), and the bundled pages take Oubli's own classes (`lib/theme.ts`, `src/theme.ts`).
- **Bold minimalism, 2026-12-03** (owner: "premium and modern, and bold minimalism has always been the category";
  "No more cato", every page in that aesthetic, the Context widget's orb with nothing wonky about it): one focal point
  per screen, big confident type, flat surfaces with no hairlines, orange kept for the one mark and ink for the main action. Six text styles (`Type`:
  display, heading, body, label, caption, mono, plus the eyebrow), two radii (12 dp cards, 20 dp sheets) and the full
  pill. Home is the logotype, a pill search box, the search levels as words, the destinations as a grid of icons, and
  round favorites; its top bar is Settings and Ask Oubli. The agent panel and Settings open under a quiet `TopBar` (close,
  or back on a page of Settings; Oubli's state; New chat); the panel greets in display type with the quick requests as
  four cards over the composer, and gives the greeting's room to the composer while the keyboard is up; Settings is a
  title, the account card and a row per page, each page holding what that section held. The Context widget's orb is
  the bottom bar's last key (40 px in a 56 dp slot the bar keeps while it shows, `ORB_SLOT`), so it never covers a page
  or a composer, and its notices rise over it. Cato, its stage and
  lip-sync are gone from the app (`RobotView`, `RobotDirector`, `StageFrame`, `src/robot`, `src/cato`). The system
  bars' icons follow the app's theme, the typed address survives a light/dark switch, and the Context page stays
  transparent around its orb (`context.css`). Oubli's bundled pages take the same scale at phone width from
  `src/phone.css`, which sits over Oubli's own CSS without editing `src/ren`: one hero size and a 24 px margin, no
  sideways scrollbars, quiet buttons as a tint, and no keyboard shortcuts under the agent panel's composer. The
  destinations' switcher is words with an ink underline, the one on show scrolled into view.
- **Browser** (`browser/Browser.kt`, `browser/Addresses.kt`, `browser/BrowserDns.kt`, `browser/ContentBlocker.kt`,
  `browser/SitePermissionsManager.kt`, `browser/BrowserHistory.kt`, `browser/Omnibox.kt`,
  `browser/RenCustomTabsService.kt`, `ui/BrowserScreen.kt`, `ui/BrowserSheets.kt`, `ui/BrowserHome.kt`): the app
  opens on it. Tabs are real WebViews, made on a tab's first navigation, with normal and private (WebView multi-profile)
  tabs, saved tab state, recently-closed tab reopen, desktop-site mode, find in page, pull-to-refresh (a pull that starts
  at the page's top reloads once the page reports being pulled past it, Chromium's root overscroll that Chrome's own
  pull-to-refresh starts from, so a pull inside a box that scrolls on its own, as Oubli's pages and an open spreadsheet
  do, scrolls the box; never while a page shows a full-screen dialog; `TabWebView`, 2026-11-23), context menus,
  print/PDF, downloads (including `blob:`/`data:`), uploads, fullscreen video, HTTP auth and JS dialogs, inline page
  error and TLS warning cards, and Custom Tabs. Tabs send WebView's user agent without its `; wv` and `Version/4.0`
  tokens (`Browser.browserUserAgent`, 2026-11-20), as DuckDuckGo's browser does, since Google refuses sign-in in an
  app's WebView. The address bar uses Mozilla's Public Suffix List to tell URLs from
  search phrases (ported from Oubli desktop's `navigable-url.ts` and `UrlBar.tsx`), shows omnibox suggestions from open
  tabs, bookmarks and history, strips tracking parameters, supports HTTPS-First, and routes searches through the chosen
  search engine (default Oubli). **Secure DNS** (`BrowserDns.kt`) defaults to Cloudflare DoH with Quad9, AdGuard, Custom
  DoH and Automatic (system) modes via a loopback HTTP/`CONNECT` proxy (`ProxyController`, 15 s header timeout,
  unbounded relay sockets for long-lived SSE/WebSocket streams, and system DNS fallback on DoH transport failure while
  keeping NXDOMAIN/NODATA/SERVFAIL authoritative). **Shields** (`ContentBlocker.kt`) blocks third-party ad, tracker and
  fingerprinting hosts (with per-site toggle and badge count) and clears browsing data from Settings. **Site
  permissions** (`SitePermissionsManager.kt`) prompt per origin for camera, microphone, geolocation, protected media and
  sensors (remembered in Mozilla's `SitePermissionsStorage` for normal tabs, temporary in private tabs, and revocable in
  Settings). Home is `ren://home`: a switcher to Oubli desktop's destinations, the logotype, a search box ("Ask me
  anything. I dare you.", sized to fit the width), the five search levels and the favorite links. **Ask Oubli** slides the
  agent panel (`HomeScreen.kt` under a header) over the browser. On a web page it asks Text or Voice (Tim, 2026-12-18):
  Voice opens Gemini Live 1 Duplex on Oubli's `/bidi` (`model=gemini-live-duplex-1&purpose=ask`, the page's address and
  title as its context; `StrandsAgent.duplex`), which speaks first. Play Oubli is Oubli desktop's button in Vibe's Agent tab.
- **Favorites** (2026-11-13, `browser/Favorites.kt`): one list, kept by the app (`Settings.favorites`), starting with
  Oubli desktop's `DEFAULT_FAVORITES` and added and normalized as its `favoritesStore.ts` does. Home shows them under
  the search box four across, in the destinations' columns (2026-12-05; long-press removes, Add opens a dialog); Discover shows the same list through Oubli's own store, which
  the page reads from and writes back to the app over `RenHost` (`{"type":"favorites"}`). An addition on either side
  shows on the other.
- **Oubli desktop's destinations** (2026-11-14, `ren://discover`, `ren://squad` (2026-11-15; Oubli's `research` tab, the address renamed 2026-12-03), `ren://execute`, `ren://documents`,
  `ren://calendar`, `ren://vibe`, `ren://build`): Oubli desktop's `HomePage.tsx` on the tab the address names, with
  `OnboardingPage` for Personalize, `SignInPage` behind `#signin`, and the Projects and Documents pages App.tsx's
  `MainContent` draws for the addresses its tab store opens (`ron://projects`, `ron://project/<key>`,
  `ron://documents`), all unmodified in `src/ren`, and `DeepResearchPage` for Research. Every model picker reads Model Provider, Model, Reasoning Effort; Squad's alone ends with Research Depth (Fast, Low, Medium, High, Extra High, Max), drawn by Oubli's own `DeepResearchHero` through `ModelSelector`'s `footer`, and no other input on the phone offers it (owner, 2026-12-01; ren PR #64). Home's chips set the browser's search level (Fast, Medium, High, XHigh, Max, owner 2026-12-03; `Settings.searchLevel`), which is not research depth. `src/destinations/` mounts
  them under a switcher (Oubli desktop's `navigation/destinations.ts`: Home and the seven destinations); Home's switcher
  scrolls to the same seven. The page scrolls in the area under the switcher, as Oubli desktop's `BrowserLayout` scrolls a
  tab's content, since Oubli's `index.css` keeps the body from scrolling (2026-11-23: until then a finger couldn't scroll
  the Documents list or a document, seen on the emulator). A story opens in ren
  desktop's article reader (`ArticleReaderPage`, `ron://read`) in the same tab, and Back returns. Projects work
  as Oubli's guest workspace (`X-Ron-Workspace`, kept in SQLite on the VM) or signed in with Supabase (email and
  password, or Oubli's Google and GitHub buttons: the provider's page opens in a Custom Tab of another browser, since
  Google refuses sign-in in a WebView, and comes back to a loopback address the app listens on, `browser/OAuthLoopback.kt`,
  as Oubli desktop's comes back to `http://127.0.0.1:<port>/auth/callback`; Oubli's Supabase allows that redirect). The build needs `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY` in `android/web/.env.local` (gitignored; the values are Oubli desktop's `.env`).
  The pages are Oubli desktop at `0f6fa57` (`Oubli-AI/ren`, which was `ImRonAI/TheBrowser`, PR #8: main with deep
  research's formation graph and the Context Agent's `[phone]` turn, plus the account profile; Deep Research's pages and libs are from ren PR #14 (`bf91e1c`); see `src/ren/SOURCE.txt`, and `node scripts/sync-ren.mjs <checkout> .` copies
  them again), so the pages type-check with no errors. The app sets Oubli's pass as the cookie `ren_token` on the server
  (`Browser.backendCookie`, when a bundled page starts; third-party cookies on for the bundled pages only), and the
  pages' own calls carry it (`credentials: "include"`), as do Build's live preview (an iframe) and Oubli's voice and
  teaching WebSockets; the server's Oubli checks it on every call (Oubli's `core/server_pass.py`, 2026-12-19).
- **Oubli desktop's agent panel and what lays over its pages** (2026-11-20; owner: only Oubli mobile is built from now
  on, and every feature of Oubli desktop comes to it): `src/shell.tsx` puts Oubli's `AgentPanel` (threads, Memory, the
  specialist and project pickers, `render_ui` cards, voice, Teach Oubli), `MusicSidePanel` (Live Music and batch music),
  `ScreenVisionOverlay` and `RepairBridge` over every bundled page, as BrowserLayout lays them over every tab, and
  follows Oubli's tab store as the phone's browser (`followTabs`: a web page or another of Oubli's pages opens in a new
  tab). `ren://agent` is the agent panel on a page of its own (Home's switcher, a sparkle). **Add to Oubli context**
  (Oubli's context kinds, into the Context widget, which opens): the menu adds the page or a screenshot of it, a
  long-press adds a link or an image, and "Add to Oubli context" in Android's text-selection menu adds the selection
  from any app (`ContextAddActivity`, `PROCESS_TEXT`); all of them only while the account is ready. **Split view**
  (the menu) shows two tabs at once, one above the other or side by side in landscape; touching a pane makes its tab
  the active one.
- **Context widget** (2026-11-15, `browser/ContextWidget.kt`, `device/AppUsage.kt`, `src/context/`): Oubli desktop's
  Context widget (`InterestsWidget`) and what feeds its Context Agent (`ContextBridge`), unmodified, on a bundled page
  in one WebView the app keeps for as long as it runs, laid over the browser under the agent panel. The page tells the
  app what it shows (`layout`: none, the orb, the orb with a finished run's notice, or the open panel) and the view
  takes only that much of the screen; Back closes the panel. It shows only for a Oubli account that is signed in and
  finished Oubli's interview (the pages report `{"type":"account"}` over `RenHost`; Settings › Oubli account shows it,
  opens `ren://discover#signin` or `#onboarding`, and signs out). As on the desktop it hears the pages the browser
  loads (`observeVisit`, `[browsing]`), and at most every three minutes, when the app comes to the front, what the
  user did on the phone: the apps they used, from usage access (Settings › What Oubli can use › App usage,
  `PACKAGE_USAGE_STATS`), and what Oubli did (the activity log's `device`, `approval` and `call` lines; every agent's phone
  tools are in it, through the hub and as ElevenLabs client tools), as the Context
  Agent's `[phone]` turn (`reportPhone`, Oubli desktop PR #6). The record starts at sign-in. The account is ren
  desktop's: the same Supabase sign-in, and the VM's backend on Oubli desktop's storage (`PANEL_STORAGE: huggingface`,
  `HF_BUCKET_ID` `IAMRonHIT/RonBrowserRebuildBucket`). A user can start on either device (owner, 2026-11-15): the
  interview and the interest graph follow the account (Oubli desktop PR #8, `/context/profile` and
  `useAccountProfileSync`, mounted by the destinations and context pages as App.tsx mounts it), so an interview
  finished on the desktop isn't asked again on the phone, and the other way round; the interview waits until the
  account's copy has loaded. On the emulator
  (2026-11-15) the signed-out app showed no widget, Settings said "Signed in: No" from the widget page's report, and
  Sign in opened Oubli's sign-in page; signing in needs the owner's account, so the widget itself was not seen there.
- **Second brain for every agent** (2026-11-17, ren PR #25, owner: every agent that isn't a subagent has its own
  folder and the whole brain; subagents inherit their parent's): Oubli's search page and shopping agents, tool fixer,
  A2A Oubli, teaching agents and OpenCode joined the agents that already had it. OpenCode reaches it through
  `ren-memory` in `deploy/vm/laptop/opencode.json` (`http://ren:8765/memory/mcp/`, its folder as `X-Ren-Agent`
  `opencode` and the user as `X-Ren-User` from `REN_USER_ID`, which the Context Agent sets when it starts OpenCode;
  without it the folder belongs to `default`),
  installed at `~/.config/opencode/opencode.json` in the shared home. Since 2026-11-21 (Oubli's brain rebuilt to
  Anthropic's design, owner: approve dreams first) every agent reads the whole brain and writes its own folder with
  Anthropic's memory tool (`memory`), gets the brain's index in its prompt instead of per-turn retrieval, keeps
  `search_memory` and `journal`, and stamps each fact with its date, agent and whether the user confirmed it. Oubli's
  API is the one dreamer: a dream is a pending version that changes nothing until the user approves it, shown as a
  notice over the Context widget's orb (`DreamNotice`), stacked over a run's or a draft's notice. On the phone the
  stack's height goes to the app with `layout` `notice`, and the review takes the whole screen (`panel`); Back closes
  it. Desktop and phone show Oubli's one review (`DreamReview`, owner 2026-11-20 and 2026-12-18: never ask to OK what
  isn't shown): every page the dream would change with its whole text now and after (both from Oubli's
  `/context/dream`), the lines that change marked, and a checklist with a comment on each. Approve checked puts the
  checked pages in memory, each only if it still reads as it did when the dream ran; the unchecked ones go to the
  dreaming agent with their comments. Discard all drops the dream; the X only hides its notice until Oubli opens again.
  A dream files the journals; once one is approved, the wiki's checkup comes as a review of its own. The Memory panel
  lists every change before and after: each approved dream's pages and every write an agent made itself with the
  memory tool (Oubli's `/memory/changes`). The ElevenLabs text and voice
  agents (owner, 2026-11-17) reach the same server (ren PR #26, `core/memory_mcp.py`) as the MCP servers
  `ren-memory (text)` and `ren-memory (voice)` at `https://rivet.ron-ai.dev/memory/mcp/`, with Caddy's token
  (`X-Ren-Token`, the workspace secret `ren_vm_token`), `X-Ren-Agent` `elevenlabs-text` or `elevenlabs-voice`, and
  `X-Ren-User` from their `user_id`; each prompt ends with Oubli's `JOURNAL_DIRECTIVE` as it read on 2026-11-17 (their
  configuration is the owner's), and the server still serves `journal` for them.
- **The Context Agent hears the phone** (2026-11-19, ren PRs #31, #32 and #38, the pages synced from ren `a6213d7`): every
  notification another app posts goes to the page at once (`RenNotificationListener.posted`, the `notifications_list`
  row as Oubli's `PhoneNotification`), where Oubli's store gives the agent a `[notification]` turn: it journals it, keeps
  the person (`remember_person` in the brain's `people`, and the phone's own contacts through the new phone tool
  `contact_save`) and drafts a reply to a message from a person, which the widget shows with Send; Send asks
  `request_approval` first, then replies through `notification_reply` or `sms_send`. A search in the browser
  (`search`), the chats with Oubli on the phone (`chat`, channel "Oubli on the phone") and, in each `[phone]` report, the
  calls and texts since the last one (`calls_recent` and `sms_list` rows, `Messaging.calls` and `texts`) go with the
  apps and Oubli's actions. While the agent is already answering, what comes in is handed to that run (`POST
  /sessions/{id}/steer`, ren PR #275), and what the user asks for (a question, a reply to send, an approved agent or app)
  waits for its end and then gets a run and an answer of its own (ren PR #277); visits, searches and chats the server never
  got, without a connection for one, wait and go out with the next ones (ren PR #276). Twice a day the agent reviews its journal and, with OpenCode, recommends
  projects, apps and agents. Contacts in Settings › What Oubli can use asks for `WRITE_CONTACTS` too. Not run live (owner tests).
- **The server reads the phone itself** (owner, 2026-12-24; ren `context_agent.check_phone`; owner 2026-12-26: "Every
  single event that is logged in my phone needs to go to the context agent"): `ActivityLog` keeps every notification
  as it arrives and as it goes away, with why (`RenNotificationListener`), every location fix any app gets (Android's
  passive provider, while the listener is connected) and each tap, typing and screen opened in any app, Oubli included
  (`ScreenOperator`, never a password field) on disk, in `activity-log.jsonl`. The phone tool `activity_since(since)`
  (`PhoneActivity`) answers everything after `since`: that log (taken off the disk up to `since`), each app on screen
  and when (`AppUsage.spans`, Oubli and the home screen included), the screen on and off, lock, unlock, shutdown and
  startup (`AppUsage.device`), calls, texts, new photos and videos, the last known location, the step counter, the
  signed-in Oubli account (`Settings.oubliUserId`, kept from the pages' account reports) and the permissions missing.
  `location_get`, `photos_since` and `steps_get` read one each; What Oubli can use asks for Location (then Location all
  the time), Photos and videos, and Physical activity. The notification listener and the App operator start the hub link when Android
  connects them (`HubService.startInBackground`: the service only with battery optimization off, Android's exemption,
  otherwise the link alone), and the app asks once to be let off battery optimization (`Settings.askedBattery`).
  The server's hourly read is on (`RON_CONTEXT_PHONE_CHECKS: "1"` in `compose.yaml`, owner, 2026-12-24): a phone
  without `activity_since` answers an error, the mark stays, and the next hour tries again.
- **Apps the Context Agent builds** (2026-11-17, ren PR #29): when the computer is configured, the Context Agent
  suggests a web or Android app (`recommend_app`, the same card as its agents, labelled Web app or Android app); Build
  sends `[approve_app <id>]`, OpenCode builds it in `/config/workspace` (a web app deployed with Vercel, with its
  `icon.png`; an Android app with `./gradlew assembleDebug`) and `register_application` lists it. Oubli desktop's sidebar
  shows the web apps as icons that open them; Home on the phone shows every app (`browser/Applications.kt`, from Oubli's
  `/context/applications` for the account id the pages report): a web app opens in the tab, an Android app's APK comes
  from `/context/applications/<id>/apk` (the `ren` container mounts the shared home read-only) and Android's installer
  opens on it (`REQUEST_INSTALL_PACKAGES`, a FileProvider on the cache's `apps/`). The VM's `ren` service reaches the
  computer at `http://computer:8080/computer/mcp`. JDK 21, Gradle 8.14.3 and the Android SDK (platform 36, build-tools
  36.0.0) are in the shared home (`deploy/vm/toolbox/android.sh`, run once), on the computer image's `PATH`, with
  `JAVA_HOME` and `ANDROID_HOME` passed to Desktop Commander; the computer has 8 GB for the Gradle daemons.
- **Attachments in the agent panel** (2026-11-18, ren PR #30): as in Oubli desktop's composer, every paste in the
  composer (the text toolbar's Paste or Ctrl+V; Compose's `contentReceiver` on the field hands it to
  `RenRuntime.attachPaste`) becomes a card above the field, named from its text (`core/PromptAttachments.kt`, a port
  of Oubli's `prompt-attachments.ts`), and Ask Oubli in the Context widget (a saved item opened with its question, or a
  selection) puts its items in the composer as cards and opens the panel (`{"type":"ask"}` over `RenHost`,
  `ContextWidget.asked`). A message goes to the agent as the typed text, Oubli's instruction when a paste rides along,
  then one `<attachment>` block per card, written character for character as Oubli's `attachmentBlock`; the chat page
  draws those blocks as Oubli's cards again (`splitAttachments`, `SentAttachments`).
- **Default browser** (2026-11-13): `MainActivity` takes `VIEW` `http`/`https` links (BROWSABLE, DEFAULT) and
  `APP_BROWSER`, so Android offers Oubli for the browser role; a link from another app opens in a new tab in front.
  The setup's Make Oubli yours and Settings › What Oubli can use › Default browser ask for the role
  (`RoleManager.createRequestRoleIntent(ROLE_BROWSER)`); on the emulator Oubli took the role and a link opened in it.
- **Oubli as a search engine** (2026-11-20): other apps' web searches (`Intent.ACTION_WEB_SEARCH`, the query in
  `SearchManager.QUERY`) and "Search with Oubli" in every app's text selection menu (`ACTION_PROCESS_TEXT`) open the
  query in a new tab with the chosen engine at the chosen level; Android's app picker makes Oubli the default for web
  searches with "Always". Settings › What Oubli can use shows "Default search engine" only on phones that have
  Android's search engine role (`android.app.role.SEARCH_ENGINE`, Android SDK 37.2, whose requirements neither the
  reference nor AOSP's `roles.xml` publish). An OpenSearch description isn't served: Oubli's search page is bundled in
  the app and its backend needs the workspace token, so no other browser can load it. The home-screen search bar
  (`widget_search.xml`, `RenWidgets.ACTION_SEARCH`) is the logotype, Home's "Ask me anything. I dare you." and the
  voice key: the bar opens Home with the address bar taking the typing, the logotype opens Home, the voice key talks
  to Oubli.
- **Vibe's studio** (2026-11-20, owner: Google's realtime music and voice design, and the ElevenLabs tools, not the
  ElevenLabs agents, in Vibe; everything made is kept there; a designed voice can be Oubli's voice): `ren://vibe` opens
  on the studio (`src/vibe/Vibe.tsx`), with Oubli desktop's Vibe agent (`SuperAgentInterface`) as its last tab. Live music
  is Lyria RealTime (`lyria-realtime-exp`) on Oubli's own `LiveMusicSession` over Oubli's `/vibe/music`, played by Oubli's
  music sink; Song is Lyria 3.5 (Oubli's `lyria_generate`) or ElevenLabs Music; Sound is ElevenLabs sound effects; Speech
  is Gemini 3.8 Flash TTS or ElevenLabs `eleven_v3`; Voice designs a voice with Gemini's Voices API or ElevenLabs'
  text-to-voice (Oubli's `core/studio.py`, `/vibe/*`, through Oubli desktop's own client, `@/lib/vibe-api`). The library is kept per user under
  `/home/ren/data/vibe` on the server (Oubli's volume), and the Strands agents on every provider have the same studio as tools
  (`vibe_create`, `vibe_voices`, `vibe_library`), so what they make shows in Vibe. The prompt is Oubli's `PromptInput`; the
  music, voices and library use ElevenLabs UI's Waveform, Orb, VoicePicker and AudioPlayer, unmodified in
  `src/elevenlabs` (hash-checked with Oubli's files). Any voice there can be Oubli's voice (`Settings.renVoice`): Gemini
  Live talks in Google's 30 studio voices, and refuses designed ones (1007 "Replicated voice is not supported for this
  model", seen live 2026-11-20), so a designed or ElevenLabs voice reads the Strands text agent's replies aloud instead.
  The prompt box asks what to make first, then for one of the models that make it, from Google, ElevenLabs, Grok and
  NVIDIA (owner, 2026-12-26; see "Vibe's prompt box and its models" in ren's `docs/agents-reference.md`).
  Keys: `GOOGLE_API_KEY` and `ELEVENLABS_TOOLS_API_KEY` in `gemini.env`. A song starts on Lyria 4 ($0.10 a song), the only
  Lyria that can change a song it made; Lyria 3.5 costs $0.08. Neither has a free tier;
  `lyria-realtime-exp` is experimental and not on Google's pricing page (2026-11-20). Not run live past the Gemini
  voice list and one Gemini speech.
- **Squad, rebuilt** (owner's plan, approved 2026-12-23; how it works is in ren's `docs/agents-reference.md`): the lead
  only designs the team and talks with the user; Chat, Formation and Outputs take turns on the phone; any combination of
  eight outputs, a tab each, among them a podcast with Ask the hosts and a live round table. The live rooms are LiveKit's
  (`livekit-client` in the page; the app's microphone and camera prompts are `SitePermissions`; sound needs a tap, so
  Join, Speak and Ask the hosts start it). One press joins the conversation and the person just talks; LiveKit hears
  when they are done or cut in. On the server the voices are compose's `rooms` service: Oubli's image, `/opt/rooms`, started
  by `swap-start` once `ren.env` has the `LIVEKIT_*` keys and `DEEPGRAM_API_KEY`. The speakers are talking 3D people
  (owner, 2026-12-24, "People only"; ren's `Stage.tsx`, 0.5.82): on the phone whoever is speaking is live and the others
  are pictures; the models come from Oubli's server, the pictures are in the APK. What follows is its history.
- **Squad** (2026-11-20, owner: Deep Research is one of many jobs; the user picks the outcome; the report starts as a
  ren Document and the PDF is printed from it; ren PR #48): `ren://squad` is Squad. Its hero asks what to make
  (the backend's `Outcome`) before a run, and each outcome's team is Deep Research's formation
  with only its agents (`outcome_topology`). No team builds a PDF: the report's Document prints it, in Ink & Volt (ren PR #50).
  Report and Slide Deck are always offered; **Web App, Website and Mobile App** (2026-11-21, owner: a Strands agent
  whose job is driving OpenCode; ren PR #54) are offered while Oubli's workspace computer is configured
  (`available_outcomes`). Their team is the research swarm, then a build swarm: an App Builder that has OpenCode build
  it as the Context Agent does (`OPENCODE_BUILD`) and lists it with `register_application`, and an App QA that checks
  it and sends back what fails. The run keeps the app (`RunMeta.application`) and its page shows it in the report's
  place: a web app or website in a frame with a way into a browser tab, an Android app with Install. Install links to
  the app's APK on ren; the browser hands that link to Android's installer as Home's tile does (`Applications.apkId`,
  `Browser.installApplication`). A mobile app needs a signed-in Oubli account, whose Applications serve the APK; the
  picker says so. **DataGrid** (2026-11-21, ren PR #56) is always offered: the research swarm, then a grid swarm, a
  Grid Builder that writes the researched data as a spreadsheet (`grid.json`: a row per item, every result a formula,
  totals on a summary sheet over whole columns, every row's source) and a Grid QA that checks it with Python against
  the research and sends back what fails. The run's page shows the spreadsheet in the report's place and keeps it as
  a Document (see "Spreadsheets"). The rest of the forms are listed in
  https://claude.ai/artifact/KAuuP3nPvEgjMu1cLYPeRX. Not run live.
- **Spreadsheets (DataGrid)** (2026-11-21, owner: a DataGrid "which should have enriched features similar to excel or
  Google Sheets"; ren PR #56): a spreadsheet is a block in a page (the "/" menu's Spreadsheet), so Documents, issue
  descriptions and Squad's DataGrid outcome are one piece of code: Oubli's `GridBlock.tsx`, `components/grid/GridView.tsx`
  and `engine.ts`, unmodified in `src/ren`. A page shows the sheet's first 9 rows and **Open spreadsheet**, which lays
  Univer's sheets over the whole page (1.5.2, Apache-2.0, 41 `@univerjs/*` packages pinned exactly: formulas, number
  formats, filter, sort, conditional formatting, data validation, find and replace, tables, links, pictures, comments,
  notes and the crosshair; a finger gets the interface Univer ships for touch, a mouse its desktop one, and notes
  ship the one interface); Done or Back closes it, and a page that can be edited keeps what it holds. The sliders key
  also holds a type for each column and "Lock this sheet"; the rows show key numbers above them, a picture as a
  card's cover and each cell by its type (ren PR #107, 2026-12-12; see Oubli's reference for how). A column also
  takes a field type (rating, duration, tags, status light, person, a link to another sheet's rows and the ones a
  sheet fills by itself), a sheet its own buttons on a row, and a row Ask Oubli and Make an issue (ren PR #108,
  2026-12-12). A person field's **Pick a contact** is the Contact Picker API's `navigator.contacts.select`, which
  Android's WebView has no picker for (Chromium's `ContactsPicker` opens one only where Chrome set its delegate), so
  `src/host.ts` defines it for the app's pages: the page asks over `RenHost` (`contact`), `BrowserScreen.kt` opens
  Android's picker on phone numbers (`ACTION_PICK` with `Phone.CONTENT_TYPE`, which needs no contacts permission)
  and answers with the name and number; **Use my location** is the page's `navigator.geolocation`, asked through
  the browser's own location prompt. Neither was run on a phone or emulator. A sheet also gets a Board (drag a card
  to another choice), a Timeline (bars with dependencies that push the rows after them, the finish chain in red), a
  Workload by person and week, rows tucked under a parent row, groups with totals, charts built with three selects,
  and reports over every sheet (ren PR #109, 2026-12-12); dragging a board card by touch in the WebView is
  unverified. An editable open spreadsheet has one line to ask Oubli in (ren PR #110, 2026-12-12): the ask goes to
  Oubli's `/chat` with the spreadsheet attached, a spreadsheet in the answer opens in its place at once with Undo, and
  a photo or a text file can go with the ask (the WebView's file chooser, `Browser.kt`). No model has answered it
  yet, and it was not run on a phone or emulator. A sheet with no rows offers six ready sheets and a CSV file to bring
  in, and an open row has "Make a document" and "Add to calendar" (ren PR #111, 2026-12-12): the CSV comes through the
  WebView's file chooser and the calendar event is an `.ics` the browser saves as it saves the CSV download
  (`Browser.kt`); whether a calendar app then opens it on the phone is unverified. An open row shows what a changed cell held before,
  who changed it and when (ren PR #112, 2026-12-12; kept in the page's workbook, written when the spreadsheet closes).
  An open spreadsheet's Pin lists it under the account's Applications (ren PR #113, 2026-12-12): Home shows it there
  (`Applications.parse` gives it the phone's address, `ren://documents#<page>`, by `Addresses.page`), the page asks the
  app for a home screen shortcut to that address (`host.ts` hears the pin and tells `pin`; `Browser.pinShortcut`, which
  `MainActivity` opens), and Documents opens on that page with its spreadsheet open (`destinations/main.tsx` marks
  `opening.page`). The launcher asks before it adds a shortcut
  (https://developer.android.com/develop/ui/views/launch/shortcuts/creating-shortcuts#pinned). None of the native part
  was run on a phone or emulator.
  A new page can be a spreadsheet (ren PR #119, 2026-12-12): Spreadsheet in the New page gallery and a New spreadsheet
  button beside New document make a page that is one spreadsheet and open it at once on the ready sheets; all of it is
  Oubli's own code under `src/ren`, checked at phone width in a browser, not on a phone or emulator.
  Charts, pivot
  tables and Excel import are in Univer's paid packages (https://docs.univer.ai/server/license.md) and are not here.
  Agents read and write a spreadsheet as one ```` ```grid ```` fence of JSON (a title and sheets, each a name, rows
  and column formats; a formula is text starting with `=`). The open spreadsheet downloads the sheet in view as CSV,
  made in the page, and every sheet as Excel, written by ren (`POST /projects/grids/export`, XlsxWriter) with each
  formula and its result.
  - **Rows as an app** (2026-11-21, owner: "this should be like appsheet"; ren PR #60, `GridRows.tsx`, unmodified in
    `src/ren`): an open spreadsheet with rows shows a card per row, with the sheet one tab away (Cards, Sheet). After
    AppSheet's deck, detail and form views and its column types, a column is typed from its cells: email, phone,
    link, image, address (by its header), lat-long, date, time, price and percent (by the number format), yes or no,
    a few values that repeat as choices, and long text. A row shows every cell with what a tap starts: Email
    (`mailto:`), Call (`tel:`), Text (`sms:`), the link in a new tab and the place in Google Maps, with Edit, Copy
    and Delete. The form gives each column the input of its type; a new row is filled down from the row above, so
    it has its formulas and formats, and a cell that is a formula isn't asked for. Back leaves the form, then the
    row, then the spreadsheet. A total among a sheet's rows is a row like the others, as in AppSheet, which is why
    Squad's Grid Builder keeps totals on a summary sheet. Checked (2026-11-21) in Chromium at phone size on the
    built pages against Oubli's Projects code on loopback, light and dark: cards with pictures, a row's actions, an
    edit, a new row with the formula of the row above, a copy, a delete, a summary over whole columns, Back through
    every step, a sheet with only its header, and the saved page. On the emulator (2026-11-23, 0.5.11) a page with a
    spreadsheet filled by hand showed its cards, a row with its actions and the new-row form. Documents' header row
    is wider than a phone and widened the WebView's layout viewport, so the open spreadsheet ran under the browser's
    bottom bar with its Cards and Sheet tabs and Done out of sight; the page keeps the screen's width (`overflow-x:
    clip` on the root, `src/page.css`). And the bottom bar left the layout while the keyboard was up, so a tab grew
    by its height as the keyboard came and shrank by it once the keyboard went; Univer takes a shrink of 80 px or
    more for a keyboard and kept the taller height, its canvas over the tabs. The keyboard now rises over the bar and
    the tab ends at whichever is higher (`BrowserScreen`), so a tab only shrinks as the keyboard comes and grows as
    it goes. The Context widget's orb sat over a row's Text and Delete; a page tells the app when it shows an
    `aria-modal` dialog (`{"type":"modal"}` over `RenHost`, `src/host.ts`), and the orb or notice takes no room while
    the tab in front has one open (`Browser.modal`, `ContextOverlay`). The grey rail at the screen's right edge on the
    emulator is Android's accessibility button (the floating menu for the App operator), which the phone's own
    accessibility settings place, not the app.
  - **The other views** (2026-11-23, ren PR #61, `GridViews.tsx`, unmodified in `src/ren`): beside Cards and Sheet,
    the spreadsheet's bottom bar offers each of AppSheet's views the sheet in view has the data for: Chart (a bar
    chart of each column of choices, rows per choice, and of numbers, each row's highest first, with its table one
    tap away), Calendar (a month with the rows on each day, by the first column of dates, and the day's rows), Map
    (the rows with a place, by the first column of addresses or coordinates, and the one picked on Google Maps'
    keyless embed, as an Embed tab's map: one place at a time, since nothing geocodes the rest), Gallery (the rows'
    pictures) and Dashboard (all of those in one scroll, where there are two or more). A tap opens the row; Back
    returns to the view. The tabs size to their labels, so seven fit a 360 dp screen.
  - **Slices, color rules and search** (2026-11-23, `GridFilters.tsx`, unmodified in `src/ren`): after AppSheet's
    slices and format rules, a sheet keeps named slices of its rows and color rules (a color, and bold, for chosen
    columns of the rows that pass every test; where two color a cell, the later wins), which agents write in the
    ```` ```grid ```` fence too. The slices are tabs above the rows and filter every view; the header's search filters
    the rows by any cell's text, without case or accents; the sliders key opens Slices and color rules, with a form
    for each, and Back leaves each step. A row's previous and next stay among the rows its view shows. Checked
    (2026-11-23) in Chromium at phone size on the built pages against Oubli's Projects code on loopback, light and dark:
    the tabs, the search, a new slice and color rule, a row turning within its slice, Back, a slice in the chart,
    calendar, map and gallery, both still there after Done and a reload, and deleting them. On the emulator
    (2026-11-23) all of it passed but the search with the keyboard up: Univer's phone layout (`MobileWorkbench`)
    keeps its height when its area shrinks by 80 px or more, taking that for a keyboard, so its canvas ran past the
    area and drew over the views' bar. The area clips it (ren `6eba369`, on main `52b1060` by itself; ren PR #62
    carries it to main).
  - **Bots** (2026-11-23, ren PR #62 at `5555c63`, `BotForm` in `GridFilters.tsx`, unmodified in `src/ren`): after
    AppSheet's bots (https://support.google.com/appsheet/answer/11998993), a sheet keeps bots, each a name, what Oubli
    does with the rows, when it runs (rows added, changed, or added or changed; or a schedule, as a scheduled
    specialist's) and optionally a slice, in the ```` ```grid ```` fence, which agents keep as it is. The sliders key
    opens Slices, color rules and bots, with a form for each bot. They run on Oubli's server, for a signed-in account
    (`core/grid_bots.py`): a person's save of a page starts each bot that the rows added or changed there meet, and a
    scheduled bot is a row of `grid_bots` (Oubli's migration 025) that the scheduler's loop starts. A run is Oubli in a
    panel session of its own, with the rows as a table, and its report is the Context widget's notice (the `notice`
    layout). Oubli's own saves and guests start none. A run has no page tools, so it reports; a reply in its thread can
    have Oubli change the page. Checked (2026-11-23) in Chromium at phone size on the built pages against Oubli's
    Projects code on loopback, light and dark: the section, a new bot on a slice and its errors, a scheduled bot and
    a change of its schedule, a name clash, Back, the bots kept after Done and a reload, editing and deleting them.
    Not yet on the server (migration 025 waits on the owner), on the emulator, or run with a model.
  - **In the APK:** the engine is a chunk of its own (1.75 MB compressed), loaded when a spreadsheet first calculates
    or opens. To stay under 20 MB, `vite.config.ts` leaves out what a phone never loads, 1.9 MB compressed: the
    hyphenation patterns of 77 languages, which Univer's layout loads for a cell laid out as a document whose text
    it reads as another language than English (it then logs "Invalid hyphenation pattern" and breaks lines without
    hyphens), KaTeX's WOFF and TrueType fonts beside the WOFF2 a WebView takes, and Shiki's 63 themes beside GitHub's
    light and dark, the two that code is coloured in (a page that asks for another needs it taken out of `external`).
    Terser packs the pages (`build.minify`). The app keeps only English resources (`localeFilters`); R8 shrinks code
    and resources together and renames classes into one package; and the release leaves out kotlin-reflect, which only
    Ktor's server (the hub test) uses, and what the libraries carry for debuggers and build tools. Last, the build
    packs the whole APK again with `zipalign -z` (`PackApk` in `app/build.gradle.kts`). With all of it the release APK
    is 19.8 MB (0.5.106, 2027-01-01). The shrinker can't see what the pages ask for by address (`/res/font/…`), so
    Android's keep file, `res/raw/keep_com_hiron_ren.xml`, names the fonts.
  - **A file a page makes** (a spreadsheet as Excel or CSV, Print's PDF, HTML and Word, a chat, an attachment) is a
    link with a `download` name on a `blob:` or `data:` address. WebView's download listener gets the address without
    that name, and the app reads a blob when the user says Save, by when Oubli's pages have let go of it (a second after
    the click). So `src/host.ts` reads the file at the click and hands the app its name and content
    (`{"type":"download"}` over `RenHost`), and `Browser.savePageFile` offers it on the download sheet, from Oubli, and
    saves it to Downloads.
  - **How much a page holds:** 2,000,000 characters, which is about 57,000 cells as an agent writes them and about
    19,000 once the sheet has been opened in a page that can be edited, which then also keeps Univer's workbook
    (styles, column widths, filters); past it the page says it is too large to save. A page an agent rewrites comes
    back without the workbook.
  - **Checked** (2026-11-21) in Chromium at phone size, on the built pages against Oubli's own Projects and Squad code
    on loopback, with the app's side of `RenHost` stood in: Squad offers DataGrid, a finished run shows its sheet, a
    sheet opens over the whole page from Documents and from a run, Back closes it, and CSV, Excel and Print's three
    files reach the app under their names. Not run on a phone: the download sheet and the saved file, Android's
    keyboard over a sheet, the Context widget's orb over an open sheet, and a DataGrid run with a live model.
- **Vault** (2026-11-20, owner: logins, cards, bank accounts and API tokens the agents use without seeing;
  `core/Vault.kt`, `mcp/VaultTools.kt`, `ui/VaultSettings.kt`): Settings › Vault keeps items on the phone, sealed in
  `files/vault.bin` (Android's `AtomicFile`) with AES-GCM under an Android Keystore key (`vaultKey`); opening an item takes biometrics or
  the screen lock. Each item has a kind (login, card, bank account, API token, other), fields, the domains it may go to
  (a domain covers its subdomains) and "Ask me before each use". It works the way strands_tools' `http_request` uses
  `auth_env_var` with `HTTP_REQUEST_TOKEN_CONFIG`: an agent names an item, and the phone resolves the value itself
  and sends it only to the item's sites. `vault_list` gives names, kinds, sites and field names; `vault_request` sends
  an https request from the phone with a field as a bearer, a header, a query parameter or basic auth, without
  following redirects (as Strands Shell injects credentials only on the original request); `browser_type` takes
  `item` and `field` and types the value on an https page of the item's sites, marking the field so `browser_read`
  never shows it and `browser_screenshot` refuses while it holds one. A use asks on the approval sheet unless the
  item is always allowed (the sheet's "Always allow" sets that). Every phone tool answer, as a client tool or over the
  hub, leaves with every vault value of five characters or more replaced by `[vault: item › field]`
  (`Vault.scrub`, digits found with spaces or dashes too). The tools are on the phone's MCP server, so every
  provider's agents reach them through the hub; `/hub/agents/mcp` serves `vault_*` beside `browser_*`. Nothing is
  synced or backed up (the backup rules exclude every file), so a lost phone loses the vault. Not run live.
- **Claude Code and Antigravity CLI** (2026-11-21 to 2026-12-11): removed at the owner's word on 2026-12-11 ("Get
  rid of perplexity claude code and antigravity"): their providers, the in-app CLI sign-in and the server's CLI bridge.
- **Connections** (2026-11-21, owner: Vercel, Netlify, GitHub, GitLab, Supabase and Bitbucket for every agent, with
  sign-in; `core/Connections.kt`, `ui/ConnectionsSettings.kt`, Oubli's `core/connections.py`): Settings › Connections
  lists the six. Each is the provider's official hosted MCP server: Vercel `https://mcp.vercel.com` (OAuth; Oubli
  identifies itself with the Client ID Metadata Document `/connections/client.json`, vercel.com/changelog, 2026-11-02),
  Netlify `https://mcp.netlify.com/mcp` (OAuth with dynamic client registration, or a personal access token,
  netlify.com/auth.md), GitHub `https://api.githubcopilot.com/mcp/` (a personal access token: its OAuth has no dynamic
  client registration and needs a GitHub App of Oubli's own, github-mcp-server `docs/host-integration.md`), GitLab
  `https://gitlab.com/api/v4/mcp` (OAuth with dynamic client registration, or a fine-grained token with the MCP
  permission), Supabase `https://mcp.supabase.com/mcp` (OAuth with dynamic client registration, or a personal access
  token) and Bitbucket, which has no MCP server of its own: its Bitbucket Cloud tools are on the Atlassian Rovo MCP
  server `https://mcp.atlassian.com/v2/mcp` (OAuth 2.1, or a service account's API key; the workspace must be linked to
  an Atlassian organization, and calls use the organization's Rovo credits). Sign in asks Oubli for the provider's page
  (`POST /connections/<name>/start`, the MCP SDK's OAuth client), opens it in a Custom Tab (`Browser.signInPage`), and
  the provider returns to Oubli's `/connections/callback` (Caddy lets it and `client.json` through without the token);
  Use a token keeps a token instead. ren keeps the tokens on the server (`RON_CONNECTIONS_DIR` on `ren_data`, mode 600,
  per user: the signed-in Oubli account, or the install), so long jobs run while the phone is away, and no agent sees
  them. ren serves the connected accounts per user at `/connections/mcp` (`X-Ren-User`, tools `vercel_*`, `github_*`
  and so on): Oubli's own agents (`connection_tools`), the phone's chats and voice (the same Oubli) and OpenCode (`ren-connections` in `opencode.json`). A tool its server
  doesn't mark read-only asks on the phone first: ren calls the phone's `request_approval` through the hub (`deploy` for
  Vercel and Netlify, `cloud_coding` for the rest, with the tool's name and its arguments as the details); "Always
  allow" on the sheet lets that kind go ahead from then on (`RenRuntime.approve`). Checked offline (Oubli's
  `test_connections.py`: a sign-in with dynamic client registration against a local OAuth MCP server, the proxy, an
  approved and a refused change, a token, disconnecting). Not run against the real providers.
- **Screen recording and screen sharing** (2026-12-04, owner: the Context panel's screen record didn't work): Android's
  WebView has no `getDisplayMedia`, so Oubli's screen recording (the Context widget's record key), Teach Oubli and the voice
  agent's screen share never started. `src/host.ts` gives Oubli's pages one: it asks the app over `RenHost`
  (`screen-start` with the frame rate) and hands it a message port for this share, the app asks Android's
  screen-capture consent (`ScreenCaptureActivity`), holds the `MediaProjection` in a foreground service of type
  mediaProjection (`ScreenCaptureService`, as Android 14 and later require) and posts each picture of a virtual display,
  of the size Android's guide gives (the whole window's, then what `onCapturedContentResize` says), to the port as a
  JPEG (`device/ScreenCapture.kt`, written after Android's guide and Chrome's own `ScreenCapture.java`). The page draws
  them on a canvas and returns its `captureStream`, so Oubli's `MediaRecorder` records WebM as it does on the desktop.
  Stopping the track, or the page going, posts to the port and ends the share; stopping from Android's status bar ends
  the track as a share ends. On the emulator (2026-12-04) the record key asked for consent, recorded 26 s with Oubli in the background
  for part of it, and uploaded the WebM (334 KB) to the account's context.
- **The Context panel's errors** (2026-12-04, owner: "there are constantly errors"): every Context Agent turn got
  422 "Pass the owning MCPClient in extra_tools", because ren handed the computer's tools to `create_panel_agent` as
  tool references; ren PR #66 (`5a3ba4d`, the `ren` image since 2026-12-04) passes the computer as Strands'
  `MCPClient` (`continue_on_error`, so a computer that doesn't answer leaves its tools out). `/context/runs` and the
  scheduler's every pass failed on `agent_runs.bot` and `grid_bots` until Oubli's migration 025 was applied the same day,
  so specialists' schedules and spreadsheet bots run on the server whether or not the user is signed in on a device.
  `/context/dream` failed for the owner's account on 17 dreams kept before review existed, converted with Oubli's
  `migrate_brain._old_dreams` (the originals under `memory/dreams-v1` and in `/root` on the server). After the deploy
  a Context Agent turn from the emulator answered 200 and reached the computer. Oubli desktop records the screen only
  once macOS allows its Electron app in Privacy & Security › Screen & System Audio Recording; it was denied on the
  owner's Mac (2026-12-04), and ren PR #66 opens that pane when macOS refuses.
- **Mistral 5 Flash, the default everywhere** (2026-12-17, owner: "make those the default for everything"): every agent
  starts on Mistral 5 Flash (`mistral-5-flash`, https://docs.mistral.ai/models/mistral-5-flash): the app's own setting
  (`Settings.provider` defaults to Mistral, model = the server's default), the gemini service's `MISTRAL_DEFAULT_MODEL`,
  and Oubli desktop's pages and server (ren `config.MISTRAL_DEFAULT_MODEL`, the fixer). Mistral 5 Nano is listed beside it.
  The ElevenLabs agents stay a choice. The entry below is history.
- **ElevenLabs, the default everywhere** (2026-12-05, owner: ElevenLabs "is supposed to be default through the whole
  project"): Settings › Agents starts on the ElevenLabs agents (`Settings.provider`), and Oubli's pages (ren PR at
  `claude/elevenlabs-everywhere`, synced into `src/ren`) put ElevenLabs first and picked in every agent conversation:
  the agent panel on every page (Build and the search page's agent too), a project's chat and the Vibe agent. Squad, the
  Context Agent, scheduled specialists and spreadsheet bots run on Oubli's server and keep their providers. Oubli's
  ElevenLabs agents drive a browser through `window.electron.agentBrowser`, which the phone has no Electron for, so
  `src/host.ts` gives the pages one: each call goes to the app over `RenHost` (`browser-tool`), which runs it with the
  same `BrowserTools` the native client tools use (`RenRuntime.browserTools`) and answers as they do (`BrowserTools.text`:
  the text through `Vault.scrub`, or what went wrong). Oubli's code takes a `window.electron` for the whole of Electron's
  interface, so it also carries `setTheme`, which Oubli's theme store calls as a page loads: without it the Context widget's
  page stopped on load in every build from 0.5.25 (2026-12-05) to 0.5.104, so the phone had no orb, no notices, and sent
  the Context Agent nothing from the page (found by opening the built pages, and put right, 2027-01-01).
- **Oubli drives the browser in view**: while a turn uses a `browser_*` tool, the agent panel takes the lower half of
  the screen, so the page Oubli works on stays visible above it, as Oubli desktop's panel sits beside its browser.
- **Reasoning**: Oubli's `/sessions/{id}/events` streams `PanelRuntimeManager` v1 SSE envelopes (`reasoning_delta`, `text_delta`,
  `tool_input`, `tool_result`, `run_finished`) and asks Gemini for its thoughts (`include_thoughts`), which the harness
  doesn't; the panel adds them to the turn's chain of thought (`GeminiEvents`), as it does the ElevenLabs text agent's
  `agent_reasoning_response_part`.
- **One phone on the hub**: two devices can attach as `phone` (the owner's phone and a test emulator). The newest
  is used, and when it goes the hub falls back to the one still open. On 2026-11-13 the emulator's link made the
  agents read the emulator's 21 apps instead of the owner's phone. Every device with the app open joins the hub (owner,
  2026-12-21: no switch), so close the app on a test device when it is done, and the hub goes back to the owner's phone.
- **Crash log** (owner, 2026-12-21, after 0.5.71 closed on opening and no crash could be read without a cable): Oubli
  keeps its own crash log. `Crashes.record` (in `RenApp.onCreate`) saves every uncaught crash to `last-crash.txt` with
  Android's crash hook (`Thread.setDefaultUncaughtExceptionHandler`), then hands the crash to Android's own handler.
  The phone serves it through the hub as the read-only tool `app_crashes`: that crash, and Android's records of why the
  process closed (`ApplicationExitInfo`, with the system's trace for a freeze). The hub link runs in `HubService`, which
  Android restarts after a crash, so the log can be read even when the app's screen crashes on opening.
- **Screen access** (2026-11-14): Android starts Oubli's process in the background to bind the App operator
  (`ScreenOperator`) and the notification listener, after a reboot, an update or a reclaim. Starting `HubService` from
  `RenApp.onCreate` there threw `ForegroundServiceStartNotAllowedException` (Android 12+, "Background started FGS:
  Disallowed … uidState: CEM"), so the process died before the operator connected: Android listed it as enabled, not
  bound, and `device_status` said `app_operator: false` on the owner's phone (2026-11-13 21:20 and 11-14 08:00 UTC).
  `HubService` starts from `MainActivity.onStart` and from `HubService.Starter` (BOOT_COMPLETED, MY_PACKAGE_REPLACED);
  on the emulator an update and a reboot left the operator bound and the hub link running. Force-stopping Oubli turns its
  accessibility service off in Android (seen on the emulator: `am force-stop` cleared `enabled_accessibility_services`).
  The agent panel shows "Oubli can't see your screen" while the operator isn't connected, and its Set up opens
  `ScreenAccessSheet` (App operator, restricted settings on Android 13+, Notification access, Keep Oubli running).
  **Restricted settings** (2026-12-12, AOSP main `EnhancedConfirmationManager`, `AppInfoDashboardFragment`): for an app
  installed from a downloaded file, Android greys out the accessibility and notification switches (and, with Enhanced
  Confirmation Mode, SMS and usage access) and shows "Restricted setting" when one is tapped; only after that dialog does
  the app's App info offer ⋮ › Allow restricted settings. So the App operator row comes first (Accessibility ›
  Installed apps › Oubli app operator), then the Restricted settings row (opens Oubli's App info), shown while the operator,
  Notification access, Texts or App usage is off. One tap to Oubli's own accessibility switch is impossible:
  `ACTION_ACCESSIBILITY_DETAILS_SETTINGS` is `@SystemApi` and Settings guards it with `OPEN_ACCESSIBILITY_DETAILS_SETTINGS`
  (signature|installer). Every settings page opens through `openSettingsPage`, which says so instead of crashing when a
  phone lacks the page (Android's docs: "a matching Activity may not exist").
  **Why it goes off** (2026-12-05, AOSP main): a force stop (or clearing data) makes `AccessibilityManagerService.
  onPackagesForceStoppedLocked` take the service off `enabled_accessibility_services` for good; Stop under Active apps
  (`stopAppForUserInternal`) and a crash loop leave it enabled but unbound; an update (`killApplication`) and a
  low-memory kill don't turn it off. Android connects it a moment after Oubli's process starts, so the screens follow
  `ScreenOperator.state` instead of reading it once, and the banner names the cause when the last exit of Oubli's main
  process after the operator last connected (`ApplicationExitInfo`, Android 11+) was a user stop or a crash. Keep Oubli
  running asks Android's `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` dialog. `ACTION_ACCESSIBILITY_DETAILS_SETTINGS`
  (straight to Oubli's own switch) is `@SystemApi`, so the row opens Accessibility's list. The agents' hints point
  to Settings › What Oubli can use; Settings › Permissions holds the agents' approval switches, not Android's.
- **Search**: `ren://search?q=…&level=…` is Oubli desktop's own results page. `android/web/src/ren/` holds
  `src/pages/SearchResultsPage.tsx` and everything it imports from Oubli desktop at `0f6fa57`, unmodified (hashes in
  `SHA256SUMS`, `npm run check:ren`), with Oubli desktop's Tailwind config and `index.css`. `src/search/` mounts it:
  the query and level come from the address, Dark follows the phone, a result opens in a new tab (`window.open`, which
  the browser turns into a tab), and the page's calls carry Oubli's pass as the cookie `ren_token` (`credentials: "include"`;
  Oubli's Projects requests carry Supabase's bearer in `Authorization`). The `RenHost` web message listener answers
  only the app's bundled origin (`https://appassets.androidplatform.net`); the pages talk to it with its own `postMessage` and
  `addEventListener`, as Android's guide to a WebView's pages shows, and what the app says is `AppMessage` in `src/host.ts`. The backend is Oubli desktop's own backend on the VM, run as ren
  runs it (`python agent/api/main.py`; `deploy/vm/ren`, image built from `Oubli-AI/ren` at `52b1060` (ren main through PR #61, 2026-11-23, which adds the spreadsheet's other views and its slices, color rules and search, after AppSheet; before it `4841e40`, ren main through PR #60, 2026-11-21, which shows a spreadsheet's rows as an app; before it `50aef8f`, ren main through PR #56, which adds spreadsheets in pages and Squad's DataGrid outcome, the same files as `50b9414`, since PR #57 took three parts out and PR #59 put them back at the owner's word; before it `fa8e405`, ren main through PR #54, which adds Squad's Web App, Website and Mobile App outcomes, built by OpenCode; before it `760df19`, ren main through PR #53: PR #49 serves the user's connected accounts, PR #51 rebuilds the second brain to Anthropic's memory design with dreams approved first, and PR #53 keeps the dreams from before review as applied versions that undo; before it `4d3a4f3`, ren main through PR #50, which prints every Document in Ink & Volt: a cover with the logotype, title and date, Bricolage headings and a footer with page numbers; before it `eeccec3`, ren main through PR #48, 2026-11-20, which renames Deep Research to Squad and has the user pick the outcome, a report or a Slidev deck, before a run; before it `45ca0a5`, ren main through PR #47, which keeps a Deep Research run going when Hugging Face's bucket refuses a save with 429, as both runs on 2026-11-20 died of; before it `ab77c6f`, ren main through PR #46; before that `a6213d7`, ren main through PR #38, and before that `beaa580`, ren main with PRs #16 to #19, #21 to #29, on `2d24e4c`, which holds the pages' commit `0f6fa57`, the web tools (ren PR #11), the Context Agent with OpenCode (ren PR #12), the Search page off Brave (ren PR #13) and Deep Research as the Strands SDK documents it (ren PR #14: plain `Swarm`s and `GraphBuilder` graphs, the outer graph's `stream_async` events); PR #16 makes Mistral every agent's default and takes the harness's EnvironmentContext, which handed the agent Oubli's checkout path and AGENTS.md, off every user agent, owner 2026-11-17; PR #19 tells every swarm agent when it hands off, as the Strands swarm docs do; PR #22 sends every Mistral model its largest `max_tokens`: 262144 for Mistral Large 4, 131072 for the GLM and DeepSeek models Mistral hosts, the context window for the rest; PR #23 lets only the fact checker open sources and gives each Deep Research agent only the sections of its skill that fit its role; PR #24 gives Deep Research six levels after Perplexity's Agent API presets (fast, low, medium, high, xhigh and ultra, 5–8 up to 30–40 pages), a turn budget per agent with a wrap-up reminder over its last five turns, the Slidev skills on the deck agents, each run's report as a Document under a personal Deep Research page, and Print to PDF, HTML and Word on every Document; PR #27 lists and opens runs saved before the levels, mapping standard, deep and exhaustive to low, medium and ultra; PR #21 takes the overall time cap off the top-level graph, so only each swarm keeps `RON_DEEP_RESEARCH_EXECUTION_TIMEOUT` (3 h)) (scheduled specialist runs on, Oubli's default, since 2026-11-20), with electron-playwright-mcp (no remote: the VM's `ren/electron-playwright-mcp/` is a copy of its `pyproject.toml`, `README.md` and `src/electron_playwright_mcp` from the owner's checkout at `4612a9b`) and Playwright's Chromium for deep research's PDF, with the toolbox's Node 26.13.0 and pnpm for its Slidev deck, keys in
  `search.env`, Supabase's, `HF_TOKEN`, and Oubli desktop's own providers (its tool-repair fixer runs on the session's own provider and model) (`RON_CHAT_PROVIDERS`, `TELNYX_API_KEY`, `GEMINI_API_KEY`, `MISTRAL_API_KEY`, `XAI_API_KEY`, 2026-11-16) in `ren.env`, so Deep Research picks Oubli desktop's default, Telnyx `moonshotai/Kimi-K3.1-Pro` (with only NIM it ran on `minimaxai/minimax-m3.1-flash`, which went silent mid-reply and failed the run); Deep Research's working files are on the `ren_data` volume (`RON_DEEP_RESEARCH_ARTIFACTS_DIR`, since a new container lost a run's report on 2026-11-17); its storage is Oubli desktop's Hugging Face bucket, see "Context
  widget"), at `https://rivet.ron-ai.dev/` behind the same token (Caddy sends every
  path the other services don't take to it, except Oubli's A2A endpoint). "Add search to Oubli context" goes to the signed-in account's Context Agent
  (the mounts point Oubli's context store at the account, as `ContextBridge` does on the desktop), and "Search deeper"
  loads Oubli's deeper search in the tab.
- **Oubli's hub** (`deploy/vm/hub/app.py`, FastMCP 3.4.0 and mcp 1.26.0, the versions Oubli desktop pins; the `hub`
  container at `https://rivet.ron-ai.dev/hub/` behind `EMRYS_GEMINI_TOKEN`): the one place the phone, Oubli desktop and
  the agents meet. A phone and a desktop are behind home routers, so each dials out
  (`wss://…/hub/attach/phone`, `/attach/desktop`, WebSocket subprotocol `mcp`) and serves its own MCP server on that
  socket; the hub is an MCP client there (`ProxyProvider` over the newest live session, `cache_ttl=0`) and an MCP server
  at `/hub/mcp` (Streamable HTTP). The phone's tools keep their names, Oubli desktop's are under `desktop_`, and
  `hub_peers` says which side is attached. `/hub/agents/mcp` is the same hub for the ElevenLabs agents, which already
  run the phone's tools as client tools: only the phone's `browser_*` tools (the provider's own allowlist), `desktop_*`
  and `hub_peers`. A side that is away has no session, so FastMCP logs it and leaves its tools out; one whose network
  vanished leaves by uvicorn's own WebSocket pings (every 20 s, 20 s to answer). Telnyx's webhook on `/texts` is read
  with Telnyx's own library.
  FastMCP 4.1.0 pulls mcp 2.3.0, which has no WebSocket transport, which is why the hub is on 3.4.0.
- **Work mode** (2026-11-20, owner: a work mode like Claude Code's, where Desktop Commander works on the user's own
  machine; mobile only, owner 2026-11-20): the user's computer is the hub's third side, `local`. `deploy/local/computer.py`
  runs on the computer (`REN_HUB_URL=wss://<host>/hub REN_HUB_TOKEN=<the hub's token> uv run deploy/local/computer.py`,
  needs uv and Node): Desktop Commander 0.3.1 over stdio with the user's environment, served through FastMCP's proxy
  (`create_proxy` over one connected client) on `/hub/attach/local`. websockets' `connect`, as an iterator, dials again
  after every drop or refusal, with its own waits. The hub lists its tools under `local_` on `/hub/mcp` and
  `/hub/agents/mcp`, and `hub_peers` says `local`. Every Desktop Commander schema carries `$schema` and
  `additionalProperties`, which Gemini Live refuses in a declared tool, so Oubli's voice agent reaches these 25 tools
  through Strands' MCP router (`make_mcp_router`, Oubli's `agent/api/core/live_tools.py`). The agent panel's Work pill
  (with a Strands provider; the ElevenLabs agents' tools are set in ElevenLabs) takes a folder (`Settings.workFolder`);
  the session opens with `work=<folder>`, and ren (`ren_mcp.work_prompt`) ends the agent's instructions with it: work
  there through `local_*` like a coding agent. Checked offline (2027-01-01): the hub's test, and the connector with the
  real Desktop Commander against the hub on loopback (25 `local_` tools on both endpoints, `local_start_process` ran a
  command, and it attached again after the hub restarted in the middle of a call). Not run live.
- **The phone on the hub** (`mcp/HubLink.kt`, `mcp/HubService.kt`, `mcp/PhoneMcpServer.kt`, `mcp/BrowserTools.kt`;
  Settings › Remote tools shows the link): whenever the app opens, and after a reboot or an update, a foreground service
  keeps the phone attached, with no switch (owner, 2026-12-21: the phone joins on its own), with the Kotlin MCP SDK 0.16.0
  (`Server.createSession` on `mcpWebSocketTransport`). Ktor does the rest: its WebSockets plugin pings every 20 s and its
  request retry plugin dials again until the hub answers, on its own exponential delay. It serves the 20 phone tools, `request_approval`, the seven searches and 13 browser tools (`browser_tabs`,
  `browser_open`, `browser_navigate`, `browser_back`, `browser_forward`, `browser_reload`, `browser_select`,
  `browser_close`, `browser_read`, `browser_click`, `browser_type`, `browser_scroll`, `browser_screenshot`) through the
  same handlers as the client tools. `HubLink.desktopAttached()` asks the hub's `hub_peers` as an MCP client. The
  old listener on the phone's Tailscale address is gone (the owner's Mac has no Tailscale, so nothing could reach it).
  `browser_click` taps the element's place on screen (`Browser.tap`), so the page sees a real gesture; a tab that
  isn't on screen gets the element's own `click()`.
- **Oubli's own tabs** (owner, 2026-12-22: agents never disrupt the user; `BrowserTab.agent`, `BrowserState.target`,
  `Browser.target`, `Browser.watch`): `browser_open`, and `browser_navigate` on one of the user's tabs, open a tab of
  Oubli's behind the user's, and every browser tool works on `target` (Oubli's current tab, else the user's active tab)
  without selecting it. `browser_tabs` marks each tab `user` or `oubli`. Pop-ups from Oubli's pages become Oubli's tabs;
  their page dialogs are answered at once (cancel, or leave for beforeunload), and full screen and file pickers are
  refused while the tab isn't on screen. The tab sheet lists the user's tabs and one "Oubli · N" row with an iridescent
  border (still with reduced motion); tapping it is Watch Oubli, which shows Oubli's current tab and follows it, and a
  "Back to your tab" pill returns to the user's tab. `browser_screenshot` of a tab that isn't on screen says to read the
  page instead. Oubli desktop does the same with a 50/50 split (ren `electron/main.ts`).
- **Oubli desktop on the hub** (`agent/api/core/ren_mcp.py` in `ImRonAI/TheBrowser`): FastMCP server `ren-desktop` at
  `/mcp/` with the browser under `browser_` (a proxy over the `electron-playwright-mcp` server its own agents drive)
  and Oubli's agent as `ask_ren`, `ren_threads`, `ren_thread` and `ren_cancel`. With `REN_HUB_URL` and `REN_HUB_TOKEN`
  set the backend attaches to the hub, and the panel agent's tool catalog gains the server `phone` (the hub's tools,
  prefixed `phone_`).
- **The agents on the laptop's desktop** (2026-11-13): the laptop's X server (Xvfb `:1`, run with `-ac` and MIT-SHM)
  is shared with the `computer` and `gemini` containers through the `x11` volume at `/tmp/.X11-unix`, the laptop's IPC
  namespace and its process namespace, with `DISPLAY=:1`. The computer image has the desktop tools the workspace's
  `AGENTS.md` names (`xdotool`, `xfce4-screenshooter`, `x11-utils`, Chromium and linuxserver's `wrapped-chromium`), so
  the Strands agents' shell and Desktop Commander drive the owner's desktop: from the `gemini` container,
  `wrapped-chromium https://example.com` opened on the laptop's screen and `xfce4-screenshooter` captured it.
- **Oubli on the hub**: ren joins the hub over the compose network (`REN_HUB_URL ws://hub:8300`), so every provider
  reaches the phone (`phone_*`) and Oubli desktop whichever is attached.
- **Issue cards and Embed tabs** (2026-11-17, ren `Oubli-AI/ren` PR #18, copied unmodified into `src/ren`): issue
  cards are frosted glass with the status as a blurple tone, and the "/" menu's Embed tabs puts web pages, maps, Figma,
  Loom, Vimeo, Drive, YouTube, video, audio, PDFs and workflows in one block with a tab each, in issue descriptions and
  documents. Agents read and write it as one ```` ```embeds ```` fence with a `[Kind: title](url)` line per tab (a
  workflow tab is a nested `workflow` fence).
- **Web search for the agents** (owner, 2026-12-23, ren PRs #172 and #173): every Strands agent (text on every provider,
  Gemini Live, calls, specialists, Squad) searches with `web_search`, an agent on Grok 4.7 with xAI's own tools
  (`XAI_API_KEY`). The agents' Brave, Exa, Bright Data and Apify tools were removed the same day: Brave and Exa have no
  credit, Bright Data's account is suspended and Apify is over its monthly limit (`deploy/vm/jobs/search-accounts.sh`).
  `RON_BRAVE_TOOLS=1` on `ren` still puts Discover's feed on Brave (the keys in `search.env`). The phone's seven Brave
  search tools (client tools and on the hub) are served unless `braveSearchTools=false` in
  `android/ren.local.properties` (`BuildConfig.BRAVE_SEARCH_TOOLS`); Oubli's agents leave them out. The ElevenLabs agents
  (voice, text and Task) have the same `web_search` as the MCP server `oubli-search` (`/search/mcp/` on `ren`, with
  Oubli's pass as `X-Ren-Token`); their Brave tools, webhooks and client tools, are detached and still in the workspace.
- **The pass on Oubli's MCP servers** (2026-12-23): `/mcp`, `/memory/mcp`, `/search/mcp`, `/skills/mcp` and
  `/connections/mcp` are mounted apps, which FastAPI's global dependency doesn't cover, so the Caddyfile answers 401 to
  them without the pass. Calls inside the server don't go through Caddy.
- **Docker's disk on the VM** (2026-11-17, `deploy/vm/host/`): the VM's 49 GB disk filled twice (11-16 and 11-17, the
  second time killing a Deep Research run) when an image build ran beside the old images. The daemon uses the
  containerd image store, so images are in `/var/lib/containerd`, not `/var/lib/docker`. The `daemon.json` set on
  11-14 had only `defaultKeepStorage`, which Moby maps to BuildKit's `reservedSpace`: a floor the GC keeps, with no
  ceiling, so the build cache was never trimmed. The host files are installed as `/etc/docker/daemon.json` (build cache
  between 2 GB and 8 GB and at least 10 GB of disk left free, `live-restore` so a daemon restart leaves the containers
  running, container logs rotated at 3 × 20 MB), `/etc/systemd/system/docker-prune.{service,timer}` (every hour, every
  image no container uses and older than two hours goes, so each deploy's previous image is gone within the hour) and
  `/etc/systemd/journald.conf.d/size.conf` (the journal kept to 300 MB). `emrys-brain:14bcf2b` stays because the
  created, never-started container `emrys-brain-kept` holds it; a rollback image older than two hours does not stay,
  so rebuild the old commit instead. `builder.gc` and `log-opts` need `systemctl restart docker`, the rest
  `systemctl reload docker`. All of it was live on 2026-11-17 at 23:3x UTC, and the boot disk (`hyperdisk-balanced`)
  was grown online from 50 GB to 100 GB the same day (owner's OK; `growpart` from cloud-guest-utils, then
  `resize2fs`): 57 GB free afterwards.
- **ElevenLabs is out of credits (2026-11-12):** a typed question on the emulator opened a session with the text
  agent (tools registered, both MCP servers connected), and ElevenLabs closed it 8 s later with WebSocket code 1002,
  "This request exceeds your quota limit." The SDK reports any close but 1000 as `DisconnectionDetails.Error`, and the
  panel now shows it ("ElevenLabs ended the conversation: …") where it used to go back to Ready in silence. No
  ElevenLabs reply has been seen in Oubli mobile yet.
- **Live, 2026-11-12:** with the hub deployed, the emulator's app and Oubli desktop's backend (the branch above, run
  from a clone on the owner's Mac) both attached. A client on `/hub/mcp` listed 76 tools (40 from the phone, 36 from
  the desktop); `device_status` returned the emulator's real battery and network; the desktop's own Strands
  `MCPClient` (`hub_client_factory`) opened https://example.com in the phone's browser and read it back; and
  `/hub/agents/mcp` listed 50 tools. Through the hub, `browser_click` on example.com's link went to iana.org,
  `browser_back` returned to example.com and `browser_forward` to iana.org. Both sides re-attached by themselves each
  time the hub's container was replaced. The search page rendered in the app, and `deploy/vm/search/app.py`, run on
  the owner's Mac with the three keys `search.env` carries, answered one real search at level `fast`: five Brave
  sections (`web` 31, `news` 31, `videos` 50, `images` 50, `places` 2) and a Brave Answers answer with citations;
  the shopping agent on NIM was still reasoning when the 120 s the request was given ran out. Not run: a search from
  the app against the VM, Oubli desktop's browser tools through the hub (Electron wasn't running), anything on a
  physical phone.
- **The Strands agents live, 2026-11-12 and 13** (the VM, the emulator's app on Settings › Agents):
  - From the app's panel, Mistral read the phone's battery through the hub and, with Oubli's Brave tools, answered a web
    question in 24 s with its source; Gemini (`gemini-4-hydrogen`) opened example.com in the phone's browser and read
    its heading back; Gemini 3.8 Live answered a spoken question about the battery aloud with the real level.
  - 2026-11-13 05:5x UTC, with the token from a client on the Mac: `/hub/mcp` listed 40 tools, `hub_peers` said
    `{"phone":true,"desktop":false}` and `device_status` returned the emulator's battery; `/hub/agents/mcp` listed 14.
    "What is 2 + 2?" got "4" from Gemini in 2.4 s and from Mistral in 3.9 s, and nothing from NIM in 75 s. Spoken to
    `/gemini/voice` (macOS `say`, 16 kHz PCM), the same question got "That's four." with 24 kHz audio.
  - **The Gemini key is on the free tier**, which allows 20 `generateContent` requests a day per model
    (`GenerateRequestsPerDayPerProjectPerModel-FreeTier`, 429 with a `retryDelay`) and refuses `gemini-4-argon` and
    Google Search grounding, so `gemini.env` sets `gemini-4-hydrogen` and `GEMINI_WEB_SEARCH=0`. A harness turn makes
    several requests (the memory extraction is one), so the day's quota goes in a few web questions; the next ones
    ended in Google's 503 "high demand" after 38 s and in the 429 after 126 s. That is why a web
    question to Gemini text got no answer once the Brave tools were added. A billed key lifts it.
    2026-11-20 on the IONOS server, with `gemini-3.5-flash-lite` and `GEMINI_WEB_SEARCH=0`: a harness turn sends 223
    function declarations (about 142k tokens, 319k of the request's 559k characters are the `apify_` tools), and
    every turn got 429 or 503; the same request with no tools or with 50 answered at once.
  - **NIM's default `z-ai/glm-5.3-flash`** (Oubli's default, listed in NVIDIA's catalogue) returns nothing, from this
    VM and from Oubli desktop's own NIM code and venv on the owner's Mac; other NIM models on the same key answer in
    under a second, and Settings › Agents picks one. The VM's NIM default is `minimaxai/minimax-m3.1-flash` (owner,
    2026-11-13), set with Oubli's own `NIM_MODEL` in `compose.yaml`.
  - The phone's seven search tools (`web_search` and the rest, on the hub and as client tools) call Brave's Search API
    straight from the phone (`core/Search.kt`) with the keys baked from `braveSearchKey` and `braveAnswersKey` in
    `android/ren.local.properties`. The agent's parameters are Brave's own and go as they are, so Brave's defaults and
    limits apply; the agent gets Brave's response with the fields Oubli reads, under Brave's names, and a refusal in
    Brave's own words. `SearchTest` reads real Brave responses (`web/src/data`) without running a search.

## How it works

The app connects straight to the owner's two ElevenLabs agents with the official ElevenLabs Android SDK (0.13.0) and
answers their client tools on the phone. Nothing sits in between: no backend, no gateway, no wrapper around the agents.
Oubli's server only lists ElevenLabs' models and keeps a person's pick with ElevenLabs, which takes the owner's API key
(see "The model picker").

- **Session start** (`voice/RenAgent.kt`): `ConversationConfig(agentId, userId, dynamicVariables, textOnly, clientTools, …)`.
  - Voice agent `agent_2901m620nzwrev2r7ekqpydcxe25`, text agent `agent_9601m623qa72ffs9cyy3ezc0p6tb` (public agents,
    so `agentId` alone starts a session; no API key on the phone). Somebody who picked a model opens their own version
    of the agent with a `signedUrl` (text) or a `conversationToken` (voice) from Oubli's server in the `agentId`'s place.
  - `userId` is a UUID made once per install (`Settings.userId`) and also sent as the `user_id` dynamic variable.
  - Eight `perm_*` dynamic variables (`perm_use_apps`, `perm_send_messages`, `perm_read_messages`, `perm_purchases`,
    `perm_install_apps`, `perm_cloud_coding`, `perm_deploy`, `perm_create_music`), each `granted` or `prompt`, from
    Settings › Permissions (`core/Approvals.kt`, `core/Settings.kt`). How the agents use them is set in their prompts,
    which the owner manages.
- **Client tools** (`AgentTools` in `voice/RenAgent.kt`, run by `device/DeviceTools.kt`): the phone tools listed in
  `mcp/PhoneTools.kt`, with no gate on the phone. A tool answers a JSON object or throws with the reason as its message,
  and each SDK hands that to the agent itself: ElevenLabs' `ClientToolRegistry` as a failed call, the Kotlin MCP SDK's
  server (the hub) as an `isError` result. Only answers pass through `Vault.scrub`, so a reason never quotes what is on
  the screen or in a message.
- **Oubli's browser as client tools** (owner, 2026-12-04: the agents browsed on the server's computer instead of the
  phone's browser): the 12 `browser_*` tools of `mcp/BrowserTools.kt` (the same ones the phone serves on the hub, every
  answer through `Vault.scrub`) are client tools too (`AgentTools.browser`), defined in ElevenLabs with the same names,
  descriptions and parameters and attached to the text and voice agents. `browser_screenshot` is left out, since a
  client tool answers with text only.
- **The voice screen** (owner, 2026-12-25: the Matrix out, a new voice screen; "It has to match what the website
  designer did verbattim"): while the user talks with Oubli, on any provider, the agent panel is the design's screen
  (artifact FMiaGi39HTBaEJu9JMQU15, version 1798171774-c170), Oubli desktop's own `VoiceScreen.tsx` with the design's
  files unmodified (`src/ren/components/agent-panel/voice-screen`, hash-checked) on a page of its own
  (`src/voice.html`, `ui/VoiceScreenView.kt`), and the Rive player it loads beside the page (`src/ren-public`,
  Vite's public folder). The app sends the screen's state (`VoiceShown.of`: connecting, listening, speaking, thinking,
  muted, a waiting approval as the card, no connection, microphone off) and the voice's loudness (the peak of the
  agent's audio while it speaks, else the microphone's, `voice/VoicePresence.kt`). The phone's real status bar
  replaces the design's picture of one. It stays after the conversation ends until the user goes back. Words are only
  true ones: "Tap to talk", and on a card "Tap to approve", since Oubli takes no spoken "Approve"; Approve asks for the
  fingerprint as the approval sheet does, and Always allow is the sheet's. The centre button mutes (ElevenLabs'
  `setMicMuted`; Gemini Live stops sending the microphone) and cuts Oubli off while it speaks (Gemini Live drops what
  hasn't played; the ElevenLabs Android SDK has no way to).
  The drawer's Screen, Camera, This page and Voice tiles do nothing on the phone. Between talks with the ElevenLabs voice
  agent the drawer also names the model it talks with, which opens the model picker on Voice. The long-press assistant shows the
  same screen (a locked phone keeps its unlock panel); there Approve opens the app for the fingerprint, and the drawer
  offers Open Oubli. The voice agent's `matrix_show` client tool is still set in ElevenLabs (the owner's to remove);
  the app no longer answers it. Not run live.
- **`request_approval`** (client tool, `action_type` + `details`): shows the native approval sheet (`ui/ApprovalSheet.kt`)
  with what Emrys wants to do, an "Always allow" switch, Deny, and Approve behind biometrics or the screen lock. It
  answers `{"approved": …, "remember_decision": …}`; "Always allow" stores that `perm_<action>` as `granted` for later
  sessions. While Emrys is in the background the request is also a notification. It waits as long as the user takes: the
  SDK ends a client tool it runs itself after 30 seconds, so the two that can ask the user (`AgentTools.ASKING`:
  `request_approval`, and `browser_type` for something from the vault) are left to the app, which answers with
  `sendToolResult`, as the SDK's README has it for such tools ("Dynamic Client Tools"). A request still open when its
  conversation ends leaves the sheet (logged as expired).
- **Agents' own tools** (configured by the owner in the ElevenLabs dashboard, read 2026-10-31): both agents have the
  MCP servers `oubliai-telnyx` (https://oubli-catolabs.fastmcp.app/mcp) and `emrys-computer`
  (https://rivet.ron-ai.dev/computer/mcp, bearer-gated). The workspace also holds webhook tools that use the owner's
  ElevenLabs key.
- **Background tasks** (`deploy/vm/computer/hooks.py`, the `hooks` container at `REN_HOOKS_HOST`; deployed 2026-11-03,
  live run the same day below). ElevenLabs' webhook is verified and read with its SDK (`webhooks.construct_event`, then
  the SDK's conversation type), and what outlives a request is Starlette's background task on its response. Each of the
  three agents names the webhook itself ("Ren post-call", `ad421102627346b69d9c9461c782a5e2`, transcripts only; the
  workspace's own setting would send recordings too). ElevenLabs switches a webhook off when its address keeps failing:
  that happened to the old VM's on 2026-12-04, and the agents named it until 2027-01-02. The server job `call-back-check`
  checks the server's side for free:
  1. Either agent calls the async webhook tool `start_background_task`, and `POST /api/task` answers `started` at once.
     It takes `task` and `conversation_id` (from `system__conversation_id`), and `title`, `done_when` and the eight
     `perm_*` when the tool sends them; a missing `perm_*` asks first. The tool's description says Emrys phones the
     owner with the result itself, so the brief leaves calling back out. A conversation that ends with work it didn't
     hand off starts it through its post-call `background_task` data collection item instead.
  2. hooks.py records the job in `/config/workspace/jobs/<conversation>/<n>/job.json` and holds a text conversation with
     the Task agent "Rivet (Task)" (`agent_4901m6gdwby2fetbqddcpfkevvpp`): the text agent without the client tools or
     `start_background_task`, text only, 7200 s long. It speaks the documented WebSocket protocol
     (https://elevenlabs.io/docs/eleven-agents/libraries/web-sockets) rather than the SDK's `AsyncConversation`, which
     doesn't say when it has connected and can take the brief, and gives the conversation's id only once the session has
     ended. The brief (`Title`, `Task`, `Done when`) is the first message, the `perm_*` are dynamic variables, the
     conversation id is the job's `session`, and the agent's replies go to `session.log`.
  3. The Task agent works through emrys-computer, oubliai-telnyx and the search webhooks, checks `done_when` itself and
     calls ElevenLabs' built-in `end_call` (attached 2026-11-04). Its post-call webhook, matched to the job by `session`, carries the report as data collection:
     `outcome` (ready, not_ready, needs_owner), `result`, `where`, `checked`, `blocker`, and `opening` (owner-approved
     2026-11-04), the line the callback starts with: why Emrys is calling back and how the task went. A session that ends without an
     outcome reports not_ready with ElevenLabs' termination reason; one that never starts reports why.
  4. Once the conversation the task came from has ended (its post-call webhook), the voice agent calls
     the owner from +17608769757 with the job's eight `perm_*` (its tools require them) and `original_request`, `source_summary`, `job_outcome`,
     `job_result`, `job_where`, `job_checked` and `job_blocker` (each `none` by default), the report's `opening` as its
     first message (empty for a session that never started, so it waits for the owner's hello), and its procedure
     "Report background task results"
     (`agtprc_2801m6ge2jbzebp8126nvrbc7520`) started: it checks the work with its own tools, then says whether it's
     ready. The call's `success` and `message` are in `job.json`.
     A callback (`job_outcome` not `none`) never starts a task from its own post-call data, so a misread report can't
     loop.

  Live run, 2026-11-03: a request typed in Emrys on the emulator reached the text agent
  (`conv_4501m6grm404fpdsebhe55vknaba`), which called `start_background_task` with a title, `done_when` and all eight
  `perm_*`. The Task agent (`conv_3701m6grnh7mea2vxc8c6nhrqere`) wrote `/config/workspace/toolbox-versions.md` through
  emrys-computer in 22 s, every version matching the commands, and checked it. With no `end_call` it called
  `create_dub` with `name: "end_call"` (HTTP 400, nothing made), and the session stayed open until ElevenLabs ended it
  5414 s in ("Conversation timed out after the last agent message"). The post-call report (`ready`, with result, where
  and checked) reached hooks.py, which placed the callback at once because the text chat had ended. The callback
  (`conv_8601m6gxtz4jfberz3cr1wzkk4tm`) was answered, then ended after 7 s with error 1008 "Missing required dynamic
  variables in tools" for the eight `perm_*`, which the callback didn't send. hooks.py passes them on the callback (`58b5f83`,
  deployed the same day with `docker compose -p emrys build computer` and `up -d --no-deps hooks`, so only hooks was
  recreated; the previous file is `computer/hooks.py.before-callback-perms-20261103-211725`). After that deploy both
  endpoints answer 401 without their secrets and a task without `task` gets 422.

  Second live run, 2026-11-04 00:27 UTC, with the fix: a task typed in Emrys (text chat
  `conv_4901m6hz7jgsep0a8shh65chmjcc`) reached hooks in 20 s with all eight `perm_*`, and the Task agent
  (`conv_8101m6hz849rew8stvgpmjv42888`) wrote `/config/workspace/callback.md` (`date -u`, `uname -r`, both matching a
  fresh run) within seconds and reported ready, saying it had no way to end the session. Restarting the hooks container
  closed the session; its post-call report (`ready`) arrived within a second, and the callback waited for the text chat
  to end (about 9 minutes). Both callback attempts (`conv_2301m6hzt0xwe0qs274p47c6pvdn`,
  `conv_9501m6hzw9ynfmq8dedychk4eph3`) were refused with "[quota_exceeded] You've run out of credits", so the fix
  hasn't been heard on a call yet.

  Third live run, 2026-11-04 04:37 UTC, with `opening` (`2d36d67`): the same request plus "call me back when it is
  done" (text chat `conv_1501m6jdhvhke59trn18azx9xdmk`). The text agent wrote calling the owner back into the brief,
  since neither its prompt nor `start_background_task` says Emrys calls back with the report. The Task agent
  (`conv_7901m6jdk6tmfwjr59qwdcp5sbqd`) wrote and checked `callback.md` in 6 s, then, as its prompt allows a call the
  brief asks for, placed its own TeXML call from +17608769757 through oubliai-telnyx (`CreateTexmlCall`, queued 04:40)
  that read out the result, and ended its session with `end_call` at 287 s. The post-call report (`ready`) copied that
  call's script into `opening`, result and "Goodbye" included. hooks.py placed the callback when the text chat ended
  (`conv_3201m6je4b8kfeg8tx18xv5w76wx`, 04:47): it opened with that line, reached voicemail, and the voice agent ended
  it with `voicemail_detection` after 6 s without leaving a message.

  Fourth live run, 04:55 UTC, after the owner's OK to do whatever makes the calling agent know what it's doing:
  `start_background_task`'s description says Emrys phones the owner itself, and `opening` says to write the line
  fresh, why Emrys is calling and how it went, with no introduction or goodbye. The same request (text chat
  `conv_2001m6jejz48fjs97zykg7ykxfbq`) gave a brief ending "Do not call or text the owner, because reporting back
  happens automatically". The Task agent (`conv_6901m6jem6ewewwvy5xa0jv5g1a3`) wrote and checked `callback.md` and
  ended with `end_call` in 10 s, with no call of its own. The one callback (`conv_7201m6jet80sft0rjxqf9dzn2crw`,
  04:59, answered) opened "I'm calling back about writing the UTC date and kernel version to callback.md. That's all
  done and checked."; the owner hung up 10 s in, so nothing after the opening was tested.
- **Calls Emrys places** (owner-approved 2026-11-04): asked to call the owner back or to call someone, either agent
  hands the conversation to the voice agent on the phone with the webhook tool `call_as_emrys`
  (`tool_8901m6j86w2mfqa8ew5hkxvrgqs9`, on both agents). It posts to ElevenLabs' own
  `/v1/convai/sip-trunk/outbound-call` with the workspace secret `xi_api_key`: the voice agent calls from
  +17608769757 with the eight `perm_*`, `call_thread` (the conversation so far, `system__conversation_history`) and,
  written by the calling agent, `to_number` (the owner's number is in the tool's description, not in git),
  `call_to`, `call_reason` and the call's `first_message`, the line Emrys says when they pick up. The call starts the
  voice agent's procedure "Continue a conversation by phone" (`agtprc_0501m6j84vnafrcs0naakt8506da`), which reads
  those variables (placeholders `none`). Both prompts say Emrys can phone out, that a `sip_trunk` call is one Emrys
  placed when an active procedure says so, and when to use `call_as_emrys` rather than `phone_call`.

  The first message carries the reason because the voice agent runs Eleven Realtime v1 Max, whose quick replies
  didn't act on the started procedure. Live, 2026-11-04 03:11 UTC, with an empty first message
  (`conv_9301m6j8kcdde2ztjmercs82v6m9`): the thread, reason and `perm_*` all arrived, yet the first two replies were
  "I was wondering when you'd call" and "I don't actually have a reason for calling"; only the third, reasoned reply
  used the reason. On that call the agent also called `device_status`, which can't run on a phone call, and then said
  the phone was "plugged in and charging", which no tool returned. With the text agent's first message
  (`conv_7601m6j92ff3e849z3d8d95qe203`, 03:19 UTC) the call opened "Hey, calling you back about your Wi-Fi. Your
  phone's connected to Wi-Fi right now, and the battery's at 100 percent", the owner said thanks, and the agent ended
  the call with `end_call`. Neither text chat started a background task from its post-call data.
- **Transcript:** agent replies are shown without their expressive audio tags (`[warmly]`, `[surprised]`), which the
  voice still performs. `AgentTools.withoutAudioTags` uses the pattern from ElevenLabs' own widget (convai-widget-core
  `stripAudioTags`), so markdown links stay.
- **The model picker** (owner, 2027-01-02: "a lot nicer", ElevenLabs' own models for its chats and its voice, with their
  backups, "as much freedom as possible"): one piece (`ui/ModelPicker.kt`) in a sheet over the composer, in the voice
  screen's drawer between talks, and on Settings › Agents, with the rules, words and look of Oubli desktop's
  (`ModelPicker.tsx`, `src/lib/model-names.ts`). From top to bottom: the providers as tabs with how many models each has,
  the model in use, its reasoning as a dial (`ui/Dial.kt`, a Material `Slider`) and, with ElevenLabs, a Chat and Voice
  switch, its speed, its backups in order and how long a model has before they step in. The list stands under each
  model's maker, and a search goes through every provider. Names, makers and the makers' logos come from the model's id
  (`voice/ModelNames.kt`, `res/drawable/maker_*.xml`), since no provider's list has them.
  - **ElevenLabs** (`voice/ElevenLabsPicks.kt`, `voice/ElevenLabsModels.kt`; Oubli's `GET` and `PUT /elevenlabs/text` and
    `/elevenlabs/voice`): the models are ElevenLabs' own list (https://elevenlabs.io/docs/api-reference/llm/list), and for
    the voice also its two realtime ones (https://elevenlabs.io/docs/eleven-agents/customization/realtime-models), for
    which ElevenLabs sets the reasoning, the speed and the wait itself. A pick is kept on the person's own branch of the
    owner's agent, which follows the owner's changes to it (https://elevenlabs.io/docs/eleven-agents/operate/versioning);
    somebody who picked nothing, or went back to Default, talks with the owner's agent. Picks follow the account between
    the phone and the desktop, and each goes out on its own after the one before it.
  - **Grok** stands in the same list, under xAI (owner, 2027-01-02: "Grok models?"). ElevenLabs runs it at xAI's address
    with the owner's xAI key, its own setting for that
    (https://elevenlabs.io/docs/eleven-agents/customization/llm/custom-llm), so xAI bills it: Oubli's list says so
    (`billed_by`) and the card shows it. Such a model can be no backup, and ElevenLabs picks no backups for it
    (https://elevenlabs.io/docs/eleven-agents/customization/llm/llm-cascading#custom-llms), so the backups' list leaves it
    out, and under it there is no Automatic: the owner's backups step in instead.
  - A pick never cuts a conversation off. With ElevenLabs it counts from the next chat or talk, and the card says so while
    one is open; with the other providers it counts from the next message. Looking through the providers' tabs over the
    composer changes nothing until the sheet closes.
  - ElevenLabs takes a level and never "Auto": its own default turns thinking off on some models. A model keeps the
    person's level where it offers it; otherwise a chat starts at its highest and a voice at its lowest that still thinks.
  - Tests: `ModelPickerTest` (every tap, on the lists as the providers gave them, with pictures in
    `build/screens/picker-*.png`), `ElevenLabsPicksTest`, `ElevenLabsModelsTest`, `ModelNamesTest`. Not run in a live chat.
- **Oubli on the server: Gemini, NVIDIA NIM, Mistral, Telnyx and xAI** (Settings › Agents, beside the ElevenLabs agents;
  owner 2026-12-18: one Oubli on the server for the phone and the desktop). The phone's separate Strands service
  (`deploy/vm/gemini`) is gone: every Strands conversation from the phone is the server's one Oubli, Oubli desktop's own
  backend in the `ren` container, which checks Oubli's pass in `X-Ren-Token` (`EMRYS_GEMINI_TOKEN`) itself. `voice/Assistant.kt` is the
  seam: `RenRuntime.agent` is `RenAgent` (ElevenLabs) or `StrandsAgent` (Oubli), and the screens use only its six members.
  - Settings › Agents and the composer's pill pick the provider, the model from Oubli's live catalogue (`GET /models`,
    each provider's default in `defaults`) and its reasoning level (`GET /models/{id}/efforts?provider=`, Auto first).
    The message after a new provider, model, reasoning level or work folder starts a new chat on the server.
  - Ready before the first message: the same `POST /chat` with `action` `prepare` has the server build the chat's agent and
    connect its tools (`StrandsAgent.prepare`, as Oubli desktop's panel does). It goes out as the panel opens or the app
    returns to it, on a new chat, and when the provider, model, reasoning level, work folder or account changes; nothing
    waits for its answer. The long-press overlay starts with voice, so it announces nothing.
  - Text: Oubli's `POST /chat` with `device` `phone` (the phone's tools from the first message), `work` (work mode) and
    the conversation as `session_id`; the answer is that request's own stream (W3C SSE). A message while Oubli works
    steers it (`POST /sessions/{id}/steer`), a reply to Oubli's question answers it (`interrupt_response`), Stop cancels
    (`POST /sessions/{id}/cancel`). `ChatService` (`foregroundServiceType="remoteMessaging"`) holds active turns when
    leaving the app. It and `TalkService` end themselves with `stopSelf(startId)` at a request of their own, as Android's guide
    (https://developer.android.com/develop/background-work/services#Stopping) and WorkManager's service have it: Android closes
    an app that takes a service down before it came to the foreground, and an answer can end or fail that fast.
  - No answer gets lost: after an answer, or when the line drops, `GET /sessions/{id}/events` goes on from the last event
    shown, as Strands' guide "Streaming to the browser" has it
    (https://strandsagents.com/docs/user-guide/sdk/streaming/streaming-to-the-browser-guide/). Ktor does it: its SSE client
    reconnects with `Last-Event-ID` until the server's 204, and its `HttpRequestRetry` asks again while the server is away.
    When the server no longer has those events (409 `replay_overflow`), the chat's snapshot (`GET /sessions/{id}`) says where
    to go on and brings the whole turn. Messages and Stop go out in the order the user gave them; the server starts a
    message sent after Stop once the stopped answer has ended. An answer that fails says why, as on Oubli desktop: the
    exception in the server's `error` event, or the model's own `stop_reason`. A provider that refuses an attempt (a failed
    payment, a rate limit) is no failure of the answer: the server or Strands starts over, and the reason, Strands' own
    `force_stop_reason` (https://strandsagents.com/docs/user-guide/sdk/streaming/events/) or the exception in the `retry`
    event, shows beside "Oubli is working" in the chat and in the last words' place on the voice screen, until the model
    writes again or its run is over.
  - Voice: Oubli's `/bidi` with `device=phone`, the same conversation as `session_id`, `work` and the Vibe voice (any of
    Google's preset voices): the same `BidiAgent` on Gemini Live 1 as Oubli desktop's Live, with the phone's tools and
    `end_conversation`. The phone sends `{"type":"context"}` (or its first message as `{"text"}`), then 16 kHz PCM as
    `{"audio_delta":{"source":{"bytes":<base64>}}}` in pieces of 40 ms (Google's Live API guide asks for 20 to 40), and
    plays the 24 kHz `bidi_audio_delta`, cleared on `bidi_barge_in` (`voice/GeminiAudio.kt`). A Vibe voice Live can't
    speak reads typed replies via Oubli's `/vibe/speak`.
  - Oubli's number: `PUT /call/answering` on ren chooses ElevenLabs or Oubli; a call is Telnyx's stream on Oubli's
    `/call/stream` (TeXML from `/call/answer`, still reached at `/gemini/answer?token=…`, the TeXML application's voice
    URL), the same Live agent with the phone's tools.
  - Vibe's studio is Oubli's `/vibe/*` (`core/studio.py`), and the panel and Live agents have its tools.
  - Memory is Oubli's own second brain for the account (`user_id` = the signed-in Oubli account, or the install's id).
- **Phone MCP server** (`mcp/`, Settings › Remote tools): served on Oubli's hub; see "The phone on the hub" above.
- **Release builds** keep the SDK's private fields (`android/app/proguard-rules.pro`). The SDK reads the voice
  conversation token into a private field with Gson, and its own keep rules cover only public members. Without the
  rule, R8 renames the field, the token comes back blank and voice fails with "Couldn't reach the ElevenLabs agent".
  R8's own `-dontwarn` rules cover Ktor's `java.lang.management` check, under the phone's MCP server.

### Deploying to the server

Cloud sessions deploy without the owner's Mac. The server (IONOS, `/opt/emrys`) runs Ubuntu's `webhook` package
(adnanh/webhook) on the Docker bridge, behind Caddy at `https://deploy.<REN_HOST>/hooks/`. `POST /hooks/run` with header
`X-Oubli-Token` and JSON `{"commit": "<40-hex commit on main>", "job": "<name>"}` runs `deploy/vm/jobs/<name>.sh` from
that commit, in `/opt/emrys`, one job at a time; `POST /hooks/log` with the token returns the latest job's log. The
token is in the project's files (`server-deploy/token`), never in git; `deploy/vm/host/deploy-token.sha256` is its hash,
which the server copied at setup. A job runs only when a session asks, at a commit it names, so a push to main deploys
nothing by itself. Every change to the server is a job merged to main first. `deploy/vm/host/deploy-hook.sh` set it up
once, from the IONOS remote console. `inspect`, `check`, `rooms-check`, `call-back-check`, `search-accounts` and `old-versions` only read. Finished look-ups and one-time
changes are not kept on main: a job runs from any commit main holds, and `ee6d0995` is the last with all of them. A deploy is `backup`
(files, env files, Oubli's data volume, the files only the running container holds, and the running images as files: the
hourly prune removes unused images whatever their tags), `build` (Oubli's, its browser's and God's Eye View's images beside the running ones, Oubli's code and
electron-playwright-mcp from GitHub), `swap-stop` (which also puts the Caddyfile in `conf/` and starts the hub again if its settings changed), then `swap-start` (which
reloads Caddy); `restore` goes back to the newest backup. When only Oubli desktop's screens changed, `build` then
`swap-browser` replaces the server's Oubli window alone, and Oubli keeps running. `bucket-cleanup` puts the Hugging Face bucket's daily cleanup
(`host/bucket-cleanup.{py,service,timer}`, a systemd timer like the image prune) and the bucket's README in place and runs it once:
chats, Squad runs, tool repairs, large tool results and filed past chats unchanged for 14 days go, in one batch delete, with each
deleted chat's title in Supabase's `threads` (owner, 2026-12-25; Hugging Face buckets have no expiry rules). The log `/hooks/log` returns is the last 100 kB.

### The Google server and the move to it

Owner, 2027-01-02: Oubli moves from the IONOS server to a Compute Engine machine of his. What makes a machine Oubli's server:

- `host/google-machine.sh <machine> <disk GB> <commit>`, pasted once in the Cloud Shell, gives it what Google offers for
  a server: a static address, its web ports, protection from deletion, a daily disk snapshot kept 14 days, a bigger disk, no service
  account, and a startup script that runs `host/first-start.sh` until it has worked once (Docker, Caddy, the deploy hook). Its jobs
  then answer at `https://deploy.<its address with dashes>.sslip.io/hooks/`, with the same token.
- `host/daemon.json` gives Docker's networks Google's packet size, 1,460 bytes (docs.cloud.google.com/vpc/docs/mtu).
- `host/safety-copy.{sh,service,timer}`, every night at 10:00 UTC, an hour before the disk's snapshot: Oubli's bucket comes down to
  `/opt/emrys/bucket-copy`, and the server's own files go out, encrypted by restic, to the private bucket
  `IAMRonHIT/oubli-server-copy`. The password is in `/opt/emrys/restic.env` and in the project's files (`signing/restic.env`),
  never in git. `safety-copy.sh prove` brings the copy back, reads all of it and compares it with the server; getting files back is
  the same.

The move is jobs, each on the server it names: `move-look` (old, read only), `safety-copy` (old: the locked copy, proved),
`move-key` (new), `move-open` (old, with the new server's public key in it), `move-fetch` (new: files, images, volumes, while the
old one runs), `move-try` (new: Oubli on the copies, cut off from the bucket, the schedules and the phone), `move-picture`
(new: the remote desktop as a phone shows it). At the switch:
`move-last` (new), `move-stop` (old), `move-in` (new), then `move-pass-on` (old), after which nginx on the old server passes
every connection on, still encrypted, and the addresses everyone has keep working; the old server's own jobs are at
`https://old.<REN_HOST>/hooks/`. Going back: `move-stop` (new), then `move-back` (old). Two servers must never both run Oubli on the
live bucket, and sign-ins (`connections/`, `firecrawl-oauth/`, the browsers' profiles) are copied only at the switch, because their
keys change with use.

Its own address comes after the switch: `REN_HOST` becomes the new name and `REN_OTHER_HOST` the old one. The old name is also in
ElevenLabs (the post-call webhook, `start_background_task`, the MCP servers), at Telnyx (calls and texts), in the phone's
`workspaceHost` (`android/app/build.gradle.kts`) and in Oubli desktop (`ApplicationsSection.tsx`, `LibraryPage.tsx`, its `REN_HUB_URL`).
`connections/` holds the client each provider registered for the old name, and Vercel knows Oubli by
`https://<REN_HOST>/connections/client.json`: disconnect those accounts and sign in again before the old name goes.

### Crawl4AI

`crawl4ai` in compose is Crawl4AI's own server image, unchanged, on the compose network only, with a token made on the server (`crawl4ai.env`).
Owner, 2026-12-24: "Now we use crawl4ai with mistral 5 nano". Its robots.txt check (which
lets a page through when the website doesn't hand that file over) is on for every page through its own server-wide default (`deploy/vm/crawl4ai/robots.py`, read by Gunicorn's `--config`), and it refuses
addresses inside the network by itself. Every agent reads
pages with its `md` tool through Strands' `MCPClient` (Oubli's `RON_CRAWL4AI_URL`).

### God's Eye View

Owner, 2026-12-23: God's Eye View (github.com/bilawalsidhu/gods-eye-view, MIT) runs on the server, unmodified, for
every agent, with its own drawer that opens slowly. `deploy/vm/globe` builds it at one commit with its README's
`npm ci`, `npm run doctor` and its MCP guide's `npm run build:panel`. The container starts by building it with the keys
in `globe.env` and serves that build (`npm run preview`, compose.yaml), so a changed key needs a new container. Its MCP server
(`/mcp`, an MCP App: `show_in_gods_eye_view` carries `ui://gods-eye-view/globe`) answers only requests from its own
machine, so the `globe` service runs in Oubli's network: Oubli's `RON_GLOBE_MCP_URL` (`http://localhost:4173/mcp`) puts
it in Oubli's `McpAppRegistry`, so every Strands agent gets its `globe_*` tools. The globe shows in a drawer that holds
Oubli's own Embed tabs, a tab per view: it slides in beside the chat on desktop and up from the bottom on the phone, in
the app's own chat (`src/panel`, every agent, the ElevenLabs ones included) and on Oubli's pages (`src/shell.tsx`). The
links the tools return are the server's own `localhost`, so a tap on one opens the drawer. The chat page draws it like
Oubli's pages do: the sandbox origin (`McpAppSandbox.kt`), and the workspace's cookie for the globe's calls, which is a
third-party cookie to the bundled page (`ChatView.kt`). ElevenLabs' `full_tool_result` is passed to the chat for the
globe's tools only (`ChatEvents.kt`), since its short result has no view in it.

Its whole app (owner, 2026-12-26) is at `https://globe.<REN_HOST>`, behind Caddy and Oubli's pass, set up as its
SECURITY.md's "Behind a trusted reverse proxy" says: it listens beyond loopback (`HOST=0.0.0.0`), takes its own name
(`GEV_ALLOWED_HOSTS`) and trusts only Caddy's address on `globe_proxy`, a network of Caddy and Oubli alone
(`GEV_TRUSTED_PROXY_IPS`); Caddy passes the original Host and leaves off `X-Forwarded-Host` and `Via`. Its MCP server
still answers only loopback, and its Provider Settings refuse anyone through the proxy, so users set no keys. The pass
cookie covers the server's whole domain (Browser.kt, ContextWidget.kt, Oubli desktop's main.ts). Its own open links
open the whole app in a tab. Its keys are in `globe.env` (mode 600, never in git): `jobs/build.sh` copies Oubli's own
Gemini key there, and its Gemini voice and typed chat use Oubli's Gemini models (compose.yaml). The owner's keys for its sources (Mapillary, NASA FIRMS, OpenAQ, TomTom, and one Google Maps key that the
browser and the server share) go in by `jobs/globe-key.sh`, sealed to the server's key (`jobs/secret-key.sh`).
The agents' prompts don't name the whole app: it opens only on the person's tap (owner, 2026-12-26). Discover has a Weather and traffic card over the profile's home, search has a Maps tab, and a place's Directions button opens the whole app with its keyless directions layer (Oubli desktop's `GlobeCard`, owner 2026-12-26); only a tap opens the whole app. Oubli's pages and the
ElevenLabs agents reach it at `https://<REN_HOST>/globe/mcp` with Oubli's pass: FastMCP's own proxy, mounted in Oubli
(`agent/api/main.py`), since it answers only its own machine. The pages use the official MCP client there
(`src/ren/lib/globe-client.ts`), and the globe's own Expand button gives it the whole screen (the MCP Apps SDK's
fullscreen display mode). Nothing is changed in its tools, results or links (owner, 2026-12-24: no wrappers around it).

It is also search's map (owner, 2026-12-24: "use god's eye view for maps and street views"): Places shows its MCP App
over the results' area with a pin for each place, and each place's Street view opens the drawer at street level. The
street photos are the nearest within 50 m that KartaView, Mapillary and Panoramax hold; Google's need a Google Maps key
on the globe, which has none.

### Oubli's search engine

`quickwit` in compose is Quickwit's own image, unchanged, on the compose network only (its endpoints have no sign-in).
Oubli's backend reads it at `RON_QUICKWIT_URL`: the Search page through its Elasticsearch-compatible search, every Strands
agent through its MCP server (`/mcp`, read only: list indexes, field capabilities, search, count). The MCP server is on
Quickwit's main and in no release up to 0.9.3, so the image is the `edge` build of 2026-12-01, pinned by digest. The
ElevenLabs agents reach that MCP server, and nothing else of Quickwit's, at `https://<REN_HOST>/quickwit/mcp` with
Oubli's pass, which Caddy checks.

Quickwit does not crawl the web: like its own web search (quickwit.io/blog/commoncrawl), it finds what is loaded. Its
indexes (`deploy/vm/quickwit/indexes`) are filled from open datasets, no key and no cost:
- `web`, `web-2` and `web-3`: web pages and news stories in English from Common Crawl's Atlantic-CC (its terms of use), which keeps
  one copy of each page: the news of the newest year and the three newest crawls, 362 million pages at about 0.7 KB each
  (measured on the first 300,000), what the server's disk has room for;
- `sites`: official websites from Wikidata (CC0) through QLever, with each one's other names;
- `scholarly` from OpenAlex (CC0), `entertainment` (films, series, music, games, books) from English Wikipedia's weekly
  search dump (CC BY-SA 4.0, credited on the page) and `places` from Overture Maps.

The Web tab is the engine's: the official site the query names, then its best pages. News is Grok's latest, then the
engine's older stories. Pictures, videos and places come live from Grok. A section with fewer than 50 results is filled by
Grok in the same search, and the web and news pages it found are saved in the engine (owner, 2026-12-24). Nothing personal
is indexed.

`jobs/load-search.sh` starts `quickwit-load` (`deploy/vm/quickwit`: Quickwit's CLI and DuckDB), which makes each index it
doesn't have yet and ingests its dataset file by file, keeping what is left in a volume. Nothing reloads by itself, and an
index that exists is never emptied: delete it (`quickwit index delete`) to load a newer release; `jobs/reload-sites.sh` does
that for `sites` beside a running load. Every index loads at the same time (owner, 2026-12-24): Quickwit builds an index in
one pipeline, and its docs say to use several indexes to put more than four processors to work
(quickwit.io/docs/deployment/cluster-sizing). So the web pages are three indexes, `web` (the news, the newest crawl and the
pages Grok finds), `web-2` and `web-3` (the two crawls before it), all made from `indexes/web.yaml` and searched together as
`web*`. DuckDB prepares one file at a time, for the server's memory. Quickwit takes the files in
through its default intake, Ingest V2 (quickwit.io/docs/main-branch/ingest-data/ingest-api): V1 takes one batch at a time
for all indexes together, so more indexes didn't load faster on it (2026-12-24). V2 answers 503 while it opens another
shard, and the CLI's `--retries` sends the batch again. A file that fails goes to the back of its list, and one
that fails again there is set aside: its error is in the loader's log, and the log's last line names the files set aside.
While a source or Quickwit doesn't answer, compose restarts the loader on the same files until they do. (Until
2026-12-23 one cut-off abstract in OpenAlex's `updated_date=2025-11-06/part_0062.parquet` restarted it without end; such a
work is now kept without its abstract.) A file whose ingest is cut off midway is ingested again whole, so part of it is in
the index twice.
Checked on the same build with documents still waiting in V1 when V2 took over: each document was in its index once.

Semantic Scholar's papers come live and are not indexed. The Scholarly tab asks its Academic Graph API
(`/graph/v1/paper/search`) and shows its papers first, then the index's others. The agents use Ai2's own MCP server for it
(`https://asta-tools.allen.ai/mcp/v1`). Neither needs a key. Without one, Semantic Scholar shares one limit among everyone
keyless and often refuses the tab's search (its message shows above the index's papers), and an agent's lookup took one to
five minutes on 2026-12-23. `SEMANTIC_SCHOLAR_API_KEY` and `ASTA_API_KEY` in `ren.env` raise each limit. Its licence asks for the credit line under the results,
and some of its data carries non-commercial terms (semanticscholar.org/product/api/license).

## Status (2026-10-31)

| Area | State |
|---|---|
| App | **0.5.0** (versionCode 13, `com.hiron.emrys`). Everything is on `main` (PRs #5 to #8). The release build ships arm64-v8a only, with the WebRTC library (about 12 MB per ABI) and the dex files compressed (`useLegacyPackaging`), since a sideloaded APK isn't compressed on the way: 15.3 MB on 2026-11-13, under the project folder's 20 MB limit. |
| Verified | 109 unit and screen tests pass, Kotlin compiles with warnings as errors, lint has 0 errors. On the Android 15 emulator (2026-10-31) a typed question opened a session straight to the text agent (`conv_2801m68vtz0te2natfxrg5cyc6gp`): `user_id` and all eight `perm_*` arrived, the agent called `device_status`, the phone returned real data and the agent answered with the battery level. The arm64-only release APK, with the keep rule and the tag filter, installed on the emulator and opened a voice session with the voice agent ("Listening"; the agent's greeting appeared without its audio tags). |
| Not verified | Talking to the voice agent through a real microphone (the emulator runs without audio, so only the connection and the agent's greeting were checked); `request_approval` from a live agent (the handler is registered, but on 2026-10-31 the tool was not attached to either agent — attaching it is the owner's call); anything on a physical phone. |
| Attachments | Images and PDFs are not built: SDK 0.13.0 has no way to send files (`OutgoingEvent` has no multimodal message). The WebSocket protocol's `multimodal_message` with `file_input` exists only in the JS SDK and raw API. |
| Workspace VM | Google Cloud `instance-20261029-122759` (us-central1-a, c4-standard-8, Debian 13, 100 GB since 2026-11-17, static IP 136.113.136.145). `/opt/emrys` runs Caddy 2.11.7, the laptop (linuxserver webtop, https://desktop.rivet.ron-ai.dev), OpenVSCode (https://code.rivet.ron-ai.dev) and the `computer` container (Desktop Commander 0.3.1 behind FastMCP's proxy at `/computer/mcp`, reachable only with `EMRYS_COMPUTER_TOKEN`). The laptop (`deploy/vm/laptop/Dockerfile`, image `emrys-laptop:ls219`) and the computer image (`node:26.13.0-bookworm`) both run `deploy/vm/toolbox/install.sh`, so the owner's terminal, Desktop Commander and the hooks jobs share one set of pinned, checksum-checked developer tools: Node 26.13.0 LTS with npm/npx, pnpm, yarn, the Vercel CLI, TypeScript and tsx, Python 3 with pip, venv and pipx, uv/uvx, Bun, Deno, Go, gh from GitHub's apt repository, build tools and common CLIs. Rust (rustup 1.29.2, stable, minimal profile plus clippy and rustfmt) is in the shared home (`~/.rustup`, `~/.cargo`, on PATH via `~/.bashrc`, `~/.profile` and the computer image's `PATH`). OpenCode on the laptop runs NVIDIA NIM `thinkingmachines/inkling-2-small` at `reasoningEffort: max` (owner, 2026-12-11), through `@ai-sdk/openai-compatible` at `https://integrate.api.nvidia.com/v1` with `NVIDIA_NIM_API_KEY` from `laptop.env`; Mistral `zai-glm-5-3` at `reasoningEffort: max` stays beside it. It is OpenCode 2.2.5 (2026-11-01, from the v2 installer with the npm tarball's integrity checked; 1.19.5 is kept as `/config/.opencode/opencode-1.19.5.bak`), with the shared background service disabled (`opencode service set disabled true`, in `~/.config/opencode/service.json`) so every container's `opencode` runs a private server with its own environment. It reads the V1 `opencode.json` as is, except `whitelist`, which V2 ignores. Its MCP servers are context7, deepwiki, github (GitHub's remote server with the `ItzOubliAI` fine-grained token read from `~/.config/opencode/github-token`, mode 600, only on the VM), playwright (Chromium in `~/.cache/ms-playwright`), vercel and linear; the last two need a one-time OAuth sign-in from the laptop desktop (`opencode`, then `/mcps`). The owner signed in on 2026-11-01 (Vercel user `iamronai`, Linear team Cato-labs `CAT`), and the hooks jobs use those sign-ins from the shared home; the owner approved the Vercel team `team_dQkiAxSaM1x2NGxpqfymb7kT` (`tim-hi-roncoms-projects`) for that sign-in through `authorize_team_access` the same day, and `get_team`/`list_projects` for it succeed from the hooks container. The computer image puts `/config/.opencode/bin` and `/config/.cargo/bin` on `PATH`. A fresh private server lists no MCP servers for its first seconds, so `opencode mcp list` prints "No MCP servers configured" and `opencode mcp auth <name>` cannot find the server; against a server that has been up 15 s the list is complete, and a real `opencode run` attaches them. The brain is off the VM (deployed 2026-10-31 from `deploy/vm`: `docker compose -p emrys up -d --remove-orphans` removed `emrys-brain-1`); `https://rivet.ron-ai.dev/` answers 404, `/computer/mcp` 401 without the token and Desktop Commander's `initialize` with it. The previous files are kept as `compose.yaml.before-brain-removal-*` and `conf/Caddyfile.before-brain-removal-*`, and `data/`, `src/` and `brain.env` are still on disk. Reach it with `gcloud compute ssh instance-20261029-122759 --project fair-expanse-493212-h8 --zone us-central1-a --tunnel-through-iap`. Env files (`brain.env`, `laptop.env`, `computer.env`, `elevenlabs.env`, `hooks.env`, `code-token`) live only on the VM. The `hooks` container (`deploy/vm/computer/hooks.py`, https://hooks.oubliai.com, DNS on Vercel) serves the agents' async webhook tool `POST /api/task` (bearer from the ElevenLabs workspace secret `emrys_hooks_authorization`) and the post-call webhook `POST /api/post-call` (HMAC, ElevenLabs webhook "Emrys post-call" `cb517c50a8ab47818657c68e60d80ada`). Deployed 2026-11-01 with OpenCode doing each job (`opencode run --standalone --auto`) and a callback carrying `job_dir`; the Task agent version (see Background tasks) replaced it on 2026-11-03 (`docker compose -p emrys build computer`, then `up -d computer hooks`; the previous files are kept as `*.before-task-agent-20261103-104022`). After that deploy, `/api/task` and `/api/post-call` answer 401 without their secrets, a task without `task` gets 422, and `/computer/mcp` still answers `initialize` with its token. Both agents have the `start_background_task` tool and the post-call webhook; only the text agent has the `background_task` data collection item. Live run the same day: the text chat `conv_0701m6b181kpe78trarsr9jdbsx7` died on an LLM timeout, the post-call webhook started its task, and OpenCode built and deployed https://transilvanya-roses.vercel.app through the Vercel MCP (it exited 1 after its built-in web search was cancelled; a clean run exits 0). The callback reached the owner (`conv_1701m6b8m26me11ryhp498m9v4jq`) once the Telnyx connection's Caller ID Override was cleared. The 2026-11-01 version did not check `outbound_call`'s `success`; the current one records every attempt in `job.json`. |
| Telnyx outbound | ElevenLabs calls out through `sip.telnyx.com` as credential user `nursetimmy1988` with caller ID +17608769757. The connection's Caller ID Override must stay empty: when it held the owner's cell, Telnyx swapped that number in and refused every call with `403 Unverified origination number D51`. The phone number has "Store SIP messages" on, so `GET /v1/convai/conversations/<id>/sip-messages` shows the raw INVITE and Telnyx's reply. |
| Telnyx | The answering number +17608769757 forwards to a Telnyx call-answering assistant set up earlier by the brain. The live-call transcript, Take over and summaries went with the brain; the app keeps the number in Settings › Call answering. Calls to the number go to the voice agent in ElevenLabs (phone number `phnum_5501m6ademjmf39b1646vkbwyg4k`, a SIP trunk to Telnyx). A phone call carries no `user_id`, which the voice agent's `ren-memory (voice)` server needs, so ElevenLabs hung up every call at once ("Missing required dynamic variables in MCP servers: {'user_id'}", 2026-12-04 and 05); a placeholder doesn't fill it on a live call (its own docs give placeholders for testing; a call on 2026-12-05 still failed), so since 2026-12-05 `ren-memory (voice)` sends the owner's install id as a fixed `X-Ren-User` header in ElevenLabs instead of the `user_id` variable (the app sends that same id), and the number takes calls from any number (its allowed list held only the owner's cell, which turned forwarded callers away). Android gives ordinary apps no way to set or read call forwarding (`TelephonyManager.setCallForwarding` is a system API that needs `MODIFY_PHONE_STATE`), so Call answering dials no carrier codes and guesses no carrier: it shows Oubli's number with Copy and Share, says anyone can call it, and Set up forwarding opens the phone's own call settings (`TelecomManager.ACTION_SHOW_CALL_SETTINGS`), where the user chooses when calls forward and enters the number, or the carrier's own app or website where the carrier keeps forwarding there. The number answers with the configuration chosen in Settings › Agents (Oubli's `PUT /call/answering` on every change of provider): with ElevenLabs it stays on that SIP connection (`TELNYX_ELEVENLABS_CONNECTION`); with any other it points at a Telnyx TeXML application (`TELNYX_TEXML_APPLICATION`, voice URL `/gemini/answer?token=…`) whose `<Connect><Stream>` brings the call to Oubli's `/call/stream`, the same Live agent and tools as voice mode, G.711 at 8 kHz both ways, every permission asking first. |

## Rules that always apply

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
- **Validate before handing over an APK:** `./gradlew testDebugUnitTest lintDebug assembleRelease`. With the release key, that
  one command makes the finished APK, `android/app/build/outputs/apk/release/app-release.apk`: its last task, `packReleaseApk`
  in `android/app/build.gradle.kts`, packs it tighter and signs it (some 5 minutes), so there is nothing to run afterwards.
  Review the screenshots in `android/build/screens/`, check the APK (`apksigner verify`, `aapt2 dump badging`), and run one
  real conversation on the emulator.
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
deploy/vm/ the workspace VM: compose.yaml, Caddyfile, computer/ (Desktop Commander over HTTP), gemini/ (the Strands
           agents), hub/ (Oubli's hub), ren/ (Oubli desktop's backend), quickwit/ (the search
           engine's index configs and loader), laptop/ (OpenCode config, workspace AGENTS.md),
           host/ (the VM's Docker daemon, image prune timer and journald size)
docs/      design/ (OUBLI_DESIGN.md: Oubli Editorial on the phone; oubli-logotype.json)
.github/   CI: android.yml (tests, lint, release build)
```

Commands:
```bash
cd android && python3 tools/build_icon.py --check
JAVA_HOME=<JDK 21> ./gradlew testDebugUnitTest lintDebug assembleRelease   # builds android/web first (npm ci, npm run build)
cd android/web && npm run build   # the pages alone: hash checks, tsc, Vite
uvx --python 3.12 --with fastmcp==4.1.0 --with elevenlabs==2.75.0 mypy --config-file deploy/vm/computer/mypy.ini   # the VM's Python
uvx --python 3.12 --with "strands-agents[bidi,bidi-google,gemini,mistral,openai,web-fetch]==1.64.0" --with strands-harness==0.4.0 --with mistralai==2.10.1 --with openai==2.50.0 --with fastapi==0.162.0 --with uvicorn==0.54.0 --with elevenlabs==2.75.0 --with claude-agent-sdk==0.2.187 mypy --config-file deploy/vm/gemini/mypy.ini
uvx --python 3.12 --with fastmcp==3.4.0 --with mcp==1.26.0 --with uvicorn==0.54.0 --with websockets==15.0.1 --with telnyx==4.195.0 mypy --config-file deploy/vm/hub/mypy.ini
cd deploy/vm/hub && uvx --python 3.12 --with fastmcp==3.4.0 --with mcp==1.26.0 --with uvicorn==0.54.0 --with websockets==15.0.1 --with telnyx==4.195.0 --with pytest --with anyio pytest test_hub.py
```

## Everything Emrys can do today

### Android app (`android/app/src/main/java/com/hiron/ren/`)
- **Runtime** (`core/RenRuntime.kt`): the state the screens render, the phone tools, the
  agent, and the approvals the agents ask for. No foreground service; the session lives while the app runs.
- **Interface (`ui/`)**: Oubli Editorial (see "Oubli mobile" above). The kit is in `Theme.kt`, `Kit.kt`, `Keys.kt`,
  `Surfaces.kt`, `Chrome.kt` and `Meters.kt`; the brand mark is the "ren." logotype. The app opens on the browser
  (`BrowserScreen.kt`); the screens below are the agent panel and the pages its menu opens.
  - **First run** (`Onboarding.kt`, owner 2026-12-05/08: an epic opening, then create an account first, then a setup
    that guides): `FirstRun` shows `ren://welcome` on the whole screen (`destinations/main.tsx`'s `Welcome`): Oubli
    desktop's first-run show (`FirstRunOpening`, unmodified in `src/ren`, three.js: a look to choose, then the slogan, the
    storm of to-dos, the name with "The browser that ..." and the logo; owner, 2026-12-26). The look chosen is the app's
    theme (`set-theme` over `RenHost`; the activity is recreated in it once the page is through). Then Oubli's sign-in page on Create account (or a guest), then Oubli's interview
    for a new account. The page then tells the app (`welcome-done` over `RenHost`, `Settings.welcomed`), its tab
    closes, and the phone's setup takes three steps, each the rows Settings › What Oubli can use shows with whether each
    is on, checked again whenever the user comes back from Android's page: See your screen (`ScreenAccessRows`:
    App operator, restricted settings, Notification access, Keep Oubli running), Your messages and day
    (`RuntimeAccessRows`, with Allow all) and Make Oubli yours (`DefaultRoleRows` and the talk key).
  - **Agent panel** (`HomeScreen.kt`, opened by Ask Oubli over the whole screen): the status, a
    greeting, and the dock: quick keys (Catch me up, My day, Texts, Calls), the composer (text agent) and the voice
    disc (voice agent, asking for the microphone first). A conversation, typed or spoken, takes the whole panel: the
    chat fills it (owner, 2026-11-13).
  - **The chat** (`ChatView.kt`, `android/web/src/panel/`): the conversation the way Oubli desktop's agent panel
    (`AgentPanel.tsx`) draws it, on Oubli desktop's own components in `android/web/src/ren` (Conversation, Message,
    MessageResponse, Chain of Thought, Tool): the user's messages in a contained bubble, Oubli's flat, its reasoning as a
    chain of thought split at its bold labels, a search as Oubli's `SearchChain` (what it searched for, its sources,
    its pictures), a provider's own search tools (xAI's) with Oubli desktop's `ServerResearch` (its calls, the sources the
    answer cites, its pictures) and any other tool as Oubli's tool card. The app sends the chat as JSON (`ChatPage.payload`,
    `src/panel/model.ts`), the newest one each time the page has run the one before (`evaluateJavascript`'s callback).
  - **Approval sheet** (`ApprovalSheet.kt`): see `request_approval` above.
  - **Activity** (`ActivityScreen.kt`): pending reminders, then the activity log grouped by day.
  - **Settings** (`SettingsScreen.kt`): 1 Agents (provider, the Gemini text model, the talk key), 2 Permissions (a
    switch per `perm_*` action: "Always allowed" or "Asks you first", applied from the next conversation), 3 Call
    answering (Oubli's number, Copy, Share, Set up forwarding), 4 What Emrys can use (phone permissions), 5 Remote tools (the phone's MCP
    server), 6 About.
- **Launcher** (`res/`, `widget/RenWidgets.kt`): adaptive and themed logotype icon, splash and notification icon;
  shortcuts Talk to Oubli, Ask Oubli, Catch me up, My day; a search-bar widget (4×1) that opens Oubli's search and a
  panel widget (4×2) with the last reply and how many approvals wait.
- **Default assistant** (`voice/`): a `VoiceInteractionService` overlay over any app (long-press Home) that starts Oubli's
  voice agent as it opens, the same live conversation as the app's talk key: the picked provider's voice (the
  ElevenLabs voice agent, real-time two-way audio the user can interrupt; Gemini Live for the others), on the voice
  screen. End ends the conversation and closes the overlay; typing sends to the text agent; closing the overlay ends
  the conversation, Open Oubli carries it on in the app, and the lock screen (which closes the overlay,
  `VoiceInteractionSession.onLockscreenShown`'s default) leaves it on. Locked out on a secured lock screen (owner,
  2026-12-05: it was speech-to-text into the text agent, turn by turn, with no voice).
- **Voice with the screen off** (owner, 2026-12-06: Oubli stopped talking when the screen slept): every voice
  conversation, from the talk key, a widget or the overlay and on any provider, holds the microphone in `TalkService`,
  a foreground service of type microphone that `RenRuntime` starts when the conversation starts and stops when it
  ends, as Android allows background audio capture only from one; its "Talking with Oubli" notification's End ends it.
  The app no longer ends a voice conversation when it leaves the screen. A voice conversation in Oubli's pages (ren PR
  #78's `window.electron.voiceAwake`, which keeps a computer awake on the desktop) tells the app over `RenHost`
  (`voice-awake`): it holds the same service, and its tab keeps running while the app is out of view.
- **"Hey Oubli" is out for now** (owner, 2026-12-26, to make the app smaller; it was 13.9 MB of the 35.9 MB 0.5.103): the
  listener, its engine (sherpa-onnx) and keyword model, the switches in Settings and the phone's setup, its notification
  and the lock-screen unlock it asked for all left in one commit, `feat(phone): take Hey Oubli out for now`. Nothing in
  the app listens for it or asks for the microphone for it; `TalkService` holds the microphone for voice conversations
  only. To bring it back, revert that commit, which also restores this section's description of how it works. The
  user's old choice (`hey_ren` in the app's preferences) is left as it was. A smaller engine for it is in the
  project's files (`hey-oubli-small-engine/`, with its build script and how it was made).
- **Notifications** (`service/Notifications.kt`): approvals ("Emrys needs your OK: …", cleared when the app comes to
  the front) and reminders.
- **Reminders** (`device/Reminders.kt`, kept in `reminders.json`): Android's alarms ring them, on time also while the
  phone sleeps (`setExactAndAllowWhileIdle`), once the user allows Alarms & reminders in Settings › What Oubli can use
  (Android's `SCHEDULE_EXACT_ALARM`; an app with Keep Oubli running on has it without). Until then Android may ring them
  up to an hour late, and `reminder_create` tells the agent so. Android drops alarms at a restart, when the user stops
  the app and when they take the access away: the app sets them again at a restart, whenever it starts and when the
  access is given (https://developer.android.com/develop/background-work/services/alarms).
- **Device access**: SMS, contacts, calendar, call log, notification listener (reply in any app), call screening (logs
  incoming calls), and the accessibility "app operator" that reads the screen and taps, types or scrolls.
  - Times are ISO-8601, as the tools' definitions say. Two numbers are the same by Android's dialing rules for the
    country the phone is in (`PhoneNumberUtils.areSamePhoneNumber`; by its network, else its SIM, else its language, as
    Android finds it for its own contacts), and a contact is whoever Android's own search finds
    (`Contactables.CONTENT_FILTER_URI`). A new contact names no account, so Android saves it where the user keeps new
    ones (`ContactsContract.RawContacts.DefaultAccount`). `calendar_list` searches with the calendar's own search
    (`Instances.CONTENT_SEARCH_URI`); an all-day event's times are dates.
  - An accessibility service can't ask Android whether a screen is done changing, so the operator reads and acts once the
    screen has been still for 500 ms, waiting at most 3 s: the defaults of UI Automator's `waitForStable`. Every element
    is listed, with its whole label. A tap or swipe counts once Android reports the gesture finished.
  - `app_open` and `email_draft` start the app when Oubli is on screen or the app operator is on, two of the cases where
    Android lets an app start another, and otherwise leave a notification that starts it. Android also lets the phone's
    assistant (`VoiceInteractionManagerServiceImpl` binds it with the right to); Oubli doesn't use that.
  - An app is on screen from its first activity's `ACTIVITY_RESUMED` until none of its activities is in front, as Android
    counts it (`UsageStats.updateActivity`). An activity leaves with `ACTIVITY_PAUSED`, or with `ACTIVITY_STOPPED` alone
    when its app crashed.

## Remaining work

1. **Live checks on a phone:** a voice conversation, `request_approval` end to end (once the owner attaches the tool),
   each phone tool, the overlay, widgets and notifications.
2. **Image and PDF input:** blocked on the Android SDK (see Status). Don't build an upload path around it.
3. **VM leftovers:** `/opt/emrys/data`, `src/`, `brain.env` and the `emrys-brain:14bcf2b` image stay until the owner
   removes them.
4. **Background tasks:** a callback the owner talks through past its opening line; a session that never started
   still calls with an empty first message. Not checked since the 2026-11-03 config read: `job_dir` on
   both agents. The tasks' folder on the server (`/config/workspace`) belongs to root, so `hooks` can't write it and no
   task starts (2027-01-02).
5. **A stated result no tool returned:** on a phone call the voice agent called a phone tool that can't run there and
   then reported a result anyway (see Calls Emrys places). The prompt is the owner's.
6. **Owner's backlog** (from the approved plan): the ElevenLabs UI chat rebuild (threads, Orb, music players,
   simplified Settings), CloudFS, and triggers and webhooks.
7. **The Strands agents** (plan https://claude.ai/artifact/Ri9R22DZiVUhd2x2oW6CeL): they run on the Gemini API (AI
   Studio, owner, 2026-11-06), NIM, Mistral, Telnyx and xAI. The `gemini` and `search` images are built on the VM
   (`emrys-gemini:1.64.0`, `ren-api:8bae607`) and start once their env files are in `/opt/emrys`: `gemini.env`
   (`GOOGLE_API_KEY`, `NVIDIA_NIM_API_KEY`, `MISTRAL_API_KEY`, `TELNYX_API_KEY`, `XAI_API_KEY`; without `TELNYX_MCP_AUTHORIZATION` oubliai-telnyx
   doesn't load there), `search.env` (`BRAVE_SEARCH_API_KEY`, `BRAVE_ANSWERS_API_KEY`, `NVIDIA_NIM_API_KEY`) and
   `ren.env` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `HF_TOKEN`, `RON_CHAT_PROVIDERS` and Oubli desktop's provider keys).
   `EMRYS_GEMINI_TOKEN` is in `computer.env`, and the app's `geminiToken` (in `android/ren.local.properties`) is the
   same token. Live results are under "The Strands agents live" above; Gemini needs a billed key and NIM another
   model than its default. Next:
   `start_background_task` and `call_as_emrys` for them, and the hub's `/hub/agents/mcp` on the ElevenLabs text and
   voice agents (the owner asked for both agents to be connected; it needs the token as a workspace secret).
8. **Oubli mobile:** the agent panel's chat with a real conversation on a phone (built on Oubli desktop's components
   2026-11-13; with no agent calls allowed, only its page loading was checked); the Glass theme; the robot in Oubli desktop; an
   "Open on desktop" action through the hub; Gemini Live as a Telnyx assistant (Call Control media streaming; ask
   before changing who answers +17608769757).
9. **Telnyx** (PR #13): checked by mypy and offline (the model, its window from the catalogue, the catalogue's filter);
   not run live. It needs `TELNYX_API_KEY` in the VM's `gemini.env` and the `gemini` image rebuilt, then one typed
   conversation from Settings › Agents › Telnyx with a tool call.
10. **Memory:** the `gemini` image is on ren `760df19` and the `ren` image on `52b1060`, which has the same memory code; both keep the brain in Oubli desktop's bucket
    under the signed-in account, so the phone's Strands agents and Oubli's pages share one brain; Oubli's API is its one
    dreamer and every dream waits for the user's approval. Brains the `gemini`
    service kept before 2026-11-20 under the install id stay in `/config/emrys-gemini/storage` and are not merged. Not
    run live: one conversation, one dream and one review from the phone's agents.

## Before launch (checklist)
1. **Release signing:** done 2026-12-18 (Oubli's release key, above). Google Password Manager's list of privileged
   browsers (developer.android.com/identity/sign-in/privileged-apps) is applied for with that key (the owner submits Google's form).
2. **ElevenLabs agents locked down (owner):** as of 2026-10-29 both agents had `enable_auth` off and webhook tools
   that use the owner's ElevenLabs key; public agents can be started by anyone with the agent id.
3. **The workspace VM's service account:** swap the Compute Engine default account for one with no roles.
4. **Secrets hygiene:** rotate the keys that were pasted into chat sessions.
5. **Store compliance (Play Store, if used):** SMS and call-log permissions need a permitted use case; Accessibility
   needs a disclosure. Sideloading avoids this.

## Key documents
- **ElevenLabs Agents:** https://elevenlabs.io/docs/eleven-agents/overview; Kotlin SDK
  https://elevenlabs.io/docs/eleven-agents/libraries/kotlin (source: github.com/elevenlabs/elevenlabs-android, tag
  v0.13.0); WebSocket API https://elevenlabs.io/docs/agents-platform/libraries/web-sockets; index
  https://elevenlabs.io/docs/llms.txt
- **ElevenLabs UI:** https://github.com/elevenlabs/ui
- **Telnyx MCP server:** https://github.com/ImRonAI/OubliTelnyxMCP, live at https://oubli-catolabs.fastmcp.app/mcp
- **Desktop Commander:** https://github.com/wonderwhy-er/DesktopCommanderMCP
- **Design:** `docs/design/OUBLI_DESIGN.md`; Oubli desktop's `tailwind.config.ts`, `src/index.css` and `docs/brand.md`
  (`ImRonAI/TheBrowser`)
- **FastMCP:** https://gofastmcp.com (proxy providers, mounting, transforms); MCP Kotlin SDK
  github.com/modelcontextprotocol/kotlin-sdk (0.16.0)

## History
- **0.5.0, 2026-10-29/30:** Rivet renamed **Emrys** (Welsh "immortal", Merlin's true name; not a legal trademark
  clearance) with no compatibility layer, the Noir redesign, the new robot and the ElevenLabs stage layer, on top of
  upstream 0.4.5. A WebView with `WRAP_CONTENT` height collapses the robot page, so `RobotView` uses `MATCH_PARENT`.
- **2026-10-31:** the brain (Strands harness, gateway, search proxy, email, live calls, approval rules), the gateway
  client and service, brain search, recommended settings and the model picker were deleted; the app talks to the
  agents directly (`9ffab7a`). The computer container was added to the VM (`2810aae`).
- **2026-11-12:** Emrys became **Oubli mobile** (`com.hiron.ren`, with no compatibility layer): Oubli desktop's Ink & Volt
  design, Cato as the robot, a browser with Oubli desktop's search page, and Oubli's hub joining the phone, Oubli desktop
  and the agents over MCP. The Matrix and Orb stage went with the old robot. Built web pages, `node_modules` and
  Playwright results left the repository; Gradle builds the pages.
