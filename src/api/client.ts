import type {
  AdminLlmModelsResponse,
  AdminUserResponse,
  ChangePasswordRequest,
  ContextStats,
  CreateInviteRequest,
  CreateSessionRequest,
  EmailSettingsRequest,
  EmailSettingsResponse,
  ForgotPasswordRequest,
  HealthResponse,
  HistoryMessage,
  InviteCodeResponse,
  InvitePreviewResponse,
  LoginRequest,
  LoginResponse,
  LlmModelCatalog,
  LlmModelChoice,
  LlmProviderProbeRequest,
  LlmProviderRequest,
  LlmProviderResponse,
  McpServerRequest,
  McpServerResponse,
  MessageResponse,
  PermissionChoice,
  MemoryListResponse,
  MemoryUpdateBody,
  ProfileBody,
  ProfileResponse,
  RawMessage,
  RefreshRequest,
  RegisterRequest,
  ResetPasswordRequest,
  SessionResponse,
  SandboxStatus,
  ToolGrant,
  UsageGranularity,
  UsageStatsResponse,
  UsageUserSummary,
} from './types'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

const TOKEN_KEY = 'agent.token'
const REFRESH_KEY = 'agent.refreshToken'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY)
}

export function setRefreshToken(token: string | null): void {
  if (token) localStorage.setItem(REFRESH_KEY, token)
  else localStorage.removeItem(REFRESH_KEY)
}

/** Drops both tokens — the caller decides whether the session is gone. */
export function clearSession(): void {
  setToken(null)
  setRefreshToken(null)
}

async function parseError(response: Response): Promise<never> {
  let message = `请求失败（${response.status}）`
  try {
    const body = await response.json()
    if (typeof body?.message === 'string' && body.message) message = body.message
    else if (typeof body?.error === 'string' && body.error) message = body.error
  } catch {
    // keep the generic message
  }
  throw new ApiError(response.status, message)
}

/**
 * Exchanges the refresh token for a new pair (rotation). Concurrent callers
 * share one in-flight request; null means the session is gone.
 */
let refreshInFlight: Promise<string | null> | null = null

export function refreshSession(): Promise<string | null> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return Promise.resolve(null)
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        })
        if (!response.ok) {
          clearSession()
          return null
        }
        const body = (await response.json()) as LoginResponse
        setToken(body.token)
        setRefreshToken(body.refreshToken)
        return body.token
      } catch {
        clearSession()
        return null
      } finally {
        refreshInFlight = null
      }
    })()
  }
  return refreshInFlight
}

/**
 * fetch with the bearer token attached; a 401 triggers one silent refresh and
 * retry. Returns the final response as-is (including non-2xx).
 */
