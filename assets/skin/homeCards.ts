// The cards that were on the home screen last time, copied into the fork by patches/bestpresso/11-fast-home.mjs.
//
// Every return from DYE2 is a fresh start of the skin. Until Decaid has answered, upstream shows its sample
// profiles; this shows the person's own cards instead. Nothing here is a setting: what Decaid reports always
// replaces it, and the key does not start with "bestpresso", so keepSettings.ts leaves it out of the store.
const KEY = 'dye2-home-cards.v1'

interface Card { id: string; name: string }
export interface HomeCards<T extends Card> { profiles: T[]; activeProfileId: string }

export function readHomeCards<T extends Card>(lastSelectedId: string | null | undefined, storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): HomeCards<T> | null {
  try {
    const { profiles, activeProfileId } = JSON.parse(storage?.getItem(KEY) ?? '') as HomeCards<T>
    if (!Array.isArray(profiles) || !profiles.length || !profiles.every((card) => typeof card?.id === 'string' && typeof card.name === 'string')) return null
    const active = [lastSelectedId, activeProfileId].find((id) => profiles.some((card) => card.id === id))
    return { profiles, activeProfileId: active ?? profiles[0].id }
  } catch {
    return null
  }
}

export function saveHomeCards<T extends Card>(cards: HomeCards<T>, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(cards)) } catch { /* The sample cards show for a moment next time. */ }
}
