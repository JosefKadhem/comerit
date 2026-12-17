import React, { useRef, useState } from 'react'
import TimeReportForm from './TimeReportForm.jsx'
import { consultantTotals } from './weekly.js'
import { allocateTimeEntry, createCourse } from './api.js'
import { formatHours, formatMoney, parseHoursToMinutes, parseMoneyToOre } from './format.js'

function CourseForm({ assignmentId, onSaved }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setError('')
    try {
      const name = fields.get('name').trim()
      if (!name) throw new Error('Enter a course name.')
      const agreedMinutes = parseHoursToMinutes(fields.get('hours'))
      const agreedAmountOre = parseMoneyToOre(fields.get('amount'))
      setSaving(true)
      await createCourse({ assignmentId, name, agreedMinutes, agreedAmountOre })
      onSaved(name)
    } catch (error) {
      setError(error instanceof TypeError ? 'Could not reach the API. Try again.' : error.message)
      setSaving(false)
    }
  }

  return (
    <form className="course-form" onSubmit={handleSubmit}>
      <fieldset disabled={saving}>
        <label className="field">
          Course name
          <input name="name" required maxLength={120} />
        </label>
        <label className="field">
          Agreed hours
          <input name="hours" inputMode="decimal" required />
        </label>
        <label className="field">
          Agreed amount (SEK)
          <input name="amount" inputMode="decimal" required />
        </label>
        <button type="submit" className="button button--primary">
          {saving ? 'Saving…' : 'Save course'}
        </button>
      </fieldset>
      {error && <p className="form-message form-message--error" role="alert">{error}</p>}
    </form>
  )
}

function EntryAllocation({ entry, courses, onRefresh }) {
  const [choice, setChoice] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function allocate(event) {
    event.preventDefault()
    if (!choice || saving) return
    setSaving(true)
    setError('')
    try {
      await allocateTimeEntry(entry.id, Number(choice))
      await onRefresh()
    } catch (error) {
      setError(error instanceof TypeError ? 'Could not reach the API. Try again.' : error.message)
    } finally {
      setSaving(false)
    }
  }

  if (!courses.length) return <span>Add a course to allocate this entry.</span>

  return (
    <form className="allocation" onSubmit={allocate}>
      <select
        aria-label={`Course for ${entry.consultantName}, week of ${entry.weekStart}, entry ${entry.id}`}
        value={choice}
        onChange={event => setChoice(event.target.value)}
        disabled={saving}
        required
      >
        <option value="">Select a course</option>
        {courses.map(course => <option key={course.id} value={course.id}>{course.name}</option>)}
      </select>
      <button className="button button--secondary" type="submit" disabled={!choice || saving}>
        {saving ? 'Saving…' : 'Allocate'}
      </button>
      {error && <p className="form-message form-message--error" role="alert">{error}</p>}
    </form>
  )
}

function CourseList({ assignment, statusLabels, onRefresh }) {
  const { courses } = assignment
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState('')
  const warnings = courses.filter(course => course.warningLevel !== 'ok')

  function onSaved(name) {
    setAdding(false)
    setMessage(`Course “${name}” has been saved.`)
    onRefresh()
  }

  return (
    <details className="breakdown" open={!courses.length || adding || Boolean(message)}>
      <summary>
        Courses ({courses.length})
        {warnings.length > 0 && (
          <span className={`status status--${warnings.some(c => c.warningLevel !== 'warning') ? 'exceeded' : 'warning'}`}>
            {warnings.length} to follow up
          </span>
        )}
      </summary>
      {!courses.length && !adding && <p className="no-courses">Add a course before reporting time.</p>}
      {courses.map(course => (
        <div className="course-row" key={course.id}>
          <div className="course-name">
            <strong>{course.name}</strong>
            <span className={`status status--${course.warningLevel}`}>{statusLabels[course.warningLevel]}</span>
          </div>
          <div>
            <strong>{formatHours(course.usedMinutes)}</strong> of {formatHours(course.agreedMinutes)}
            <small>{formatHours(course.remainingMinutes)} remaining</small>
          </div>
          <div>
            <strong>{formatMoney(course.usedAmountOre)}</strong> of {formatMoney(course.agreedAmountOre)}
            <small>{formatMoney(course.remainingAmountOre)} remaining</small>
          </div>
        </div>
      ))}
      <button
        type="button" className="button button--secondary add-course"
        aria-expanded={adding} aria-controls={`course-form-${assignment.id}`}
        onClick={() => { setMessage(''); setAdding(!adding) }}
      >
        {adding ? 'Cancel' : '+ Add course'}
      </button>
      <div id={`course-form-${assignment.id}`}>
        {adding && <CourseForm assignmentId={assignment.id} onSaved={onSaved} />}
      </div>
      {message && <p className="form-message form-message--success" role="status">{message}</p>}
    </details>
  )
}

export default function CourseSection({ assignment, consultants, statusLabels, onRefresh }) {
  const { courses, timeEntries } = assignment
  const [reporting, setReporting] = useState(false)
  const [message, setMessage] = useState('')
  const entriesPanel = useRef(null)
  const people = consultantTotals(timeEntries)
  const unallocated = timeEntries.filter(entry => entry.courseId == null).length
  const courseNames = new Map(courses.map(course => [course.id, course.name]))

  function onReported(entry, courseName) {
    setReporting(false)
    setMessage(`Saved ${formatHours(entry.minutes)} for ${entry.consultantName} on ${courseName}, week of ${entry.weekStart}.`)
    entriesPanel.current.open = true
    onRefresh()
  }

  return (
    <div className="courses">
      <CourseList assignment={assignment} statusLabels={statusLabels} onRefresh={onRefresh} />
      <details className="breakdown">
        <summary>Consultants ({people.length})</summary>
        {!people.length && <p>No time reported on this assignment yet.</p>}
        {people.map(person => (
          <div className="entry-row" key={person.id}>
            <strong>{person.name}</strong>
            <span>{formatHours(person.minutes)}</span>
            <span>{formatMoney(person.billableAmountOre)}</span>
          </div>
        ))}
      </details>
      <details ref={entriesPanel} className="breakdown">
        <summary>
          Time entries ({timeEntries.length})
          {unallocated > 0 && <span className="status status--warning">{unallocated} unallocated</span>}
        </summary>
        {!timeEntries.length && <p>No time entries yet.</p>}
        {unallocated > 0 && <p>Unallocated hours already count towards this assignment. Choose a course for each entry below.</p>}
        {timeEntries.map(entry => (
          <div className="entry-row" key={entry.id}>
            <div><strong>{entry.consultantName}</strong><small>Week of {entry.weekStart}</small></div>
            <div>{formatHours(entry.minutes)}<small>{formatMoney(entry.billableAmountOre)} at {formatMoney(entry.hourlyRateOre)}/h</small></div>
            {entry.courseId == null
              ? <EntryAllocation entry={entry} courses={courses} onRefresh={onRefresh} />
              : <span>{courseNames.get(entry.courseId)}</span>}
          </div>
        ))}
      </details>
      {message && <p className="form-message form-message--success" role="status">{message}</p>}
      {reporting
        ? <TimeReportForm assignment={assignment} consultants={consultants} onSaved={onReported} onCancel={() => setReporting(false)} />
        : <div className="time-actions">
            <button type="button" className="button button--primary" disabled={!courses.length}
              onClick={() => { setMessage(''); setReporting(true) }}>
              + Report time
            </button>
          </div>}
    </div>
  )
}
