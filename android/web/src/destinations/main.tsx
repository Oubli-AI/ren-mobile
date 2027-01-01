/*
 * Oubli desktop's destinations on the phone: ren://discover, ren://squad (Oubli's research tab), ren://execute, ren://documents,
 * ren://calendar, ren://vibe and ren://build, and ren://agent, Oubli's agent panel on a page of its own (the app loads
 * this page with `?tab=` naming one). Each is drawn the way Oubli desktop's App.tsx draws it, by HomePage on that tab or,
 * for Research, Documents, a story's reader and the pages Execute opens, by the page its tab's address names
 * (MainContent in App.tsx), with the sign-in page behind `#signin` and the interests interview behind `#onboarding` or,
 * as App.tsx does, for a signed-in account that hasn't finished it, all under what BrowserLayout lays over Oubli's pages
 * (the agent panel, the music deck; `Shell`). Vibe is Oubli desktop's Vibe page, with the phone's own studio (src/vibe:
 * live music and Oubli's voice) as one more tab of its studio. The app hears which account is signed in (`reportAccount`), for the
 * Context widget; the interview and interest graph follow that account (`useAccountProfileSync`), so one taken on the
 * desktop counts here.
 *
 * ren://welcome (`?tab=welcome`) is the phone's first run, in Oubli desktop's order: a look to choose and the opening
 * show, then the sign-in
 * page on Create account, then the interview; once the account has finished it, or the user goes on as a guest, the page
 * tells the app (`welcome-done`), which goes on to the phone's own setup.
 *
 * On the desktop these live among Oubli's tabs. Here they are one tab of the phone's browser, so Oubli's tab store holds
 * just this page: a web page or a search opened in a new tab opens in a new browser tab (`followTabs`), and a page of
 * Oubli's own (a project, a document, a story, another destination) opens here, as Oubli desktop's openInternalUrl does
 * without Electron.
 */
