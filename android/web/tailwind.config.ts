import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Config } from "tailwindcss"
import ren from "./src/ren/tailwind.config"

const here = path.dirname(fileURLToPath(import.meta.url))

// Oubli desktop's own Tailwind config (Ink & Volt), scanning the phone's search and Discover pages, its agent panel chat, the Context widget's dream review, the voice
// agent's Matrix, Vibe's studio and the Oubli and ElevenLabs UI files they mount.
export default {
  ...ren,
  content: [path.join(here, "src/search/**/*.{html,tsx}"), path.join(here, "src/discover/**/*.{html,tsx}"), path.join(here, "src/panel/**/*.{html,tsx}"), path.join(here, "src/context/**/*.tsx"), path.join(here, "src/matrix/**/*.tsx"), path.join(here, "src/ren/**/*.{ts,tsx}"), path.join(here, "src/vibe/**/*.tsx"), path.join(here, "src/elevenlabs/**/*.tsx")],
} satisfies Config
