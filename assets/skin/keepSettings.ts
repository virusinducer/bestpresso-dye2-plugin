// Keeps the skin's settings in Decaid's key-value store, copied into the fork by patches/bestpresso/05-keep-settings.mjs.
//
// localStorage belongs to the skin's address (localhost:<port>). Decaid derives that port from the skin's folder
// path and falls back to a temporary one when it is busy, so the address can change and the skin then starts
// empty: screensaver brightness back to 7%, the saved screen brightness gone. The store does not depend on it.

const NAMESPACE = 'bestpresso-dye'
const KEY = 'settings'
const READ_ATTEMPTS = 4
const READ_TIMEOUT_MS = 2_000
const RETRY_MS = 3_000

type Snapshot = Record<string, string>

// bestpressoGateway says which Decaid to talk to, so it cannot live inside that Decaid.
export const isKept = (key: string) => key.startsWith('bestpresso') && key !== 'bestpressoGateway'

export function collect(storage: Storage): Snapshot {
  const snapshot: Snapshot = {}
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (key !== null && isKept(key)) snapshot[key] = storage.getItem(key) as string
  }
  return snapshot
}

// The store holds the newest state across every address, so it replaces what this address remembers.
export function restore(storage: Storage, snapshot: Snapshot) {
  for (const key of Object.keys(collect(storage))) if (!(key in snapshot)) storage.removeItem(key)
  for (const [key, value] of Object.entries(snapshot)) if (isKept(key) && typeof value === 'string') storage.setItem(key, value)
}

export async function keepSettings(
  apiBase: string,
  storage: Storage = window.localStorage,
  fetchImpl: typeof fetch = (input, init) => window.fetch(input, init),
  pause: (ms: number) => Promise<unknown> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
) {
  const url = `${apiBase}/store/${NAMESPACE}/${KEY}`
  // Unbound originals: restoring must not count as a change to push back.
  const proto = Object.getPrototypeOf(storage) as Storage
  const setItem = proto.setItem
  const removeItem = proto.removeItem
  let ready = false
  let timer: ReturnType<typeof setTimeout> | null = null
  let queue: Promise<unknown> = Promise.resolve()

  const push = (leaving = false) => {
    if (timer !== null) clearTimeout(timer)
    timer = null
    const body = JSON.stringify(collect(storage))
    const send = () => fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      // keepalive lets the request outlive the page, but only for small bodies.
      keepalive: leaving && body.length < 60_000,
    }).then((response) => { if (!response.ok) throw new Error(String(response.status)) })
    queue = (leaving ? send() : queue.then(send)).catch(() => schedule(RETRY_MS))
    return queue
  }
  const schedule = (delay = 250) => {
    if (!ready) return
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => { void push() }, delay)
  }

  const read = async (): Promise<Snapshot | null> => {
    const response = await fetchImpl(url, { cache: 'no-store', signal: AbortSignal.timeout?.(READ_TIMEOUT_MS) })
    if (response.status === 404) return null
    if (!response.ok) throw new Error(String(response.status))
    const value = await response.json() as unknown
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Snapshot : null
  }

  // Never write before a successful read: a fresh, empty address must not overwrite the good copy.
  const load = async () => {
    const snapshot = await read()
    if (snapshot) restore(storage, snapshot)
    ready = true
    if (!snapshot) await push()
  }

  proto.setItem = function (this: Storage, key: string, value: string) {
    setItem.call(this, key, value)
    if (this === storage && isKept(key)) schedule()
  }
  proto.removeItem = function (this: Storage, key: string) {
    removeItem.call(this, key)
    if (this === storage && isKept(key)) schedule()
  }
  if (typeof document !== 'undefined') {
    const flush = () => { if (timer !== null) void push(true) }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
    window.addEventListener('pagehide', flush)
  }

  for (let attempt = 0; attempt < READ_ATTEMPTS; attempt++) {
    try { return await load() }
    catch { if (attempt < READ_ATTEMPTS - 1) await pause(500) }
  }
  // Decaid did not answer in time: start with what this address has and keep trying. Once the stored copy
  // arrives, reload so every screen reads it.
  const later = async () => {
    try {
      const before = JSON.stringify(collect(storage))
      await load()
      if (JSON.stringify(collect(storage)) !== before && typeof window !== 'undefined') window.location.reload()
    } catch { setTimeout(() => { void later() }, RETRY_MS) }
  }
  setTimeout(() => { void later() }, RETRY_MS)
}
