/**
 * Searches in AI Elements' Chain of Thought, as its docs compose it (https://elements.ai-sdk.dev/components/chain-of-thought):
 * a sentence and an icon per step, sources as `ChainOfThoughtSearchResult` badges, and pictures in a row, each an `Image`
 * in a `ChainOfThoughtImage` with its caption. `lib/search-view.ts` reads them from the calls. xAI's own tools return no
 * results: their calls are steps, and the sources and pictures of the answer follow as steps of their own.
 */
import {
  AtSignIcon, CodeIcon, EyeIcon, FileTextIcon, GlobeIcon, ImageIcon, ImagePlusIcon, LibraryIcon, MessageCircleIcon,
  SearchIcon, SparklesIcon, VideoIcon, WrenchIcon, type LucideIcon,
} from 'lucide-react'
import {
  ChainOfThought, ChainOfThoughtContent, ChainOfThoughtHeader, ChainOfThoughtImage, ChainOfThoughtSearchResult,
  ChainOfThoughtSearchResults, ChainOfThoughtStep,
} from '@/components/ai-elements/chain-of-thought'
import { Image } from '@/components/ai-elements/image'
import {
  answerImages, inlineCitations, reasoningSteps, serverToolStep, splitServerToolCalls, type SearchView,
} from '@/lib/search-view'
import type { ServerToolCall } from '@/lib/panel-stream'

const XAI_ICONS: Record<string, LucideIcon> = {
  web_search: SearchIcon,
  web_search_with_snippets: SearchIcon,
  search_images: ImageIcon,
  browse_page: FileTextIcon,
  web_fetch: FileTextIcon,
  open_page: FileTextIcon,
  open_page_with_find: FileTextIcon,
  view_image: EyeIcon,
  x_keyword_search: MessageCircleIcon,
  x_semantic_search: MessageCircleIcon,
  x_user_search: AtSignIcon,
  x_thread_fetch: MessageCircleIcon,
  view_x_video: VideoIcon,
  code_execution: CodeIcon,
  collections_search: LibraryIcon,
  imagine_text_to_image: ImagePlusIcon,
  imagine_image_to_image: ImagePlusIcon,
}

const found = (n: number, noun: string) => `Found ${n} ${noun}${n === 1 ? '' : 's'}`

const Badges = ({ items }: { items: SearchView['results'] }) => items.length > 0 && (
  <ChainOfThoughtSearchResults>
    {items.map((item, index) => {
      const badge = <ChainOfThoughtSearchResult className="max-w-full" title={item.hint ?? item.url}><span className="truncate">{item.label}</span></ChainOfThoughtSearchResult>
      return item.url
        ? <a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer" className="max-w-full">{badge}</a>
        : <span key={`${item.label}-${index}`} className="max-w-full">{badge}</span>
    })}
  </ChainOfThoughtSearchResults>
)

/** Pictures side by side, square as in the docs' example; whole, one under another, on a phone. Each opens its page, or itself. */
const Pictures = ({ images }: { images: SearchView['images'] }) => images.length > 0 && (
  <ChainOfThoughtSearchResults className="grid items-start sm:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))]">
    {images.map((image) => (
      <ChainOfThoughtImage key={image.url} caption={image.caption}>
        <a href={image.originUrl ?? image.url} target="_blank" rel="noopener noreferrer">
          <Image src={image.url} alt={image.caption ?? 'Search result'} loading="lazy" referrerPolicy="no-referrer"
            className="max-h-56 border sm:aspect-square sm:w-[150px] sm:object-cover" />
        </a>
      </ChainOfThoughtImage>
    ))}
  </ChainOfThoughtSearchResults>
)

/** A model's reasoning, a step per heading, or per paragraph where it has none. */
export const ReasoningSteps = ({ text, active }: { text: string; active: boolean }) => reasoningSteps(text)
  .flatMap(({ label, body }) => label ? [{ label, body }] : body.split(/\n{2,}/).map((paragraph) => ({ label, body: paragraph })))
  .map(({ label, body }, index, steps) => (
  <ChainOfThoughtStep key={index} status={active && index === steps.length - 1 ? 'active' : 'complete'}
    label={label ?? <span className="whitespace-pre-wrap break-words">{body}</span>}
    description={label && body && <span className="whitespace-pre-wrap break-words">{body}</span>} />
))

/** One of xAI's own tool calls. */
export function ServerToolCallStep({ call, active }: { call: ServerToolCall; active: boolean }) {
  const step = serverToolStep(call)
  return (
    <ChainOfThoughtStep icon={XAI_ICONS[call.name.trim().toLowerCase()] ?? WrenchIcon} label={step.label} description={step.description} status={active ? 'active' : 'complete'}>
      <Badges items={step.pills} />
      <Pictures images={step.images} />
    </ChainOfThoughtStep>
  )
}

