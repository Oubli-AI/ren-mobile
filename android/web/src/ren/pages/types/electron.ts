/**
 * Electron Types
 * TypeScript types for Electron API exposed to renderer process
 */

import type { InterestAction, InterestMenuPayload } from '@/lib/interest-menu'
import type { SplitDropZone, SplitPaneSlot, SplitState } from '@/lib/tab-split'
import type { QuickAgentRequest } from '@/lib/quick-agent'

// ============================================
// Browser API Types
// ============================================

export type ChromeShortcut = 'ask-ron' | 'search' | 'toggle-sidebar' | 'focus-url' | 'new-tab'
export interface ChromeShortcutEvent { shortcut: ChromeShortcut; selectionText?: string; sourceUrl?: string }

export interface TakeoverBreadcrumb {
  url: string
  title: string
  at: number
}

export interface TakeoverStatePayload {
  success?: boolean
  active: boolean
  url: string
  title: string
  breadcrumbs: TakeoverBreadcrumb[]
}

export interface BrowserAPI {
  navigate: (url: string) => Promise<{ success: boolean; url?: string; isExternal?: boolean }>
  search: (query: string, level?: string) => Promise<{ success: boolean; url?: string }>
  goBack: () => Promise<{ success: boolean }>
  goForward: () => Promise<{ success: boolean }>
  reload: () => Promise<{ success: boolean }>
  getUrl: () => Promise<string>
  screenshot: () => Promise<string>
  canGoBack: () => Promise<boolean>
  canGoForward: () => Promise<boolean>
  setPanelOpen: (isOpen: boolean) => void
  setSideInset?: (width: number) => void
  setShellMounted?: (mounted: boolean) => Promise<{ success: boolean }>
  setAgentCursor: (point: { x: number; y: number } | null) => void
  setTakeover: (active: boolean) => Promise<TakeoverStatePayload>
  getTakeover: () => Promise<TakeoverStatePayload>
  onTakeoverChanged: (callback: (state: TakeoverStatePayload) => void) => () => void
  setDrawerHeight: (height: number) => void
  setChromeHeight: (height: number) => void
  setSidebarWidth: (width: number) => void
  /** ⌘J Ask Ron, ⌘K Search, ⌘\\ sidebar, ⌘L address bar — delivered even while a website has focus. */
  onChromeShortcut: (callback: (data: ChromeShortcutEvent) => void) => () => void
  setInterestMenu: (payload: InterestMenuPayload) => void
  setInterestInset: (width: number) => void
  onInterestAction: (callback: (action: InterestAction) => void) => () => void
  /** "Add to Ron context" chosen in a page's context menu. */
  onContextAdd?: (callback: (payload: ContextAddPayload) => void) => () => void
  /** Native repair surface: mirror the current investigation (`null` hides it). */
  setRepairSurface: (state: { repair: unknown; notification?: { title: string; body: string } | null }) => void
  /** Decisions the user took on the native surface; the shell performs them against the API. */
  onRepairAction: (callback: (action: { type: 'approve' | 'decline' | 'cancel' | 'rollback' | 'open' | 'dismiss'; rev: string }) => void) => () => void
  /** Native ContextSurface: persistent full-shell Context Widget above external websites. */
  setContextSurface?: (state: unknown) => void
  replyContextSurfaceAction?: (requestId: string, result: unknown) => void
  onContextSurfaceAction?: (callback: (envelope: { requestId: string; payload: unknown }) => void) => () => void
  onContextSurfaceSendToIssue?: (callback: (envelope: { requestId: string; payload: unknown }) => void) => () => void
  onContextSurfaceOpenSignIn?: (callback: () => void) => () => void
  getPanelContext: () => Promise<any>
  setPanelMode: (mode: 'narrow' | 'wide' | 'fullscreen') => Promise<void>
  onPanelModeChanged: (callback: (data: { mode: 'narrow' | 'wide' | 'fullscreen'; width: number }) => void) => () => void
  
  // Event listeners for browser state
  onUrlChanged: (callback: (url: string) => void) => () => void
  onNavigationComplete: (callback: (url: string) => void) => () => void
  onNavigationError: (callback: (error: { errorCode: number; errorDescription: string; url: string }) => void) => () => void
  onExternalMode: (callback: (isExternal: boolean) => void) => () => void
  onAskRon: (callback: (data: { selectionText: string; sourceUrl: string; x?: number; y?: number; mode?: 'text' | 'voice' }) => void) => () => void
}

  // ============================================
  // Electron Window Interface
  // ============================================

export type TabSummary = {
  id: string
  url: string
  title: string
  favicon?: string
  isActive: boolean
  /** The person's tab ('user') or one of Oubli's own ('agent'). */
  owner?: 'user' | 'agent'
  /** The tab Oubli works on, the one shown beside the person's while they watch, and whether its page is loading. */
  isAgentCurrent?: boolean
  isWatched?: boolean
  isLoading?: boolean
  isDisplayed?: boolean
  isSplitDetached?: boolean
  splitPane?: SplitPaneSlot | null
}
export type TabContext = {
  id: string
  url: string
  title: string
  favicon?: string
  isExternal: boolean
  dom?: { html: string; text: string; metas: Array<{ name: string; content: string }>; localStorage: Record<string, string | null>; sessionStorage: Record<string, string | null> }
  cookies?: Array<{ name: string; value: string; domain?: string; path?: string }>
  screenshot?: string // base64 PNG
}

