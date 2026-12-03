// Helpers for turning the session store's intake data (full_name, age, sex)
// into the shapes the Pronator and SmileFA modules expect.

/** Store age (number or numeric string) -> whole years, or undefined when missing/invalid. */
export function ageFromStore(age) {
  if (age === '' || age == null) return undefined
  const n = Number(age)
  return Number.isInteger(n) && n >= 0 ? n : undefined
}

/** Approximate year of birth (current year minus age), or undefined when age is missing/invalid. */
export function yearOfBirthFromAge(age, now = new Date()) {
  const n = ageFromStore(age)
  return n === undefined ? undefined : now.getFullYear() - n
}
/** Store sex -> Pronator gender value. */
export function toPronatorGender(sex) {
  return {
    Male: 'male',
    Female: 'female',
    Other: 'other',
    'Prefer not to say': 'prefer_not_to_say',
  }[sex]
}

/** Store sex -> PLR gender value (PLR uses the same values as Pronator). */
export const toPlrGender = toPronatorGender

/** Store sex -> Speech sex value (Speech keeps its original 'm' / 'f' codes). */
export function toSpeechSex(sex) {
  return {
    Male: 'm',
    Female: 'f',
    Other: 'other',
    'Prefer not to say': 'prefer_not_to_say',
  }[sex]
}

/**
 * Store sex -> SmileFA gender value. SmileFA has no 'Other' option, so it maps
 * to 'Prefer not to say'.
 */
export function toSmileFaGender(sex) {
  return {
    Male: 'male',
    Female: 'female',
    Other: 'prefer_not',
    'Prefer not to say': 'prefer_not',
  }[sex]
}
