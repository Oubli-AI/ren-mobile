import { useState } from 'react'
import { X } from 'lucide-react'
import type { RepairInvestigation } from '@/lib/panel-stream'
import { plainText } from '@/lib/panel-stream'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const smallButton = 'rounded-lg border border-surface-200 dark:border-surface-700 px-3 py-1.5 text-xs font-medium hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-50'
const primaryButton = `${smallButton} bg-ink text-surface-0 hover:bg-ink/85 dark:bg-ink-inverse dark:text-surface-900`

export interface RepairPanelProps {
  repair: RepairInvestigation
  busy: boolean
  onApprove: () => void
  onDecline: () => void
  onCancel: () => void
  onRollback: () => void
  onDismiss: () => void
  /** Native surface only: focus the shell and open the fix for review in the Agent Panel. */
  onOpen?: () => void
  /** Native surface: an inline card (no dialog portal), diff and table collapsed behind "Open in Ron". */
  compact?: boolean
}

/** Headline for one investigation state. */
export function repairHeadline(repair: RepairInvestigation): string {
  const applied = Boolean(repair.applied) || repair.status === 'active'
  if (repair.state === 'investigating') return `${repair.tool} failed${repair.count ? ` (${repair.count}× ${repair.exceptionClass || 'error'})` : ''} — investigating`
  if (repair.state === 'approval') return `${repair.tool}: repair verified — apply it?`
  if (applied) return `${repair.tool} repaired and active`
  if (repair.declined || repair.status === 'declined') return `${repair.tool}: repair declined`
  if (repair.status === 'cancelled') return `${repair.tool}: investigation cancelled`
  if (repair.status === 'blocked') return `${repair.tool}: repair blocked — no isolated environment`
  if (repair.status === 'needs_maintainer') return `${repair.tool}: the defect is in Oubli, not the tool`
  if (repair.status === 'not_reproducible') return `${repair.tool}: the failure did not reproduce`
  if (repair.status === 'verified') return `${repair.tool}: repair verified but not applied`
  return `${repair.tool}: repair ${repair.status ?? 'failed'}`
}

function description(repair: RepairInvestigation): string {
  const applied = Boolean(repair.applied) || repair.status === 'active'
  const parts = [repair.summary || (repair.state === 'investigating'
    ? "Oubli's fixer is reproducing the failure in an isolated copy of Oubli; nothing changes until you approve."
    : 'No summary was produced.')]
  if (repair.sandbox) parts.push(`Sandbox: ${repair.sandbox}.`)
  if (repair.repairKind === 'adapter') parts.push('Repair kind: adapter (wraps the tool for your account; shared code untouched).')
  if (repair.repairKind === 'server') parts.push('Repair kind: browser server (your browser server restarts on the repaired copy when applied).')
  if (repair.status === 'needs_maintainer') parts.push('The proposed patch and test are stored in the revision manifest; it is never applied automatically.')
  if (repair.status === 'blocked') parts.push('Docker was not available on the API host, so the repair could not be verified. Nothing can be applied.')
  if (applied) parts.push('Oubli calls the tool again before saying it is fixed.')
  return parts.join(' ')
}

