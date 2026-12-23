/* Search tool classification and result extraction for the agent panel's Task + ChainOfThought display. */
import type { TaskStatus } from "@/components/ai-elements/task"
import type { ChainPart, Step } from "./model"

export interface SearchPill {
  label: string
  url?: string | undefined
  title?: string | undefined
}

export interface SearchPicture {
  imageUrl: string
  originUrl?: string | undefined
  title?: string | undefined
  duration?: string | undefined
  localIndex?: number | undefined
}

export interface ParsedMobileSearch {
  title: string
  description?: string | undefined
  status: TaskStatus
  queries: string[]
  pills: SearchPill[]
  pictures: SearchPicture[]
  summary?: string | undefined
}

export interface ParsedChainStep {
  id: string
  label: string
  pills: string[]
  imageUrl?: string | undefined
}

const TITLES: Record<string, string> = {
  brave_web_search: "Brave Web Search",
  brave_news_search: "Brave News Search",
  brave_image_search: "Brave Image Search",
  brave_video_search: "Brave Video Search",
  brave_local_search: "Brave Local Search",
  brave_place_search: "Brave Place Search",
  brave_poi_search: "Brave Place Search",
  brave_llm_context: "Brave Grounded Context",
  brave_answers: "Brave Answers",
  brave_answer: "Brave Answers",
  brave_summarizer: "Brave Summarizer",
  exa_search: "Exa Search",
  exa_get_contents: "Exa Page Contents",
  search_engine: "Bright Data Search",
  places_search: "Places Search",
  quickwit_search: "Quickwit Search",
  semantic_scholar_search_papers_by_relevance: "Semantic Scholar",
  semantic_scholar_search_paper_by_title: "Semantic Scholar",
  semantic_scholar_snippet_search: "Semantic Scholar",
  web_search_call: "Web Search",
  web_search: "Web Search",
  news_search: "News Search",
  image_search: "Image Search",
  video_search: "Video Search",
  place_search: "Places Search",
  answers: "Brave Answers",
  llm_context: "Brave Grounded Context",
}

const XAI_STEPS: Record<string, string> = {
  web_search: "Web search",
  x_keyword_search: "X keyword search",
  x_semantic_search: "X semantic search",
  x_user_search: "X user search",
  x_thread_fetch: "X thread fetch",
  browse_page: "Browse page",
  view_image: "View image",
  collections_search: "Collections search",
}

const X_NON_USER_SEGMENTS = new Set([
  "i", "search", "hashtag", "explore", "home", "intent",
  "messages", "notifications", "settings", "compose", "tos", "privacy", "login", "signup",
])

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v)

const asString = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined

const isHttpUrl = (v: unknown): v is string =>
  typeof v === "string" && /^https?:\/\//.test(v.trim())

function tryJson(raw: string | null | undefined): unknown {
  const trimmed = raw?.trim()
  if (!trimmed || (trimmed[0] !== "{" && trimmed[0] !== "[")) return undefined
  try {
    return JSON.parse(trimmed)
  } catch {
    return undefined
  }
}

function thumbnailUrl(v: unknown): string | undefined {
  if (isHttpUrl(v)) return v.trim()
  if (!isRecord(v)) return undefined
  const hit = [v["src"], v["original"], v["url"]].find(isHttpUrl)
  return hit?.trim()
}

export function canonicalToolName(raw: string | undefined): string {
  const base = ((raw ?? "").trim().toLowerCase().split("__").pop() ?? "").split(":").pop() ?? ""
  return Object.keys(TITLES).find((key) => base === key || base.endsWith(`_${key}`)) ?? base
}

