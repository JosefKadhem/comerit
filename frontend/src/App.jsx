import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createAssignment, getAssignments, getConsultants } from './api.js'
import CourseSection from './CourseSection.jsx'
import InvoiceSummary from './InvoiceSummary.jsx'
import { localDate } from './weekly.js'
import { formatHours, formatMoney, parseHoursToMinutes, parseMoneyToOre } from './format.js'

const statusLabels = {
  ok: 'Within budget',
  warning: 'Approaching budget',
  exhausted: 'Budget reached',
  exceeded: 'Budget exceeded',
}

const initialForm = { name: '', customerName: '', hours: '100', amount: '100000' }

function BudgetMeasure({ id, label, used, agreed, percentage, formatter }) {
  const safePercentage = Number.isFinite(percentage) ? percentage : 0
  const displayedPercentage = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(safePercentage)

  return (
    <div className="budget-measure">
      <div className="measure-heading">
        <label htmlFor={id}>{label}</label>
        <span>{displayedPercentage} %</span>
      </div>
      <progress id={id} value={Math.min(100, Math.max(0, safePercentage))} max="100" />
      <div className="measure-values">
        <strong>{formatter(used)}</strong>
        <span>of {formatter(agreed)}</span>
      </div>
    </div>
  )
}

function Assignment({ assignment, consultants, onRefresh }) {
  return (
    <article className={`assignment assignment--${assignment.warningLevel}`}>
      <div className="assignment-heading">
        <div>
          <p className="customer-name">{assignment.customerName}</p>
          <h3>{assignment.name}</h3>
        </div>
        <span className={`status status--${assignment.warningLevel}`}>
          {statusLabels[assignment.warningLevel] || assignment.warningLevel}
        </span>
      </div>

      <div className="budget-grid">
        <BudgetMeasure
          id={`hours-${assignment.id}`}
          label="Hours used"
          used={assignment.usedMinutes}
          agreed={assignment.agreedMinutes}
          percentage={assignment.hourPercentage}
          formatter={formatHours}
        />
        <BudgetMeasure
          id={`amount-${assignment.id}`}
          label="Amount used"
          used={assignment.usedAmountOre}
          agreed={assignment.agreedAmountOre}
          percentage={assignment.amountPercentage}
          formatter={formatMoney}
        />
      </div>

      <p className="remaining">
        Remaining budget: <strong>{formatHours(assignment.remainingMinutes)}</strong>
        <span className="remaining-divider" aria-hidden="true"> / </span>
        <strong>{formatMoney(assignment.remainingAmountOre)}</strong>
      </p>
      <CourseSection assignment={assignment} consultants={consultants} onRefresh={onRefresh} statusLabels={statusLabels} />
    </article>
  )
}

