/**
 * One reading of every search tool's input and result: its queries, sources, pictures and video stills, as the Chain of
 * Thought shows them (`components/shared/SearchSteps.tsx`) in the agent panel, the voice agent, the Squad and the Search
 * page. Pure functions only, so `node --experimental-strip-types` can test them.
 */
import type { TaskStatus } from '@/components/ai-elements/task'
import type { DiscoverItem } from './discover-feed'
import type { ServerToolCall } from './panel-stream'

const SEARCH_TOOLS: Record<string, string> = {
  brave_web_search: 'Brave Web Search',
  brave_news_search: 'Brave News Search',
  brave_image_search: 'Brave Image Search',
  brave_video_search: 'Brave Video Search',
  brave_local_search: 'Brave Local Search',
  brave_place_search: 'Brave Place Search',
  brave_poi_search: 'Brave Place Search',
  brave_llm_context: 'Brave Grounded Context',
  brave_answers: 'Brave Answers',
  brave_answer: 'Brave Answers',
  brave_summarizer: 'Brave Summarizer',
  exa_search: 'Exa Search',
  exa_get_contents: 'Exa Page Contents',
  search_engine: 'Bright Data Search',
  places_search: 'Places Search',
  quickwit_search: 'Quickwit Search',
  semantic_scholar_search_papers_by_relevance: 'Semantic Scholar',
  semantic_scholar_search_paper_by_title: 'Semantic Scholar',
  semantic_scholar_snippet_search: 'Semantic Scholar',
  web_search: 'Web Search',
}

export const SEARCH_NATIVE: Record<string, string> = {
  web_search_call: 'Web Search',
  search_results: 'Web Search',
  x_search_results: 'X Search',
  image_search_results: 'Image Search',
  fetch_url_results: 'Browse Page',
  people_search_results: 'People Search',
  finance_results: 'Finance Search',
  'response.reasoning.search_web': 'Searching the web',
  'response.reasoning.x_search': 'Searching X',
  'response.reasoning.fetch_url': 'Reading page',
  'response.reasoning.people_search': 'Looking up people',
  'response.reasoning.finance_search': 'Looking up market data',
  'response.reasoning.image_search_queries': 'Searching for images',
  'response.reasoning.image_search_results': 'Image results',
}

const sentence = (doing: string, word: string, alone = doing) => (subject?: string) => subject ? `${doing} ${word}${subject}` : alone

/** What each of xAI's own tools, Strands' `web_fetch`, Crawl4AI's `md` and Oubli's `search_sites` is doing, by the names its calls carry (https://docs.grok.com/developers/tools/tool-usage-details). */
const XAI_STEPS: Record<string, (subject?: string) => string> = {
  web_search: sentence('Searching the web', 'for '),
  search_sites: sentence('Reading websites', 'for '),
  web_search_with_snippets: sentence('Searching the web', 'for '),
  search_images: sentence('Searching for pictures', 'of '),
  browse_page: sentence('Reading', '', 'Reading a page'),
  web_fetch: sentence('Reading', '', 'Reading a page'),
  crawl4ai_md: sentence('Reading', '', 'Reading a page'),
  open_page: sentence('Reading', '', 'Reading a page'),
  open_page_with_find: sentence('Reading', '', 'Reading a page'),
  view_image: sentence('Looking at a picture', 'from '),
  x_keyword_search: sentence('Searching X', 'for '),
  x_semantic_search: sentence('Searching X', 'for '),
  x_user_search: sentence('Searching X', 'for people matching '),
  x_thread_fetch: () => 'Reading a thread on X',
  view_x_video: () => 'Watching a video on X',
  code_execution: () => 'Running code',
  collections_search: sentence('Searching your collections', 'for '),
  imagine_text_to_image: sentence('Creating a picture', 'of '),
  imagine_image_to_image: () => 'Editing a picture',
}

const X_SKIP = new Set([
  'i', 'search', 'hashtag', 'explore', 'home', 'intent', 'messages', 'notifications', 'settings', 'compose',
])
const SERP_HOSTS = new Set(['google.com', 'www.google.com', 'bing.com', 'www.bing.com', 'duckduckgo.com'])

