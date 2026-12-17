const hoursFormatter = new Intl.NumberFormat('en-GB', {
  maximumFractionDigits: 2,
})

const moneyFormatter = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'SEK',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

export function formatHours(minutes) {
  return `${hoursFormatter.format(minutes / 60)} h`
}

export function formatMoney(ore) {
  return moneyFormatter.format(ore / 100)
}

// The form reads decimals as text. Money is sent as integer ore (SEK minor units).
function parseHundredths(value) {
  const normalised = String(value).trim().replace(',', '.')
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(normalised)) {
    throw new Error('Enter a positive number with up to two decimal places.')
  }
  const [whole, fraction = ''] = normalised.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function parseMoneyToOre(value) {
  const ore = parseHundredths(value)
  if (ore <= 0 || ore > 10_000_000_000) {
    throw new Error('The amount must be greater than 0 and no more than SEK 100,000,000.')
  }
  return ore
}

export function parseHoursToMinutes(value) {
  const minutes = (parseHundredths(value) * 60) / 100
  if (!Number.isInteger(minutes) || minutes <= 0 || minutes > 60_000_000 || minutes % 15 !== 0) {
    throw new Error('Enter hours in increments of 0.25, from 0.25 to 1,000,000 hours.')
  }
  return minutes
}
