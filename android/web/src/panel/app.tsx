/*
 * The conversation the way Oubli desktop's agent panel draws it, rendering search tools and provider server-side
 * search with AI Elements' `<ChainOfThought>` from src/ren.
 */
import { GlobeIcon, ImageIcon, SearchIcon } from "lucide-react"
import { useMemo, useRef } from "react"
import { ChainOfThought, ChainOfThoughtContent, ChainOfThoughtHeader, ChainOfThoughtImage, ChainOfThoughtSearchResult, ChainOfThoughtSearchResults, ChainOfThoughtStep } from "@/components/ai-elements/chain-of-thought"
import { Image } from "@/components/ai-elements/image"
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation"
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message"
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool"
import { GlobeChip, GlobeDrawer } from "@/components/agent-panel/GlobeDrawer"
import { SentAttachments } from "@/components/agent-panel/PromptAttachments"
import { ServerResearch } from "@/components/shared/SearchSteps"
import { globeViewFromToolPart } from "@/lib/globe"
import { citationLabel, reasoningSteps, splitServerToolCalls } from "@/lib/search-view"
import { type Message as ChatMessage, type Part, type Reasoning, type Step, splitAttachments, useChat } from "./model"
import { isSearchStep, parseSearchStep } from "./search"

export function PanelChat() {
  const chat = useChat()
  return (
    <>
    <Conversation className="h-dvh">
      <ConversationContent className="gap-5 px-4 py-5">
        {chat.messages.map((message) => <Bubble key={message.id} message={message} />)}
        {chat.working && (
          <div role="status" className="flex items-center gap-2 text-xs text-ink-muted dark:text-ink-inverse-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-volt" />
            Oubli is working
          </div>
        )}
        {chat.error !== null && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {chat.error}
          </p>
        )}
      </ConversationContent>
      <ConversationScrollButton />
    </Conversation>
    <GlobeDrawer placement="bottom" />
    </>
  )
}

/** One message, as Oubli's `MessageBubble`: the user's in a contained bubble, Oubli's flat. */
function Bubble({ message }: { message: ChatMessage }) {
  switch (message.from) {
    case "user":
      return <UserBubble text={message.text} />
    case "app":
      return <p className="text-center text-xs text-ink-muted dark:text-ink-inverse-muted">{message.text}</p>
    case "assistant":
      return (
        <Message from="assistant">
          <MessageContent variant="flat" className="min-w-0 w-full">
            {message.reasoning !== null && !searched(message.parts, 0) && <ReasoningChain reasoning={message.reasoning} />}
            {message.parts.map((part, index) =>
              part.type === "text" || part.type === "chain" ? (
                <Said key={part.id} parts={message.parts} index={index} reasoning={message.reasoning} />
              ) : isSearchStep(part) ? (
                <SearchCard key={part.id} step={part} />
              ) : (
                <ToolCard key={part.id} step={part} />
              ),
            )}
          </MessageContent>
        </Message>
      )
  }
}

/** The user's message, as Oubli's `MessageBubble`: its attachments as cards above the bubble, then what they typed. */
function UserBubble({ text }: { text: string }) {
  const sent = useMemo(() => splitAttachments(text), [text])
  return (
    <Message from="user">
      <SentAttachments attachments={sent.attachments} />
      {sent.text && (
        <MessageContent
          variant="contained"
          className="min-w-0 w-full group-[.is-user]:bg-surface-100 group-[.is-user]:text-ink dark:group-[.is-user]:bg-surface-800 dark:group-[.is-user]:text-ink-inverse"
        >
          <p className="text-body-sm leading-relaxed whitespace-pre-wrap">{sent.text}</p>
        </MessageContent>
      )}
    </Message>
  )
}

