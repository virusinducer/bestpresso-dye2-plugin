import { copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { replaceOnce } from '../../scripts/lib/patch.mjs'

// Upstream shows nothing real until every start-up request has answered, including the machine settings.
// Those are read from the DE1 over Bluetooth: 5 to 14 seconds on a Teclast P80X, against 0.5 s for the rest.
// They are only needed to copy the machine's flush settings into the workflow, so that now happens afterwards.
export function apply({ root, repoRoot }) {
  const src = (...parts) => join(root, 'src', ...parts)
  copyFileSync(join(repoRoot, 'assets', 'skin', 'homeCards.ts'), src('features', 'brew', 'homeCards.ts'))
  const data = src('features', 'brew', 'useBrewingData.ts')
  replaceOnce(data, "import { rinseWorkflowPatchFromMachineSettings } from './flushSettings'\n", "import { rinseWorkflowPatchFromMachineSettings } from './flushSettings'\nimport { readHomeCards, saveHomeCards } from './homeCards'\n", 'imports')

  replaceOnce(
    data,
    'Promise.all([getWorkflow(), machineSettingsRequest, getProfiles(), getFavoriteAssignments().catch(() => null), latestShotRequest, shotHistoryRequest])\n      .then(async ([initialWorkflow, machineSettings, records, assignments, latestShot, historyResult]) => {\n',
    'Promise.all([getWorkflow(), getProfiles(), getFavoriteAssignments().catch(() => null), latestShotRequest, shotHistoryRequest])\n      .then(([initialWorkflow, records, assignments, latestShot, historyResult]) => {\n',
    'start-up requests',
  )
  replaceOnce(
    data,
    `        let workflow = rememberFlushDuration(initialWorkflow)
        const rinsePatch = machineSettings && rinseWorkflowPatchFromMachineSettings(workflow, machineSettings)
        if (rinsePatch) {
          try {
            workflow = rememberFlushDuration(await updateWorkflow(rinsePatch))
            if (disposed) return
          } catch {
            workflow = initialWorkflow
          }
        }
`,
    '        const workflow = rememberFlushDuration(initialWorkflow)\n        void copyMachineFlushSettings(initialWorkflow)\n',
    'flush settings',
  )
  // By the time the settings arrive another profile may be loaded, so only the flush values are sent, and
  // nothing at all when a shot is running or the flush settings were changed in the meantime.
  replaceOnce(
    data,
    '    const machineSettingsRequest = getMachineSettings().catch(() => null)\n',
    `    const machineSettingsRequest = getMachineSettings().catch(() => null)
    const copyMachineFlushSettings = async (initialWorkflow: Awaited<ReturnType<typeof getWorkflow>>) => {
      try {
        const machineSettings = await machineSettingsRequest
        if (!machineSettings || disposed) return
        const workflow = await getWorkflow()
        if (JSON.stringify(workflow.rinseData) !== JSON.stringify(initialWorkflow.rinseData)) return
        const patch = rinseWorkflowPatchFromMachineSettings(workflow, machineSettings)
        if (!patch || disposed || liveShotSession.current || utilityOperationSession.current || cleaningStartInFlight.current) return
        rememberFlushDuration(await updateWorkflow(patch))
      } catch { /* The next start tries again. */ }
    }
`,
    'flush settings later',
  )

  // The person's own cards while Decaid answers.
  replaceOnce(
    data,
    'useState<BrewingScreenModel>(() => withUnknownSteamState({ ...brewingFixture, profiles: fixtureProfiles.slice(0, 5), previousShot: null }))\n',
    'useState<BrewingScreenModel>(() => withUnknownSteamState({ ...brewingFixture, profiles: fixtureProfiles.slice(0, 5), previousShot: null, ...readHomeCards<BrewingScreenModel[\'profiles\'][number]>(storedLastSelectedProfileId()) }))\n',
    'remembered cards',
  )
  replaceOnce(
    data,
    '  useEffect(() => { allProfilesRef.current = allProfiles }, [allProfiles])\n',
    `  useEffect(() => { allProfilesRef.current = allProfiles }, [allProfiles])
  useEffect(() => {
    const { profiles, activeProfileId } = model
    // The live connection can be up before the profiles are here; the sample cards are not worth keeping.
    if (connection !== 'connected' || !activeProfileId || !profileRecords.current.length) return
    const timer = window.setTimeout(() => saveHomeCards({ profiles, activeProfileId }), 500)
    return () => window.clearTimeout(timer)
  }, [connection, model.profiles, model.activeProfileId])
`,
    'remember cards',
  )
  // A card cannot be chosen before Decaid's profiles are here: it stays where it is, without an error.
  replaceOnce(
    data,
    '    if (profileDeletionInFlight.current) return false\n    const profile = allProfiles.find((candidate) => candidate.id === profileId)\n    if (!profile) {\n',
    "    if (profileDeletionInFlight.current) return false\n    if (connection !== 'fixture' && !profileRecords.current.length) return false\n    const profile = allProfiles.find((candidate) => candidate.id === profileId)\n    if (!profile) {\n",
    'too early',
  )
}