export default function App() {
  const [billing, setBilling] = useState(() => window.location.hash === '#invoice-summary')
  const [month, setMonth] = useState(() => localDate().slice(0, 7))
  const [assignments, setAssignments] = useState([])
  const [consultants, setConsultants] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState(initialForm)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    function changePage() {
      setBilling(window.location.hash === '#invoice-summary')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', changePage)
    return () => window.removeEventListener('hashchange', changePage)
  }, [])

  useEffect(() => {
    document.title = billing ? 'Comerit · Invoice summary ' + month : 'Comerit · Budget overview'
  }, [billing, month])

  // Keep the latest response if two saves trigger overlapping refreshes.
  const latestRequest = useRef(0)
  const loadAssignments = useCallback(async (signal) => {
    const requestId = ++latestRequest.current
    setLoading(true)
    setLoadError('')
    try {
      const [data, people] = await Promise.all([getAssignments(signal), getConsultants(signal)])
      if (requestId === latestRequest.current && !signal?.aborted) {
        setAssignments(data)
        setConsultants(people)
      }
    } catch (error) {
      if (requestId === latestRequest.current && !signal?.aborted && error.name !== 'AbortError') {
        setLoadError(error instanceof TypeError
          ? 'Could not reach the API. Check Docker and try again.'
          : error.message)
      }
    } finally {
      if (requestId === latestRequest.current && !signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (billing) return
    const controller = new AbortController()
    loadAssignments(controller.signal)
    return () => controller.abort()
  }, [loadAssignments, billing])

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
    setFormError('')
    setSuccess('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')
    setSuccess('')

    let payload
    try {
      const name = form.name.trim()
      const customerName = form.customerName.trim()
      if (!name || !customerName) throw new Error('Enter both an assignment name and a customer.')
      payload = {
        name,
        customerName,
        agreedMinutes: parseHoursToMinutes(form.hours),
        agreedAmountOre: parseMoneyToOre(form.amount),
      }
    } catch (error) {
      setFormError(error.message)
      return
    }

    setSubmitting(true)
    try {
      // The API saves assignments in the database, rather than only in browser memory.
      await createAssignment(payload)
      setForm(initialForm)
      setSuccess(`Assignment "${payload.name}" has been saved.`)
      await loadAssignments()
    } catch (error) {
      setFormError(error instanceof TypeError ? 'Could not reach the API. Try again.' : error.message)
    } finally {
      setSubmitting(false)
    }
  }

  const warnings = assignments.filter((assignment) =>
    assignment.warningLevel !== 'ok' || assignment.courses?.some(course => course.warningLevel !== 'ok')
  ).length

  return (
    <>
      <a className="skip-link" href="#main" onClick={event => {
        event.preventDefault()
        document.getElementById('main').focus()
      }}>Skip to content</a>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="/" aria-label="Comerit home">
            <span className="brand-mark" aria-hidden="true">C</span>
            <span>comerit<span className="brand-dot">.</span></span>
          </a>
          <nav className="main-nav" aria-label="Main">
            <a href="#budget-overview" aria-current={!billing ? 'page' : undefined}>Budget overview</a>
            <a href="#invoice-summary" aria-current={billing ? 'page' : undefined}>Invoice summary</a>
          </nav>
          <span className="environment-label">Local prototype</span>
        </div>
      </header>

      <main id="main" className="page-shell" tabIndex={-1}>
        {billing && <InvoiceSummary month={month} onMonthChange={setMonth} />}
        <div hidden={billing}>
          <h1 className="page-title">Budget overview</h1>

          <div className="page-grid">
            <section aria-labelledby="assignments-heading" className="assignments-section">
              <div className="section-heading">
                <div>
                  <h2 id="assignments-heading">Assignments</h2>
                  {!loading && !loadError && (
                    <p>{assignments.length} assignments{warnings > 0 ? `, ${warnings} to follow up` : ''}</p>
                  )}
                </div>
                <button className="button button--secondary" type="button" onClick={() => loadAssignments()} disabled={loading}>
                  {loading ? 'Loading…' : 'Refresh'}
                </button>
              </div>

              {loading && !assignments.length && <p className="notice" role="status">Loading assignments from the database…</p>}
              {loadError && (
                <div className="notice notice--error" role="alert">
                  <p>{loadError}</p>
                  <button className="text-button" type="button" onClick={() => loadAssignments()}>Try again</button>
                </div>
              )}
              {!loading && !loadError && assignments.length === 0 && (
                <div className="empty-state">
                  <h3>No assignments yet</h3>
                  <p>Create the first assignment using the form.</p>
                </div>
              )}
              {assignments.length > 0 && (
                <div className="assignment-list">
                  {assignments.map((assignment) => (
                    <Assignment key={assignment.id} assignment={assignment} consultants={consultants} onRefresh={loadAssignments} />
                  ))}
                </div>
              )}
              <p className="calculation-note">A warning appears when at least 80% of the hours or monetary budget has been used.</p>
            </section>

            <aside className="sidebar">
              <section className="form-section" aria-labelledby="create-heading">
                <p className="eyebrow">New assignment</p>
                <h2 id="create-heading">Start with the agreement</h2>
                <p className="form-intro">Enter the school, assignment and limits from the agreement. Use fictional details for this demo.</p>

                <form onSubmit={handleSubmit}>
                  <fieldset disabled={submitting}>
                    <div className="field">
                      <label htmlFor="assignment-name">Assignment name</label>
                      <input id="assignment-name" name="name" value={form.name} onChange={updateField} maxLength="120" required placeholder="Teaching Agreement 2026" />
                    </div>
                    <div className="field">
                      <label htmlFor="customer-name">Customer / school</label>
                      <input id="customer-name" name="customerName" value={form.customerName} onChange={updateField} maxLength="120" required />
                    </div>
                    <div className="field">
                      <label htmlFor="agreed-hours">Agreed hours</label>
                      <input id="agreed-hours" name="hours" inputMode="decimal" value={form.hours} onChange={updateField} required aria-describedby="hours-hint" />
                      <small id="hours-hint">Enter hours in increments of 0.25.</small>
                    </div>
                    <div className="field">
                      <label htmlFor="agreed-amount">Agreed amount (SEK)</label>
                      <input id="agreed-amount" name="amount" inputMode="decimal" value={form.amount} onChange={updateField} required aria-describedby="amount-hint" />
                      <small id="amount-hint">Use up to two decimal places, for example 125000.50.</small>
                    </div>
                    <button className="button button--primary" type="submit">
                      {submitting ? 'Saving assignment…' : 'Create assignment'}
                    </button>
                  </fieldset>
                  {formError && <p className="form-message form-message--error" role="alert">{formError}</p>}
                  {success && <p className="form-message form-message--success" role="status">{success}</p>}
                </form>
              </section>

              <section className="about" aria-labelledby="about-heading">
                <h2 id="about-heading">About this prototype</h2>
                <p>Report weekly teaching hours by consultant and course. Track the hours and budget left on each school agreement and see which courses need attention.</p>
              </section>
            </aside>
          </div>
        </div>
      </main>

      <footer className="site-footer">
        <p>Comerit · C++ API, React and PostgreSQL</p>
        <p>Fictional assignments and demo data. Not a production environment.</p>
      </footer>
    </>
  )
}
