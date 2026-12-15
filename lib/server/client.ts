import type { ApiErrorBody, CreateFormRequest, SaveFormRequest, SubmitFormRequest, ApproveFormRequest, ReturnFormRequest, FormStatusRequest, CloneFormRequest, ValidateFormRequest, InspectionDetail, InspectionFinding, InspectionHistoryEvent, InspectionListItem, InspectionReview, ReassignRequest, ReassignResponse, ResubmitRequest, ReviewDecisionRequest, SyncRequest, SyncResponse, EvidenceDiscardRequest, SiteRow, ListPage } from "./contract-types.ts"
import { codeFromHttp, retryAfterMs } from "../inspections/server-contract.ts"

// Backend client for Forms & Inspections. Built against Backend's route doc rev 2 (DRAFT). MOCK-TESTED ONLY: no real call has been made.
// Rules from the doc: Bearer token on every route except /health; no cookies; one error shape; key on `code`, never on text; 401 has no code;
// 503 busy_retry is retried ONCE after Retry-After; 409 is never retried; unknown code is a stop. No file bytes go through the Backend.
// Evidence intent/confirm/download are NOT here: their request shapes are not typed yet (DB 068, spec only).

/** Evidence shapes from Backend's response-shape doc (TEST catalog + local migration text). NOT verified on a real database: 068 was not on TEST at the last check (3:20 PM Cairo, Main). Re-check. */
export type EvidenceIntentRequest = { tenantId: string; clientEvidenceId: string; linkedType: "inspection" | "finding" | "action" | "follow_up"; linkedId: string; fileName: string; mimeType: string; bytes: number; originalSha256?: string; supersedes?: string }
export type EvidenceScanState = "not_scanned" | "clean" | "rejected"
/** GET /v1/evidence/:id?tenantId= (Backend GET /v1/evidence/:id, DB 084 api.evidence_get_status). tenantId is required: without it the API answers 400. */
export type EvidenceStatus = { id: string; status: string; scanState: EvidenceScanState; fileName: string; sizeBytes: number }
export type EvidenceDownload = { url: string; expiresInSeconds: number; evidenceId: string; fileName: string; mimeType: string; sizeBytes: number; sha256: string; supersededBy: string | null }

export type ClientFetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{ status: number; headers: { get(name: string): string | null }; text(): Promise<string> }>
export type ApiFailure = { ok: false; kind: "auth" | "offline" | "timeout" | "retry_later" | "rejected" | "server"; status: number; code: string; retryAfterMs: number; /** true only when sending the same request again cannot double-apply: reads, and sync (every op carries a stable clientOpId). Review, confirm, discard and other writes are false: after a timeout re-read first. */ retrySafe?: boolean; /** 504 database_timeout: the write may have been applied. Re-read the record and revision before resending (never show a plain failure). */ outcomeUnknown?: boolean }
export type ApiResult<T> = { ok: true; status: number; data: T } | ApiFailure

export type BackendClientOptions = { baseUrl: string; getToken: () => Promise<string | null> | string | null; fetchImpl?: ClientFetch; sleep?: (ms: number) => Promise<void>; timeoutMs?: number }

