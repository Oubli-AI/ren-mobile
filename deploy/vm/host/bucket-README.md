# Oubli's storage

Everything Oubli saves for its users, from the server, the phone and the desktop. Each user has one folder,
`panel/users/<user>/` (the user's id, hashed), holding:

| Folder | What it holds | Kept |
| --- | --- | --- |
| `session/<chat>/` | Chats and agent sessions (Strands' session manager) | 14 days after the last change |
| `context/<chat>/` | What a chat set aside from its own history (Strands) | with its chat |
| `panel-runtime/` | Each chat's event record, which the page replays | with its chat |
| `offloader/` | Large tool results agents put aside (Strands' context offloader) | 14 days |
| `deep_research/runs/<run>/` | Squad runs | 14 days after the last change |
| `tool-repairs/<tool>/` | The fixer's repairs of a tool | 14 days after the last change |
| `memory/transcripts/` | Past chats the memory job has filed | 14 days |
| `memory/journal/` | Chats waiting for the memory job | until filed |
| `memory/context/` | Context items the user saved | always |
| `memory/brain/` and the other `memory/` stores | Memory pages | always |
| `library/` | Library files the user saved | always |

Outside the users' folders:

| Folder | What it holds | Kept |
| --- | --- | --- |
| `panel/dreams-pending/` | Marks for users whose memory job is due | until the job runs |
| `deep_research/invitations/` | Guests invited to Squad runs | always |
| `workspace/` | Files agents made | always |

Once a day the server deletes what has passed its time, in one request, and with each deleted chat its title and
messages in Oubli's database (owner, 2026-12-25). The rules are `deploy/vm/host/bucket-cleanup.py` in Oubli-AI/ren-mobile.
