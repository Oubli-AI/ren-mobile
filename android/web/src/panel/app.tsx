/*
 * The conversation the way ren desktop's agent panel draws it, rendering search tools and provider server-side
 * search with native AI Elements `<Task>` and `<ChainOfThought>` subcomponents from src/ren.
 */
import { useMemo } from "react"
import { ChainOfThought, ChainOfThoughtContent, ChainOfThoughtHeader, ChainOfThoughtImage, ChainOfThoughtSearchResult, ChainOfThoughtSearchResults, ChainOfThoughtStep } from "@/components/ai-elements/chain-of-thought"
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation"
import { Message, MessageContent } from "@/components/ai-elements/message"
import { MessageResponse } from "@/components/ai-elements/response"
import { Task, TaskContent, TaskTrigger } from "@/components/ai-elements/task"
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool"
import { SentAttachments } from "@/components/agent-panel/PromptAttachments"
import { type ChainPart, type Message as ChatMessage, type Reasoning, type Step, splitAttachments, tell, useChat } from "./model"
import { isSearchStep, parseSearchStep, parseXaiChain } from "./search"

export function PanelChat() {
  const chat = useChat()
  return (
    <Conversation className="h-dvh">
      <ConversationContent className="gap-5 px-4 py-5">
        {chat.messages.map((message) => <Bubble key={message.id} message={message} />)}
        {chat.working && (
          <div role="status" className="flex items-center gap-2 text-xs text-ink-muted dark:text-ink-inverse-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-volt" />
            Ren is working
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
  )
}

/** One message, as ren's `MessageBubble`: the user's in a contained bubble, Ren's flat. */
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
            {message.reasoning !== null && <ReasoningChain reasoning={message.reasoning} />}
            {message.parts.map((part) =>
              part.type === "text" ? (
                <div className="my-2" key={part.id}>
                  <MessageResponse>{part.text}</MessageResponse>
                </div>
              ) : part.type === "chain" ? (
                <ChainCard key={part.id} chain={part} />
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

/** The user's message, as ren's `MessageBubble`: its attachments as cards above the bubble, then what they typed. */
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

/** Reasoning split at its bold labels into steps, as ren's `reasoningSteps`. */
function reasoningSteps(text: string): { label: string; body: string }[] {
  const steps: { label: string; body: string }[] = []
  const pattern = /\*\*([^*\n]+)\*\*\s*/g
  let match: RegExpExecArray | null
  let cursor = 0
  let label = ""
  while ((match = pattern.exec(text)) !== null) {
    const body = text.slice(cursor, match.index).trim()
    if (label || body) steps.push({ label: label || "Thinking", body })
    label = (match[1] ?? "").trim()
    cursor = pattern.lastIndex
  }
  const tail = text.slice(cursor).trim()
  if (label || tail) steps.push({ label: label || "Thinking", body: tail })
  return steps
}

function ReasoningChain({ reasoning }: { reasoning: Reasoning }) {
  const steps = useMemo(() => reasoningSteps(reasoning.text), [reasoning.text])
  return (
    <ChainOfThought className="my-3 space-y-2 text-xs" defaultOpen={reasoning.streaming} isStreaming={reasoning.streaming}>
      <ChainOfThoughtHeader>{reasoning.streaming ? "Thinking…" : "Chain of Thought"}</ChainOfThoughtHeader>
      <ChainOfThoughtContent>
        {steps.map((step, index) => (
          <ChainOfThoughtStep
            key={`${index}-${step.label}`}
            label={step.label}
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

/** Any tool but a search, as ren's tool part: opened, its whole input and output. */
function ToolCard({ step }: { step: Step }) {
  const failed = step.state === "failed"
  return (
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

/** A model call's server-side search tool calls and web citations, rendered directly with `<Task>` + `<ChainOfThought>` subcomponents. */
function ChainCard({ chain }: { chain: ChainPart }) {
  const parsedChain = useMemo(() => parseXaiChain(chain), [chain])
  const count = parsedChain.citations.length
  return (
    <Task className="my-3" defaultOpen={count > 0}>
      <TaskTrigger
        title="Web & X Research"
        description={count > 0 ? `${count} cited sources` : `${parsedChain.steps.length} search steps`}
        status="success"
      />
      <TaskContent>
        {parsedChain.steps.map((step) => (
          <ChainOfThoughtStep key={step.id} label={step.label} status="complete">
            {step.pills.length > 0 && (
              <ChainOfThoughtSearchResults>
                {step.pills.map((pill) => <ChainOfThoughtSearchResult key={pill}>{pill}</ChainOfThoughtSearchResult>)}
              </ChainOfThoughtSearchResults>
            )}
            {step.imageUrl !== undefined && (
              <ChainOfThoughtImage caption={step.label}>
                <a href={step.imageUrl} className="block max-h-full max-w-full">
                  <img src={step.imageUrl} alt={step.label} loading="lazy" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
                </a>
              </ChainOfThoughtImage>
            )}
          </ChainOfThoughtStep>
        ))}
        {parsedChain.citations.length > 0 && (
          <ChainOfThoughtStep label={`Sources (${parsedChain.citations.length})`} status="complete">
            <ChainOfThoughtSearchResults>
              {parsedChain.citations.map((pill) => (
                <ChainOfThoughtSearchResult key={pill.url ?? pill.label} title={pill.title}>
                  {pill.url ? <a href={pill.url} className="hover:underline">{pill.label}</a> : pill.label}
                </ChainOfThoughtSearchResult>
              ))}
            </ChainOfThoughtSearchResults>
          </ChainOfThoughtStep>
        )}
      </TaskContent>
    </Task>
  )
}

/** Any search tool (`brave_*`, `exa_*`, `search_engine`, `places_search`, phone search tools), rendered directly with `<Task>` + `<ChainOfThought>` subcomponents. */
function SearchCard({ step }: { step: Step }) {
  const search = useMemo(() => parseSearchStep(step), [step])
  const pending = step.state === "running"
  const failed = step.state === "failed"
  const hasBody = search.queries.length > 0 || search.pills.length > 0 || search.pictures.length > 0 || Boolean(search.summary) || failed
  return (
    <Task className="my-3" defaultOpen={pending || search.pictures.length > 0 || failed}>
      <TaskTrigger title={search.title} description={search.description} status={search.status} />
      {hasBody && (
        <TaskContent>
          {search.queries.length > 0 && (
            <ChainOfThoughtStep label="Searching for" status={pending && search.pills.length === 0 ? "active" : "complete"}>
              <ChainOfThoughtSearchResults>
                {search.queries.map((q) => <ChainOfThoughtSearchResult key={q}>{q}</ChainOfThoughtSearchResult>)}
              </ChainOfThoughtSearchResults>
            </ChainOfThoughtStep>
          )}
          {search.pills.length > 0 && (
            <ChainOfThoughtStep label={`Sources (${search.pills.length})`} status={pending ? "active" : "complete"}>
              <ChainOfThoughtSearchResults>
                {search.pills.map((pill) => (
                  <ChainOfThoughtSearchResult key={pill.url ?? pill.label} title={pill.title}>
                    {pill.url ? <a href={pill.url} className="hover:underline">{pill.label}</a> : pill.label}
                  </ChainOfThoughtSearchResult>
                ))}
              </ChainOfThoughtSearchResults>
            </ChainOfThoughtStep>
          )}
          {search.pictures.length > 0 && (
            <ChainOfThoughtStep label="Visual results" status={pending ? "active" : "complete"}>
              <div className="grid grid-cols-2 gap-3">
                {search.pictures.map((pic, idx) => (
                  <ChainOfThoughtImage key={`${pic.imageUrl}-${idx}`} caption={pic.title}>
                    {pic.localIndex !== undefined ? (
                      <button
                        type="button"
                        aria-label={pic.title ?? "Image result"}
                        className="block max-h-full max-w-full"
                        onClick={() => tell({ type: "image", step: step.id, n: pic.localIndex ?? 1 })}
                      >
                        <img src={pic.imageUrl} alt={pic.title ?? ""} loading="lazy" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
                      </button>
                    ) : (
                      <a href={pic.originUrl ?? pic.imageUrl} aria-label={pic.title ?? "Visual result"} className="relative block max-h-full max-w-full">
                        <img src={pic.imageUrl} alt={pic.title ?? ""} loading="lazy" referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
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
          {search.summary !== undefined && (
            <p className="whitespace-pre-wrap break-words text-xs text-ink-muted dark:text-ink-inverse-muted">{search.summary}</p>
          )}
          {failed && <p className="text-xs text-red-600 dark:text-red-400">{step.output ?? step.detail ?? `${search.title} failed.`}</p>}
        </TaskContent>
      )}
    </Task>
  )
}
