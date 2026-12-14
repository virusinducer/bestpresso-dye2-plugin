import { join } from 'node:path'
import { replaceOnce } from '../../scripts/lib/patch.mjs'

// An awake machine must never stay at screensaver brightness. Upstream restores only on the exact
// sleeping-to-awake step, which is lost when the machine connection drops (the app goes to the
// background) or the page reloads, and it gives up after one failed write.
export function apply({ root }) {
  const policy = join(root, 'src', 'features', 'settings', 'displayBrightnessPolicy.ts')
  replaceOnce(
    policy,
    '  persist: (value: number) => void\n}',
    '  persist: (value: number) => void\n  pause?: (ms: number) => Promise<unknown>\n}\n\n// Upstream\'s factory screensaver level: left behind by a lost setting, it is never a normal screen level.\nconst FACTORY_SCREENSAVER = 7\n// Decaid restarts its local server when the app returns, so the first requests can fail.\nconst RETRY_MS = [500, 1_500, 4_000]',
    'dependencies',
  )
  replaceOnce(
    policy,
    '  return {\n    choose:',
    '  const retrying = async <T>(operation: () => Promise<T>): Promise<T> => {\n    for (let attempt = 0; ; attempt++) {\n      try { return await operation() }\n      catch (error) {\n        if (attempt >= RETRY_MS.length) throw error\n        await (api.pause ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms))))(RETRY_MS[attempt])\n      }\n    }\n  }\n  return {\n    // The machine is seen awake, whatever happened before: undo any screensaver level still applied.\n    awake: (screensaver: number) => enqueue(async () => {\n      const state = await retrying(api.read)\n      const current = state.requestedBrightness ?? state.brightness\n      const leftover = current === screensaver || current === FACTORY_SCREENSAVER || current === 0\n      if (dimmed || leftover) {\n        const target = api.load() ?? beforeSleep ?? 100\n        if (current !== target) await retrying(() => api.write(target))\n      }\n      beforeSleep = null\n      dimmed = false\n    }),\n    choose:',
    'returned object',
  )
  replaceOnce(
    policy,
    'beforeSleep = saved ?? state?.requestedBrightness ?? state?.brightness ?? 100\n',
    'const seen = state?.requestedBrightness ?? state?.brightness\n      beforeSleep = saved ?? (seen === value || seen === FACTORY_SCREENSAVER ? 100 : seen) ?? 100\n',
    'capture before sleep',
  )
  replaceOnce(
    policy,
    'await api.write(api.load() ?? beforeSleep ?? 100)\n',
    'await retrying(() => api.write(api.load() ?? beforeSleep ?? 100))\n',
    'restore write',
  )

  const brewing = join(root, 'src', 'features', 'brew', 'useBrewingData.ts')
  replaceOnce(
    brewing,
    "        if (previousReadiness.current === 'sleeping') void restoreDisplay()\n        if (readiness !== 'disconnected') wakeScreenDismissed.current = false\n",
    "        // null is the first reading after a (re)connect or reload: the machine may have woken unseen.\n        if (readiness !== 'disconnected' && (previousReadiness.current === null || previousReadiness.current === 'sleeping' || previousReadiness.current === 'disconnected')) {\n          void displayBrightness.awake(readBestpressoPreferences().screensaverBrightness).catch(() => { /* Display support is optional. */ })\n        }\n        if (readiness !== 'disconnected') wakeScreenDismissed.current = false\n",
    'awake reading',
  )
}
