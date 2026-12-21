import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Hammer,
  Heart,
  MonitorPlay,
  Play,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  Artifact,
  ArtifactAction,
  ArtifactActions,
  ArtifactContent,
  ArtifactDescription,
  ArtifactHeader,
  ArtifactTitle,
} from '@/components/ai-elements/artifact'
import {
  AudioPlayer,
  AudioPlayerControlBar,
  AudioPlayerDurationDisplay,
  AudioPlayerElement,
  AudioPlayerMuteButton,
  AudioPlayerPlayButton,
  AudioPlayerTimeDisplay,
  AudioPlayerTimeRange,
} from '@/components/ai-elements/audio-player'
import { Image } from '@/components/ai-elements/image'
import { Marker } from '@/components/brand'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { navigateTabByIdOrActive, useTabPane } from '@/context/TabPaneContext'
import { API_BASE_URL } from '@/lib/api-base'
import { APPLICATIONS_CHANGED } from '@/lib/context-api'
import { panelSessionKey } from '@/lib/panel-chat'
import { useAuthStore } from '@/stores/authStore'
import { useTabStore } from '@/stores/tabStore'
import { cn } from '@/utils/cn'

type LibraryKind = 'mobile_app' | 'web_app' | 'game' | 'website' | 'image' | 'video' | 'audio'
type LibraryFilter = 'all' | LibraryKind | 'favorites'

interface LibraryItem {
  id: string
  kind: LibraryKind
  title: string
  description: string
  prompt: string
  source: string
  provider: string
  favorite: boolean
  featured: boolean
  blob_file: string
  duration_seconds: number | null
  external_url: string
  package_name: string
  version_name: string
  workspace_session_id: string
  tags: string[]
  blob_url: string | null
  site_url: string | null
  apk_url: string | null
}

const FILTERS: readonly { id: LibraryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'mobile_app', label: 'Mobile Apps' },
  { id: 'web_app', label: 'Web Apps' },
  { id: 'game', label: 'Games' },
  { id: 'website', label: 'Websites' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
  { id: 'favorites', label: 'Favorites' },
]

const LABELS: Record<LibraryKind, string> = {
  mobile_app: 'Mobile App',
  web_app: 'Web App',
  game: 'Game',
  website: 'Website',
  image: 'Image',
  video: 'Video',
  audio: 'Audio',
}

const DESKTOP_URL =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.['VITE_CLOUD_DESKTOP_URL']?.trim() ||
  'https://desktop.216-225-199-26.sslip.io'

const apiUrl = (path: string) => `${API_BASE_URL.replace(/\/+$/, '')}${path}`

function resolveUrl(url?: string | null): string | null {
  const trimmed = (url ?? '').trim()
  if (!trimmed) return null
  return trimmed.startsWith('/') ? apiUrl(trimmed) : trimmed
}

function openTab(url: string) {
  const id = useTabStore.getState().createTab(url, true)
  void window.electron?.tabs.create(url, id).then(() => window.electron?.tabs.switch(id)).catch(() => undefined)
}

function openSplit(url: string) {
  const id = useTabStore.getState().createTab(url, false)
  void (async () => {
    try {
      await window.electron?.tabs.create(url, id)
      if (window.electron?.tabs.split) {
        await window.electron.tabs.split(id, 'right', 'strip')
        return
      }
    } catch {
      // Fall back to local split state when running outside Electron.
    }
    useTabStore.getState().splitTabLocal(id, 'right', 'strip')
  })()
}

function parseRoute(url?: string): { filter: LibraryFilter; query: string } {
  if (!url?.toLowerCase().startsWith('ron://library')) return { filter: 'all', query: '' }
  const params = new URLSearchParams((url.split('?')[1] ?? '').split('#')[0] ?? '')
  const rawFilter = (params.get('filter') ?? params.get('kind') ?? 'all').toLowerCase()
  const filter = FILTERS.find((item) => item.id === rawFilter)?.id ?? 'all'
  return { filter, query: (params.get('q') ?? '').trim() }
}

