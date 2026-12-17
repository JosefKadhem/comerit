import test from 'node:test'
import assert from 'node:assert/strict'
import { budgetPreview, consultantTotals, reportingWeek, weeklyAmounts } from './weekly.js'

test('a date anywhere in the same week selects the same Monday and Sunday', () => {
  for (const date of ['2026-12-14', '2026-12-16', '2026-12-20']) {
    assert.deepEqual(reportingWeek(date), { monday: '2026-12-14', sunday: '2026-12-20' })
  }
})

test('week selection works across years, month boundaries and clock changes', () => {
  assert.equal(reportingWeek('2027-01-03').monday, '2026-12-28')
  assert.equal(reportingWeek('2026-12-01').monday, '2026-11-30')
  assert.equal(reportingWeek('2026-03-29').monday, '2026-03-23')
  for (const date of ['2026-02-29', '2026-13-01', '']) assert.equal(reportingWeek(date), null)
})

test('quarter hours and fractions of an öre match the database rounding rule', () => {
  assert.deepEqual(weeklyAmounts('0,25', '1000.02'), {
    minutes: 15, hourlyRateOre: 100002, billableAmountOre: 25001,
  })
  assert.equal(weeklyAmounts('168', '100000').minutes, 10080)
  for (const hours of ['0', '-1', '0.1', '168.25']) assert.throws(() => weeklyAmounts(hours, '10'))
  for (const rate of ['0', '100000.01', '3.555']) assert.throws(() => weeklyAmounts('10', rate))
})

test('a report can use up the assignment budget while the course still has room', () => {
  const assignment = { usedMinutes: 60, usedAmountOre: 100000, agreedMinutes: 600, agreedAmountOre: 2000000 }
  const course = { ...assignment, agreedMinutes: 1200 }
  assert.equal(budgetPreview(assignment, weeklyAmounts('7', '1000'), 'assignment'),
    'This will use at least 80% of the assignment hours or amount.')
  assert.equal(budgetPreview(assignment, weeklyAmounts('9', '1000'), 'assignment'),
    'This will use the full assignment budget.')
  const report = weeklyAmounts('10', '1000')
  assert.equal(budgetPreview(assignment, report, 'assignment'), 'This will exceed the assignment budget.')
  assert.equal(budgetPreview(course, report, 'course'), '')
  assert.equal(budgetPreview(course, weeklyAmounts('1', '15000'), 'course'),
    'This will use at least 80% of the course hours or amount.')
})

test('consultant totals group by ID across courses without merging namesakes', () => {
  const totals = consultantTotals([
    { consultantId: 1, consultantName: 'Alex', courseId: 1, minutes: 360, billableAmountOre: 600000 },
    { consultantId: 2, consultantName: 'Alex', courseId: 2, minutes: 60, billableAmountOre: 100000 },
    { consultantId: 1, consultantName: 'Alex', courseId: 2, minutes: 240, billableAmountOre: 400000 },
  ])
  assert.equal(totals.length, 2)
  assert.deepEqual(totals[0], { id: 1, name: 'Alex', minutes: 600, billableAmountOre: 1000000 })
})
