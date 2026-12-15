export type TripSession = 'Morning' | 'Evening'

export const getTripWaveForGrade = (grade: string, session: TripSession): number | null => {
  const normalized = String(grade || '').trim().toLowerCase()
  let band: 'early' | 'middle' | 'upper' | null = null

  if (['playgroup', 'pp1', 'pp2'].includes(normalized)) {
    band = 'early'
  } else {
    const match = normalized.match(/\d+/)
    const gradeNumber = match ? Number(match[0]) : null
    if (gradeNumber !== null && gradeNumber >= 1 && gradeNumber <= 2) band = 'early'
    else if (gradeNumber !== null && gradeNumber >= 3 && gradeNumber <= 5) band = 'middle'
    else if (gradeNumber !== null && gradeNumber >= 6 && gradeNumber <= 9) band = 'upper'
  }

  if (!band) return null
  if (session === 'Morning') return band === 'upper' ? 1 : band === 'middle' ? 2 : 3
  return band === 'early' ? 1 : band === 'middle' ? 2 : 3
}

export const getTripWaveGradeLabel = (session: TripSession, wave: number): string => {
  if (session === 'Morning') {
    return wave === 1 ? 'Grades 6–9' : wave === 2 ? 'Grades 3–5' : 'Playgroup–Grade 2'
  }
  return wave === 1 ? 'Playgroup–Grade 2' : wave === 2 ? 'Grades 3–5' : 'Grades 6–9'
}

export const getTripWavePickupLabel = (session: TripSession, wave: number): string => {
  if (session === 'Morning') return wave === 1 ? '5:00 AM' : wave === 2 ? '6:00 AM' : '7:00 AM'
  return wave === 1 ? '3:00 PM' : wave === 2 ? '4:00 PM' : '5:00 PM'
}