export interface ElectronWindow {
  electron: {
    // Window Controls
    minimizeWindow: () => void
    maximizeWindow: () => void
    closeWindow: () => void

    // Theme Management
    getTheme: () => Promise<'light' | 'dark' | 'glass' | 'system'>
    setTheme: (theme: 'light' | 'dark' | 'glass' | 'system') => Promise<void>

    // Oubli as the system's web browser (http and https); true once it is the default
    defaultBrowser: {
      get: () => Promise<boolean>
      set: () => Promise<boolean>
    }

    // Deep Links
    onDeepLink: (callback: (url: string) => void) => () => void

    // The shortcut's prompt window (Control+Shift+Space) and the main window's Agent Panel that answers it
    quickAgent?: {
      send: (request: QuickAgentRequest) => Promise<void>
      hide: () => void
      onShown: (callback: () => void) => () => void
      onSend: (callback: (request: unknown) => void) => () => void
    }

    // Supabase OAuth (loopback redirect; the provider page opens as a Ron tab)
    auth: {
      oauthRedirect: () => Promise<string>
    }

    // Browser Navigation
    browser: BrowserAPI

    // The ElevenLabs agents' browser_* client tools, run on this window's tabs
    agentBrowser?: {
      run: (name: string, parameters: unknown) => Promise<string>
    }

    // Keeps the computer from sleeping while a voice conversation is on
    voiceAwake?: (on: boolean) => void

    // Event listeners for browser state
    onUrlChanged: (callback: (url: string) => void) => () => void
    onNavigationComplete: (callback: (url: string) => void) => () => void
    onNavigationError: (callback: (error: { errorCode: number; errorDescription: string; url: string }) => void) => () => void

    // Tab Management
    tabs: {
      create: (url?: string, clientTabId?: string) => Promise<{ tabId: string; url: string }>
      close: (tabId: string) => Promise<{ success: boolean }>
      switch: (tabId: string) => Promise<{ success: boolean }>
      list: () => Promise<TabSummary[]>
      split?: (tabId: string, zone: SplitDropZone, source?: 'strip' | 'pane') => Promise<{ success: boolean; split: SplitState }>
      unsplit?: (tabId?: string, all?: boolean) => Promise<{ success: boolean; split: SplitState }>
      getSplit?: () => Promise<SplitState>
      onSplitUpdated?: (callback: (split: SplitState) => void) => () => void
      navigateTab?: (tabId: string, url: string) => Promise<{ success: boolean; url?: string; isExternal?: boolean }>
      previewSplitDrop?: (zone: SplitDropZone | null) => void
      /** Watch Oubli: show Oubli's tab `tabId` beside the person's; `null` stops watching. */
      watchAgent?: (tabId: string | null) => Promise<boolean>
      getContext: (tabId: string) => Promise<{ success: boolean; context?: TabContext; error?: string }>
      onUpdated: (callback: (tabs: TabSummary[]) => void) => () => void
    }

    // Navigation
    navigation: {
      navigate: (url: string) => Promise<{ success: boolean }>
      goBack: () => Promise<{ success: boolean }>
      goForward: () => Promise<{ success: boolean }>
      reload: () => Promise<{ success: boolean }>
    }

    // Screen share picker (electron/main.ts `pickScreenShareSource`, drawn by ScreenSharePicker)
    screenShare?: {
      onChoose: (callback: (request: ScreenShareRequest) => void) => () => void
      choose: (requestId: string, sourceId: string | null) => void
    }

    media?: {
      ensureAccess: (kind: 'microphone' | 'camera') => Promise<{ status: string; granted: boolean }>
      openSettings: (kind: 'microphone' | 'camera') => Promise<boolean>
    }

    mcpApps?: {
      sandboxOrigin: () => Promise<string>
    }

    secrets?: {
      get: (key: string) => Promise<string | null>
      set: (key: string, value: string) => Promise<boolean>
      remove: (key: string) => Promise<boolean>
    }
  }
}

declare global {
  interface Window {
    electron: ElectronWindow['electron']
  }
}

/** One screen or window `desktopCapturer` lists, with its thumbnail and app icon as data URLs ('' when absent). */
export interface ScreenShareSource { id: string; name: string; kind: 'screen' | 'window'; thumbnail: string; icon: string }

/** The main process asks the shell to pick what to share; `backdrop` is a still of the hidden page view, in CSS pixels. */
export interface ScreenShareRequest {
  requestId: string
  sources: ScreenShareSource[]
  backdrop: { image: string; x: number; y: number; width: number; height: number } | null
}

/** Payload of the page context menu's "Add to Ron context" (electron/main.ts `sendContextAdd`). */
export interface ContextAddPayload {
  kind: 'selection' | 'link' | 'image' | 'video' | 'screenshot'
  title: string
  url: string
  text?: string
}
