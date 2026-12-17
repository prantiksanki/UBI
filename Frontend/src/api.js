export async function api(url, { method = 'GET', body } = {}) {
  const form = body instanceof FormData
  const res = await fetch(`/api${url}`, {
    method,
    headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
    body: form ? body : body && JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  // A rejected batch still carries per-file reasons.
  if (!res.ok && !data.results) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}