function ReasoningChain({ reasoning }: { reasoning: Reasoning }) {
  const steps = useMemo(() => reasoningSteps(reasoning.text), [reasoning.text])
  return (
    <ChainOfThought className="my-3 space-y-2 text-xs" defaultOpen={reasoning.streaming} isStreaming={reasoning.streaming}>
      <ChainOfThoughtHeader>{reasoning.streaming ? "Thinking…" : "Chain of Thought"}</ChainOfThoughtHeader>
      <ChainOfThoughtContent>
        {steps.map((step, index) => (
          <ChainOfThoughtStep
            key={index}
            label={step.label ?? "Thinking"}
            status={reasoning.streaming && index === steps.length - 1 ? "active" : "complete"}
          >
            {step.body && <p className="whitespace-pre-wrap break-words text-xs text-ink-muted dark:text-ink-inverse-muted">{step.body}</p>}
          </ChainOfThoughtStep>
        ))}
      </ChainOfThoughtContent>
    </ChainOfThought>
  )
}

const TOOL_STATES = { running: "input-available", done: "output-available", failed: "output-error" } as const

/** Any tool but a search, as Oubli's tool part: opened, its whole input and output. */
function ToolCard({ step }: { step: Step }) {
  const failed = step.state === "failed"
  // A globe view opens its drawer by itself only when the chat saw the tool at work, not in a chat opened again.
  const live = useRef(step.state === "running")
  const globe = useMemo(() => globeViewFromToolPart({
    kind: "tool", key: step.id, id: step.id, name: step.name ?? "", path: [], progress: [],
    input: step.input, output: step.output, finished: step.state === "done",
  }), [step])
  return (
    <>
    {globe !== null && <GlobeChip view={globe} live={live.current} />}
    <Tool className="my-3 overflow-hidden border-surface-200 dark:border-surface-700">
      <ToolHeader type="dynamic-tool" toolName={step.label} title={step.label} state={TOOL_STATES[step.state]} />
      {step.detail !== null && <p className="px-3 pb-2 text-xs text-ink-muted dark:text-ink-inverse-muted">{step.detail}</p>}
      {(step.input !== null || step.output !== null) && (
        <ToolContent>
          {step.input !== null && <ToolInput input={parsed(step.input)} />}
          {step.output !== null && <ToolOutput output={failed ? undefined : step.output} errorText={failed ? step.output : undefined} />}
        </ToolContent>
      )}
    </Tool>
    </>
  )
}

/** A tool's input as the JSON it is, or as text when it isn't JSON. */
function parsed(input: string): unknown {
  try {
    return JSON.parse(input)
  } catch {
    return input
  }
}

/**
 * What the model call that the part at `index` belongs to said: its text and its chain part, which closes it. A tool call
 * closes one that has none, as Oubli's `modelCall`.
 */
function modelCall(parts: Part[], index: number): Exclude<Part, { type: "tool" }>[] {
  const closes = parts.map((part, at) => part.type === "chain" ||
    (part.type === "tool" && parts.slice(at + 1).find((later) => later.type !== "tool")?.type !== "chain"))
  const end = closes.indexOf(true, index)
  return parts.slice(closes.slice(0, index).lastIndexOf(true) + 1, end < 0 ? undefined : end + 1).filter((part) => part.type !== "tool")
}

/** Whether that model call searched with its provider's own tools. */
const searched = (parts: Part[], index: number) =>
  modelCall(parts, index).some((part) => part.type === "chain" || splitServerToolCalls(part.text).calls.length > 0)

/** A text or chain part. A model call that searched is one Chain of Thought, above its answer, where its first part is. */
function Said({ parts, index, reasoning }: { parts: Part[]; index: number; reasoning: Reasoning | null }) {
  const part = parts[index]
  const call = modelCall(parts, index)
  const chain = call.find((said) => said.type === "chain")
  const text = part?.type === "text" ? splitServerToolCalls(part.text).text : ""
  return (
    <>
      {call[0] === part && searched(parts, index) && (
        <ServerResearch
          said={[
            ...(reasoning !== null && searched(parts, 0) && modelCall(parts, 0)[0] === part ? [{ kind: "reasoning" as const, text: reasoning.text }] : []),
            ...call.flatMap((said) => (said.type === "text" ? [{ kind: "text" as const, text: said.text }] : [])),
          ]}
          calls={chain?.serverToolCalls}
          sources={chain?.citations.map(({ title, url }) => ({ label: citationLabel(title ?? undefined, url), url }))}
          streaming={chain === undefined && index === parts.length - 1}
        />
      )}
      {text.trim() && <div className="my-2"><MessageResponse>{text}</MessageResponse></div>}
    </>
  )
}