export async function fetchWithAuth(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response = await fetch(path, { ...init, headers })
  if (response.status === 401 && getRefreshToken()) {
    const renewed = await refreshSession()
    if (renewed) {
      headers.set('Authorization', `Bearer ${renewed}`)
      response = await fetch(path, { ...init, headers })
    }
  }
  return response
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body) headers.set('Content-Type', 'application/json')

  const response = await fetchWithAuth(path, { ...init, headers })
  if (!response.ok) await parseError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const api = {
  health: () => request<HealthResponse>('/api/v1/health'),

  login: (body: LoginRequest) =>
    request<LoginResponse>('/api/v1/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  refresh: (body: RefreshRequest) =>
    request<LoginResponse>('/api/v1/auth/refresh', { method: 'POST', body: JSON.stringify(body) }),

  logout: (refreshToken: string) =>
    request<void>('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),

  changePassword: (body: ChangePasswordRequest) =>
    request<void>('/api/v1/auth/change-password', { method: 'POST', body: JSON.stringify(body) }),

  /** Invite-based registration; the response is a full login pair. */
  register: (body: RegisterRequest) =>
    request<LoginResponse>('/api/v1/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  /** The address an unused invite code would bind to the new account. */
  invitePreview: (inviteCode: string) =>
    request<InvitePreviewResponse>('/api/v1/auth/invite-preview', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    }),

  /** Mails a reset token to the account's bound address; always succeeds from the caller's view. */
  forgotPassword: (body: ForgotPasswordRequest) =>
    request<void>('/api/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify(body) }),

  resetPassword: (body: ResetPasswordRequest) =>
    request<void>('/api/v1/auth/reset-password', { method: 'POST', body: JSON.stringify(body) }),

  listSessions: () => request<SessionResponse[]>('/api/v1/sessions'),

  createSession: (body: CreateSessionRequest = {}) =>
    request<SessionResponse>('/api/v1/sessions', { method: 'POST', body: JSON.stringify(body) }),

  /** Forks a new session through the given history index (inclusive); source stays untouched. */
  branchSession: (id: string, atIndex: number) =>
    request<SessionResponse>(`/api/v1/sessions/${id}/branch`, {
      method: 'POST',
      body: JSON.stringify({ atIndex }),
    }),

  getSession: (id: string) => request<SessionResponse>(`/api/v1/sessions/${id}`),

  deleteSession: (id: string) =>
    request<void>(`/api/v1/sessions/${id}`, { method: 'DELETE' }),

  history: (id: string) => request<HistoryMessage[]>(`/api/v1/sessions/${id}/messages`),

  /** Unfiltered message log (system prompts, summaries, tool traffic) for debug export. */
  rawHistory: (id: string) => request<RawMessage[]>(`/api/v1/sessions/${id}/messages/raw`),

  /** Estimated token breakdown of the session's context, for the context panel. */
  contextStats: (id: string) => request<ContextStats>(`/api/v1/sessions/${id}/context-stats`),

  send: (id: string, content: string, images?: string[]) =>
    request<MessageResponse>(`/api/v1/sessions/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, images }),
    }),

  /** Answers a `permission` event of the running stream: one choice per call id. */
  answerPermission: (sessionId: string, requestId: string, choices: Record<string, PermissionChoice>) =>
    request<void>(`/api/v1/sessions/${sessionId}/permissions/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({
        decisions: Object.entries(choices).map(([callId, decision]) => ({ callId, decision })),
      }),
    }),

  listToolGrants: () => request<ToolGrant[]>('/api/v1/settings/tool-permissions'),

  revokeToolGrant: ({ scope, server, tool }: ToolGrant) =>
    request<void>(`/api/v1/settings/tool-permissions?${new URLSearchParams({ scope, server, tool })}`, {
      method: 'DELETE',
    }),

  sandbox: () => request<SandboxStatus>('/api/v1/settings/sandbox'),

  /** Starts the change; the state is `pending` until it is done. */
  setSandbox: (enabled: boolean) =>
    request<SandboxStatus>('/api/v1/settings/sandbox', { method: 'PUT', body: JSON.stringify({ enabled }) }),

  /** Turns the sandbox off and deletes the files in it. */
  deleteSandbox: () => request<SandboxStatus>('/api/v1/settings/sandbox', { method: 'DELETE' }),

  adminUsers: () => request<AdminUserResponse[]>('/api/v1/admin/users'),

  adminLlmProviders: () => request<LlmProviderResponse[]>('/api/v1/admin/llm-providers'),

  createAdminLlmProvider: (body: LlmProviderRequest) =>
    request<LlmProviderResponse>('/api/v1/admin/llm-providers', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateAdminLlmProvider: (id: string, body: LlmProviderRequest) =>
    request<LlmProviderResponse>(`/api/v1/admin/llm-providers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  deleteAdminLlmProvider: (id: string) =>
    request<void>(`/api/v1/admin/llm-providers/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /** Moves the deployment default to this provider (which releases the old one for deletion). */
  promoteAdminLlmProvider: (id: string) =>
    request<LlmProviderResponse>(`/api/v1/admin/llm-providers/${encodeURIComponent(id)}/primary`, {
      method: 'POST',
    }),

  /** Probes the upstream for its model IDs; the body is the draft connection in the form. */
  listAdminLlmModels: (body: LlmProviderProbeRequest = {}) =>
    request<AdminLlmModelsResponse>('/api/v1/admin/llm-providers/models', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  /** What the chat window can pick, plus the caller's current selection. */
  llmModelCatalog: () => request<LlmModelCatalog>('/api/v1/llm/models'),

  /** Saves the model the caller picked in the chat window. */
  setMyLlmModel: (body: LlmModelChoice) =>
    request<LlmModelChoice>('/api/v1/llm/model', { method: 'PUT', body: JSON.stringify(body) }),

  listMcpServers: () => request<McpServerResponse[]>('/api/v1/settings/mcp-servers'),

  createMcpServer: (body: McpServerRequest) =>
    request<McpServerResponse>('/api/v1/settings/mcp-servers', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateMcpServer: (name: string, body: McpServerRequest) =>
    request<McpServerResponse>(`/api/v1/settings/mcp-servers/${encodeURIComponent(name)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  deleteMcpServer: (name: string) =>
    request<void>(`/api/v1/settings/mcp-servers/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  /** Per-user tool credentials (GH_TOKEN and friends); values come back masked. */
  listToolEnv: () => request<Record<string, string>>('/api/v1/settings/tool-env'),

  saveToolEnv: (key: string, value: string) =>
    request<Record<string, string>>(`/api/v1/settings/tool-env/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    }),

  deleteToolEnv: (key: string) =>
    request<void>(`/api/v1/settings/tool-env/${encodeURIComponent(key)}`, { method: 'DELETE' }),

  adminEmailSettings: () => request<EmailSettingsResponse>('/api/v1/admin/email-settings'),

  updateAdminEmailSettings: (body: EmailSettingsRequest) =>
    request<EmailSettingsResponse>('/api/v1/admin/email-settings', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  /** Delivers a short test mail to prove the stored SMTP account works. */
  testAdminEmail: (to: string) =>
    request<void>('/api/v1/admin/email-settings/test', { method: 'POST', body: JSON.stringify({ to }) }),

  adminInviteCodes: () => request<InviteCodeResponse[]>('/api/v1/admin/invite-codes'),

  createAdminInviteCode: (body: CreateInviteRequest) =>
    request<InviteCodeResponse>('/api/v1/admin/invite-codes', { method: 'POST', body: JSON.stringify(body) }),

  /** Emails the code to its target address. */
  sendAdminInviteCode: (code: string) =>
    request<InviteCodeResponse>(`/api/v1/admin/invite-codes/${encodeURIComponent(code)}/send`, {
      method: 'POST',
    }),

  deleteAdminInviteCode: (code: string) =>
    request<void>(`/api/v1/admin/invite-codes/${encodeURIComponent(code)}`, { method: 'DELETE' }),

  listMemories: () => request<MemoryListResponse>('/api/v1/memories'),

  updateMemory: (id: string, body: MemoryUpdateBody) =>
    request<never>(`/api/v1/memories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteMemory: (id: string) =>
    request<void>(`/api/v1/memories/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  clearMemories: () => request<void>('/api/v1/memories/clear', { method: 'POST' }),

  getProfile: () => request<ProfileResponse>('/api/v1/profile'),

  updateProfile: (body: ProfileBody) =>
    request<ProfileResponse>('/api/v1/profile', { method: 'PUT', body: JSON.stringify(body) }),

  /** The caller's own token consumption, bucketed by day or hour (Asia/Shanghai). */
  usage: (params: UsageQuery) => request<UsageStatsResponse>(`/api/v1/usage${usageQuery(params)}`),

  /** All-users consumption, or one user's when `user` is set (admin only). */
  adminUsage: (params: UsageQuery & { user?: string }) =>
    request<UsageStatsResponse>(`/api/v1/admin/usage${usageQuery(params)}`),

  /** Per-user consumption summaries (largest total first) for the admin table. */
  adminUsageUsers: (params: { from?: string; to?: string } = {}) =>
    request<UsageUserSummary[]>(`/api/v1/admin/usage/users${usageQuery(params)}`),
}

export interface UsageQuery {
  granularity?: UsageGranularity
  from?: string
  to?: string
}

function usageQuery(params: { granularity?: UsageGranularity; from?: string; to?: string; user?: string }): string {
  const search = new URLSearchParams()
  if (params.granularity) search.set('granularity', params.granularity)
  if (params.from) search.set('from', params.from)
  if (params.to) search.set('to', params.to)
  if (params.user) search.set('user', params.user)
  const encoded = search.toString()
  return encoded ? `?${encoded}` : ''
}
