import { copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { replaceOnce } from '../../scripts/lib/patch.mjs'

// Lite mode for slow tablets, a switch in Settings > App experience. Measured on a Teclast P80X, nearly all
// of the delay after a swipe is the GPU repainting gradients and shadows. Lite mode paints flat colours and
// does not draw the card while it is dragged. Off by default, stored per device, and always dark.
//
// To switch this off, delete this file, assets/skin/lite.css and test/lite.test.mjs. Nothing else depends on it.
export function apply({ root, repoRoot }) {
  const src = (...parts) => join(root, 'src', ...parts)
  copyFileSync(join(repoRoot, 'assets', 'skin', 'lite.css'), src('styles', 'lite.css'))
  replaceOnce(src('App.tsx'), "import './styles/phone.css'", "import './styles/phone.css'\nimport './styles/lite.css'", 'phone import')

  const preferences = src('features', 'settings', 'bestpressoPreferences.ts')
  replaceOnce(preferences, '  animationsEnabled: boolean\n', '  animationsEnabled: boolean\n  liteMode: boolean\n', 'preference type')
  replaceOnce(preferences, '  animationsEnabled: true,\n', '  animationsEnabled: true,\n  liteMode: false,\n', 'preference default')
  replaceOnce(preferences, '    animationsEnabled: candidate.animationsEnabled !== false,\n', '    animationsEnabled: candidate.animationsEnabled !== false,\n    liteMode: candidate.liteMode === true,\n', 'preference reading')
  replaceOnce(
    preferences,
    "dataset.animations = preferences.animationsEnabled ? 'on' : 'off'\n",
    "dataset.animations = preferences.animationsEnabled && !preferences.liteMode ? 'on' : 'off'\n    if (!preferences.liteMode) delete document.documentElement.dataset.lite\n    else {\n      document.documentElement.dataset.lite = 'on'\n      document.documentElement.dataset.theme = 'dark'\n    }\n",
    'preference attributes',
  )
  replaceOnce(src('features', 'settings', 'useHomeAnimations.ts'), 'return preferences.animationsEnabled && !reducedMotion', 'return preferences.animationsEnabled && !preferences.liteMode && !reducedMotion', 'home animations')

  replaceOnce(
    src('features', 'settings', 'SettingsScreen.tsx'),
    "<SwitchSetting label={t('settings.experience.animations')}",
    "<SwitchSetting label=\"Lite mode\" hint=\"Flat colours, no shadows or animations. For slower tablets.\" checked={preferences.liteMode} onChange={(liteMode) => updatePreferences({ liteMode })} /><SwitchSetting label={t('settings.experience.animations')}",
    'animations switch',
  )

  const panel = src('features', 'brew', 'BrewingPanel.tsx')
  replaceOnce(panel, '    dragFrame.current?.schedule(', '    if (!preferences.liteMode) dragFrame.current?.schedule(', 'drag drawing')

  // Upstream's own test lists every setting, and the release build runs it.
  replaceOnce(join(root, 'test', 'bestpressoPreferences.test.ts'), '    animationsEnabled: true,\n    waterCriticalLevelMl: 500,\n', '    animationsEnabled: true,\n    liteMode: false,\n    waterCriticalLevelMl: 500,\n', 'settings list test')
}
