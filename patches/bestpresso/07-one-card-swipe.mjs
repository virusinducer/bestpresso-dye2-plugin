import { join } from 'node:path'
import { replaceOnce } from '../../scripts/lib/patch.mjs'

// One swipe moves one card, however long or fast it is. Upstream adds momentum, so a quick flick could skip a profile.
export function apply({ root }) {
  const panel = join(root, 'src', 'features', 'brew', 'BrewingPanel.tsx')
  replaceOnce(
    panel,
    '      const steps = projectedProfileSteps(distance, gesture.velocity, gesture.stride, profiles.length)\n',
    '      const steps = projectedProfileSteps(distance, gesture.velocity, gesture.stride, profiles.length) === 0 ? 0 : -Math.sign(distance)\n',
    'swipe steps',
  )
  // The cards follow the finger no further than the one card the swipe will move.
  replaceOnce(panel, '    const maximumProgress = Math.max(1, profiles.length - 1)\n', '    const maximumProgress = 1\n', 'drag limit')
}