type SearchRec = Record<string, unknown>
export const isSearchRec = (v: unknown): v is SearchRec => v !== null && typeof v === 'object' && !Array.isArray(v)
export const trimStr = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)

export function isHttpUrl(v: unknown): v is string {
  if (typeof v !== 'string' || !/^https?:\/\//i.test(v.trim())) return false
  try {
    return Boolean(new URL(v.trim()).hostname)
  } catch {
    return false
  }
}

export function parseJsonValue(v: unknown): unknown {
  if (typeof v !== 'string') return v
  const trimmed = v.trim()
  if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return undefined
  try {
    return JSON.parse(trimmed)
  } catch {
    return undefined
  }
}

function asSearchRec(v: unknown): SearchRec {
  if (isSearchRec(v)) return v
  const parsed = parseJsonValue(v)
  return isSearchRec(parsed) ? parsed : {}
}

function pickHttpUrl(...candidates: unknown[]): string | undefined {
  for (const candidate of candidates) {
    if (isHttpUrl(candidate)) return candidate.trim()
    if (isSearchRec(candidate)) {
      const nested = pickHttpUrl(candidate['src'], candidate['original'], candidate['url'])
      if (nested) return nested
    }
  }
  return undefined
}

const canonicalToolName = (name: string): string =>
  (name.trim().split('__').pop()?.split(':').pop() ?? '').trim().toLowerCase()

export function isSearchToolCall(name: string, input?: unknown): boolean {
  const canonical = canonicalToolName(name)
  if (canonical in SEARCH_TOOLS) return true
  return canonical === 'bright_data' && trimStr(asSearchRec(input)['action'])?.toLowerCase() === 'search_engine'
}

export function citationLabel(title: string | undefined, url: string, domain?: string): string {
  const trimmed = title?.trim() ?? ''
  if (trimmed && !/^\s*\[?#?\d+\]?\s*$/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return trimmed
  }
  try {
    const parsed = new URL(url.trim())
    const host = parsed.hostname.toLowerCase().replace(/^(?:www|mobile|m)\./, '')
    if (host === 'x.com' || host === 'twitter.com') {
      const handle = (parsed.pathname.split('/').filter(Boolean)[0] ?? '').replace(/^@/, '')
      if (handle && !X_SKIP.has(handle.toLowerCase()) && /^[A-Za-z0-9_]{1,30}$/.test(handle)) {
        return `@${handle}`
      }
      return 'x.com'
    }
    if (host) return host
  } catch {
    // Fall through to domain/title/url fallback.
  }
  return domain?.trim().replace(/^(?:www|mobile|m)\./i, '') || trimmed || url.trim() || 'source'
}

/** The words an Elasticsearch query (Quickwit's `body.query`) searches for: every text in it but its settings. */
const ES_SETTINGS = new Set(['fields', 'default_field', 'type', 'operator', 'default_operator', 'minimum_should_match'])
const esQueryWords = (value: unknown): string[] => typeof value === 'string' ? [value]
  : Array.isArray(value) ? value.flatMap(esQueryWords)
  : isSearchRec(value) ? Object.entries(value).flatMap(([key, entry]) => ES_SETTINGS.has(key) ? [] : esQueryWords(entry)) : []

export interface SearchView {
  title: string
  description?: string | undefined
  status: TaskStatus
  queries: string[]
  results: { label: string; url?: string | undefined; hint?: string | undefined }[]
  images: { url: string; originUrl?: string | undefined; caption?: string | undefined }[]
  summary?: string | undefined
}

export function extractSearchView(params: {
  name: string
  input?: unknown
  output?: unknown
  outputPreview?: string | undefined
  structuredContent?: unknown
  finished?: boolean | undefined
  status?: string | undefined
}): SearchView {
  const canonical = canonicalToolName(params.name)
  const title = SEARCH_TOOLS[canonical] ?? SEARCH_NATIVE[params.name] ?? (canonical === 'bright_data' ? 'Bright Data Search' : 'Search')
  const rawStatus = params.status?.trim().toLowerCase()
  const status: TaskStatus =
    rawStatus === 'error' || rawStatus === 'failed' || (isSearchRec(params.output) && params.output['isError'] === true)
      ? 'error'
      : params.finished === false
        ? (rawStatus === 'pending' ? 'pending' : 'running')
        : (params.finished || rawStatus === 'success' || rawStatus === 'completed' || params.structuredContent !== undefined || params.output !== undefined)
          ? 'success'
          : 'running'

  const args = asSearchRec(params.input)
  const queries: string[] = []
  const addQuery = (value?: string) => {
    if (value && !queries.includes(value)) queries.push(value)
  }
  const queryKeys = ['query', 'q', 'search_query', 'keyword', 'title', 'location', ...(canonical === 'brave_summarizer' ? ['key'] : [])]
  for (const key of queryKeys) addQuery(trimStr(args[key]))
  if (Array.isArray(args['queries'])) {
    for (const q of args['queries']) addQuery(trimStr(q))
  }
  for (const words of esQueryWords(asSearchRec(args['body'])['query'])) addQuery(trimStr(words))
  const urlInputs = [...(Array.isArray(args['urls']) ? args['urls'] : []), args['url']]
  for (const entry of urlInputs) {
    const s = trimStr(entry)
    if (s) addQuery(isHttpUrl(s) ? citationLabel(undefined, s) : s)
  }

  const results: SearchView['results'] = []
  const seenResults = new Set<string>()
  const images: SearchView['images'] = []
  const seenImages = new Set<string>()
  let summary: string | undefined

  const addResult = (label: string, url?: string, hint?: string) => {
    if (!label) return
    if (url && isHttpUrl(url) && (canonical === 'bright_data' || canonical === 'search_engine')) {
      if (SERP_HOSTS.has(new URL(url).hostname.toLowerCase())) return
    }
    const key = url ? `u:${url}` : `l:${label.toLowerCase()}`
    if (!seenResults.has(key)) {
      seenResults.add(key)
      results.push({ label, url, hint })
    }
  }

  const addImage = (url?: string, caption?: string, originUrl?: string) => {
    if (url && isHttpUrl(url) && !seenImages.has(url)) {
      seenImages.add(url)
      images.push({ url, caption, ...(isHttpUrl(originUrl) ? { originUrl } : {}) })
    }
  }

  const walk = (value: unknown): boolean => {
    if (!value) return false
    if (Array.isArray(value)) return value.map(walk).some(Boolean)
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (!trimmed || /^Summarizer key:|^No \w+ results found/i.test(trimmed)) return false
      const parsed = parseJsonValue(trimmed)
      if (parsed !== undefined && walk(parsed)) return true
      for (const match of trimmed.matchAll(/^\[\^[^\]]+\]:\s*(?:\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/\S+))(?:\s*[—–-]\s*(.+))?$/gm)) {
        const u = match[2] ?? match[3]
        if (u && isHttpUrl(u)) addResult(citationLabel(match[1], u), u, match[4])
      }
      for (const match of trimmed.matchAll(/(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
        if (match[2] && isHttpUrl(match[2])) {
          addResult(citationLabel(match[1]?.replace(/^\^+/, ''), match[2]), match[2])
        }
      }
      if ((canonical === 'brave_answers' || canonical === 'brave_answer' || canonical === 'brave_summarizer') && !summary) {
        summary = trimmed.replace(/^\[\^[^\]]+\]:.*$/gm, '').replace(/\[\^[^\]]+\]/g, '').trim() || undefined
      }
      return results.length > 0 || Boolean(summary)
    }
    if (!isSearchRec(value)) return false
    if (
      (value['structuredContent'] !== undefined && walk(value['structuredContent'])) ||
      (Array.isArray(value['content']) && value['content'].map(walk).some(Boolean)) ||
      (value['json'] !== undefined && walk(value['json'])) ||
      (value['result'] !== undefined && walk(value['result']))
    ) {
      return true
    }
    if (typeof value['text'] === 'string' && !value['url'] && !value['title'] && !value['question']) {
      return walk(value['text'])
    }
    if (isSearchRec(value['grounding']) || isSearchRec(value['sources'])) {
      const grounding = asSearchRec(value['grounding'])
      const sourcesMap = asSearchRec(value['sources'])
      const entries = [
        ...(Array.isArray(grounding['generic']) ? grounding['generic'] : []),
        ...(isSearchRec(grounding['poi']) ? [grounding['poi']] : []),
        ...(Array.isArray(grounding['map']) ? grounding['map'] : []),
      ].filter(isSearchRec)
      for (const entry of entries) {
        const u = pickHttpUrl(entry['url'])
        const meta = u ? asSearchRec(sourcesMap[u]) : {}
        const snippet = Array.isArray(entry['snippets']) ? trimStr(entry['snippets'][0]) : undefined
        if (snippet && !summary) summary = snippet
        if (u || trimStr(entry['title'])) {
          addResult(citationLabel(trimStr(entry['title']) ?? trimStr(entry['name']), u ?? '', trimStr(meta['hostname'])), u, snippet)
        }
      }
      for (const [u, meta] of Object.entries(sourcesMap)) {
        if (isHttpUrl(u)) addResult(citationLabel(isSearchRec(meta) ? trimStr(meta['title']) : undefined, u), u)
      }
      return true
    }
    let hit = false
    for (const key of ['items', 'results', 'organic', 'cities', 'regions', 'countries', 'neighborhoods', 'addresses', 'streets', 'sources', 'citations', 'data']) {
      if (Array.isArray(value[key])) {
        hit = true
        for (const entry of value[key]) walk(entry)
      }
    }
    for (const key of ['web', 'news', 'videos', 'discussions', 'faq', 'locations']) {
      const section = asSearchRec(value[key])
      if (Array.isArray(section['results'])) {
        hit = true
        for (const entry of section['results']) walk(entry)
      }
    }
    if (hit) return true
    const hits = asSearchRec(value['hits'])['hits']
    if (Array.isArray(hits)) {
      for (const entry of hits) walk(asSearchRec(entry)['_source'])
      return true
    }
    if (typeof value['answer'] === 'string' && !value['url'] && !value['question']) {
      summary = summary ?? value['answer'].trim()
      return true
    }
    if (isSearchRec(value['paper'])) return walk({ ...value['paper'], snippet: asSearchRec(value['snippet'])['text'] })
    const img = pickHttpUrl(asSearchRec(value['properties'])['url'], value['thumbnail_url'], value['thumbnail'], value['image_url'], value['image'])
    const url = pickHttpUrl(value['url'], value['link'], value['origin_url'], value['provider_url'], asSearchRec(value['place'])['maps_url'])
    const itemTitle = trimStr(value['title']) ?? trimStr(value['name']) ?? trimStr(value['question'])
    if (img) addImage(img, itemTitle ?? url, url)
    if (url || itemTitle) {
      const label = url && canonical !== 'brave_image_search'
        ? citationLabel(itemTitle, url)
        : (itemTitle ?? citationLabel(undefined, url ?? ''))
      addResult(label, url, trimStr(value['description']) ?? trimStr(value['snippet']) ?? trimStr(value['abstract']) ?? trimStr(value['summary']) ?? trimStr(value['answer']) ?? trimStr(value['address']))
      return true
    }
    return false
  }

  const structured = parseJsonValue(params.structuredContent) ?? params.structuredContent
  if (!(structured !== undefined && structured !== null && walk(structured))) {
    walk(params.output ?? params.outputPreview)
  }
  if (status === 'error' && !summary) {
    summary = typeof params.output === 'string' ? params.output : params.outputPreview
  }
  const countText = status === 'success'
    ? (results.length ? `${results.length} result${results.length === 1 ? '' : 's'}` : images.length ? `${images.length} image${images.length === 1 ? '' : 's'}` : undefined)
    : undefined

  return {
    title,
    description: [queries[0], countText].filter(Boolean).join(' · ') || undefined,
    status,
    queries,
    results,
    images,
    summary,
  }
}

