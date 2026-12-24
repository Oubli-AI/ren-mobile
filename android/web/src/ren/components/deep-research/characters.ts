/** The people on Squad's stage: a still picture of each, and their 3D model from Oubli's server (`podcast.CHARACTERS`). */
import arjun from '@/assets/characters/arjun.webp'
import eleanor from '@/assets/characters/eleanor.webp'
import freya from '@/assets/characters/freya.webp'
import kenji from '@/assets/characters/kenji.webp'
import maya from '@/assets/characters/maya.webp'
import omar from '@/assets/characters/omar.webp'
import sofia from '@/assets/characters/sofia.webp'
import zuri from '@/assets/characters/zuri.webp'
import { resolveResearchArtifactUrl } from '@/lib/deep-research-api'

export const STILLS: Readonly<Record<string, string>> = { arjun, eleanor, freya, kenji, maya, omar, sofia, zuri }

const models = new Map<string, Promise<string>>()

/** Someone's model, as an address in the page: the 3D loader's own request carries no pass to the server. */
export function characterModel(name: string): Promise<string> {
  const known = models.get(name)
  if (known) return known
  const model = fetch(resolveResearchArtifactUrl(`/deep-research/characters/${name}.glb`) ?? '', { credentials: 'include' })
    .then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${name}`)
      return URL.createObjectURL(await response.blob())
    })
  model.catch(() => models.delete(name))
  models.set(name, model)
  return model
}