export function formatSourceLabel(title: string | null | undefined, url: string): string {
  const clean = (title ?? "").trim()
  if (clean && !/^\s*\[?#?\d+\]?\s*$/.test(clean) && !/^https?:\/\//i.test(clean)) return clean
  try {
    const parsed = new URL(url.trim())
    const host = parsed.hostname.toLowerCase().replace(/^(?:www|mobile|m)\./, "")
    if (host === "x.com" || host === "twitter.com") {
      const user = (parsed.pathname.split("/").filter(Boolean)[0] ?? "").replace(/^@/, "")
      return user && !X_NON_USER_SEGMENTS.has(user.toLowerCase()) && /^\w{1,30}$/.test(user) ? `@${user}` : "x.com"
    }
    if (host) return host
  } catch {
    /* non-URL source */
  }
  return clean || url.trim() || "source"
}

/** The words an Elasticsearch query (Quickwit's `body.query`) searches for: every text in it but its settings. */
const ES_SETTINGS = new Set(["fields", "default_field", "type", "operator", "default_operator", "minimum_should_match"])
const esQueryWords = (value: unknown): string[] =>
  typeof value === "string" ? [value]
  : Array.isArray(value) ? value.flatMap(esQueryWords)
  : isRecord(value) ? Object.entries(value).flatMap(([key, entry]) => (ES_SETTINGS.has(key) ? [] : esQueryWords(entry)))
  : []

export function isSearchStep(step: Step): boolean {
  if (step.kind !== "tool") return true
  const canonical = canonicalToolName(step.name)
  if (canonical in TITLES) return true
  if (canonical === "bright_data") {
    const args = tryJson(step.input)
    return isRecord(args) && asString(args["action"])?.toLowerCase() === "search_engine"
  }
  return false
}

export function parseSearchStep(step: Step): ParsedMobileSearch {
  const canonical = canonicalToolName(step.name)
  const queries: string[] = []
  const addQuery = (v: string | undefined) => {
    const cleaned = v?.replace(/^[“"]|[”"]$/g, "").trim()
    if (cleaned && !queries.includes(cleaned)) queries.push(cleaned)
  }

  if (step.detail && step.state !== "failed") addQuery(step.detail)
  const args = tryJson(step.input)
  if (isRecord(args)) {
    for (const key of ["query", "q", "search_query", "keyword", "title", "location", "url", "key"]) addQuery(asString(args[key]))
    if (isRecord(args["body"])) for (const words of esQueryWords(args["body"]["query"])) addQuery(asString(words))
    for (const key of ["queries", "urls"]) {
      const list = args[key]
      if (Array.isArray(list)) for (const entry of list) addQuery(asString(entry))
    }
  }

  const pills: SearchPill[] = []
  const pillKeys = new Set<string>()
  const pictures: SearchPicture[] = []
  const picKeys = new Set<string>()
  let summary: string | undefined

  const addPill = (pill: SearchPill) => {
    const key = pill.url ?? pill.label.toLowerCase()
    if (pill.label.trim() && !pillKeys.has(key)) {
      pillKeys.add(key)
      pills.push(pill)
    }
  }
  const addPicture = (pic: SearchPicture) => {
    const key = pic.localIndex !== undefined ? `n:${pic.localIndex}` : pic.imageUrl
    if (pic.imageUrl && !picKeys.has(key)) {
      picKeys.add(key)
      pictures.push(pic)
    }
  }

  for (const link of step.links) {
    addPill({ label: formatSourceLabel(link.name || link.title, link.url), url: link.url, title: link.title })
  }
  for (const pic of step.pictures) {
    addPicture({ imageUrl: pic.thumbnail, title: pic.title, localIndex: pic.n })
  }
  for (const video of step.videos) {
    if (video.thumbnail) {
      addPicture({
        imageUrl: video.thumbnail,
        originUrl: video.url,
        title: video.title,
        ...(video.duration ? { duration: video.duration } : {}),
      })
    }
    addPill({ label: formatSourceLabel(video.title, video.url), url: video.url, title: video.title })
  }

  const ingestItem = (item: Record<string, unknown>): void => {
    if (isRecord(item["paper"])) return ingestItem(item["paper"])
    const props = isRecord(item["properties"]) ? item["properties"] : {}
    const place = isRecord(item["place"]) ? item["place"] : {}
    const url = asString(item["url"]) ?? asString(item["link"]) ?? asString(item["page_url"]) ?? asString(item["provider_url"]) ?? asString(place["maps_url"])
    const title = asString(item["title"]) ?? asString(item["name"]) ?? asString(item["question"])
    const imageUrl = thumbnailUrl(props["url"]) ?? thumbnailUrl(item["thumbnail"]) ?? thumbnailUrl(item["thumbnail_url"]) ?? thumbnailUrl(item["image_url"]) ?? thumbnailUrl(item["image"])
    const duration = asString(item["duration"])
    if (imageUrl) {
      addPicture({
        imageUrl,
        ...(url ? { originUrl: url } : {}),
        ...(title ? { title } : {}),
        ...(duration ? { duration } : {}),
      })
    }
    if (url || title) {
      addPill({
        label: url ? formatSourceLabel(title, url) : (title ?? "Result"),
        ...(url ? { url } : {}),
        ...(title ? { title } : {}),
      })
    }
  }

  const ingest = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(ingest)
      return
    }
    if (typeof value === "string") {
      const trimmed = value.trim()
      const parsed = tryJson(trimmed)
      if (parsed !== undefined) {
        ingest(parsed)
        return
      }
      // A tool that answers one JSON block a result (Semantic Scholar's) reaches the phone as those blocks joined by newlines.
      const blocks = trimmed.split(/\n(?=\{)/)
      if (blocks.length > 1) {
        blocks.forEach(ingest)
        return
      }
      for (const m of trimmed.matchAll(/'url'\s*:\s*'((?:https?:\/\/)[^'\\]+)'/g)) {
        if (m[1]) addPill({ label: formatSourceLabel(undefined, m[1]), url: m[1] })
      }
      for (const m of trimmed.matchAll(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g)) {
        if (m[2]) addPicture({ imageUrl: m[2], ...(m[1] ? { title: m[1] } : {}) })
      }
      for (const m of trimmed.matchAll(/(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
        if (m[2]) addPill({ label: formatSourceLabel(m[1], m[2]), url: m[2] })
      }
      if (!summary && /^brave_(?:answers?|summarizer)$/.test(canonical)) {
        const cleaned = trimmed.replace(/^\[\^[^\]]+\]:.*$/gm, "").replace(/\[\^[^\]]+\]/g, "").trim()
        if (cleaned && !/^Summarizer key:/i.test(cleaned)) summary = cleaned
      }
      return
    }
    if (!isRecord(value)) return
    const content = Array.isArray(value["content"])
      ? value["content"].map((c) => (isRecord(c) ? (c["json"] ?? c["text"]) : c))
      : []
    const grounding = isRecord(value["grounding"]) ? value["grounding"]["generic"] : undefined
    for (const block of [value["structuredContent"], ...content, grounding]) {
      if (block !== undefined) ingest(block)
    }
    if (isRecord(value["sources"])) {
      for (const [url, meta] of Object.entries(value["sources"])) {
        if (isHttpUrl(url)) {
          addPill({ label: formatSourceLabel(isRecord(meta) ? asString(meta["title"]) : undefined, url), url })
        }
      }
    }
    for (const key of ["items", "results", "organic", "locations", "places", "citations", "data"]) {
      const list = value[key]
      if (Array.isArray(list)) {
        for (const entry of list) if (isRecord(entry)) ingestItem(entry)
      }
    }
    const hits = isRecord(value["hits"]) ? value["hits"]["hits"] : undefined
    if (Array.isArray(hits)) {
      for (const hit of hits) if (isRecord(hit) && isRecord(hit["_source"])) ingestItem(hit["_source"])
    }
    for (const key of ["web", "news", "videos", "discussions"]) {
      const section = value[key]
      if (isRecord(section)) ingest(section["results"])
    }
    const answer = asString(value["answer"]) ?? asString(value["summary"])
    if (answer && !asString(value["url"])) ingest(answer)
    if (asString(value["url"]) || asString(value["title"]) || asString(value["name"])) ingestItem(value)
  }

  if (step.output && step.state !== "failed") ingest(step.output)
  const description = step.state === "failed" ? (step.output ?? step.detail ?? "Search failed") : queries[0]
  return {
    title: TITLES[canonical] ?? step.label,
    ...(description ? { description } : {}),
    status: step.state === "running" ? "running" : step.state === "failed" ? "error" : "success",
    queries,
    pills,
    pictures,
    ...(summary ? { summary } : {}),
  }
}

