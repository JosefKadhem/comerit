async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...options.headers,
    },
  })

  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('Could not read the API response. Check that the backend is running.')
  }

  if (!response.ok) {
    throw new Error(data?.error || 'Something went wrong. Try again.')
  }
  return data
}

export async function getAssignments(signal) {
  const data = await request('/api/assignments', { signal })
  if (!Array.isArray(data)) {
    throw new Error('The API did not return a list of assignments.')
  }
  return data
}

function post(path, body) {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export function createAssignment(assignment) {
  return post('/api/assignments', assignment)
}

export function createCourse(course) {
  return post('/api/courses', course)
}

export function allocateTimeEntry(entryId, courseId) {
  return post(`/api/time-entries/${entryId}/allocate`, { courseId })
}

export function getConsultants(signal) {
  return request('/api/consultants', { signal })
}

export function reportTime(entry) {
  return post('/api/time-entries', entry)
}

export function getInvoiceSummary(month, signal) {
  return request(`/api/invoice-summary?month=${encodeURIComponent(month)}`, { signal })
}
