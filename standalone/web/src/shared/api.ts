import { clearFiles } from './fileExchange99.js'
import { presentRun, presentRecord } from '../domain/execution/receipts.js'
import { newId } from '../domain/graph/actions.js'

export type Member = {
  id: string
  name: string
  email: string
  role: 'user' | 'admin' | 'pending'
  revision: number
  must_change: boolean
  enabled: boolean
}
export type Session = { user: Member; csrf: string }
type Body = Record<string, unknown>
type Graph = {
  record?: unknown
  runs?: Record<string, unknown>[]
  actor_id: string
  managed_systems: string[]
  is_admin: boolean
}
type Screen = { kind: string; systemId: string }
type Inspection = 'state' | 'catalog' | 'operations' | 'trial' | 'options'
const endpoints = {
  state: 'workspace',
  catalog: 'catalog',
  operations: 'operations',
  trial: 'trial',
  options: 'options',
}

export class APIError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public inspection?: Record<string, unknown>,
  ) {
    super(message)
  }
}

export async function request<T>(
  path: string,
  options: {
    body?: Body
    session?: Session
    signal?: AbortSignal
  } = {},
): Promise<T> {
  const { body, session, signal } = options
  const headers: Record<string, string> = { 'X-EES-Request': 'workspace', Accept: 'application/json' }
  if (session) headers['X-EES-CSRF'] = session.csrf
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await response.json().catch(() => null)
  if (data == null || !response.ok || data.ok === false) {
    const problem = data?.error
    throw new APIError(
      problem?.message || '서버 응답을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.',
      response.status,
      problem?.code || 'invalid_response',
      data?.inspection,
    )
  }
  return data as T
}

export function message(error: unknown): string {
  return error instanceof APIError ? error.message : '서버 연결을 확인한 뒤 다시 시도해 주세요.'
}

type Memory = { systems?: string[]; pins?: string[]; recent?: string[]; tryWindow?: string }

export function workspaceClient(session: Session, expire: () => void) {
  const memory: Memory = {}
  const pending = new Map<string, string>()
  const key = 'ees:pins:' + session.user.id
  const systemKey = 'ees:systems:' + session.user.id
  try {
    const list = JSON.parse(localStorage.getItem(systemKey) || '[]')
    if (Array.isArray(list)) memory.systems = list.filter((s) => typeof s === 'string').slice(0, 64)
  } catch {
    /* Allow private browsing */
  }
  try {
    const local = JSON.parse(localStorage.getItem(key) || '[]')
    if (Array.isArray(local))
      memory.pins = local.filter((p) => typeof p === 'string' && /^(api|proc):/.test(p)).slice(0, 200)
  } catch {
    /* Private windows can disable storage. */
  }
  let active = true
  let grant: Graph | undefined
  function assertCurrent() {
    if (!active) throw new APIError('로그인 정보를 확인해 주세요.', 401, 'session_expired')
  }
  function invalidate() {
    if (!active) return
    active = false
    pending.clear()
    expire()
  }
  async function call<T>(path: string, body?: Body, signal?: AbortSignal): Promise<T> {
    assertCurrent()
    try {
      const result = await request<T>(path, { body, session, signal })
      if (result && typeof result === 'object') {
        if ('run' in result) presentRun(result.run)
        if ('try' in result) presentRun(result.try)
      }
      assertCurrent()
      return result
    } catch (error) {
      if (error instanceof APIError && error.status === 401) invalidate()
      throw error
    }
  }
  return {
    memory,
    initial: {},
    user: session.user,
    call,
    dispose() {
      clearFiles()
      active = false
      pending.clear()
    },
    persistSystems(systems: string[]) {
      try {
        localStorage.setItem(systemKey, JSON.stringify(systems))
      } catch {
        /* Session only */
      }
    },
    persistPins(pins: string[]) {
      try {
        localStorage.setItem(key, JSON.stringify(pins.slice(0, 200)))
      } catch {
        /* in-memory pins remain */
      }
    },
    async read(runId: string, signal: AbortSignal) {
      const path = 'graph' + (runId ? '?' + new URLSearchParams({ run_id: runId }) : '')
      const result = await call<Graph>(path, undefined, signal)
      if (result.actor_id !== session.user.id) {
        invalidate()
        throw new APIError('로그인 정보가 변경되었습니다.', 401, 'session_changed')
      }
      if (runId && result.record) {
        const { run } = await call<{ run: { outcome?: unknown } }>(
          'workspace?' + new URLSearchParams({ run_id: runId }),
          undefined,
          signal,
        )
        presentRecord(result.record, run)
        const selected = result.runs?.find((r) => r.id === runId)
        if (selected && run.outcome) selected.outcome = run.outcome
      }
      if (!signal.aborted) grant = result
      return result
    },
    inspect(kind: Inspection, params: Record<string, string>, signal?: AbortSignal) {
      const url = endpoints[kind]
      if (kind === 'trial' || kind === 'options') return call(url, params, signal)
      return call(url + '?' + new URLSearchParams(params), undefined, signal)
    },
    checkAction({ kind, systemId }: Screen) {
      assertCurrent()
      if (['api', 'register', 'test'].includes(kind) && !grant?.is_admin)
        throw Error('관리자만 도구를 등록하거나 변경할 수 있습니다.')
      if (['edit', 'new', 'drafts'].includes(kind) && !grant?.managed_systems.includes(systemId))
        throw Error('이 시스템의 절차 편집 권한이 필요합니다.')
    },
    async submit<T = Record<string, unknown>>(body: Body): Promise<T> {
      if (!Number.isInteger(body.expected_revision)) throw Error('작업 버전을 다시 확인해 주세요.')
      // Reuse a receipt only while the outcome is unknown. Never cache a confirmation token.
      const fingerprint =
        body.action === 'request_dispatch' || body.action === 'api_import_preview'
          ? ''
          : JSON.stringify(body)
      const id = body.request_id || (fingerprint && pending.get(fingerprint)) || newId('req')
      if (fingerprint) pending.set(fingerprint, String(id))
      try {
        const result = await call<T>('command', { ...body, request_id: id })
        pending.delete(fingerprint)
        return result
      } catch (error) {
        if (error instanceof APIError && error.status < 500) pending.delete(fingerprint)
        throw error
      }
    },
  }
}

export type Client = ReturnType<typeof workspaceClient>