function formatClock(seconds?: number | null): string {
  if (!seconds || seconds < 0) return '0:00'
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`
}

function LibraryContent({ url }: { url?: string | undefined }) {
  const { tabId } = useTabPane()
  const rawUid = useAuthStore((s) => s.user?.id || 'default')
  const uid = /^[A-Za-z0-9][A-Za-z0-9_:.-]*$/.test(rawUid) && rawUid.length <= 128 ? rawUid : 'default'
  const [filter, setFilter] = useState<LibraryFilter>(() => parseRoute(url).filter)
  const [query, setQuery] = useState(() => parseRoute(url).query)
  useEffect(() => {
    const parsed = parseRoute(url)
    setFilter(parsed.filter)
    setQuery(parsed.query)
  }, [url])

  const [items, setItems] = useState<LibraryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lightbox, setLightbox] = useState<LibraryItem | null>(null)
  const [phoneFallback, setPhoneFallback] = useState<{ item: LibraryItem; msg: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [notices, setNotices] = useState<Record<string, string>>({})

  const reload = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(
        apiUrl(`/library/items?user_id=${encodeURIComponent(uid)}`),
        signal ? { credentials: 'include', signal } : { credentials: 'include' },
      )
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`.trim())
      const payload = (await res.json()) as { items?: LibraryItem[] }
      setItems(payload.items ?? [])
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'Library unavailable')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [uid])

  useEffect(() => {
    const controller = new AbortController()
    void reload(controller.signal)
    return () => controller.abort()
  }, [reload])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((item) => {
      const matchesFilter = filter === 'all' ? true : filter === 'favorites' ? item.favorite : item.kind === filter
      if (!matchesFilter) return false
      if (!q) return true
      return [item.title, item.description, item.prompt, item.package_name, ...(item.tags ?? [])].some((value) =>
        value?.toLowerCase().includes(q),
      )
    })
  }, [items, filter, query])

  const apps = useMemo(
    () => filtered.filter((item) => ['mobile_app', 'web_app', 'game', 'website'].includes(item.kind)),
    [filtered],
  )
  const audios = useMemo(() => filtered.filter((item) => item.kind === 'audio'), [filtered])
  const visuals = useMemo(() => filtered.filter((item) => item.kind === 'image' || item.kind === 'video'), [filtered])

  const onFavorite = async (item: LibraryItem) => {
    const favorite = !item.favorite
    setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, favorite } : entry)))
    const res = await fetch(apiUrl(`/library/items/${encodeURIComponent(item.id)}`), {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: uid, favorite }),
    }).catch(() => null)
    if (!res?.ok) {
      setItems((prev) => prev.map((entry) => (entry.id === item.id ? item : entry)))
    }
  }

  const onDelete = async (item: LibraryItem) => {
    const prev = items
    setItems((list) => list.filter((entry) => entry.id !== item.id))
    const res = await fetch(
      apiUrl(`/library/items/${encodeURIComponent(item.id)}?user_id=${encodeURIComponent(uid)}`),
      { method: 'DELETE', credentials: 'include' },
    ).catch(() => null)
    if (res?.ok) {
      window.dispatchEvent(new Event(APPLICATIONS_CHANGED))
    } else {
      setItems(prev)
    }
  }

  const onSendToPhone = async (item: LibraryItem) => {
    setSendingId(item.id)
    try {
      const res = await fetch(apiUrl(`/library/items/${encodeURIComponent(item.id)}/send-to-phone`), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: uid }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { detail?: string }
        throw new Error(body.detail || 'Phone hub offline')
      }
      setNotices((prev) => ({ ...prev, [item.id]: 'Sent to your phone.' }))
    } catch (cause) {
      setPhoneFallback({ item, msg: cause instanceof Error ? cause.message : 'Phone hub offline' })
    } finally {
      setSendingId(null)
    }
  }

  const onEditInBuild = (item: LibraryItem) => {
    if (item.workspace_session_id?.trim()) {
      try {
        localStorage.setItem(panelSessionKey(uid, 'build'), item.workspace_session_id.trim())
      } catch {
        // Ignore storage errors.
      }
    }
    navigateTabByIdOrActive(tabId, 'ron://build')
  }

  const onUploadFile = (file: File) => {
    const body = new FormData()
    body.append('file', file, file.name)
    body.append('user_id', uid)
    const kind: LibraryKind = file.name.toLowerCase().endsWith('.apk')
      ? 'mobile_app'
      : file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
          ? 'audio'
          : 'image'
    body.append('kind', kind)
    void fetch(apiUrl('/library/upload'), { method: 'POST', credentials: 'include', body })
      .then(async (res) => {
        if (!res.ok) throw new Error('Upload failed')
        const { item } = (await res.json()) as { item: LibraryItem }
        setItems((prev) => [item, ...prev.filter((entry) => entry.id !== item.id)])
        window.dispatchEvent(new Event(APPLICATIONS_CHANGED))
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Upload failed'))
  }

  const lightboxSrc = lightbox ? resolveUrl(lightbox.blob_url || lightbox.external_url) : null
  const fallbackApk = phoneFallback
    ? (resolveUrl(phoneFallback.item.apk_url || phoneFallback.item.blob_url) ??
      apiUrl(`/library/items/${encodeURIComponent(phoneFallback.item.id)}/blob?user_id=${encodeURIComponent(uid)}`))
    : ''

  return (
    <main className="mx-auto max-w-7xl px-6 pb-24 pt-10 sm:px-10">
      <header className="mb-8 border-b border-surface-200 pb-7 dark:border-surface-800">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <span className="tag-label tag-label-slash">Library</span>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="outline" onClick={() => openTab(DESKTOP_URL)}>
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <MonitorPlay />
              Cloud Desktop (24/7)
            </Button>
            <Button size="icon-sm" variant="outline" onClick={() => openSplit(DESKTOP_URL)} aria-label="Open Cloud Desktop in Split View">
              <Columns2 />
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="font-display text-display-md font-medium tracking-[-0.035em] text-ink sm:text-display-lg dark:text-ink-inverse">
              Everything Oubli <Marker>made</Marker>.
            </h1>
            <p className="mt-3 max-w-xl text-[15px] text-ink-secondary dark:text-ink-inverse-secondary">
              Apps, arcade games, sites, images, video, and music — ready to launch, split, or send to your phone.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild>
              <label className="cursor-pointer">
                <Upload />
                Upload
                <input
                  type="file"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) onUploadFile(file)
                  }}
                />
              </label>
            </Button>
            <Button variant="outline" onClick={() => void reload()} disabled={loading}>
              <RefreshCw className={cn(loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>
        <div className="mt-7 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div role="tablist" className="flex flex-wrap gap-1.5">
            {FILTERS.map((entry) => (
              <Button
                key={entry.id}
                size="sm"
                variant={filter === entry.id ? 'default' : 'secondary'}
                role="tab"
                aria-selected={filter === entry.id}
                onClick={() => setFilter(entry.id)}
                className="rounded-full"
              >
                {entry.label}
              </Button>
            ))}
          </div>
          <label className="ron-field flex h-9 w-full items-center gap-2 rounded-xl border border-surface-200 bg-surface-0 px-3 lg:w-72 dark:border-surface-800 dark:bg-surface-850">
            <Search className="h-3.5 w-3.5 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search Library…"
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear">
                <X className="h-3.5 w-3.5 text-ink-muted" />
              </button>
            )}
          </label>
        </div>
      </header>

      {error && (
        <p role="alert" className="mb-6 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-[13px] text-destructive">
          {error}
        </p>
      )}
      {!loading && filtered.length === 0 && (
        <p className="rounded-xl border border-dashed py-14 text-center text-sm text-muted-foreground">
          {items.length === 0 ? 'Your Oubli Library is ready.' : 'No items match this filter.'}
        </p>
      )}

      {apps.length > 0 && (
        <section className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {apps.map((item) => {
            const launchUrl = resolveUrl(item.site_url || item.external_url || item.blob_url)
            const canEdit = Boolean(item.workspace_session_id?.trim())
            return (
              <Artifact key={item.id}>
                <ArtifactHeader>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary">{LABELS[item.kind]}</Badge>
                      {item.version_name && <Badge variant="outline">v{item.version_name.replace(/^v/i, '')}</Badge>}
                      {item.featured && <Badge>Featured</Badge>}
                    </div>
                    <ArtifactTitle className="truncate">{item.title}</ArtifactTitle>
                    {(item.description || item.prompt) && (
                      <ArtifactDescription className="line-clamp-2">{item.description || item.prompt}</ArtifactDescription>
                    )}
                    {notices[item.id] && (
                      <p role="status" className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        {notices[item.id]}
                      </p>
                    )}
                  </div>
                  <ArtifactActions>
                    <ArtifactAction icon={Heart} label="Favorite" onClick={() => void onFavorite(item)} className={cn(item.favorite && 'text-volt')} />
                    <ArtifactAction icon={Trash2} label="Delete" onClick={() => void onDelete(item)} />
                  </ArtifactActions>
                </ArtifactHeader>
                <ArtifactContent className="flex flex-wrap gap-1.5 pt-2">
                  {item.kind === 'mobile_app' ? (
                    <Button size="sm" disabled={sendingId === item.id} onClick={() => void onSendToPhone(item)}>
                      <Smartphone />
                      {sendingId === item.id ? 'Sending…' : 'Send to Phone'}
                    </Button>
                  ) : (
                    launchUrl && (
                      <>
                        <Button size="sm" onClick={() => openTab(launchUrl)}>
                          {item.kind === 'game' ? <Play /> : <ExternalLink />}
                          {item.kind === 'game' ? 'Play' : 'Launch'}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openSplit(launchUrl)}>
                          <Columns2 />
                          Split
                        </Button>
                      </>
                    )
                  )}
                  {canEdit && (
                    <Button size="sm" variant="outline" onClick={() => onEditInBuild(item)}>
                      <Hammer />
                      Edit in Build
                    </Button>
                  )}
                </ArtifactContent>
              </Artifact>
            )
          })}
        </section>
      )}

      {audios.length > 0 && (
        <section className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-2">
          {audios.map((item) => {
            const src = resolveUrl(item.blob_url || item.external_url)
            return (
              <Artifact key={item.id}>
                <ArtifactHeader>
                  <div className="min-w-0">
                    <ArtifactTitle className="truncate">{item.title}</ArtifactTitle>
                    <ArtifactDescription>{item.provider || item.source}</ArtifactDescription>
                  </div>
                  <ArtifactActions>
                    <ArtifactAction icon={Heart} label="Favorite" onClick={() => void onFavorite(item)} className={cn(item.favorite && 'text-volt')} />
                    {!item.id.startsWith('song-') && (
                      <ArtifactAction icon={Trash2} label="Delete" onClick={() => void onDelete(item)} />
                    )}
                  </ArtifactActions>
                </ArtifactHeader>
                {src && (
                  <ArtifactContent>
                    <AudioPlayer className="w-full">
                      <AudioPlayerElement src={src} />
                      <AudioPlayerControlBar className="w-full">
                        <AudioPlayerPlayButton />
                        <AudioPlayerTimeDisplay />
                        <AudioPlayerTimeRange />
                        <AudioPlayerDurationDisplay />
                        <AudioPlayerMuteButton />
                      </AudioPlayerControlBar>
                    </AudioPlayer>
                  </ArtifactContent>
                )}
              </Artifact>
            )
          })}
        </section>
      )}

      {visuals.length > 0 && (
        <section className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          {visuals.map((item) => {
            const src = resolveUrl(item.blob_url || item.external_url)
            return (
              <Artifact key={item.id} className="mb-4 break-inside-avoid">
                <button
                  type="button"
                  onClick={() => setLightbox(item)}
                  className="relative block w-full text-left"
                  onMouseEnter={(event) => {
                    const video = event.currentTarget.querySelector('video')
                    if (video) void video.play().catch(() => undefined)
                  }}
                  onMouseLeave={(event) => {
                    const video = event.currentTarget.querySelector('video')
                    if (video) {
                      video.pause()
                      video.currentTime = 0
                    }
                  }}
                >
                  {src &&
                    (item.kind === 'video' ? (
                      <video src={src} muted loop playsInline preload="metadata" className="max-h-[340px] w-full object-cover" />
                    ) : (
                      <Image src={src} alt={item.title} className="max-h-[360px] w-full rounded-none object-cover" />
                    ))}
                  {item.kind === 'video' && (
                    <Badge variant="secondary" className="absolute bottom-2 left-2">
                      {item.duration_seconds ? formatClock(item.duration_seconds) : 'VIDEO'}
                    </Badge>
                  )}
                </button>
                <ArtifactHeader className="py-2">
                  <ArtifactTitle className="truncate">{item.title}</ArtifactTitle>
                  <ArtifactActions>
                    <ArtifactAction icon={Heart} label="Favorite" onClick={() => void onFavorite(item)} className={cn(item.favorite && 'text-volt')} />
                    <ArtifactAction icon={Trash2} label="Delete" onClick={() => void onDelete(item)} />
                  </ArtifactActions>
                </ArtifactHeader>
              </Artifact>
            )
          })}
        </section>
      )}

      <Dialog open={Boolean(lightbox)} onOpenChange={(open) => !open && setLightbox(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{lightbox?.title}</DialogTitle>
            {lightbox?.description && <DialogDescription>{lightbox.description}</DialogDescription>}
          </DialogHeader>
          {lightboxSrc &&
            (lightbox?.kind === 'video' ? (
              <video src={lightboxSrc} controls autoPlay playsInline className="max-h-[65vh] w-full rounded-lg bg-black object-contain" />
            ) : (
              <Image src={lightboxSrc} alt={lightbox?.title} className="mx-auto max-h-[65vh] object-contain" />
            ))}
          {lightboxSrc && (
            <DialogFooter>
              <Button asChild variant="outline" size="sm">
                <a href={lightboxSrc} download={lightbox?.blob_file || lightbox?.title}>
                  <Download />
                  Download
                </a>
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(phoneFallback)} onOpenChange={(open) => !open && setPhoneFallback(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{phoneFallback?.item.title}</DialogTitle>
            <DialogDescription>{phoneFallback?.msg}. Direct APK install link:</DialogDescription>
          </DialogHeader>
          <p className="truncate rounded-md bg-muted px-3 py-2 font-mono text-xs">{fallbackApk}</p>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(fallbackApk)
                setCopied(true)
                setTimeout(() => setCopied(false), 1800)
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
            <Button asChild size="sm">
              <a href={fallbackApk} download={phoneFallback?.item.blob_file || `${phoneFallback?.item.id}.apk`}>
                <Download />
                Download APK
              </a>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}

export function LibraryPage({ url }: { url?: string | undefined }) {
  return (
    <div className="h-full overflow-auto bg-surface-0 text-ink dark:bg-surface-900 dark:text-ink-inverse">
      <ErrorBoundary componentName="LibraryPage">
        <LibraryContent url={url} />
      </ErrorBoundary>
    </div>
  )
}

export default LibraryPage
