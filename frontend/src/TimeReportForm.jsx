import React, { useState } from 'react'
import { reportTime } from './api.js'
import { formatHours, formatMoney } from './format.js'
import { budgetPreview, localDate, reportingWeek, weeklyAmounts } from './weekly.js'

export default function TimeReportForm({ assignment, consultants, onSaved, onCancel }) {
  const { courses } = assignment
  const [person, setPerson] = useState(consultants.length ? '' : 'new')
  const [courseId, setCourseId] = useState(courses.length === 1 ? String(courses[0].id) : '')
  const [date, setDate] = useState(localDate)
  const [hours, setHours] = useState('')
  const [rate, setRate] = useState('1000')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const week = reportingWeek(date)
  const course = courses.find(item => item.id === Number(courseId))
  let preview, validationError
  try {
    preview = weeklyAmounts(hours, rate)
  } catch (error) {
    validationError = error.message
  }

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    if (!week) return setError('Choose a valid date in the reporting week.')
    if (!course) return setError('Select a course for this assignment.')
    if (!preview) return setError(validationError)
    const newName = new FormData(event.currentTarget).get('name')?.trim()
    if (person === 'new' && !newName) return setError('Enter the consultant’s name.')
    setSaving(true)
    setError('')
    try {
      const saved = await reportTime({
        courseId: course.id,
        ...(person === 'new' ? { consultantName: newName } : { consultantId: Number(person) }),
        weekStart: week.monday,
        minutes: preview.minutes,
        hourlyRateOre: preview.hourlyRateOre,
      })
      onSaved(saved, course.name)
    } catch (error) {
      setError(error instanceof TypeError ? 'Could not confirm the save. Refresh and check Time entries before trying again.' : error.message)
      setSaving(false)
    }
  }

  return (
    <form className="time-form" onSubmit={submit} onChange={() => setError('')}>
      <h4>Report time</h4>
      <p>Save one total per consultant, course and week. Check the details before saving. Entries cannot be edited.</p>
      <fieldset disabled={saving}>
        <div className="time-fields">
          <label className="field">
            Consultant
            <select value={person} onChange={event => setPerson(event.target.value)} required>
              <option value="" disabled>Select a consultant</option>
              {consultants.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              <option value="new">+ New consultant</option>
            </select>
          </label>
          {person === 'new' && (
            <label className="field">
              Consultant name
              <input name="name" required maxLength={120} />
              <small>Existing names reuse the same consultant.</small>
            </label>
          )}
          <label className="field">
            Course
            <select required value={courseId} onChange={event => setCourseId(event.target.value)}>
              <option value="" disabled>Select a course</option>
              {courses.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="field">
            Date in reporting week
            <input type="date" required min="0001-01-01" max="9999-12-31" value={date} onChange={event => setDate(event.target.value)} />
            {week && <small>{week.monday} – {week.sunday}</small>}
            {week && week.monday.slice(0, 7) !== week.sunday.slice(0, 7) && (
              <small>All hours count towards {week.monday.slice(0, 7)} for billing.</small>
            )}
          </label>
          <div className="time-amounts">
            <label className="field">
              Hours
              <input inputMode="decimal" placeholder="6" required value={hours} onChange={event => setHours(event.target.value)} />
              <small>Steps of 0.25 h</small>
            </label>
            <label className="field">
              Rate (SEK/h)
              <input inputMode="decimal" required value={rate} onChange={event => setRate(event.target.value)} />
            </label>
          </div>
        </div>
        <p className="report-preview" aria-live="polite">
          {preview && <strong>{formatHours(preview.minutes)} · {formatMoney(preview.billableAmountOre)}</strong>}
          {preview && <span>{budgetPreview(assignment, preview, 'assignment')}</span>}
          {course && preview && <span>{budgetPreview(course, preview, 'course')}</span>}
        </p>
        {error && <p className="form-message form-message--error" role="alert">{error}</p>}
        <div className="time-actions">
          <button type="button" className="button button--secondary" onClick={onCancel}>Cancel</button>
          <button type="submit" className="button button--primary">{saving ? 'Saving…' : 'Save time'}</button>
        </div>
      </fieldset>
    </form>
  )
}