/** The sources an answer cites, a badge per site, then the pictures it embeds. */
export function AnswerResultSteps({ sources, images }: Pick<SearchView, 'images'> & { sources: SearchView['results'] }) {
  const sites = [...new Map(sources.map((source) => [source.label, source])).values()].map((site) => {
    const pages = sources.filter((source) => source.label === site.label)
    return pages.length > 1 ? { ...site, label: `${site.label} · ${pages.length}`, hint: pages.map((page) => page.url).join('\n') } : site
  })
  return <>
    {sources.length > 0 && (
      <ChainOfThoughtStep icon={GlobeIcon} label={found(sources.length, 'source')}><Badges items={sites} /></ChainOfThoughtStep>
    )}
    {images.length > 0 && (
      <ChainOfThoughtStep icon={ImageIcon} label={found(images.length, 'picture')}><Pictures images={images} /></ChainOfThoughtStep>
    )}
  </>
}

/**
 * One model call that searched with its provider's own tools, from what it said: its reasoning, its calls, then the
 * sources and pictures of its answer. `sources` and `calls` arrive when the call ends; until then its text gives them.
 */
export function ServerResearch({ said, calls = [], sources, streaming }: {
  said: { kind: 'reasoning' | 'text'; text: string }[]
  calls?: ServerToolCall[] | undefined
  sources?: SearchView['results'] | undefined
  streaming: boolean
}) {
  const parts = said.map((part) => part.kind === 'text' ? { ...part, ...splitServerToolCalls(part.text) } : { ...part, calls: [] })
  const answer = parts.map((part) => part.kind === 'text' ? part.text : '').join('')
  const searching = streaming && !answer.trim()
  const written = parts.some((part) => part.calls.length > 0)
  return (
    <ChainOfThought className="my-3" defaultOpen>
      <ChainOfThoughtHeader />
      <ChainOfThoughtContent>
        {parts.map((part, index) => {
          const active = searching && index === parts.length - 1
          return part.kind === 'reasoning'
            ? <ReasoningSteps key={index} text={part.text} active={active} />
            : part.calls.map((call, at) => <ServerToolCallStep key={`${index}-${call.id}`} call={call} active={active && at === part.calls.length - 1} />)
        })}
        {!written && calls.map((call) => <ServerToolCallStep key={call.id} call={call} active={false} />)}
        <AnswerResultSteps sources={sources ?? inlineCitations(answer)} images={answerImages(answer)} />
      </ChainOfThoughtContent>
    </ChainOfThought>
  )
}

/** What a search did, step by step. */
export function SearchSteps({ view }: { view: SearchView }) {
  const active = view.status === 'running' || view.status === 'pending'
  const [query, ...queries] = view.queries
  return <>
    <ChainOfThoughtStep icon={SearchIcon} label={query ? `Searching for “${query}”` : view.title}
      status={active && !view.results.length && !view.images.length ? 'active' : 'complete'}>
      <Badges items={queries.map((label) => ({ label }))} />
    </ChainOfThoughtStep>
    {view.results.length > 0 && (
      <ChainOfThoughtStep icon={GlobeIcon} label={found(view.results.length, 'source')} status={active ? 'active' : 'complete'}>
        <Badges items={view.results} />
      </ChainOfThoughtStep>
    )}
    {view.images.length > 0 && (
      <ChainOfThoughtStep icon={ImageIcon} label={found(view.images.length, 'picture')} status={active ? 'active' : 'complete'}>
        <Pictures images={view.images} />
      </ChainOfThoughtStep>
    )}
    {view.summary && (
      <ChainOfThoughtStep icon={SparklesIcon} label={view.status === 'error' ? 'The search failed' : 'Summary'}
        description={<span className="whitespace-pre-wrap break-words">{view.summary}</span>} />
    )}
  </>
}

/** A search on its own, as a Chain of Thought. */
export function SearchChain({ view, path }: { view: SearchView; path?: string | undefined }) {
  const active = view.status === 'running' || view.status === 'pending'
  return (
    <ChainOfThought className="my-3" defaultOpen={active || view.images.length > 0}>
      <ChainOfThoughtHeader>{path ? `${view.title} · ${path}` : view.title}</ChainOfThoughtHeader>
      <ChainOfThoughtContent><SearchSteps view={view} /></ChainOfThoughtContent>
    </ChainOfThought>
  )
}
