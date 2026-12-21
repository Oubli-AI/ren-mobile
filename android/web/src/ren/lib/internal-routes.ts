/**
 * Pure URL ↔ internal Oubli destination mapping.
 *
 * Every Oubli destination owns its own `ron://` URL so tabs stay independent: adding a new tab
 * (`ron://home`) always opens the Home search page regardless of what other tabs are showing.
 */
export type RenDestination =
  | 'home'
  | 'discover'
  | 'execute'
  | 'documents'
  | 'calendar'
  | 'vibe'
  | 'build'
  | 'research'
  | 'library'

export function urlForDestination(destination: RenDestination): string {
  switch (destination) {
    case 'discover': return 'ron://discover'
    case 'execute': return 'ron://execute'
    case 'documents': return 'ron://documents'
    case 'calendar': return 'ron://calendar'
    case 'vibe': return 'ron://vibe'
    case 'build': return 'ron://build'
    case 'research': return 'ron://research'
    case 'library': return 'ron://library'
    case 'home':
    default:
      return 'ron://home'
  }
}

export function destinationForUrl(url: string | undefined): RenDestination | null {
  if (!url) return 'home'
  if (!url.startsWith('ron://')) return null
  const route = (url.slice('ron://'.length).split(/[/?#]/, 1)[0] ?? '').toLowerCase()
  switch (route) {
    case '':
    case 'home':
      return 'home'
    case 'discover':
      return 'discover'
    case 'research':
      return 'research'
    case 'execute':
    case 'projects':
    case 'project':
    case 'board':
      return 'execute'
    case 'documents':
      return 'documents'
    case 'calendar':
      return 'calendar'
    case 'vibe':
      return 'vibe'
    case 'build':
      return 'build'
    case 'library':
      return 'library'
    default:
      return null
  }
}

export function internalTitleForUrl(url: string): string {
  if (url.startsWith('ron://search')) return 'Search'
  if (url.startsWith('ron://research')) return 'Deep Research'
  if (url.startsWith('ron://projects') || url.startsWith('ron://project/')) return 'Projects'
  if (url.startsWith('ron://documents')) return 'Documents'
  if (url.startsWith('ron://execute')) return 'Execute'
  if (url.startsWith('ron://build')) return 'Build'
  if (url.startsWith('ron://library')) return 'Library'
  if (url.startsWith('ron://discover')) return 'Discover'
  if (url.startsWith('ron://calendar')) return 'Calendar'
  if (url.startsWith('ron://vibe')) return 'Vibe'
  if (url.startsWith('ron://home')) return 'Home'
  if (url.startsWith('ron://read')) {
    try { return new URL(url).searchParams.get('title') || 'Article' }
    catch { return 'Article' }
  }
  return 'Oubli'
}
