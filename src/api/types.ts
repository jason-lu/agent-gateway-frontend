export type Role = 'user' | 'assistant'

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  tokenType: string
  expiresIn: number
  refreshToken: string
}

export interface RefreshRequest {
  refreshToken: string
}

export interface LogoutRequest {
  refreshToken: string
}

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface SessionResponse {
  id: string
  owner: string
  title: string | null
  createdAt: string
  messageCount: number
}

export interface CreateSessionRequest {
  systemPrompt?: string
}

/**
 * Fork body: `atIndex` is an index into the history listing; the new session
 * keeps every raw turn up to and including that one.
 */
export interface BranchSessionRequest {
  atIndex: number
}

export interface HistoryMessage {
  role: Role
  content: string
  /** image URLs or data: URIs attached to the turn (vision input) */
  images?: string[]
}

/** One tool call on an assistant turn, as stored (`tool_calls[]` entry). */
export interface ToolCall {
  id: string
  name: string
  arguments: string
}

/**
 * One stored turn in raw form for debug exports: every role including system
 * prompts, memory-compression summaries (their content carries the summary
 * marker), and tool traffic. Images are as stored — `ref:<sessionId>/<imageId>`
 * for externalised pixels, untouched data URIs otherwise.
 */
export interface RawMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  toolCallId?: string | null
  toolCalls?: ToolCall[] | null
  images?: string[] | null
  /** Tokens the assistant turn's model call consumed; null when not reported. */
  usage?: TokenUsage | null
}

/** Token accounting of one model call, as reported by the OpenAI-style upstream. */
export interface TokenUsage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
  reasoningTokens: number
  cachedTokens: number
}

export interface MessageResponse {
  reply: string
  /** The turn's token total (summed over its model rounds); null when not reported. */
  usage?: TokenUsage | null
}

/**
 * Estimated token breakdown of one session's context by content kind — the
 * numbers behind the chat window's context panel. The five buckets partition
 * what the next request would carry: standing prompts (system prompt, tool
 * policy, memory preamble), the conversation (user/assistant turns plus the
 * folded summary), tool-call traffic, and the tool definitions split into
 * built-in (`skillTokens`) and MCP. Estimates use a rough text gauge, not a
 * tokenizer; `totalTokens` is the five summed.
 */
export interface ContextStats {
  promptTokens: number
  historyTokens: number
  toolCallTokens: number
  skillTokens: number
  mcpTokens: number
  totalTokens: number
}

export interface HealthResponse {
  status: string
  llmConfigured: boolean
  dbUp: boolean
}

export interface AdminUserResponse {
  username: string
  roles: string[]
}

/** One admin-configured LLM provider: a connection plus the model IDs it offers. */
export interface LlmProviderResponse {
  id: string
  name: string
  baseUrl: string
  /** Masked with SECRET_MASK — the real key never leaves the server. */
  apiKey: string | null
  models: string[]
  defaultModel: string
  /** The deployment default: at least one provider always holds it and it cannot be deleted. */
  primary: boolean
}

/**
 * Create/update body for a provider. On update, a blank (or SECRET_MASK) apiKey
 * keeps the stored key; create needs a real key.
 */
export interface LlmProviderRequest {
  name: string
  baseUrl: string
  apiKey?: string | null
  models: string[]
  defaultModel: string
}

/**
 * Draft connection for a model probe. {@code id} anchors the merge to a stored
 * provider so a blank field (or SECRET_MASK on the key) keeps its stored value.
 */
export interface LlmProviderProbeRequest {
  id?: string | null
  baseUrl?: string | null
  apiKey?: string | null
}

/** Model IDs detected on the probed upstream (OpenAI-compatible GET /models). */
export interface AdminLlmModelsResponse {
  models: string[]
}

/** One pickable model in the chat window: which provider offers it and under what name. */
export interface LlmModelOption {
  providerId: string
  providerName: string
  model: string
}

/** A concrete (provider, model) choice — what a user picks and what a turn uses. */
export interface LlmModelChoice {
  providerId: string
  model: string
}

/**
 * The chat-window model picker: every pair on offer, the deployment default, and
 * the caller's effective selection (their saved choice, else the default).
 */
export interface LlmModelCatalog {
  models: LlmModelOption[]
  defaultChoice: LlmModelChoice | null
  selected: LlmModelChoice | null
}

/** Secrets are masked server-side; the mask value means "keep what is stored". */
export const SECRET_MASK = '••••••••'

/** Only 'http' can be saved; 'stdio' still appears on old entries, which can only be deleted. */
export type McpTransport = 'stdio' | 'http'

