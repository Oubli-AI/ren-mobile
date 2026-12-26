/*
 * Oubli's face while it talks and listens: the obsidian Persona from AI Elements, played by its own player, with an ember
 * of Oubli's orange alight inside the glass. Until the player is here, and wherever it can't run, it is a still of itself.
 */
import { OBSIDIAN } from './obsidian.js'

const here = (path) => new URL(path, document.baseURI).href
/** The player comes once, for whoever asks first. */
let player
const fetched = () => (player ??= new Promise((ok, no) => {
  const tag = Object.assign(document.createElement('script'), { src: here('vendor/rive/rive.js'), onload: () => { rive.RuntimeLoader.setWasmUrl(here('vendor/rive/rive.wasm')); ok(rive) }, onerror: () => no(new Error('no player')) })
  document.head.append(tag)
}))

/** One orb. `look(state)` is idle, listening, thinking or speaking; `run(on)` lets it rest while nobody can see it. */
export function createPersona({ calm = false } = {}) {
  const el = document.createElement('span'), canvas = document.createElement('canvas')
  el.className = 'persona'; el.dataset.state = 'idle'
  canvas.width = canvas.height = 720
  el.append(canvas, document.createElement('i'), document.createElement('b'))
  let live, inputs = [], state = 'idle', on = true, asked = false

  const tell = () => { for (const input of inputs) input.value = input.name === state }
  async function wake() {
    if (asked || calm) return
    asked = true
    const { Rive } = await fetched(), bytes = Uint8Array.from(atob(OBSIDIAN), (c) => c.charCodeAt(0))
    live = new Rive({
      buffer: bytes.buffer, canvas, autoplay: true, stateMachines: 'default',
      onLoad() { inputs = live.stateMachineInputs('default') ?? []; tell(); el.dataset.live = ''; if (!on) live.stopRendering() },
    })
  }
  return {
    el, wake,
    look(next) { if (next === state) return; state = next; el.dataset.state = next; tell() },
    run(next) { if (next === on) return; on = next; if (!inputs.length) return; if (on) live.startRendering(); else live.stopRendering() },
  }
}