/** One of xAI's own tool calls as a step: xAI returns the call and its arguments, never its result. */
export interface ServerToolStep {
  label: string
  description?: string | undefined
  pills: SearchView['results']
  images: SearchView['images']
}

export function serverToolStep(call: ServerToolCall): ServerToolStep {
  const canonical = call.name.trim().toLowerCase()
  const args = asSearchRec(call.arguments)
  const strings = (...keys: string[]) => [...new Set(keys.flatMap((key) => args[key]).map(trimStr).filter((value) => value !== undefined))]
  const pages = strings('image_url', 'image', 'url', 'urls').filter(isHttpUrl)
  const queries = strings('query', 'q', 'queries', 'keywords')
  // xAI documents no argument names: a call without a query is about its first text argument.
  const asked = queries[0] ?? strings(...Object.keys(args))[0] ?? (parseJsonValue(call.arguments) ? undefined : trimStr(call.arguments))
  const subject = pages[0] ? citationLabel(undefined, pages[0]) : asked && `“${asked}”`
  return {
    label: XAI_STEPS[canonical]?.(subject) ?? call.name.replace(/_/g, ' '),
    description: trimStr(args['instructions']) ?? (pages.length ? trimStr(args['prompt']) : undefined),
    pills: [
      ...queries.slice(1).map((label) => ({ label })),
      ...pages.map((url) => ({ label: url.replace(/^https?:\/\/(www\.)?|\/$/g, ''), url })),
      ...strings('username', 'handle', 'user', 'usernames', 'handles').map((name) => ({ label: name.startsWith('@') ? name : `@${name}` })),
      ...strings('thread_id', 'post_id', 'tweet_id', 'collection_id', 'collection_ids').map((id) => ({ label: `#${id}` })),
    ],
    images: canonical === 'view_image' ? pages.map((url) => ({ url })) : [],
  }
}