export function parseXaiChain(chain: ChainPart): { steps: ParsedChainStep[]; citations: SearchPill[] } {
  const steps = chain.serverToolCalls.map((call) => {
    const args = tryJson(call.arguments)
    const pills: string[] = []
    let imageUrl: string | undefined
    if (isRecord(args)) {
      for (const key of ["query", "q", "handle", "username", "from_user"]) {
        const val = asString(args[key])
        if (val) pills.push(key === "query" || key === "q" ? val : `@${val.replace(/^@/, "")}`)
      }
      const url = asString(args["url"]) ?? asString(args["image_url"])
      if (url && call.name === "view_image" && isHttpUrl(url)) imageUrl = url
      else if (url) pills.push(isHttpUrl(url) ? formatSourceLabel(undefined, url) : url)
    } else if (call.arguments.trim()) {
      pills.push(call.arguments.trim())
    }
    return {
      id: call.id,
      label: XAI_STEPS[call.name] ?? call.name.replace(/_/g, " "),
      pills,
      ...(imageUrl ? { imageUrl } : {}),
    }
  })
  const citations = chain.citations.map((citation) => ({
    label: formatSourceLabel(citation.title, citation.url),
    url: citation.url,
    ...(citation.title ? { title: citation.title } : {}),
  }))
  return { steps, citations }
}