export function createBackendClient(options: BackendClientOptions) {
  const base = options.baseUrl.replace(/\/+$/, "")
  const doFetch: ClientFetch = options.fetchImpl ?? ((url, init) => fetch(url, init))
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))

  const timeoutMs = options.timeoutMs ?? 20000
  // Reads and sync may be sent again after a timeout. Everything else is a write: never sent again automatically after a timeout.
  const safeToRepeat = (method: string, path: string, body: unknown) => {
    if (method === "GET") return true
    if (path === "/v1/inspections/sync") { const ops = (body as { ops?: { clientOpId?: string }[] } | undefined)?.ops; return Array.isArray(ops) && ops.length > 0 && ops.every((o) => typeof o?.clientOpId === "string" && o.clientOpId !== "") }
    return false
  }

  async function once<T>(method: string, path: string, body: unknown, auth: boolean): Promise<ApiResult<T>> {
    const headers: Record<string, string> = { accept: "application/json" }
    if (auth) {
      const token = await options.getToken()
      if (!token) return { ok: false, kind: "auth", status: 401, code: "http_401", retryAfterMs: 0 }
      headers.authorization = `Bearer ${token}`
    }
    if (body !== undefined) headers["content-type"] = "application/json"
    const ctl = new AbortController(); let timedOut = false
    const timer = setTimeout(() => { timedOut = true; ctl.abort() }, timeoutMs)
    const lost = (): ApiFailure => timedOut
      ? { ok: false, kind: "timeout", status: 0, code: "timeout", retryAfterMs: 0, retrySafe: safeToRepeat(method, path, body), outcomeUnknown: method !== "GET" }
      : { ok: false, kind: "offline", status: 0, code: "offline", retryAfterMs: 0, retrySafe: safeToRepeat(method, path, body), outcomeUnknown: method !== "GET" }
    // The timer covers the headers AND the body read: a server that answers and then stalls is also a timeout.
    const aborted = new Promise<never>((_, rej) => ctl.signal.addEventListener("abort", () => rej(new Error("aborted"))))
    aborted.catch(() => undefined)
    let res, raw: string
    try {
      res = await Promise.race([doFetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal }), aborted])
      raw = await Promise.race([res.text().catch(() => ""), aborted])
    } catch { clearTimeout(timer); return lost() }
    clearTimeout(timer)
    let json: unknown
    try { json = raw ? JSON.parse(raw) : undefined } catch { json = undefined }
    if (res.status >= 200 && res.status < 300) return { ok: true, status: res.status, data: json as T }
    const err = (json && typeof json === "object" ? json : {}) as Partial<ApiErrorBody>
    const wait = retryAfterMs(res.headers.get("retry-after"))
    if (res.status === 401) return { ok: false, kind: "auth", status: 401, code: "http_401", retryAfterMs: 0 }
    const code = res.status === 429 && !err.code ? "rate_limited" : codeFromHttp(res.status, { code: err.code })
    if (res.status === 504) return { ok: false, kind: "timeout", status: 504, code: "database_timeout", retryAfterMs: 0, retrySafe: safeToRepeat(method, path, body), outcomeUnknown: true }
    if (code === "busy_retry" || res.status === 429) return { ok: false, kind: "retry_later", status: res.status, code, retryAfterMs: wait }
    if (res.status >= 500) return { ok: false, kind: "server", status: res.status, code: res.status === 503 ? "busy_retry" : "database_error", retryAfterMs: wait }
    return { ok: false, kind: "rejected", status: res.status, code, retryAfterMs: 0 }
  }

  /** 503 busy_retry is tried once more after Retry-After (the server answered and did not apply it). A timeout or offline is NEVER retried here: see retrySafe. 409 never. */
  async function request<T>(method: string, path: string, body?: unknown, auth = true): Promise<ApiResult<T>> {
    const first = await once<T>(method, path, body, auth)
    if (!first.ok && first.kind === "retry_later" && first.status === 503) { await sleep(first.retryAfterMs); return once<T>(method, path, body, auth) }
    return first
  }
  const q = (params: Record<string, string | undefined>) => { const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`).join("&"); return p ? `?${p}` : "" }

  return {
    request,
    health: () => request<unknown>("GET", "/health", undefined, false),
    listInspections: (params: Record<string, string | undefined> = {}) => request<InspectionListItem[]>("GET", `/v1/inspections${q(params)}`),
    /** GET /v1/sites answers {items, nextCursor}: a page, not the whole register. */
    listSites: (tenantId: string, params: Record<string, string | undefined> = {}) => request<ListPage<SiteRow>>("GET", `/v1/sites${q({ tenantId, ...params })}`),
    /**
     * Every site of the tenant, following nextCursor verbatim until the last page.
     * A screen that names sites needs all of them, not the first page. A failed page
     * returns the sites read so far, so names degrade instead of the screen blanking.
     */
    listAllSites: async (tenantId: string): Promise<ApiResult<SiteRow[]>> => {
      const all: SiteRow[] = []
      let cursor: string | null = null
      for (let page = 0; page < 50; page++) {
        const r: ApiResult<ListPage<SiteRow>> = await request<ListPage<SiteRow>>("GET", `/v1/sites${q({ tenantId, limit: "100", cursor: cursor ?? undefined })}`)
        if (!r.ok) return all.length > 0 ? { ok: true, status: r.status, data: all } : r
        const items = Array.isArray(r.data?.items) ? r.data.items : []
        all.push(...items)
        cursor = r.data?.nextCursor ?? null
        if (!cursor || items.length === 0) break
      }
      return { ok: true, status: 200, data: all }
    },
    getInspection: (id: string) => request<InspectionDetail>("GET", `/v1/inspections/${encodeURIComponent(id)}`),
    listInspectionReviews: (id: string) => request<InspectionReview[]>("GET", `/v1/inspections/${encodeURIComponent(id)}/reviews`),
    listInspectionHistory: (id: string) => request<InspectionHistoryEvent[]>("GET", `/v1/inspections/${encodeURIComponent(id)}/history`),
    listInspectionFindings: (id: string) => request<InspectionFinding[]>("GET", `/v1/inspections/${encodeURIComponent(id)}/findings`),
    sync: (body: SyncRequest) => request<SyncResponse>("POST", "/v1/inspections/sync", body),
    review: (id: string, body: ReviewDecisionRequest) => request<unknown>("POST", `/v1/inspections/${encodeURIComponent(id)}/review`, body),
    resubmitInspection: (id: string, body: ResubmitRequest) => request<unknown>("POST", `/v1/inspections/${encodeURIComponent(id)}/resubmit`, body),
    reassignInspection: (id: string, body: ReassignRequest) => request<ReassignResponse>("POST", `/v1/inspections/${encodeURIComponent(id)}/reassign`, body),
    listForms: (params: Record<string, string | undefined> = {}) => request<unknown[]>("GET", `/v1/forms${q(params)}`),
    getForm: (id: string) => request<unknown>("GET", `/v1/forms/${encodeURIComponent(id)}`),
    validateForm: (body: ValidateFormRequest) => request<unknown>("POST", "/v1/forms/validate", body),
    createForm: (body: CreateFormRequest) => request<{ id: string }>("POST", "/v1/forms", body),
    saveForm: (id: string, body: SaveFormRequest) => request<unknown>("PUT", `/v1/forms/${encodeURIComponent(id)}`, body),
    submitForm: (id: string, body: SubmitFormRequest) => request<undefined>("POST", `/v1/forms/${encodeURIComponent(id)}/submit`, body),
    returnForm: (id: string, body: ReturnFormRequest) => request<undefined>("POST", `/v1/forms/${encodeURIComponent(id)}/return`, body),
    approveForm: (id: string, body: ApproveFormRequest) => request<{ version: number }>("POST", `/v1/forms/${encodeURIComponent(id)}/approve`, body),
    setFormStatus: (id: string, body: FormStatusRequest) => request<undefined>("POST", `/v1/forms/${encodeURIComponent(id)}/status`, body),
    cloneForm: (id: string, body: CloneFormRequest = {}) => request<{ id: string }>("POST", `/v1/forms/${encodeURIComponent(id)}/clone`, body),
    listFormVersions: (id: string) => request<unknown[]>("GET", `/v1/forms/${encodeURIComponent(id)}/versions`),
    getFormVersion: (id: string, version: number) => request<unknown>("GET", `/v1/forms/${encodeURIComponent(id)}/versions/${version}`),
    compareForm: (id: string, params: Record<string, string | undefined>) => request<unknown>("GET", `/v1/forms/${encodeURIComponent(id)}/compare${q(params)}`),
    reviewQueue: (params: Record<string, string | undefined> = {}) => request<unknown[]>("GET", `/v1/inspections/review-queue${q(params)}`),
    evidenceIntent: (body: EvidenceIntentRequest) => request<Record<string, unknown>>("POST", "/v1/evidence/intents", body),
    evidenceStatus: (id: string, tenantId: string) => request<EvidenceStatus>("GET", `/v1/evidence/${encodeURIComponent(id)}${q({ tenantId })}`),
    confirmEvidence: (id: string, body: { tenantId: string; sha256: string }) => request<Record<string, unknown>>("POST", `/v1/evidence/${encodeURIComponent(id)}/confirm`, body),
    evidenceDownload: (id: string, tenantId: string) => request<EvidenceDownload>("GET", `/v1/evidence/${encodeURIComponent(id)}/download${q({ tenantId })}`),
    discardEvidence: (id: string, body: EvidenceDiscardRequest) => request<undefined>("POST", `/v1/evidence/${encodeURIComponent(id)}/discard`, body),
  }
}
