const DEFAULT_BASE = 'http://127.0.0.1:8756'
const MINUTE = 60_000
const DEFAULT_TIMEOUT = 60_000
const GET_CACHE_LIMIT = 400
const GET_CACHE = new Map()
const INFLIGHT = new Map()
const MISS = Symbol('cache-miss')
let cacheEpoch = 0
let basePromise = null

function cacheGet(key) {
  const hit = GET_CACHE.get(key)
  if (!hit) return MISS
  if (hit.expires <= Date.now()) {
    GET_CACHE.delete(key)
    return MISS
  }
  return hit.value
}

function cacheSet(key, value, ttl) {
  if (!ttl) return
  if (GET_CACHE.size >= GET_CACHE_LIMIT) {
    const now = Date.now()
    for (const [entryKey, entry] of GET_CACHE) {
      if (entry.expires <= now) GET_CACHE.delete(entryKey)
    }
    if (GET_CACHE.size >= GET_CACHE_LIMIT) GET_CACHE.delete(GET_CACHE.keys().next().value)
  }
  GET_CACHE.set(key, { value, expires: Date.now() + ttl })
}

/** Drop cached reads. Any successful write calls this automatically. */
export function clearApiCache(prefix = '') {
  if (!prefix) {
    GET_CACHE.clear()
    INFLIGHT.clear()
    cacheEpoch += 1
    return
  }
  for (const key of [...GET_CACHE.keys()]) {
    if (key.startsWith(prefix)) GET_CACHE.delete(key)
  }
}

export async function apiBase() {
  if (!basePromise) {
    basePromise = (async () => {
      try {
        if (window.soul?.apiBase) return await window.soul.apiBase()
      } catch (error) {
        // fall through to browser/default base
      }
      const envBase = (import.meta.env?.VITE_API_BASE || '').trim().replace(/\/+$/, '')
      if (envBase) return envBase
      if (
        typeof window !== 'undefined' &&
        (window.location?.protocol === 'http:' || window.location?.protocol === 'https:')
      ) {
        return ''
      }
      return DEFAULT_BASE
    })()
  }
  return basePromise
}

export function getToken() {
  return sessionStorage.getItem('soul.token') || ''
}

export function setToken(token) {
  clearApiCache()
  if (token) {
    sessionStorage.setItem('soul.token', token)
    localStorage.removeItem('soul.token')
  } else {
    sessionStorage.removeItem('soul.token')
    localStorage.removeItem('soul.token')
  }
}

let readyPromise = null

/**
 * Resolves once the local backend answers /api/health. The Electron window is
 * shown before the Python server finishes starting, so every request waits here
 * instead of failing or blocking the first paint.
 */
export function ensureServer(timeoutMs = typeof window !== 'undefined' && window.soul ? 45000 : 8000) {
  if (!readyPromise) {
    readyPromise = (async () => {
      const base = await apiBase()
      const started = Date.now()
      for (;;) {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 2500)
        try {
          const response = await fetch(`${base}/api/health`, {
            cache: 'no-store',
            signal: controller.signal,
          })
          if (response.ok) return true
        } catch (error) {
          // backend not listening yet
        } finally {
          clearTimeout(timer)
        }
        if (Date.now() - started > timeoutMs) {
          readyPromise = null
          return false
        }
        await new Promise((resolve) => setTimeout(resolve, 150))
      }
    })()
  }
  return readyPromise
}

