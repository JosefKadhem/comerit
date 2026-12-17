import React, { useEffect, useState } from 'react'
import { getInvoiceSummary } from './api.js'
import { formatHours, formatMoney } from './format.js'

const monthFormat = new Intl.DateTimeFormat('en-GB', {
  month: 'long', year: 'numeric', timeZone: 'UTC',
})

function shiftMonth(month, direction) {
  const date = new Date(month + '-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth() + direction)
  return date.toISOString().slice(0, 7)
}

function AssignmentSummary({ assignment }) {
  const title = `agreement-${assignment.id}`
  return (
    <section className="invoice-group" aria-labelledby={title}>
      <p className="customer-name">{assignment.customerName}</p>
      <h2 id={title}>{assignment.name}</h2>
      <table aria-labelledby={title}>
        <thead>
          <tr><th scope="col">Course</th><th scope="col">Entries</th><th scope="col">Hours</th><th scope="col">Amount</th></tr>
        </thead>
        <tbody>
          {assignment.courses.map(course => (
            <tr key={course.id ?? 'unallocated'} className={course.id == null ? 'unallocated' : undefined}>
              <th scope="row">{course.name}</th>
              <td>{course.entryCount}</td>
              <td>{formatHours(course.minutes)}</td>
              <td>{formatMoney(course.billableAmountOre)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Assignment total</th>
            <td>{assignment.entryCount}</td>
            <td>{formatHours(assignment.minutes)}</td>
            <td>{formatMoney(assignment.billableAmountOre)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  )
}

export default function InvoiceSummary({ month, onMonthChange }) {
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const valid = /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month)
  const label = valid ? monthFormat.format(new Date(month + '-01T00:00:00Z')) : ''

  useEffect(() => {
    if (!valid) return
    const controller = new AbortController()
    getInvoiceSummary(month, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setSummary(data)
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setError(error instanceof TypeError ? 'Could not load the invoice summary. Check the connection.' : error.message)
        }
      })
    return () => controller.abort()
  }, [month, valid, reload])

  function load(nextMonth) {
    setError('')
    setSummary(null)
    if (month === nextMonth) setReload(previous => previous + 1)
    else onMonthChange(nextMonth)
  }

  const report = summary?.month === month ? summary : null
  const loading = valid && !report && !error
  const printable = report?.entryCount > 0 && report.unallocatedCount === 0

  return (
    <div className="invoice">
      <div className="invoice-heading">
        <h1>Invoice summary</h1>
        <div className="invoice-tools">
          <div className="month-field">
            <label htmlFor="billing-month">Billing month</label>
            <div className="month-picker">
              <button type="button" aria-label="Previous month" disabled={!valid || month === '0001-01'}
                onClick={() => load(shiftMonth(month, -1))}>‹</button>
              <input type="month" id="billing-month" min="0001-01" max="9999-12" placeholder="YYYY-MM"
                required value={month} onChange={event => load(event.target.value)} />
              <button type="button" aria-label="Next month" disabled={!valid || month === '9999-12'}
                onClick={() => load(shiftMonth(month, 1))}>›</button>
            </div>
          </div>
          <button type="button" className="button button--secondary" disabled={!valid || loading}
            onClick={() => load(month)}>Refresh</button>
          <button type="button" className="button button--primary" disabled={!printable}
            onClick={() => window.print()}>Print summary</button>
        </div>
      </div>

      <p className="billing-rule">Each week counts towards the month of its Monday. Amounts use the rate saved on each time entry.</p>
      {!valid && <p className="notice" role="status">Choose a billing month in YYYY-MM format.</p>}
      {loading && <p className="notice" role="status">Loading {label}…</p>}
      {error && <p className="notice notice--error" role="alert">{error} Select Refresh to try again.</p>}
      {report && (
        <>
          <div className="invoice-totals" role="status">
            <div>
              <h2>{label}</h2>
              <p>{report.assignments.length} {report.assignments.length === 1 ? 'assignment' : 'assignments'} · {report.entryCount} {report.entryCount === 1 ? 'time entry' : 'time entries'}</p>
            </div>
            <div><p>Total hours</p><strong>{formatHours(report.minutes)}</strong></div>
            <div><p>Total amount</p><strong>{formatMoney(report.billableAmountOre)}</strong></div>
          </div>
          {report.unallocatedCount > 0 && (
            <p className="notice pending-notice" role="alert">
              Draft only. Totals include unallocated hours. Assign each unallocated entry to a course in the <a href="#budget-overview">budget overview</a> before printing.
            </p>
          )}
          {report.entryCount === 0 && (
            <p className="empty-state">No time entries for {label}. Choose another month or report time in the <a href="#budget-overview">budget overview</a>.</p>
          )}
          {report.assignments.map(assignment => <AssignmentSummary key={assignment.id} assignment={assignment} />)}
        </>
      )}
    </div>
  )
}
