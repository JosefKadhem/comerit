import { parseHoursToMinutes, parseMoneyToOre } from './format.js'

export function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-')
}

// Use calendar days in UTC so daylight saving cannot move the date to another week.
export function reportingWeek(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null
  const day = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) return null
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)
  const monday = day.toISOString().slice(0, 10)
  day.setUTCDate(day.getUTCDate() + 6)
  return { monday, sunday: day.toISOString().split('T')[0] }
}

export function weeklyAmounts(hours, rate) {
  let minutes, hourlyRateOre
  try {
    minutes = parseHoursToMinutes(hours)
    if (minutes > 7 * 24 * 60) throw new RangeError()
  } catch {
    throw new Error('Enter 0.25 to 168 hours in steps of 0.25.')
  }
  try {
    hourlyRateOre = parseMoneyToOre(rate)
    if (hourlyRateOre > 10_000_000) throw new RangeError()
  } catch {
    throw new Error('Enter an hourly rate between SEK 0.01 and 100,000 with up to two decimals.')
  }
  return { minutes, hourlyRateOre, billableAmountOre: Math.round(minutes * hourlyRateOre / 60) }
}

// Preview the new totals before saving. The API calculates the final status.
export function budgetPreview(budget, entry, level) {
  const minutes = budget.usedMinutes + entry.minutes
  const amount = budget.usedAmountOre + entry.billableAmountOre
  if (minutes > budget.agreedMinutes || amount > budget.agreedAmountOre) {
    return `This will exceed the ${level} budget.`
  }
  if (minutes === budget.agreedMinutes || amount === budget.agreedAmountOre) {
    return `This will use the full ${level} budget.`
  }
  if (minutes * 5 >= budget.agreedMinutes * 4 || amount * 5 >= budget.agreedAmountOre * 4) {
    return `This will use at least 80% of the ${level} hours or amount.`
  }
  return ''
}

export function consultantTotals(entries) {
  const people = new Map()
  for (const entry of entries) {
    const id = entry.consultantId
    if (!people.has(id)) {
      people.set(id, { id, name: entry.consultantName, minutes: 0, billableAmountOre: 0 })
    }
    const person = people.get(id)
    person.minutes += entry.minutes
    person.billableAmountOre += entry.billableAmountOre
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name))
}
