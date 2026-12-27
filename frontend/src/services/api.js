import axios from 'axios'
import { supabase } from './supabaseClient'

const baseURL = import.meta.env.VITE_API_BASE_URL || ''

export const api = axios.create({
  baseURL,
  timeout: 120000,
})

// Automatically attach the verified Supabase session access token on every API request.
api.interceptors.request.use(async (config) => {
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession()
      const token = data?.session?.access_token
      if (token) {
        config.headers = config.headers || {}
        config.headers.Authorization = `Bearer ${token}`
      }
    } catch {
      // Let backend return 401 cleanly if session cannot be read.
    }
  }
  return config
})

export function extractErrorMessage(err) {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (detail?.message) {
    const failedList = detail.failed?.map((f) => `${f.filename}: ${f.error}`).join(' | ')
    return failedList ? `${detail.message} (${failedList})` : detail.message
  }
  return err?.message || 'Unexpected error communicating with backend.'
}

// System & Settings
export const getHealth = () => api.get('/api/health').then((r) => r.data)
export const getDashboardStats = () => api.get('/api/dashboard/stats').then((r) => r.data)
export const getSettings = () => api.get('/api/settings').then((r) => r.data)
export const updateSettings = (payload) => api.put('/api/settings', payload).then((r) => r.data)

// Auth / Profile (trusted backend verification)
export const getMe = () => api.get('/api/auth/me').then((r) => r.data)
export const updateMyProfile = (full_name) =>
  api.put('/api/auth/profile', { full_name }).then((r) => r.data)

// Admin Portal
export const getAdminOverview = () => api.get('/api/admin/overview').then((r) => r.data)
export const listAdminUsers = () => api.get('/api/admin/users').then((r) => r.data)
export const updateAdminUserRole = (userId, role) =>
  api.patch(`/api/admin/users/${userId}/role`, { role }).then((r) => r.data)
export const updateAdminUserStatus = (userId, is_active) =>
  api.patch(`/api/admin/users/${userId}/status`, { is_active }).then((r) => r.data)
export const getAdminErrors = () => api.get('/api/admin/errors').then((r) => r.data)

// Documents
export const listDocuments = () => api.get('/api/documents').then((r) => r.data)
export const uploadDocuments = (files, chunkSize, chunkOverlap) => {
  const form = new FormData()
  for (const f of files) form.append('files', f)
  const params = {}
  if (chunkSize) params.chunk_size = chunkSize
  if (chunkOverlap !== undefined && chunkOverlap !== '') params.chunk_overlap = chunkOverlap
  return api.post('/api/documents/upload', form, { params }).then((r) => r.data)
}
export const loadSampleDocuments = () => api.post('/api/documents/load-samples').then((r) => r.data)
export const deleteDocument = (id) => api.delete(`/api/documents/${id}`).then((r) => r.data)
export const getDocumentChunks = (id) => api.get(`/api/documents/${id}/chunks`).then((r) => r.data)
export const searchDocuments = (payload) => api.post('/api/documents/search', payload).then((r) => r.data)
export const summarizeDocument = (payload) => api.post('/api/documents/summarize', payload).then((r) => r.data)
export const compareDocuments = (payload) => api.post('/api/documents/compare', payload).then((r) => r.data)

// RAG Chat
export const runRagQuery = (payload) => api.post('/api/rag/query', payload).then((r) => r.data)
export const getRagSources = () => api.get('/api/rag/sources').then((r) => r.data)
export const listConversations = () => api.get('/api/rag/conversations').then((r) => r.data)
export const getConversation = (id) => api.get(`/api/rag/conversations/${id}`).then((r) => r.data)
export const deleteConversation = (id) => api.delete(`/api/rag/conversations/${id}`).then((r) => r.data)
export const submitFeedback = (payload) => api.post('/api/rag/feedback', payload).then((r) => r.data)

// Multi-Agent
export const runAgents = (payload) => api.post('/api/agents/run', payload).then((r) => r.data)
export const getAgentStatus = (taskId) => api.get(`/api/agents/status/${taskId}`).then((r) => r.data)
export const listAgentHistory = () => api.get('/api/agents/history').then((r) => r.data)
export const getWorkflowDefinition = () => api.get('/api/agents/workflow').then((r) => r.data)

// Reports (authenticated PDF download via Blob so Authorization header is included)
export const generateReport = (payload) => api.post('/api/reports/generate', payload).then((r) => r.data)
export const listReports = () => api.get('/api/reports').then((r) => r.data)
export const deleteReport = (id) => api.delete(`/api/reports/${id}`).then((r) => r.data)

export async function downloadReportPdf(reportId, fallbackTitle = 'agentverse-report') {
  const response = await api.get(`/api/reports/${reportId}/download`, { responseType: 'blob' })
  const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = blobUrl
  link.setAttribute('download', `${fallbackTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(blobUrl)
}