export class ApiError extends Error {
  constructor(message, status, detail) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

async function request(
  path,
  { method = 'GET', body, params, cacheTtl = 0, timeoutMs = DEFAULT_TIMEOUT } = {},
) {
  const base = await apiBase()
  let url = base + path
  if (params) {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') query.set(key, value)
    })
    const qs = query.toString()
    if (qs) url += (url.includes('?') ? '&' : '?') + qs
  }
  const token = getToken()
  const cacheKey = `${method} ${url} ${token}`
  const canCache = method === 'GET' && cacheTtl > 0
  if (canCache) {
    const cached = cacheGet(cacheKey)
    if (cached !== MISS) return cached
  }
  if (method === 'GET') {
    const pending = INFLIGHT.get(cacheKey)
    if (pending) return pending
  }
  const epoch = cacheEpoch
  const run = (async () => {
    if (!(await ensureServer())) {
      throw new ApiError('Unable to connect to the Granthika server.', 0, 'health timeout')
    }
    const headers = { Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`
    let payload
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(body)
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let response
    let text = ''
    try {
      response = await fetch(url, { method, headers, body: payload, signal: controller.signal })
      text = await response.text()
    } catch (error) {
      readyPromise = null
      if (error?.name === 'AbortError') {
        throw new ApiError(
          'The server took too long to respond. Please try again.',
          0,
          'timeout',
        )
      }
      throw new ApiError('Unable to connect to the SOUL server.', 0, String(error))
    } finally {
      clearTimeout(timer)
    }
    let data = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch (error) {
        data = text
      }
    }
    if (!response.ok) {
      if (response.status === 401 && token && path !== '/api/auth/login') {
        setToken('')
        window.dispatchEvent(new CustomEvent('soul:unauthorized'))
      }
      const detail = typeof data === 'string' ? data : data?.detail
      const message = Array.isArray(detail)
        ? detail.map((item) => item.msg || JSON.stringify(item)).join(', ')
        : detail || `Request failed (${response.status})`
      throw new ApiError(message, response.status, detail)
    }
    if (method !== 'GET') {
      // Reference reads must reflect the record that was just written.
      clearApiCache()
    } else if (canCache && epoch === cacheEpoch) {
      cacheSet(cacheKey, data, cacheTtl)
    }
    return data
  })()
  if (method === 'GET') {
    INFLIGHT.set(cacheKey, run)
    run.then(
      () => {
        if (INFLIGHT.get(cacheKey) === run) INFLIGHT.delete(cacheKey)
      },
      () => {
        if (INFLIGHT.get(cacheKey) === run) INFLIGHT.delete(cacheKey)
      },
    )
  }
  return run
}

export const api = {
  get: (path, params) => request(path, { params }),
  post: (path, body, params) => request(path, { method: 'POST', body, params }),
  put: (path, body, params) => request(path, { method: 'PUT', body, params }),
  del: (path) => request(path, { method: 'DELETE' }),

  library: () => request('/api/auth/library', { cacheTtl: 5 * MINUTE }),
  setupStatus: () => request('/api/setup/status'),
  setupTest: (body) => request('/api/setup/test', { method: 'POST', body }),
  setupDatabases: (body) => request('/api/setup/databases', { method: 'POST', body }),
  setupSave: (body) => request('/api/setup/save', { method: 'POST', body }),
  login: (username, password) =>
    request('/api/auth/login', { method: 'POST', body: { username, password } }),
  me: () => request('/api/auth/me'),
  changePassword: (current_password, new_password) =>
    request('/api/auth/change-password', {
      method: 'POST',
      body: { current_password, new_password },
    }),
  securityQuestion: (username) =>
    request('/api/auth/question', { params: { username } }),
  resetPassword: (username, answer, new_password) =>
    request('/api/auth/reset-password', {
      method: 'POST',
      body: { username, answer, new_password },
    }),

  dashboard: () => request('/api/dashboard'),
  memberMasters: () => request('/api/members/masters', { cacheTtl: 5 * MINUTE }),
  members: (params) => request('/api/members/search', { params }),
  member: (code) => request(`/api/members/${encodeURIComponent(code)}`),
  createMember: (body) => request('/api/members', { method: 'POST', body }),
  updateMember: (code, body) => request(`/api/members/${encodeURIComponent(code)}`, { method: 'PUT', body }),
  deleteMember: (code) => request(`/api/members/${encodeURIComponent(code)}`, { method: 'DELETE' }),

  catalog: (params) => request('/api/catalog/search', { params }),
  record: (id) => request(`/api/catalog/record/${id}`),
  catalogLookup: (reference) =>
    request(`/api/catalog/lookup/${encodeURIComponent(reference)}`),
  accession: (accNo) => request(`/api/catalog/accession/${encodeURIComponent(accNo)}`),
  accessionRegister: (params) => request('/api/catalog/accession-register', { params }),
  catalogMasters: () => request('/api/catalog/masters', { cacheTtl: 2 * MINUTE }),
  catalogNextId: () => request('/api/catalog/next-id'),
  catalogNav: (params) => request('/api/catalog/nav', { params }),
  catalogInProcess: (params) => request('/api/catalog/in-process', { params }),
  catalogDataOperationTemplates: (kind) =>
    request('/api/catalog/data-operation/templates', {
      params: { kind },
      cacheTtl: MINUTE,
    }),
  catalogDataOperationFields: (kind, templateId) =>
    request(
      `/api/catalog/data-operation/templates/${encodeURIComponent(kind)}/${encodeURIComponent(templateId)}`,
      { cacheTtl: 5 * MINUTE },
    ),
  createRecord: (body) => request('/api/catalog/record', { method: 'POST', body }),
  updateRecord: (id, body) => request(`/api/catalog/record/${id}`, { method: 'PUT', body }),
  deleteRecord: (id) => request(`/api/catalog/record/${id}`, { method: 'DELETE' }),
  createAccession: (body) => request('/api/catalog/accession', { method: 'POST', body }),
  updateAccession: (accNo, body) =>
    request(`/api/catalog/accession/${encodeURIComponent(accNo)}`, { method: 'PUT', body }),
  deleteAccession: (accNo) =>
    request(`/api/catalog/accession/${encodeURIComponent(accNo)}`, { method: 'DELETE' }),
  bulkReplace: (body) => request('/api/catalog/bulk-replace', { method: 'POST', body }),
  catalogExport: (params) => request('/api/catalog/export', { params }),
  catalogImport: (body) => request('/api/catalog/import', { method: 'POST', body }),

  item: (accNo) => request(`/api/circulation/item/${encodeURIComponent(accNo)}`),
  circMember: (code) => request(`/api/circulation/member/${encodeURIComponent(code)}`),
  issue: (mem_cd, acc_no) =>
    request('/api/circulation/issue', { method: 'POST', body: { mem_cd, acc_no } }),
  returnItem: (payload) =>
    request('/api/circulation/return', { method: 'POST', body: payload }),
  renew: (acc_no) =>
    request('/api/circulation/renew', { method: 'POST', body: { acc_no } }),
  fine: (accNo) => request(`/api/circulation/fine/${encodeURIComponent(accNo)}`),
  issued: (params) => request('/api/circulation/issued', { params }),
  overdue: (params) => request('/api/circulation/overdue', { params }),
  dues: (memCd) => request(`/api/circulation/dues/${encodeURIComponent(memCd)}`),

  illStats: () => request('/api/circulation/ill/stats'),
  illRequests: (params) => request('/api/circulation/ill/requests', { params }),
  illRequest: (id) => request(`/api/circulation/ill/requests/${id}`),
  createIllRequest: (body) =>
    request('/api/circulation/ill/requests', { method: 'POST', body }),
  updateIllRequest: (id, body) =>
    request(`/api/circulation/ill/requests/${id}`, { method: 'PUT', body }),
  deleteIllRequest: (id) =>
    request(`/api/circulation/ill/requests/${id}`, { method: 'DELETE' }),
  illLibraries: (params) =>
    request('/api/circulation/ill/libraries', { params, cacheTtl: 2 * MINUTE }),
  createIllLibrary: (body) =>
    request('/api/circulation/ill/libraries', { method: 'POST', body }),
  updateIllLibrary: (code, body) =>
    request(`/api/circulation/ill/libraries/${encodeURIComponent(code)}`, { method: 'PUT', body }),
  deleteIllLibrary: (code) =>
    request(`/api/circulation/ill/libraries/${encodeURIComponent(code)}`, { method: 'DELETE' }),
  illRestrictions: (params) => request('/api/circulation/ill/restrictions', { params }),
  createIllRestriction: (body) =>
    request('/api/circulation/ill/restrictions', { method: 'POST', body }),
  updateIllRestriction: (libCode, media, body) =>
    request(
      `/api/circulation/ill/restrictions/${encodeURIComponent(libCode)}/${encodeURIComponent(media)}`,
      { method: 'PUT', body },
    ),
  deleteIllRestriction: (libCode, media) =>
    request(
      `/api/circulation/ill/restrictions/${encodeURIComponent(libCode)}/${encodeURIComponent(media)}`,
      { method: 'DELETE' },
    ),
  illLending: (params) => request('/api/circulation/ill/lending', { params }),
  createIllLending: (body) =>
    request('/api/circulation/ill/lending', { method: 'POST', body }),
  receiveIllLending: (accNo, body) =>
    request(`/api/circulation/ill/lending/${encodeURIComponent(accNo)}/receive`, {
      method: 'POST',
      body,
    }),
  deleteIllLending: (accNo) =>
    request(`/api/circulation/ill/lending/${encodeURIComponent(accNo)}`, { method: 'DELETE' }),

  bookbank: (params) => request('/api/circulation/bookbank', { params }),
  bookbankReturns: (params) => request('/api/circulation/bookbank/returns', { params }),
  bookbankStats: () => request('/api/circulation/bookbank/stats'),
  issueBookbank: (body) =>
    request('/api/circulation/bookbank/issue', { method: 'POST', body }),
  returnBookbank: (body) =>
    request('/api/circulation/bookbank/return', { method: 'POST', body }),

  circGroups: () => request('/api/circulation/groups'),
  circGroupMembers: (id) => request(`/api/circulation/groups/${id}/members`),
  addCircGroupMember: (id, body) =>
    request(`/api/circulation/groups/${id}/members`, { method: 'POST', body }),
  removeCircGroupMember: (id, memCd) =>
    request(`/api/circulation/groups/${id}/members/${encodeURIComponent(memCd)}`, {
      method: 'DELETE',
    }),
  circGroupIssues: (id) => request(`/api/circulation/groups/${id}/issues`),

  stockVerification: (params) =>
    request('/api/circulation/stock-verification', { params }),
  recordStockVerification: (body) =>
    request('/api/circulation/stock-verification', { method: 'POST', body }),
  deleteStockVerification: (accNo) =>
    request(`/api/circulation/stock-verification/${encodeURIComponent(accNo)}`, {
      method: 'DELETE',
    }),

  memberLog: (params) => request('/api/circulation/member-log', { params }),
  bookTransfers: (params) => request('/api/circulation/book-transfers', { params }),
  createBookTransfer: (body) =>
    request('/api/circulation/book-transfers', { method: 'POST', body }),
  returnBookTransfer: (body) =>
    request('/api/circulation/book-transfers/return', { method: 'POST', body }),

  fines: (params) => request('/api/circulation/fines', { params }),
  createFine: (body) => request('/api/circulation/fines', { method: 'POST', body }),
  deleteFine: (slipNo) =>
    request(`/api/circulation/fines/${encodeURIComponent(slipNo)}`, { method: 'DELETE' }),

  maintenanceSummary: () => request('/api/circulation/maintenance/summary'),
  maintenanceItems: (params) =>
    request('/api/circulation/maintenance/items', { params }),
  updateMaintenanceStatus: (body) =>
    request('/api/circulation/maintenance/items/status', { method: 'POST', body }),

  acquisitionRequests: (params) => request('/api/acquisition/requests', { params }),
  acquisitionRequest: (id) => request(`/api/acquisition/requests/${id}`),
  createAcquisitionRequest: (body) => request('/api/acquisition/requests', { method: 'POST', body }),
  updateAcquisitionRequest: (id, body) =>
    request(`/api/acquisition/requests/${id}`, { method: 'PUT', body }),
  acquisitionOrders: (params) => request('/api/acquisition/orders', { params }),
  acquisitionOrder: (id) => request(`/api/acquisition/orders/${id}`),
  createAcquisitionOrder: (body) => request('/api/acquisition/orders', { method: 'POST', body }),
  updateAcquisitionOrder: (id, body) =>
    request(`/api/acquisition/orders/${id}`, { method: 'PUT', body }),
  vendors: (params) => request('/api/acquisition/vendors', { params, cacheTtl: 2 * MINUTE }),
  createVendor: (body) => request('/api/acquisition/vendors', { method: 'POST', body }),
  updateVendor: (code, body) =>
    request(`/api/acquisition/vendors/${encodeURIComponent(code)}`, { method: 'PUT', body }),
  budgets: () => request('/api/acquisition/budgets', { cacheTtl: 2 * MINUTE }),
  createBudget: (body) => request('/api/acquisition/budgets', { method: 'POST', body }),
  updateBudget: (code, body) => request(`/api/acquisition/budgets/${code}`, { method: 'PUT', body }),
  accessioning: (params) => request('/api/acquisition/accessioning', { params }),
  acquisitionInvoices: () => request('/api/acquisition/invoices'),
  createAcquisitionInvoice: (body) =>
    request('/api/acquisition/invoices', { method: 'POST', body }),
  createAcquisitionPayment: (body) =>
    request('/api/acquisition/payments', { method: 'POST', body }),
  acquisitionStats: () => request('/api/acquisition/stats'),

  serialTitles: (params) => request('/api/serials/titles', { params }),
  serialTitle: (id) => request(`/api/serials/titles/${encodeURIComponent(id)}`),
  createSerialTitle: (body) => request('/api/serials/titles', { method: 'POST', body }),
  updateSerialTitle: (id, body) =>
    request(`/api/serials/titles/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  deleteSerialTitle: (id) =>
    request(`/api/serials/titles/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  subscriptions: (params) => request('/api/serials/subscriptions', { params }),
  subscription: (id) => request(`/api/serials/subscriptions/${encodeURIComponent(id)}`),
  createSubscription: (body) => request('/api/serials/subscriptions', { method: 'POST', body }),
  updateSubscription: (id, body) =>
    request(`/api/serials/subscriptions/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  addSubscriptionItem: (id, body) =>
    request(`/api/serials/subscriptions/${encodeURIComponent(id)}/items`, { method: 'POST', body }),
  removeSubscriptionItem: (id, recId) =>
    request(
      `/api/serials/subscriptions/${encodeURIComponent(id)}/items/${encodeURIComponent(recId)}`,
      { method: 'DELETE' },
    ),
  serialSuggestions: (params) => request('/api/serials/suggestions', { params }),
  serialSuggestion: (id) => request(`/api/serials/suggestions/${id}`),
  createSerialSuggestion: (body) => request('/api/serials/suggestions', { method: 'POST', body }),
  updateSerialSuggestion: (id, body) =>
    request(`/api/serials/suggestions/${id}`, { method: 'PUT', body }),
  deleteSerialSuggestion: (id) =>
    request(`/api/serials/suggestions/${id}`, { method: 'DELETE' }),
  serialCheckin: (params) => request('/api/serials/checkin', { params }),
  serialHoldings: (params) => request('/api/serials/holdings', { params }),
  createSerialCheckin: (body) => request('/api/serials/checkin', { method: 'POST', body }),
  updateSerialCheckin: (id, body) =>
    request(`/api/serials/checkin/${id}`, { method: 'PUT', body }),
  deleteSerialCheckin: (id) =>
    request(`/api/serials/checkin/${id}`, { method: 'DELETE' }),
  serialBindings: (params) => request('/api/serials/bindings', { params }),
  createSerialBinding: (body) => request('/api/serials/bindings', { method: 'POST', body }),
  updateSerialBinding: (id, body) =>
    request(`/api/serials/bindings/${id}`, { method: 'PUT', body }),
  deleteSerialBinding: (id) =>
    request(`/api/serials/bindings/${id}`, { method: 'DELETE' }),
  serialBilling: () => request('/api/serials/billing'),
  createSerialInvoice: (body) =>
    request('/api/serials/billing/invoices', { method: 'POST', body }),
  createSerialPayment: (body) =>
    request('/api/serials/billing/payments', { method: 'POST', body }),
  serialSuppliers: () => request('/api/serials/suppliers', { cacheTtl: 2 * MINUTE }),
  frequencies: () => request('/api/serials/frequencies', { cacheTtl: 2 * MINUTE }),
  serialStats: () => request('/api/serials/stats'),

  adminUsers: () => request('/api/admin/users'),
  adminUser: (id) => request(`/api/admin/users/${id}`),
  saveUser: (body) => request('/api/admin/users', { method: 'POST', body }),
  deleteUser: (id) => request(`/api/admin/users/${id}`, { method: 'DELETE' }),
  adminGroups: () => request('/api/admin/groups'),
  saveGroup: (body) => request('/api/admin/groups', { method: 'POST', body }),
  deleteGroup: (id) => request(`/api/admin/groups/${id}`, { method: 'DELETE' }),
  privileges: () => request('/api/admin/privileges', { cacheTtl: 5 * MINUTE }),
  libraryInfo: () => request('/api/admin/library', { cacheTtl: 5 * MINUTE }),
  saveLibrary: (body) => request('/api/admin/library', { method: 'PUT', body }),
  theme: () => request('/api/admin/theme', { cacheTtl: 5 * MINUTE }),
  saveTheme: (body) => request('/api/admin/theme', { method: 'PUT', body }),
  adminMasters: () => request('/api/admin/masters', { cacheTtl: 2 * MINUTE }),
  adminMaster: (name, params) =>
    request(`/api/admin/masters/${encodeURIComponent(name)}`, { params }),
  createMasterRecord: (name, body) =>
    request(`/api/admin/masters/${encodeURIComponent(name)}`, { method: 'POST', body }),
  updateMasterRecord: (name, key, body) =>
    request(`/api/admin/masters/${encodeURIComponent(name)}/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body,
    }),
  deleteMasterRecord: (name, key) =>
    request(`/api/admin/masters/${encodeURIComponent(name)}/${encodeURIComponent(key)}`, {
      method: 'DELETE',
    }),
  adminLabelSettings: () => request('/api/admin/settings/labels', { cacheTtl: 2 * MINUTE }),
  adminLetterNumbers: () => request('/api/admin/settings/letter-numbers', { cacheTtl: 2 * MINUTE }),
  adminBindingTypes: () => request('/api/admin/settings/binding-types', { cacheTtl: 2 * MINUTE }),
  adminBackupInfo: () => request('/api/admin/settings/backup-info', { cacheTtl: 2 * MINUTE }),
  adminIndexInfo: () => request('/api/admin/settings/index-info', { cacheTtl: 2 * MINUTE }),
  adminImages: () => request('/api/admin/images'),
  uploadAdminImage: (body) => request('/api/admin/images', { method: 'POST', body }),
  deleteAdminImage: (id) => request(`/api/admin/images/${id}`, { method: 'DELETE' }),
  resetSummary: () => request('/api/admin/reset/summary'),
  resetAllTransactions: (body) => request('/api/admin/reset/all', { method: 'POST', body }),
  memberResetPreview: (code) =>
    request(`/api/admin/reset/member/${encodeURIComponent(code)}`),
  resetMemberTransactions: (code, body) =>
    request(`/api/admin/reset/member/${encodeURIComponent(code)}`, { method: 'POST', body }),
}
