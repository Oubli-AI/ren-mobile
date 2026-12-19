import { AgentWorkspace } from '@/components/agent-panel/AgentPanel'
import type { FullTask } from '@/pages/types/task'

export function RonTab({ task: _task }: { task: FullTask }) {
  return <AgentWorkspace destination="panel" />
}

export default RonTab
