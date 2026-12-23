/**
 * A search tool call in AI Elements' Chain of Thought: its queries and sources as `ChainOfThoughtSearchResults`, its
 * pictures and video stills as `ChainOfThoughtImage` (`lib/search-view.ts` reads them from the call).
 */
import { GlobeIcon, ImageIcon, SearchIcon, SparklesIcon } from 'lucide-react'
import { ChainOfThoughtImage, ChainOfThoughtSearchResult, ChainOfThoughtSearchResults, ChainOfThoughtStep } from '@/components/ai-elements/chain-of-thought'
import { TaskItem } from '@/components/ai-elements/task'
import type { SearchView } from '@/lib/search-view'

export const renderSearchPills = (items: SearchView['results']) => (
  <ChainOfThoughtSearchResults>
    {items.map((result, index) => (
      result.url ? (
        <a key={result.url} href={result.url} target="_blank" rel="noopener noreferrer" title={result.hint ?? result.url}>
          <ChainOfThoughtSearchResult>{result.label}</ChainOfThoughtSearchResult>
        </a>
      ) : (
        <ChainOfThoughtSearchResult key={`${result.label}-${index}`} title={result.hint}>
          {result.label}
        </ChainOfThoughtSearchResult>
      )
    ))}
  </ChainOfThoughtSearchResults>
)

export const renderSearchImages = (items: SearchView['images']) =>
  items.map((img) => {
    const picture = (
      <img
        src={img.url}
        alt={img.caption ?? 'Search result'}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="max-h-48 max-w-full object-contain"
      />
    )
    return (
      <ChainOfThoughtImage key={img.url} caption={img.caption}>
        {img.originUrl ? (
          <a href={img.originUrl} target="_blank" rel="noopener noreferrer" className="block max-h-full max-w-full">
            {picture}
          </a>
        ) : picture}
      </ChainOfThoughtImage>
    )
  })

/** What a search did, step by step. */
export function SearchSteps({ view }: { view: SearchView }) {
  const status = view.status === 'running' || view.status === 'pending' ? 'active' : 'complete'
  return <>
    {view.queries.length > 0 && (
      <ChainOfThoughtStep icon={SearchIcon} label="Queries" status={view.results.length ? 'complete' : status}>
        <ChainOfThoughtSearchResults>
          {view.queries.map((q) => <ChainOfThoughtSearchResult key={q}>{q}</ChainOfThoughtSearchResult>)}
        </ChainOfThoughtSearchResults>
      </ChainOfThoughtStep>
    )}
    {view.results.length > 0 && (
      <ChainOfThoughtStep icon={GlobeIcon} label={`Sources (${view.results.length})`} status={status}>
        {renderSearchPills(view.results)}
      </ChainOfThoughtStep>
    )}
    {view.images.length > 0 && (
      <ChainOfThoughtStep icon={ImageIcon} label={`Images (${view.images.length})`} status={status}>
        {renderSearchImages(view.images)}
      </ChainOfThoughtStep>
    )}
    {view.summary && (
      <ChainOfThoughtStep icon={SparklesIcon} label={view.status === 'error' ? 'Error' : 'Summary'} status="complete">
        <TaskItem>{view.summary}</TaskItem>
      </ChainOfThoughtStep>
    )}
  </>
}