import { AppMessage, reportAccount } from "../host"
import { phoneOAuth } from "../oauth"
import { Shell, followTabs } from "../shell"
import { applyTheme } from "../theme"
import { Vibe } from "../vibe/Vibe"
import { VibePage } from "@/components/vibe"
import { Smartphone } from "lucide-react"
import "../page.css"
import "@/index.css"
import "../phone.css"
import { StrictMode, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { createRoot } from "react-dom/client"
import { AgentWorkspace } from "@/components/agent-panel/AgentPanel"
import { FirstRunOpening, type Finish } from "@/components/first-run/FirstRunOpening"
import { DESTINATIONS, type Destination } from "@/components/navigation/destinations"
import { AuthPageLayout } from "@/layouts/AuthPageLayout"
import { opening } from "@/lib/grid"
import { applyThemeClasses } from "@/lib/theme"
import { parseResearchUrl, researchUrl } from "@/lib/deep-research-api"
import { documentsLibraryUrl, parseDocumentsLibraryUrl } from "@/lib/project-documents"
import { markIntroSeen } from "@/lib/intro"
import { SIGN_IN_HASH, closeSignIn, markLaunched } from "@/lib/sign-in"
import { DeepResearchPage } from "@/pages/DeepResearchPage"
import { ArticleReaderPage } from "@/pages/ArticleReaderPage"
import { DocumentsPage } from "@/pages/DocumentsPage"
import { HomePage } from "@/pages/HomePage"
import { LibraryPage } from "@/pages/LibraryPage"
import { OnboardingPage } from "@/pages/OnboardingPage"
import { ProjectHomePage } from "@/pages/ProjectHomePage"
import { ProjectsIndexPage } from "@/pages/ProjectsIndexPage"
import { SignInPage } from "@/pages/SignInPage"
import { useAuthStore } from "@/stores/authStore"
import { useFavoritesStore } from "@/stores/favoritesStore"
import { useNavigationStore } from "@/stores/navigationStore"
import { useOnboardingStore } from "@/stores/onboardingStore"
import { useAccountProfileReady, useAccountProfileSync } from "@/stores/accountProfileStore"
import type { HomeTab } from "@/stores/navigationStore"
import { useTabStore } from "@/stores/tabStore"
import { cn } from "@/utils/cn"

/** Home is the app's own page (ren://home); the rest are drawn here. */
const PAGES = DESTINATIONS.filter((it) => it.id !== "home")
const DISCOVER = PAGES.find((it) => it.id === "discover")
if (DISCOVER === undefined) throw new Error("Oubli desktop lists no Discover destination.")

/** Oubli desktop's reader address for a story (`readStoryUrl` in src/lib/articles.ts). */
const READ = "ron://read?"

const asked = new URLSearchParams(window.location.search).get("tab")
/** ren://agent: Oubli's agent panel, the whole page. */
const agent = asked === "agent"
/** ren://welcome: the first run. */
const welcome = asked === "welcome"
const tab: Destination = PAGES.find((it) => it.id === asked) ?? DISCOVER

applyTheme()

/** A destination Oubli's pages open by its address (`ron://build`), drawn here on its tab. */
function destinationOf(url: string): HomeTab | null {
  const id = PAGES.find((it) => url === `ron://${it.id}` && it.id !== "research" && it.id !== "documents" && it.id !== "library")?.id
  return id === undefined || id === "library" ? null : id
}

if (tab.id !== "library") useNavigationStore.getState().setActiveTab(tab.id)
useTabStore.getState().setTabs([], null)
// ren://documents#<page>, a pinned spreadsheet's page: Documents opens on it and its spreadsheet opens at once.
const page = tab.id === "documents" && window.location.hash.length > 1 ? documentsLibraryUrl(window.location.hash.slice(1)) : null
if (page !== null) opening.page = page
useTabStore.getState().createTab(page ?? (tab.id === "documents" ? documentsLibraryUrl() : tab.id === "research" ? researchUrl() : tab.id === "library" ? "ron://library" : "ron://home"), true)
reportAccount()
phoneOAuth()
followTabs((url) => !url.startsWith("ron://search"))
useTabStore.subscribe((state, previous) => {
  const url = state.tabs.find((it) => it.id === state.activeTabId)?.url
  if (url === undefined || url === previous.tabs.find((it) => it.id === previous.activeTabId)?.url) return
  const destination = destinationOf(url)
  if (destination === null) return
  useNavigationStore.getState().setActiveTab(destination)
  useTabStore.getState().updateTab(state.activeTabId ?? "", { url: "ron://home" })
  window.history.replaceState(null, "", `?tab=${destination}`)
})

// The favorites are the app's, the same list its home page shows under the search box.
window.RenHost?.addEventListener("message", ({ data }) => {
  const message = AppMessage.parse(JSON.parse(data))
  if (message.type !== "favorites") return
  useFavoritesStore.setState({ favorites: message.favorites })
  useFavoritesStore.subscribe((state, previous) => {
    if (state.favorites !== previous.favorites) window.RenHost?.postMessage(JSON.stringify({ type: "favorites", favorites: state.favorites }))
  })
})
window.RenHost?.postMessage(JSON.stringify({ type: "favorites" }))

/**
 * The page's scroll area takes focus when it first mounts, so a page that focuses its own field when nothing else holds
 * focus (Squad's prompt) opens without a focused field and keyboard. Stable, so React calls it once, on mount. Focus
 * given by script counts as :focus-visible, so the area drops Oubli's focus ring, which would draw a volt line under the tabs.
 */
const holdFocus = (el: HTMLDivElement | null) => el?.focus({ preventScroll: true })

/** Oubli desktop's destinations side by side as words (Home is the app's page), the one on show underlined and in view. */
function Destinations() {
  const url = useTabStore((state) => state.tabs.find((it) => it.id === state.activeTabId)?.url)
  const activeTab = useNavigationStore((state) => state.activeTab)
  const shown = url === "ron://library" || url === "ron://library/" ? "library" : activeTab
  const current = useRef<HTMLSpanElement>(null)
  // In braces: scrollIntoView returns a promise in newer WebViews, which React would call as the effect's cleanup.
  useEffect(() => {
    void current.current?.scrollIntoView({ block: "nearest", inline: "center" })
  }, [shown])
  const item = "inline-flex h-11 shrink-0 items-center gap-2 border-b-2 text-[14px] font-semibold"
  return (
    <nav aria-label="Destinations" className="overflow-x-auto px-6 pt-2">
      <div className="flex w-max gap-6">
        {DESTINATIONS.map(({ id, label, icon: Icon }) =>
          id === shown ? (
            <span key={id} ref={current} aria-current="page" className={cn(item, "border-ink text-ink dark:border-ink-inverse dark:text-ink-inverse")}>
              <Icon className="h-4 w-4" />
              {label}
            </span>
          ) : (
            <a key={id} href={`ren://${id === "research" ? "squad" : id}`} className={cn(item, "border-transparent text-ink-secondary dark:text-ink-inverse-secondary")}>
              <Icon className="h-4 w-4" />
              {label}
            </a>
          ),
        )}
      </div>
    </nav>
  )
}

/** What App.tsx's MainContent draws for the tab's address. */
function Content() {
  const url = useTabStore((state) => state.tabs.find((it) => it.id === state.activeTabId)?.url)
  const userId = useAuthStore((state) => state.user?.id)
  const shown = useNavigationStore((state) => state.activeTab)
  if (url === "ron://library" || url === "ron://library/") return <LibraryPage key={userId} />
  if (url === "ron://projects" || url === "ron://projects/") return <ProjectsIndexPage key={userId} />
  const project = url?.match(/^ron:\/\/project\/([^/?#]+)(?:\/docs\/([^/?#]+))?\/?$/)
  const projectKey = project?.[1]
  const documentId = project?.[2]
  if (projectKey !== undefined) {
    return documentId === undefined
      ? <ProjectHomePage key={`${userId}:${projectKey}`} projectKey={projectKey} />
      : <ProjectHomePage key={`${userId}:${projectKey}`} projectKey={projectKey} documentId={documentId} />
  }
  if (url?.startsWith(READ)) return <ArticleReaderPage key={url} href={url} />
  const research = parseResearchUrl(url)
  if (research) return <DeepResearchPage key={userId} sessionId={research.sessionId} />
  const documents = parseDocumentsLibraryUrl(url)
  if (documents) return <DocumentsPage key={userId} documentId={documents.documentId} />
  if (shown === "vibe") return <VibePage more={[{ id: "phone", label: "Phone studio", icon: Smartphone, pane: <Vibe /> }]} />
  return <HomePage />
}

/** The looks of the opening, as the app names its themes. */
const THEME = { paper: "light", obsidian: "dark", glass: "glass" } as const

/** The first run: the opening (its look becomes the app's theme), then Create account (or a guest), then the interview, then the app's own setup. */
function Welcome() {
  const [opening, setOpening] = useState(true)
  const [finish, setFinish] = useState<Finish>(() => (document.documentElement.classList.contains("dark") ? "obsidian" : "paper"))
  const [guest, setGuest] = useState(false)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const surveyComplete = useOnboardingStore((state) => state.isComplete)
  useAccountProfileSync()
  const profileReady = useAccountProfileReady()
  const done = !opening && (guest || (isAuthenticated && profileReady && surveyComplete))
  useEffect(() => { if (isAuthenticated) markLaunched() }, [isAuthenticated])
  useEffect(() => { if (done) window.RenHost?.postMessage(JSON.stringify({ type: "welcome-done" })) }, [done])
  const choose = (look: Finish) => {
    setFinish(look)
    applyThemeClasses(THEME[look])
    window.RenHost?.postMessage(JSON.stringify({ type: "set-theme", theme: THEME[look] }))
  }
  // The show goes over the sign-in page and fades into it, as the desktop's gate puts it.
  const show = opening && createPortal(<FirstRunOpening finish={finish} onFinish={choose} onDone={() => { markIntroSeen(); setOpening(false) }} />, document.body)
  if (!isAuthenticated && !guest) {
    return (
      <>
        {show}
        <AuthPageLayout>
          <SignInPage startOnSignUp onContinueAsGuest={() => { markLaunched(); setGuest(true) }} />
        </AuthPageLayout>
      </>
    )
  }
  if (opening) return show
  if (guest || !profileReady || surveyComplete) return null
  return <OnboardingPage />
}

function Page() {
  const [hash, setHash] = useState(window.location.hash)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const surveyComplete = useOnboardingStore((state) => state.isComplete)
  // As App.tsx does: the interview and interest graph follow the account, and the interview waits for them.
  useAccountProfileSync()
  const profileReady = useAccountProfileReady()
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    window.addEventListener("hashchange", update)
    return () => window.removeEventListener("hashchange", update)
  }, [])
  // As App.tsx does: a sign-in while the sign-in page is up returns to the destination.
  useEffect(() => {
    if (!isAuthenticated) return
    markLaunched()
    closeSignIn()
  }, [isAuthenticated])
  if (hash === SIGN_IN_HASH && !isAuthenticated) {
    return (
      <AuthPageLayout>
        <SignInPage onContinueAsGuest={() => { markLaunched(); closeSignIn() }} />
      </AuthPageLayout>
    )
  }
  if (!profileReady) return null
  if ((isAuthenticated && !surveyComplete) || hash === "#onboarding") return <OnboardingPage />
  return (
    <Shell>
      {agent ? (
        <div className="h-full bg-surface-0 dark:bg-surface-900">
          <AgentWorkspace destination="panel" />
        </div>
      ) : (
        <div className="flex h-full flex-col bg-surface-0 dark:bg-surface-900">
          <Destinations />
          {/* The page scrolls here, as BrowserLayout scrolls a tab's content on the desktop: Oubli's body never does. */}
          <div ref={holdFocus} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden outline-none focus-visible:ring-0 focus-visible:ring-offset-0">
            <Content />
          </div>
        </div>
      )}
    </Shell>
  )
}

document.title = agent ? "Agent" : tab.label

const root = document.getElementById("root")
if (root === null) throw new Error("The page has no root element.")

createRoot(root).render(
  <StrictMode>
    {welcome ? <Welcome /> : <Page />}
  </StrictMode>,
)