/** Reasoning as steps. Providers (Gemini, xAI) write it as `**Heading**` blocks; text without a heading is one step. */
export function reasoningSteps(text: string): { label?: string | undefined; body: string }[] {
  const [lead = '', ...blocks] = text.split(/\*\*([^*\n]+)\*\*\s*/)
  const steps: { label?: string | undefined; body: string }[] = lead.trim() ? [{ body: lead.trim() }] : []
  for (let i = 0; i < blocks.length; i += 2) steps.push({ label: blocks[i]?.trim(), body: (blocks[i + 1] ?? '').trim() })
  return steps
}

/** Text without the lines `strands_xai` writes into it for each server-side tool call (`[xAI Tool: name(args)]`), and those calls. */
export function splitServerToolCalls(text: string): { text: string; calls: ServerToolCall[] } {
  const calls: ServerToolCall[] = []
  const rest = text.replace(/\n\[xAI Tool: ([\w.]+)\((.*)\)\]\n/g, (_line, name: string, args: string) => {
    calls.push({ id: `call-${calls.length}`, name, arguments: args })
    return ''
  })
  return { text: rest, calls }
}

/** The sources an answer links inline, as xAI writes them: `[[1]](url)` (https://docs.grok.com/developers/tools/citations). */
export function inlineCitations(text: string): { label: string; url: string }[] {
  const urls = Array.from(text.matchAll(/\[\[\d+\]\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/g), (match) => match[1] ?? '')
  return [...new Set(urls)].map((url) => ({ label: citationLabel(undefined, url), url }))
}

/** The pictures an Images tab holds. */
export const itemImages = (items: DiscoverItem[] = []): SearchView['images'] => items.flatMap(({ thumbnail, title, url }) =>
  thumbnail ? [{ url: thumbnail, caption: trimStr(title), originUrl: url }] : [])

/** The pictures an answer embeds: xAI's image search results arrive as Markdown images (https://docs.grok.com/developers/tools/web-search). */
export function answerImages(text: string): SearchView['images'] {
  const images: SearchView['images'] = []
  for (const [, caption, url] of text.matchAll(/!\[([^\]]*)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/g)) {
    if (url && !images.some((image) => image.url === url)) images.push({ url, caption: trimStr(caption) })
  }
  return images
}
