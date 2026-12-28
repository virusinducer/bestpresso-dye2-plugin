import { copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { replaceOnce } from '../../scripts/lib/patch.mjs'

// Cleaning profiles are selected like any other profile: the cup loads it, the home card shows it and the
// menu closes. Upstream kept the coffee profile on the card while the machine already held the cleaning
// profile, and only put coffee back when the menu was closed with its own button.
// Rule: the card always shows what Decaid has loaded. After a finished cleaning the coffee profile returns.
export function apply({ root, repoRoot }) {
  const src = (...parts) => join(root, 'src', ...parts)
  copyFileSync(join(repoRoot, 'assets', 'skin', 'cleaningCards.ts'), src('features', 'cleaning', 'cleaningCards.ts'))
  copyFileSync(join(repoRoot, 'assets', 'skin', 'cleaning.css'), src('features', 'cleaning', 'cleaning.css'))

  const data = src('features', 'brew', 'useBrewingData.ts')
  replaceOnce(data, '  const cleaningRestoreWorkflow = useRef<DecaidWorkflowPatch | null>(null)\n', '  const cleaningRestoreWorkflow = useRef<DecaidWorkflowPatch | null>(null)\n  const cleaningRestoreAdHocId = useRef<string | null>(null)\n', 'restore refs')
  // The loaded profile is always one of the cards. Upstream left it out when it was neither a favorite nor
  // chosen in this skin, and then showed the first favorite as if that were loaded.
  replaceOnce(
    src('api', 'decaid', 'adapters.ts'),
    '  const adHocProfileId = retainedAdHocProfileId === undefined ? inferredAdHocProfileId : retainedAdHocProfileId ?? undefined\n',
    '  const adHocProfileId = inferredAdHocProfileId ?? retainedAdHocProfileId ?? undefined\n',
    'loaded profile card',
  )
  // A cleaning card is there only while that cleaning is loaded. It cannot be swiped back to, because it would
  // then run as a normal shot: a cleaning always starts from the cleaning menu.
  replaceOnce(
    src('api', 'decaid', 'adapters.ts'),
    '  return adHocProfile && !favorites.some((profile) => profile.id === adHocProfile.id)\n',
    '  return adHocProfile && (adHocProfile.id === activeProfileId || !isCleaningProfile(adHocProfile)) && !favorites.some((profile) => profile.id === adHocProfile.id)\n',
    'cleaning card leaves',
  )
  // Another profile was chosen, here or elsewhere: the cleaning is off.
  replaceOnce(
    data,
    '  const prepareCleaningSequence = async (profileId: string) => {\n',
    `  const forgetCleaning = () => {
    // The coffee card that the cleaning card replaced returns, as after a finished cleaning.
    if (cleaningRestoreWorkflow.current) retainedAdHocProfileId.current = cleaningRestoreAdHocId.current
    pendingCleaningSequence.current = null
    cleaningRestoreWorkflow.current = null
    setCleaningPreparedProfileId(null)
  }

  const prepareCleaningSequence = async (profileId: string) => {
`,
    'forget cleaning',
  )
  replaceOnce(
    data,
    '      if (!cleaningRestoreWorkflow.current) cleaningRestoreWorkflow.current = cleaningRestorePatch(await getWorkflow())\n',
    `      if (!cleaningRestoreWorkflow.current) {
        const before = await getWorkflow()
        if (before.profile?.beverage_type?.trim().toLowerCase() !== 'cleaning') {
          cleaningRestoreWorkflow.current = cleaningRestorePatch(before)
          cleaningRestoreAdHocId.current = retainedAdHocProfileId.current
        }
      }
`,
    'remember coffee',
  )
  replaceOnce(data, '      await prepareCleaningProfileForEspressoStart(executionProfile, {\n', '      const loaded = await prepareCleaningProfileForEspressoStart(executionProfile, {\n', 'loaded workflow')
  replaceOnce(
    data,
    '      setCleaningPreparedProfileId(profileId)\n      return true\n',
    `      setCleaningPreparedProfileId(profileId)
      if (!resolveFavoriteProfileSlots(allProfilesRef.current, favoriteAssignments.current).includes(profileId)) retainedAdHocProfileId.current = profileId
      setModel((current) => applyWorkflow({ ...current, activeProfileId: profileId }, loaded, profileRecords.current, favoriteAssignments.current, retainedAdHocProfileId.current))
      return true
`,
    'show cleaning card',
  )
  // Even if the direct upload fails, Decaid itself must go back to coffee.
  replaceOnce(data, '          if (restorePatch.profile) await setMachineProfile(restorePatch.profile)\n          await updateWorkflow(restorePatch)\n', '          if (restorePatch.profile) await setMachineProfile(restorePatch.profile).catch(() => undefined)\n          await updateWorkflow(restorePatch)\n', 'restore after failure')
  replaceOnce(
    data,
    `        } catch {
          // The original profile remains the desired recovery target in Decaid.
        }
      }
`,
    `          retainedAdHocProfileId.current = cleaningRestoreAdHocId.current
        } catch {
          // The original profile remains the desired recovery target in Decaid.
        }
      }
      // Whatever Decaid holds now is what the card shows.
      try {
        const actual = await getWorkflow()
        setModel((current) => applyWorkflow(current, actual, profileRecords.current, favoriteAssignments.current, retainedAdHocProfileId.current))
      } catch { /* The regular refresh corrects the card. */ }
`,
    'failed load',
  )
  replaceOnce(
    data,
    '            cleaningRestoreWorkflow.current = null\n            setModel((current) => applyWorkflow(current, workflow,',
    '            cleaningRestoreWorkflow.current = null\n            retainedAdHocProfileId.current = cleaningRestoreAdHocId.current\n            setModel((current) => applyWorkflow(current, workflow,',
    'coffee after cleaning',
  )
  replaceOnce(
    data,
    '      if (!isFavorite) retainedAdHocProfileId.current = profileId\n      setModel((current) => applyWorkflow({ ...current, activeProfileId: profileId }, workflow,',
    '      forgetCleaning()\n      if (!isFavorite) retainedAdHocProfileId.current = profileId\n      setModel((current) => applyWorkflow({ ...current, activeProfileId: profileId }, workflow,',
    'coffee chosen',
  )
  // The 15-second refresh used to look away while a cleaning profile was loaded.
  replaceOnce(data, '    const refreshWorkflow = window.setInterval(() => {\n      getWorkflow().then((workflow) => {\n        if (disposed) return\n', '    const refreshWorkflow = window.setInterval(() => {\n      const cleaningBefore = pendingCleaningSequence.current\n      getWorkflow().then((workflow) => {\n        if (disposed || cleaningStartInFlight.current || pendingCleaningSequence.current !== cleaningBefore) return\n', 'refresh start')
  replaceOnce(
    data,
    "        if (disposed || liveShotSession.current || (workflow.profile?.beverage_type?.toLowerCase() === 'cleaning' && cleaningRestoreWorkflow.current)) return\n",
    `        if (disposed || liveShotSession.current || cleaningStartInFlight.current) return
        if (cleaningBefore && workflow.profile?.beverage_type?.trim().toLowerCase() !== 'cleaning') {
          pendingCleaningSequence.current = null
          cleaningRestoreWorkflow.current = null
          setCleaningPreparedProfileId(null)
        }
`,
    'refresh skip',
  )

  const shell = src('app', 'AppShell.tsx')
  replaceOnce(shell, '    if (await onCancelCleaning()) setCleaningPickerOpen(false)\n', '    setCleaningPickerOpen(false)\n', 'close menu')
  replaceOnce(shell, 'onPrepareCleaning, onCancelCleaning, onDismissLiveBrew', 'onPrepareCleaning, onDismissLiveBrew', 'unused cancel')
  replaceOnce(shell, 'onPrepare={onPrepareCleaning} onDismiss', 'onPrepare={async (profileId) => { const loaded = await onPrepareCleaning(profileId); if (loaded) setCleaningPickerOpen(false); return loaded }} onDismiss', 'select closes menu')

  const picker = src('features', 'cleaning', 'CleaningSequencePicker.tsx')
  replaceOnce(picker, "import { cleaningPreparationStatus } from './cleaningSequence'\n", "import { cleaningPreparationStatus } from './cleaningSequence'\nimport { cleaningCards } from './cleaningCards'\nimport './cleaning.css'\n", 'imports')
  replaceOnce(picker, '  const visibleProfiles = profiles.slice(0, 8)\n', '  const cards = cleaningCards(profiles)\n  const visibleProfiles = cards.map((card) => card.profile)\n', 'visible profiles')
  replaceOnce(picker, 'useState<string | null>(visibleProfiles.length === 1 ? visibleProfiles[0].id : null)', 'useState<string | null>(preparedProfileId)', 'nothing preselected')
  replaceOnce(picker, '  const autoPrepareRequested = useRef(false)\n', '', 'auto load ref')
  // A single cleaning profile used to load as soon as the menu opened.
  replaceOnce(
    picker,
    `  const onlyProfileId = visibleProfiles.length === 1 ? visibleProfiles[0].id : null
  useEffect(() => {
    if (!onlyProfileId || interactionLocked || autoPrepareRequested.current) return
    autoPrepareRequested.current = true
    void selectProfile(onlyProfileId)
  }, [onlyProfileId, interactionLocked, selectProfile])

`,
    '',
    'auto load',
  )
  replaceOnce(picker, 'import { useCallback, useEffect, useRef, useState, type CSSProperties }', 'import { useCallback, useRef, useState, type CSSProperties }', 'react import')
  replaceOnce(picker, '    if (preparedProfileId === profileId) return\n', '    if (preparedProfileId === profileId) { void onDismiss(); return }\n', 'already loaded')
  replaceOnce(picker, '[interactionLocked, onPrepare, preparedProfileId]', '[interactionLocked, onDismiss, onPrepare, preparedProfileId]', 'dependencies')
  replaceOnce(picker, '        {visibleProfiles.map((profile) => {\n', "        {cards.map(({ profile, detail }) => {\n          const loading = status === 'loading' && selectedProfileId === profile.id\n", 'cards')
  replaceOnce(picker, "cleaning-picker-card--selected' : ''}`}", "cleaning-picker-card--selected' : ''}${loading ? ' cleaning-picker-card--loading' : ''}`}", 'card class')
  replaceOnce(picker, '            <img src={selected ? cleaningProfileSelected : cleaningProfile} alt="" />\n            <strong>{profile.name}</strong>\n', `            <img src={selected ? cleaningProfileSelected : cleaningProfile} alt="" />
            <strong>{profile.name}{detail && <small>{detail}</small>}</strong>
            <span className="cleaning-picker-card__select"><img src={brewAction} alt="" />{loading ? t('shell.cleaning.loading').split(' ')[0] + '…' : t('library.action.select')}</span>
`, 'cup button')
}
