import test from 'node:test'
import assert from 'node:assert/strict'
import { parseHoursToMinutes, parseMoneyToOre } from './format.js'

test('amounts become integer minor units with comma or period decimal separators', () => {
  assert.equal(parseMoneyToOre('125000,50'), 12_500_050)
  assert.equal(parseMoneyToOre('0.01'), 1)
  assert.equal(parseMoneyToOre('12.3'), 1230)
})

test('negative amounts, zero and more than two decimal places are rejected', () => {
  for (const value of ['-1', '0', '1.001', 'text', '1e4', '']) {
    assert.throws(() => parseMoneyToOre(value))
  }
})

test('the upper amount limit matches the API contract', () => {
  assert.equal(parseMoneyToOre('100000000'), 10_000_000_000)
  assert.throws(() => parseMoneyToOre('100000000.01'))
})

test('quarter hours become exact integer minutes', () => {
  assert.equal(parseHoursToMinutes('0,25'), 15)
  assert.equal(parseHoursToMinutes('1.5'), 90)
  assert.equal(parseHoursToMinutes('100'), 6000)
})

test('hours outside quarter-hour increments or the allowed range are rejected', () => {
  for (const value of ['0', '-1', '0.1', '0.01', '1000000.25', '']) {
    assert.throws(() => parseHoursToMinutes(value))
  }
  assert.equal(parseHoursToMinutes('1000000'), 60_000_000)
})
