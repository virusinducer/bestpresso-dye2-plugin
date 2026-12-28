import { join } from 'node:path'
import { replaceOnce } from '../../scripts/lib/patch.mjs'

// Upstream finds the active profile by title and takes the first match. With two profiles of the same
// name the carousel then jumps to the wrong card. Decaid reports the active profile's id as profileHash:
// use that, then the profile that was just active, and only then the title.
export function apply({ root }) {
  const src = (...parts) => join(root, 'src', ...parts)
  replaceOnce(src('api', 'decaid', 'types.ts'), 'export interface DecaidWorkflow {\n  name?: string\n', 'export interface DecaidWorkflow {\n  name?: string\n  profileHash?: string\n', 'workflow type')

  const adapters = src('api', 'decaid', 'adapters.ts')
  replaceOnce(
    adapters,
    'export function profileRecordsToDomain(records: DecaidProfileRecord[], workflow: DecaidWorkflow, fallback: BrewProfile[]) {\n',
    `// The hash changes when temperature or yield is adjusted for the current brew, so the title still decides
// which records qualify; the ids only choose between records of the same name.
export function activeRecordForWorkflow(records: DecaidProfileRecord[], workflow: DecaidWorkflow, currentId?: string) {
  const sameTitle = records.filter((record) => record.profile?.title === workflow.profile?.title)
  return sameTitle.find((record) => record.id === workflow.profileHash)
    ?? sameTitle.find((record) => record.id === currentId)
    ?? sameTitle[0]
}

export function profileRecordsToDomain(records: DecaidProfileRecord[], workflow: DecaidWorkflow, fallback: BrewProfile[], currentId?: string) {
  const activeRecord = activeRecordForWorkflow(records, workflow, currentId)
`,
    'domain signature',
  )
  replaceOnce(adapters, '    const isActive = profile.title === workflow.profile?.title\n', '    const isActive = record === activeRecord\n', 'active values')
  replaceOnce(adapters, 'export function activeProfileForWorkflow(profiles: BrewProfile[], records: DecaidProfileRecord[], workflow: DecaidWorkflow) {\n  const activeRecord = records.find((record) => record.profile?.title === workflow.profile?.title)\n', 'export function activeProfileForWorkflow(profiles: BrewProfile[], records: DecaidProfileRecord[], workflow: DecaidWorkflow, currentId?: string) {\n  const activeRecord = activeRecordForWorkflow(records, workflow, currentId)\n', 'active profile')
  replaceOnce(adapters, '  const allProfiles = profileRecordsToDomain(records, workflow, model.profiles)\n  const active = activeProfileForWorkflow(allProfiles, records, workflow)\n', '  const allProfiles = profileRecordsToDomain(records, workflow, model.profiles, model.activeProfileId)\n  const active = activeProfileForWorkflow(allProfiles, records, workflow, model.activeProfileId)\n', 'apply workflow')

  // After a selection the chosen profile is the current one, even if its adjusted recipe has a new hash.
  replaceOnce(
    src('features', 'brew', 'useBrewingData.ts'),
    '      if (!isFavorite) retainedAdHocProfileId.current = profileId\n      setModel((current) => applyWorkflow(current, workflow,',
    '      if (!isFavorite) retainedAdHocProfileId.current = profileId\n      setModel((current) => applyWorkflow({ ...current, activeProfileId: profileId }, workflow,',
    'selected profile',
  )

  // A touch swipe usually ends without a click, so the "ignore this click" mark stayed set and
  // swallowed the next real tap on a card. Every new touch starts clean.
  replaceOnce(
    src('features', 'brew', 'BrewingPanel.tsx'),
    "    if (event.pointerType === 'mouse' && event.button !== 0) return\n",
    "    if (event.pointerType === 'mouse' && event.button !== 0) return\n    suppressClick.current = false\n",
    'tap after swipe',
  )
}
