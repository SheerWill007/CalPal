export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}
/** Status 0 means the server could not be reached. */
export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method, credentials: 'same-origin',
      ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20000),
    })
  } catch { throw new ApiError('You’re offline, or the server can’t be reached.', 0) }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(data?.message ?? data?.error ?? 'Something went wrong. Try again.', res.status)
  return data as T
}
