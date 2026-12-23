/** The live rooms other Oubli users invited this signed-in account to. */
import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { getSession } from '@/api/supabase'
import { fetchInvitations, joinRoom, type Invitation } from '@/lib/squad-rooms'
import { useAuthStore } from '@/stores/authStore'
import { useDeepResearchStore } from '@/stores/deepResearchStore'
import { SquadRoom } from './SquadRoom'

export interface OpenInvitation { invitation: Invitation; kind: 'screening' | 'round_table' }

const signedIn = async (): Promise<string> => {
  const token = (await getSession())?.access_token
  if (!token) throw new Error('Sign in to join this room.')
  return token
}

export function SquadInvitations({ onOpen }: { onOpen: (room: OpenInvitation) => void }) {
  const signedInAs = useAuthStore((state) => (state.isAuthenticated ? state.user?.id : undefined))
  const [invitations, setInvitations] = useState<Invitation[]>([])

  useEffect(() => {
    setInvitations([])
    if (!signedInAs) return
    let current = true
    const load = () => signedIn().then((token) => fetchInvitations(token)).then((found) => current && setInvitations(found)).catch(() => undefined)
    void load()
    window.addEventListener('focus', load)
    return () => {
      current = false
      window.removeEventListener('focus', load)
    }
  }, [signedInAs])

  const rooms = invitations.flatMap((invitation) =>
    invitation.rooms.flatMap((kind) => (kind === 'podcast' ? [] : [{ invitation, kind }])))
  if (!rooms.length) return null
  return (
    <section aria-label="Invitations" className="mx-auto w-full max-w-[760px] shrink-0 px-5 pt-4">
      <ul className="space-y-2">
        {rooms.map((room) => (
          <li key={`${room.invitation.session_id}-${room.kind}`} className="flex items-center gap-3 rounded-2xl border border-surface-200 bg-surface-0 px-4 py-3 dark:border-surface-800 dark:bg-surface-850">
            <Users aria-hidden className="h-4 w-4 shrink-0 text-blurple-700 dark:text-blurple-300" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-sans text-[14px] font-semibold text-ink dark:text-ink-inverse">{room.invitation.title}</p>
              <p className="truncate font-sans text-[12.5px] text-ink-muted dark:text-ink-inverse-muted">
                {room.invitation.invited_by} invited you to {room.kind === 'round_table' ? 'a round table' : 'listen to a podcast together'}
              </p>
            </div>
            <button type="button" onClick={() => onOpen(room)} className="h-9 shrink-0 rounded-full bg-ink px-4 font-sans text-[13px] font-semibold text-white dark:bg-ink-inverse dark:text-ink">
              Open
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function InvitedRoom({ room: { invitation, kind }, onClose }: { room: OpenInvitation; onClose: () => void }) {
  const name = useAuthStore((state) => state.user?.name ?? 'Guest')
  const liveRooms = useDeepResearchStore((state) => state.liveRooms)
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 scrollbar-thin">
      <div className="mx-auto max-w-[960px]">
        <button type="button" onClick={onClose} className="mb-4 font-sans text-[13px] font-semibold text-blurple-700 hover:underline dark:text-blurple-300">Back to Squad</button>
        <SquadRoom
          sessionId={invitation.session_id}
          kind={kind}
          available={liveRooms}
          join={async () => joinRoom(invitation.session_id, kind, { accessToken: await signedIn(), name })}
        />
      </div>
    </div>
  )
}
