import { copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { appendOnce, replaceOnce } from '../../scripts/lib/patch.mjs'

// Restore the skin's settings from Decaid's store before anything reads them (see assets/skin/keepSettings.ts).
export function apply({ root, repoRoot }) {
  copyFileSync(join(repoRoot, 'assets', 'skin', 'keepSettings.ts'), join(root, 'src', 'keepSettings.ts'))
  const main = join(root, 'src', 'main.tsx')
  replaceOnce(
    main,
    "import { initPluginSlots } from './pluginSlot.ts'",
    "import { initPluginSlots } from './pluginSlot.ts'\nimport { keepSettings } from './keepSettings.ts'",
    'pluginSlot import',
  )
  replaceOnce(
    main,
    '\napplyBestpressoPreferences()\n',
    '\nvoid keepSettings(getDecaidEndpoints().apiBase).finally(() => {\napplyBestpressoPreferences()\n',
    'preferences call',
  )
  appendOnce(main, '}) // keepSettings', '}) // keepSettings\n')
}
