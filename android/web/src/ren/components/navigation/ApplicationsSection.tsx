/**
 * Applications — the web and Android apps built for the signed-in account (`GET /context/applications`),
 * pinned spreadsheets (`pinPage`), and the Cloud Desktop (24/7) launcher.
 */
import { useEffect, useState } from 'react'
import { MonitorPlay, Smartphone, X } from 'lucide-react'
import { API_BASE_URL } from '@/lib/api-base'
import { APPLICATIONS_CHANGED, type Application } from '@/lib/context-api'
import { opening } from '@/lib/grid'
import { isGuestUserId } from '@/lib/sign-in'
import { useAuthStore } from '@/stores/authStore'
import { faviconFor } from '@/stores/favoritesStore'
import { useTabStore } from '@/stores/tabStore'

const REFRESH_MS = 60_000
const CLOUD_DESKTOP_URL =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.['VITE_CLOUD_DESKTOP_URL']?.trim() ||
  'https://desktop.216-225-199-26.sslip.io'

function openTab(url: string) {
  const id = useTabStore.getState().createTab(url, true)
  void window.electron?.tabs.create(url, id).then(() => window.electron?.tabs.switch(id)).catch(() => undefined)
}

/** `/context/applications<path>` for the account: the list, one app (`/<id>`) or an Android app's APK (`/<id>/apk`). */
export function applicationsUrl(path: string, userId: string): string {
  return `${API_BASE_URL.replace(/\/$/, '')}/context/applications${path}?user_id=${encodeURIComponent(userId)}`
}

/** The app's icon, then its site's favicon, then its initial on volt. */
export function AppIcon({ application }: { application: Application }) {
  const sources = [application.icon, application.kind === 'web' ? faviconFor(application.location) : ''].filter((s): s is string => Boolean(s))
  const [failed, setFailed] = useState(0)
  const source = sources[failed]
  if (!source) {
    return <span aria-hidden className="flex h-full w-full items-center justify-center bg-volt font-display text-[17px] font-medium text-white dark:text-ink">
      {application.name.trim().charAt(0).toUpperCase() || '·'}
    </span>
  }
  return <img src={source} alt="" draggable={false} onError={() => setFailed(failed + 1)} className="h-full w-full object-cover" />
}

export function ApplicationsSection({ label }: { label: React.ReactNode }) {
  const userId = useAuthStore((state) => state.isAuthenticated ? state.user?.id ?? '' : '')
  const [applications, setApplications] = useState<Application[]>([])

  useEffect(() => {
    if (!userId || isGuestUserId(userId)) {
      setApplications([])
      return
    }
    const controller = new AbortController()
    const load = async () => {
      try {
        const response = await fetch(applicationsUrl('', userId), { credentials: 'include', signal: controller.signal })
        if (response.ok) setApplications((await response.json() as { applications: Application[] }).applications)
      } catch (error) {
        if (!controller.signal.aborted) console.warn('[Applications] list failed', error)
      }
    }
    void load()
    const timer = window.setInterval(() => { void load() }, REFRESH_MS)
    window.addEventListener('focus', load)
    window.addEventListener(APPLICATIONS_CHANGED, load)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', load)
      window.removeEventListener(APPLICATIONS_CHANGED, load)
    }
  }, [userId])

  const remove = async (application: Application) => {
    const response = await fetch(applicationsUrl(`/${encodeURIComponent(application.id)}`, userId), { credentials: 'include', method: 'DELETE' })
    if (response.ok) setApplications((await response.json() as { applications: Application[] }).applications)
  }

  const launch = async (application: Application) => {
    const base = API_BASE_URL.replace(/\/$/, '')
    if (application.kind === 'android') {
      const res = await fetch(`${base}/library/items/${encodeURIComponent(application.id)}/send-to-phone`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId }),
      }).catch(() => null)
      if (!res?.ok) openTab(`ron://library?filter=mobile_app&q=${encodeURIComponent(application.name)}`)
      return
    }
    const target = application.location.startsWith('/') ? `${base}${application.location}` : application.location
    opening.page = target
    openTab(target)
  }

  return (
    <nav aria-label="Applications" className="no-drag">
      {label}
      <div className="mb-1.5 px-1">
        <button
          type="button"
          onClick={() => openTab(CLOUD_DESKTOP_URL)}
          title={`Watch or Take Over Cloud Desktop (${CLOUD_DESKTOP_URL})`}
          className="flex w-full items-center gap-2 rounded-lg border border-surface-200 bg-surface-0/80 px-2.5 py-1.5 text-left text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.04] dark:border-surface-800 dark:bg-surface-850/70 dark:text-ink-inverse dark:hover:bg-ink-inverse/[0.06]"
        >
          <MonitorPlay className="h-3.5 w-3.5 shrink-0 text-ink-muted dark:text-ink-inverse-muted" />
          <span className="truncate">Cloud Desktop (24/7)</span>
        </button>
      </div>
      {applications.length > 0 && (
        <ul className="grid grid-cols-4 gap-1 px-1">
          {applications.map((application) => (
            <li key={application.id} className="group relative">
              <button
                type="button"
                onClick={() => void launch(application)}
                title={application.description ? `${application.name}\n${application.description}` : application.name}
                className="flex w-full flex-col items-center gap-1.5 rounded-xl px-1 py-2 transition-colors duration-150 ease-out hover:bg-ink/[0.06] focus-visible:ring-offset-0 dark:hover:bg-ink-inverse/[0.07]"
              >
                <span className="relative h-10 w-10 overflow-hidden rounded-[12px] border border-surface-200 bg-white dark:border-surface-800 dark:bg-surface-900">
                  <AppIcon application={application} />
                  {application.kind === 'android' && (
                    <Smartphone aria-hidden className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded bg-ink/85 p-0.5 text-white dark:bg-surface-950 dark:text-volt" />
                  )}
                </span>
                <span className="w-full truncate text-center text-[11px] leading-tight text-ink-secondary dark:text-ink-inverse-secondary">{application.name}</span>
              </button>
              <button
                type="button"
                onClick={() => { void remove(application) }}
                aria-label={`Remove ${application.name} from Applications`}
                className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-md bg-surface-100 text-ink-muted opacity-0 transition-opacity duration-150 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 dark:bg-surface-850 dark:text-ink-inverse-muted dark:hover:text-ink-inverse"
              >
                <X className="h-3 w-3" strokeWidth={2.25} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  )
}