export type McpServerStatus = 'connected' | 'no_tools' | 'disconnected' | 'disabled' | 'unsupported' | 'unknown'

export interface McpServerResponse {
  name: string
  transport: McpTransport
  command: string | null
  args: string[]
  env: Record<string, string>
  url: string | null
  headers: Record<string, string>
  enabled: boolean
  status: McpServerStatus
}

/** One tool call waiting for the user's consent (SSE `permission` event). */
export interface PermissionCall {
  id: string
  name: string
  /** Absent for a delegation to a sub-agent. */
  server?: string
  tool?: string
  /** The complete arguments as JSON text. */
  arguments: string
  alwaysOffered: boolean
}

export type PermissionChoice = 'once' | 'always' | 'deny'

/** An "always allow" the caller gave earlier. */
export interface ToolGrant {
  scope: 'own' | 'shared'
  server: string
  tool: string
  createdAt: string
}

/** The caller's own shell sandbox. */
export interface SandboxStatus {
  /** False when this deployment has no switch for users. */
  available: boolean
  state: 'off' | 'pending' | 'on'
  /** Off, and every sandbox is taken. */
  full: boolean
  /** The caller has files in a sandbox, also while it is off. */
  files: boolean
  /** Why the last change failed. */
  error: 'full' | 'disk' | 'failed' | 'timeout' | null
}

export interface McpServerRequest {
  name: string
  transport: 'http'
  url: string
  /** The API requires both maps; env has no meaning for http servers. */
  env: Record<string, string>
  headers: Record<string, string>
  enabled: boolean
}

/** Outbound SMTP account for invite mails. password is masked with SECRET_MASK. */
export interface EmailSettingsResponse {
  host: string
  port: number
  username: string
  /** Masked with SECRET_MASK when set — the real password never leaves the server. */
  password: string
  fromAddress: string
  useSsl: boolean
}

/**
 * Update body for the SMTP account. On update, a blank (or SECRET_MASK) password
 * keeps the stored one.
 */
export interface EmailSettingsRequest {
  host: string
  port: number
  username: string
  password?: string | null
  fromAddress: string
  useSsl: boolean
}

/** One registration invite code and its delivery/consumption state. */
export interface InviteCodeResponse {
  code: string
  email: string
  note: string
  createdBy: string
  createdAt: string
  expiresAt: string
  sentAt: string | null
  usedBy: string | null
  usedAt: string | null
}

export interface CreateInviteRequest {
  email: string
  note?: string | null
  validDays?: number | null
}

export interface RegisterRequest {
  inviteCode: string
  username: string
  password: string
}

/** The address an invite code would bind to the new account at registration. */
export interface InvitePreviewResponse {
  email: string
}

export interface ForgotPasswordRequest {
  username: string
}

export interface ResetPasswordRequest {
  token: string
  newPassword: string
}

export interface ErrorResponse {
  status: number
  error: string
  message: string
}

/** The whitelisted personal archive; null fields are absent. */
export interface ProfileResponse {
  nickname: string | null
  gender: string | null
  city: string | null
}

/** Profile write (PUT semantics: null clears the field). */
export interface ProfileBody {
  nickname?: string | null
  gender?: string | null
  city?: string | null
}

/** One semantic-memory entry. */
export interface MemoryEntryResponse {
  id: string
  kind: string
  content: string
  source: string
  sourceSessionId: string | null
  createdAt: string | null
  updatedAt: string | null
}

/** The memory panel payload: profile plus every active entry. */
export interface MemoryListResponse {
  profile: ProfileResponse
  entries: MemoryEntryResponse[]
}

/** Entry edit: content only (kind and source are immutable). */
export interface MemoryUpdateBody {
  content: string
}

export type UsageGranularity = 'day' | 'hour'

/**
 * One time bucket of token consumption. `bucket` is the bucket start in
 * Asia/Shanghai wall time: `yyyy-MM-dd` for day granularity, `yyyy-MM-dd'T'HH:00` for hour.
 */
export interface UsageBucket {
  bucket: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  reasoningTokens: number
  cachedTokens: number
}

/** Token sums over the whole queried window. */
export interface UsageTotals {
  promptTokens: number
  completionTokens: number
  totalTokens: number
  reasoningTokens: number
  cachedTokens: number
}

/** Token consumption over [from, to): the bucket series plus the window totals. */
export interface UsageStatsResponse {
  granularity: UsageGranularity
  from: string
  to: string
  totals: UsageTotals
  buckets: UsageBucket[]
}

/** Per-user consumption summary for the admin view; largest total first. */
export interface UsageUserSummary {
  username: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  reasoningTokens: number
  cachedTokens: number
  lastUsedAt: string | null
}
