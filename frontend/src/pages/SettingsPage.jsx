import { useEffect, useState } from 'react'
import { KeyRound, Loader2, Lock, Save, Server, User } from 'lucide-react'
import {
  extractErrorMessage,
  getHealth,
  getSettings,
  updateMyProfile,
  updateSettings,
} from '../services/api'
import { useAuth } from '../context/AuthContext'
import { AlertBanner, LoadingSpinner, StatusBadge } from '../components/ui'

export default function SettingsPage({ onHealthRefresh }) {
  const { profile, isAdmin, refreshProfile, updatePassword } = useAuth()
  const [form, setForm] = useState(null)
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)

  const [fullName, setFullName] = useState(profile?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  useEffect(() => {
    setFullName(profile?.full_name || '')
  }, [profile])

  useEffect(() => {
    Promise.all([getSettings(), getHealth()])
      .then(([s, h]) => {
        setForm(s)
        setHealth(h)
      })
      .catch((err) => setMessage({ type: 'error', text: extractErrorMessage(err) }))
      .finally(() => setLoading(false))
  }, [])

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    if (!fullName.trim()) return
    setSavingProfile(true)
    setMessage(null)
    try {
      await updateMyProfile(fullName.trim())
      await refreshProfile()
      setMessage({ type: 'success', text: 'Your profile name has been updated.' })
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordChange = async (e) => {
    e.preventDefault()
    setMessage(null)
    if (newPassword.length < 8) {
      setMessage({ type: 'error', text: 'Password must be at least 8 characters.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'New passwords do not match.' })
      return
    }
    setSavingPassword(true)
    try {
      await updatePassword(newPassword)
      setNewPassword('')
      setConfirmPassword('')
      setMessage({ type: 'success', text: 'Password updated successfully.' })
    } catch (err) {
      setMessage({ type: 'error', text: err?.message || 'Could not update password.' })
    } finally {
      setSavingPassword(false)
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!isAdmin) return
    setSaving(true)
    setMessage(null)
    try {
      const updated = await updateSettings({
        default_chunk_size: Number(form.default_chunk_size),
        default_chunk_overlap: Number(form.default_chunk_overlap),
        default_top_k: Number(form.default_top_k),
        default_score_threshold: Number(form.default_score_threshold),
        enable_reranking: Boolean(form.enable_reranking),
        agent_max_retries: Number(form.agent_max_retries),
      })
      setForm(updated)
      setMessage({ type: 'success', text: 'Global RAG & Multi-Agent defaults updated.' })
      onHealthRefresh?.()
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingSpinner label="Loading settings..." />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Account & Settings</h1>
        <p className="text-xs text-slate-400">
          Manage your profile, password, and inspect platform health. API keys remain strictly server-side.
        </p>
      </div>

      {message && <AlertBanner type={message.type}>{message.text}</AlertBanner>}

      {/* Account Profile + Password Management */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form onSubmit={handleSaveProfile} className="av-card space-y-4 p-5">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">Profile Details</h2>
          </div>
          <label className="block text-xs text-slate-400">
            Full Name
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="av-input mt-1"
            />
          </label>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-800 bg-[#070b16]/70 p-3">
              <div className="text-slate-500">Email</div>
              <div className="mt-1 truncate text-slate-200">{profile?.email}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#070b16]/70 p-3">
              <div className="text-slate-500">Assigned Role</div>
              <div className="mt-1 font-semibold text-violet-300">{profile?.role || 'USER'}</div>
            </div>
          </div>
          <button type="submit" disabled={savingProfile} className="av-btn-primary">
            {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Profile
          </button>
        </form>

        <form onSubmit={handlePasswordChange} className="av-card space-y-4 p-5">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-violet-400" />
            <h2 className="text-sm font-semibold text-white">Password Management</h2>
          </div>
          <label className="block text-xs text-slate-400">
            New Password
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="av-input mt-1"
            />
          </label>
          <label className="block text-xs text-slate-400">
            Confirm New Password
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="av-input mt-1"
            />
          </label>
          <button type="submit" disabled={savingPassword} className="av-btn-secondary">
            {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Update Password
          </button>
        </form>
      </div>

      {/* System Diagnostics */}
      <div className="av-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Server className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-white">Backend Diagnostics</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#070b16]/70 p-3">
            <div className="text-slate-500">API Status</div>
            <div className="mt-1"><StatusBadge status={health?.status === 'ok' ? 'connected' : 'error'} label={health?.status} /></div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#070b16]/70 p-3">
            <div className="text-slate-500">ChromaDB</div>
            <div className="mt-1"><StatusBadge status={health?.chromadb_status} /></div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#070b16]/70 p-3">
            <div className="text-slate-500">SQLite</div>
            <div className="mt-1"><StatusBadge status={health?.sqlite_status} /></div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#070b16]/70 p-3">
            <div className="text-slate-500">Gemini API Key</div>
            <div className="mt-1 flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-violet-400" />
              <span className={health?.gemini_configured ? 'text-emerald-400' : 'text-amber-400'}>
                {health?.gemini_configured ? 'Configured (hidden)' : 'Not set in .env'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* RAG & Agent Defaults (editable by ADMIN only) */}
      {form && (
        <form onSubmit={handleSave} className="av-card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">RAG & Agent Defaults</h2>
            {!isAdmin && (
              <span className="text-[11px] text-slate-500">Read-only (Admin required to change)</span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs text-slate-400">
              Default Chunk Size (chars)
              <input
                type="number"
                disabled={!isAdmin}
                min={100}
                max={4000}
                value={form.default_chunk_size}
                onChange={(e) => setForm({ ...form, default_chunk_size: e.target.value })}
                className="av-input mt-1 disabled:opacity-60"
              />
            </label>
            <label className="text-xs text-slate-400">
              Default Chunk Overlap (chars)
              <input
                type="number"
                disabled={!isAdmin}
                min={0}
                max={1000}
                value={form.default_chunk_overlap}
                onChange={(e) => setForm({ ...form, default_chunk_overlap: e.target.value })}
                className="av-input mt-1 disabled:opacity-60"
              />
            </label>
            <label className="text-xs text-slate-400">
              Default Top-K Retrieval
              <input
                type="number"
                disabled={!isAdmin}
                min={1}
                max={20}
                value={form.default_top_k}
                onChange={(e) => setForm({ ...form, default_top_k: e.target.value })}
                className="av-input mt-1 disabled:opacity-60"
              />
            </label>
            <label className="text-xs text-slate-400">
              Minimum Score Threshold (0–1)
              <input
                type="number"
                disabled={!isAdmin}
                step={0.05}
                min={0}
                max={1}
                value={form.default_score_threshold}
                onChange={(e) => setForm({ ...form, default_score_threshold: e.target.value })}
                className="av-input mt-1 disabled:opacity-60"
              />
            </label>
            <label className="text-xs text-slate-400">
              Verification Max Retries
              <input
                type="number"
                disabled={!isAdmin}
                min={0}
                max={5}
                value={form.agent_max_retries}
                onChange={(e) => setForm({ ...form, agent_max_retries: e.target.value })}
                className="av-input mt-1 disabled:opacity-60"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 self-end pb-2 text-xs text-slate-300">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={Boolean(form.enable_reranking)}
                onChange={(e) => setForm({ ...form, enable_reranking: e.target.checked })}
                className="accent-cyan-500"
              />
              Enable Hybrid Reranking by default
            </label>
          </div>
          {isAdmin && (
            <button type="submit" disabled={saving} className="av-btn-primary">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Global Defaults
            </button>
          )}
        </form>
      )}
    </div>
  )
}
