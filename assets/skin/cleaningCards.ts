// Which cleaning profiles the picker shows, copied into the fork by patches/bestpresso/09-cleaning-picker.mjs.
interface CleaningProfile { id: string; name: string; profileSteps?: unknown[] }

// An exact copy (same name, same steps) is shown once. Same-named profiles with different steps stay,
// with their number of steps as the difference.
export function cleaningCards<T extends CleaningProfile>(profiles: T[], limit = 8): { profile: T; detail: string | null }[] {
  const key = (profile: T) => profile.name.trim().toLowerCase()
  const recipe = (profile: T) => `${key(profile)}|${JSON.stringify(profile.profileSteps ?? profile.id)}`
  const unique = profiles.filter((profile, index) => profiles.findIndex((other) => recipe(other) === recipe(profile)) === index)
  return unique.slice(0, limit).map((profile) => ({
    profile,
    detail: unique.some((other) => other !== profile && key(other) === key(profile)) && profile.profileSteps
      ? `${profile.profileSteps.length} steps`
      : null,
  }))
}