function Demonstrations({ repair }: { repair: RepairInvestigation }) {
  return <div className="overflow-x-auto">
    <table className="min-w-full text-left text-xs">
      <thead className="border-b border-surface-200 text-ink-muted dark:border-surface-800 dark:text-ink-inverse-muted">
        <tr>
          <th className="py-1.5 pr-3 font-medium">Kind</th>
          <th className="py-1.5 pr-3 font-medium">Input</th>
          <th className="py-1.5 pr-3 font-medium">Status</th>
          <th className="py-1.5 pr-3 font-medium">Dry run</th>
          <th className="py-1.5 font-medium">Source</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-surface-200/70 dark:divide-surface-800/70">
        {repair.demonstrations.map((demo, index) => <tr key={index}>
          <td className="py-1.5 pr-3">{demo.kind}</td>
          <td className="max-w-xs truncate py-1.5 pr-3" title={plainText(demo.input)}>{plainText(demo.input).slice(0, 80)}</td>
          <td className={`py-1.5 pr-3 ${demo.status === 'passed' ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>{demo.status}</td>
          <td className="py-1.5 pr-3">{demo.dry_run ? 'yes' : 'no'}</td>
          <td className="py-1.5">{demo.source ?? ''}</td>
        </tr>)}
        {!repair.demonstrations.length && <tr><td colSpan={5} className="py-2 text-ink-muted">No demonstrations were recorded.</td></tr>}
      </tbody>
    </table>
  </div>
}

function Actions({ repair, busy, onApprove, onDecline, onCancel, onRollback, onDismiss }: RepairPanelProps) {
  const applied = Boolean(repair.applied) || repair.status === 'active'
  if (repair.state === 'investigating') return <button type="button" className={smallButton} disabled={busy} onClick={onCancel}>Cancel</button>
  if (repair.state === 'approval') return <>
    <button type="button" className={smallButton} disabled={busy} onClick={onDecline}>Decline</button>
    <button type="button" className={primaryButton} disabled={busy || !repair.approvalToken} onClick={onApprove}>Approve</button>
  </>
  return <>
    <button type="button" className={smallButton} onClick={onDismiss}>Close</button>
    {applied && <button type="button" className={smallButton} disabled={busy} onClick={onRollback}>Roll back</button>}
  </>
}

/**
 * One tool-repair investigation. It started on its own from the server's tool-failure hook; the
 * user only decides. `investigating`: progress with Cancel. `approval`: the verified artifact
 * (cause, diff, five demonstrations, sandbox) with Approve / Decline; Approve echoes the approval
 * token the server bound to exactly this artifact. `done`: the terminal outcome (applied, declined,
 * failed, blocked, cancelled, needs_maintainer, not_reproducible) with Roll back when applied.
 */
export function RepairPanel(props: RepairPanelProps) {
  const { repair, compact, onOpen, onDecline, onDismiss } = props
  // X hides the card for this revision; the fixer keeps working and a later state shows again.
  const [hidden, setHidden] = useState('')
  if (hidden === `${repair.rev}:${repair.state}`) return null
  const close = <button type="button" aria-label="Hide" className="-m-1 shrink-0 rounded-md p-1 text-ink-muted hover:bg-surface-100 hover:text-ink dark:text-ink-inverse-muted dark:hover:bg-surface-800 dark:hover:text-ink-inverse"
    onClick={() => setHidden(`${repair.rev}:${repair.state}`)}><X className="h-3.5 w-3.5" aria-hidden /></button>
  if (compact) {
    return <div role={repair.state === 'approval' ? 'alertdialog' : 'status'} aria-live="polite" data-tool-repair data-state={repair.state} data-status={repair.status} className="p-3 text-xs">
      <div className="flex items-start gap-2">
        {repair.state === 'investigating' && <span className="mt-1 inline-block h-2 w-2 shrink-0 animate-pulse rounded-full bg-blurple-600 dark:bg-blurple-400" aria-hidden />}
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p className="font-semibold leading-snug">{repairHeadline(repair)}</p>
          <p className="mt-1 text-ink-muted dark:text-ink-inverse-muted leading-snug line-clamp-4">{description(repair)}</p>
          {repair.state === 'approval' && <p className="mt-1 text-[11px] text-ink-muted dark:text-ink-inverse-muted">{repair.demonstrations.filter((d) => d.status === 'passed').length}/{repair.demonstrations.length} demonstrations passed{repair.diff ? ' · diff available' : ''}</p>}
        </div>
        {close}
      </div>
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        {onOpen && repair.state === 'approval' && <button type="button" className={smallButton} onClick={onOpen}>Review fix</button>}
        <Actions {...props} />
      </div>
    </div>
  }
  if (repair.state === 'investigating') {
    return <div role="status" data-tool-repair-investigating className="mx-4 mb-3 flex items-start gap-3 rounded-xl border border-blurple-200 dark:border-blurple-900 bg-blurple-50/70 dark:bg-blurple-950/30 p-3 text-xs">
      <span className="mt-1 inline-block h-2 w-2 shrink-0 animate-pulse rounded-full bg-blurple-600 dark:bg-blurple-400" aria-hidden />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <p className="font-semibold leading-snug">{repairHeadline(repair)}</p>
        <p className="mt-1 leading-snug text-ink-muted dark:text-ink-inverse-muted">{description(repair)}</p>
        <div className="mt-2 flex justify-end"><Actions {...props} /></div>
      </div>
      {close}
    </div>
  }
  return <Dialog open onOpenChange={(open) => { if (!open) (repair.state === 'approval' ? onDecline : onDismiss)() }}>
    <DialogContent showCloseButton={false} className="max-w-2xl" data-tool-repair data-state={repair.state} data-status={repair.status}>
      <DialogHeader>
        <div className="flex items-start gap-2">
          <DialogTitle className="min-w-0 flex-1 text-base [overflow-wrap:anywhere]">{repairHeadline(repair)}</DialogTitle>
          {close}
        </div>
        <DialogDescription>{description(repair)}</DialogDescription>
      </DialogHeader>
      <div className="min-w-0">
        {repair.diff && <pre className="mb-3 max-h-48 overflow-auto rounded-lg bg-surface-100 p-2 text-[11px] leading-snug dark:bg-surface-800" data-repair-diff>{repair.diff}</pre>}
        <Demonstrations repair={repair} />
      </div>
      <DialogFooter className="gap-2"><Actions {...props} /></DialogFooter>
    </DialogContent>
  </Dialog>
}
