/**
 * Oubli's destinations, shared by the sidebar and the home page's environment dock so both open a
 * destination the same way. Every destination has its own `ron://` URL so tabs stay independent and
 * a new `ron://home` tab always opens the Home search page.
 */
import { Calendar, Columns3, Compass, FileText, Hammer, Home, Library, Microscope, Music2 } from 'lucide-react'
import { navigateTabByIdOrActive } from '@/context/TabPaneContext'
import { urlForDestination, type RenDestination } from '@/lib/internal-routes'
import { useNavigationStore } from '@/stores/navigationStore'
import { useSearchStore } from '@/stores/searchStore'
import { openInternalUrl } from '@/components/board/task-detail/editor/extensions/blocks/workspace'

export interface Destination { id: RenDestination; label: string; icon: typeof Compass; hint: string; description?: string }

export const DESTINATIONS: readonly Destination[] = [
  { id: 'home', label: 'Home', icon: Home, hint: 'Search and your favorites' },
  { id: 'discover', label: 'Discover', icon: Compass, hint: 'Stories from your interests' },
  { id: 'research', label: 'Squad', icon: Microscope, hint: 'Agent teams that make reports and decks', description: 'Agent teams that make reports and decks' },
  { id: 'execute', label: 'Execute', icon: Columns3, hint: 'Projects and issues' },
  { id: 'documents', label: 'Documents', icon: FileText, hint: 'Your pages' },
  { id: 'library', label: 'Library', icon: Library, hint: 'Apps, games, sites and media Oubli made' },
  { id: 'calendar', label: 'Calendar', icon: Calendar, hint: 'Dates and schedule' },
  { id: 'vibe', label: 'Vibe', icon: Music2, hint: 'Games, pictures, clips and music' },
  { id: 'build', label: 'Build', icon: Hammer, hint: 'Build Agent workbench' },
]

/** Switch the active (or specified split-pane) tab to a destination. */
export function openDestination(id: RenDestination, tabId?: string | null) {
  if (id !== 'library') {
    useNavigationStore.getState().setActiveTab(id)
  }
  useSearchStore.getState().clearSearch()
  const target = urlForDestination(id)
  if (tabId) {
    navigateTabByIdOrActive(tabId, target)
    return
  }
  openInternalUrl(target)
}