/** Any search tool (`brave_*`, `exa_*`, `search_engine`, `places_search`, phone search tools), as Oubli's `SearchChain`. */
function SearchCard({ step }: { step: Step }) {
  const search = useMemo(() => parseSearchStep(step), [step])
  const pending = step.state === "running"
  const failed = step.state === "failed"
  const [query, ...queries] = search.queries
  return (
    <ChainOfThought className="my-3" defaultOpen={pending || search.pictures.length > 0 || failed}>
      <ChainOfThoughtHeader>{search.title}</ChainOfThoughtHeader>
      <ChainOfThoughtContent>
        <ChainOfThoughtStep
          icon={SearchIcon}
          label={query === undefined ? search.title : `Searching for “${query}”`}
          status={pending && search.pills.length === 0 && search.pictures.length === 0 ? "active" : "complete"}
        >
          {queries.length > 0 && (
            <ChainOfThoughtSearchResults>
              {queries.map((q) => <ChainOfThoughtSearchResult key={q}>{q}</ChainOfThoughtSearchResult>)}
            </ChainOfThoughtSearchResults>
          )}
        </ChainOfThoughtStep>
        {search.pills.length > 0 && (
          <ChainOfThoughtStep icon={GlobeIcon} label={`Found ${search.pills.length} ${search.pills.length === 1 ? "source" : "sources"}`} status={pending ? "active" : "complete"}>
            <ChainOfThoughtSearchResults>
              {search.pills.map((pill) => (
                <ChainOfThoughtSearchResult key={pill.url ?? pill.label} title={pill.title} className="max-w-full">
                  {pill.url ? <a href={pill.url} className="truncate">{pill.label}</a> : <span className="truncate">{pill.label}</span>}
                </ChainOfThoughtSearchResult>
              ))}
            </ChainOfThoughtSearchResults>
          </ChainOfThoughtStep>
        )}
        {search.pictures.length > 0 && (
          <ChainOfThoughtStep icon={ImageIcon} label={`Found ${search.pictures.length} ${search.pictures.length === 1 ? "picture" : "pictures"}`} status={pending ? "active" : "complete"}>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-3 gap-y-1">
              {search.pictures.map((pic, idx) => (
                <ChainOfThoughtImage key={`${pic.imageUrl}-${idx}`} caption={pic.title}>
                  {pic.localIndex !== undefined ? (
                    <button type="button" aria-label={pic.title ?? "Image result"} onClick={() => window.RenChat?.postMessage(JSON.stringify({ type: "image", step: step.id, n: pic.localIndex ?? 1 }))}>
                      <Image src={pic.imageUrl} alt={pic.title ?? ""} loading="lazy" referrerPolicy="no-referrer" className="max-h-56 border" />
                    </button>
                  ) : (
                    <a href={pic.originUrl ?? pic.imageUrl} aria-label={pic.title ?? "Visual result"} className="relative">
                      <Image src={pic.imageUrl} alt={pic.title ?? ""} loading="lazy" referrerPolicy="no-referrer" className="max-h-56 border" />
                      {pic.duration !== undefined && (
                        <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-xs text-white">{pic.duration}</span>
                      )}
                    </a>
                  )}
                </ChainOfThoughtImage>
              ))}
            </div>
          </ChainOfThoughtStep>
        )}
        {search.summary !== undefined && <ChainOfThoughtStep label="Summary" description={<span className="whitespace-pre-wrap break-words">{search.summary}</span>} />}
        {failed && (
          <ChainOfThoughtStep label="The search failed" description={<span className="text-red-600 dark:text-red-400">{step.output ?? step.detail ?? `${search.title} failed.`}</span>} />
        )}
      </ChainOfThoughtContent>
    </ChainOfThought>
  )
}
