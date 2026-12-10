import React, { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined'
import InsightsOutlinedIcon from '@mui/icons-material/InsightsOutlined'
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined'
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined'
import { api, setToken } from '../api'
import { useColorMode } from '../colorMode'
import PasswordField from './PasswordField'

function ForgotPasswordDialog({ open, onClose }) {
  const [username, setUsername] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) {
      setUsername('')
      setQuestion('')
      setAnswer('')
      setPassword('')
      setConfirm('')
      setError('')
      setMessage('')
      setBusy(false)
    }
  }, [open])

  const lookup = async () => {
    setError('')
    setMessage('')
    if (!username.trim()) {
      setError('Please enter user name.')
      return
    }
    setBusy(true)
    try {
      const data = await api.securityQuestion(username.trim())
      if (!data.question) {
        setError('Security question is not set for this user.')
        setQuestion('')
      } else {
        setQuestion(data.question)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const reset = async () => {
    setError('')
    setMessage('')
    if (!password.trim()) {
      setError('Please enter the password, blank password will not be accepted.')
      return
    }
    if (password !== confirm) {
      setError('Password and confirm password do not match.')
      return
    }
    setBusy(true)
    try {
      const data = await api.resetPassword(username.trim(), answer, password)
      setMessage(data.message || 'Password changed successfully.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Reset password</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Verify your account with its security question, then set a new password.
        </Typography>
        {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
        {message ? <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert> : null}
        <TextField
          autoFocus
          fullWidth
          margin="dense"
          label="User name"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          disabled={Boolean(question) || busy}
        />
        {!question ? (
          <Button variant="contained" onClick={lookup} disabled={busy} sx={{ mt: 2 }}>
            {busy ? <CircularProgress size={18} color="inherit" /> : 'Get security question'}
          </Button>
        ) : (
          <>
            <TextField
              fullWidth
              margin="dense"
              label="Security question"
              value={question}
              InputProps={{ readOnly: true }}
            />
            <TextField
              fullWidth
              margin="dense"
              label="Answer"
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              disabled={Boolean(message)}
            />
            <PasswordField
              fullWidth
              margin="dense"
              label="New password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={Boolean(message)}
            />
            <PasswordField
              fullWidth
              margin="dense"
              label="Confirm password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              disabled={Boolean(message)}
            />
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} color="inherit">
          Close
        </Button>
        {question && !message ? (
          <Button variant="contained" onClick={reset} disabled={busy}>
            {busy ? <CircularProgress size={18} color="inherit" /> : 'Reset password'}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  )
}

export default function Login({ onLogin, onOpenSetup, dbName = '' }) {
  const { mode, toggle } = useColorMode()
  const logoSrc = mode === 'dark' ? './assets/dark.png' : './assets/Light.png'
  const [library, setLibrary] = useState(null)
  const [dbError, setDbError] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    let active = true
    setDbError('')
    api
      .library()
      .then((data) => {
        if (active) setLibrary(data)
      })
      .catch((err) => {
        if (active) setDbError(err?.message || 'Unable to reach database.')
      })
    return () => {
      active = false
    }
  }, [dbName])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!username.trim()) {
      setError('Please enter user name.')
      return
    }
    if (!password.trim()) {
      setError('Please enter the password, blank password will not be accepted.')
      return
    }
    setBusy(true)
    try {
      const data = await api.login(username.trim(), password)
      setToken(data.token)
      onLogin(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const trackCapsLock = (event) => {
    if (typeof event.getModifierState === 'function') {
      setCapsLock(event.getModifierState('CapsLock'))
    }
  }

  // Clean library location formatting (avoid trailing hyphens or commas)
  const city = library?.city?.trim()
  const pin = library?.pin?.trim()
  const locationText = [city, pin].filter(Boolean).join(' - ')
  const libraryName = library?.name?.trim() || 'Granthika Library'

  return (
    <div className="auth-root">
      <section className="auth-brand" aria-hidden="true">
        <div className="auth-glow auth-glow-a" />
        <div className="auth-glow auth-glow-b" />
        <div className="auth-grid-pattern" />
        <div className="auth-brand-inner">
          <div className="auth-brand-top">
            <span className="auth-brand-mark">
              <img src={logoSrc} alt="" />
            </span>
            <div>
              <div className="auth-brand-name">Granthika</div>
              <div className="auth-brand-sub">Software for University Library</div>
            </div>
          </div>

          <div className="auth-brand-copy">
            <span className="auth-brand-eyebrow">Library workspace</span>
            <h1>Everything your library runs on, in one calm place.</h1>
            <p>
              Circulation, catalogue, acquisition, serials and administration — connected to the same
              Granthika data you already use.
            </p>
          </div>

          <ul className="auth-feature-list">
            <li>
              <span className="auth-feature-icon"><SearchOutlinedIcon fontSize="small" /></span>
              <span>
                <strong>Catalogue without friction</strong>
                Search titles, accessions and MARC records in seconds.
              </span>
            </li>
            <li>
              <span className="auth-feature-icon"><SwapHorizOutlinedIcon fontSize="small" /></span>
              <span>
                <strong>Circulation at the desk</strong>
                Issue, return and renew with clear, instant feedback.
              </span>
            </li>
            <li>
              <span className="auth-feature-icon"><MenuBookOutlinedIcon fontSize="small" /></span>
              <span>
                <strong>A dashboard that answers first</strong>
                See members, material and pending work at a glance.
              </span>
            </li>
          </ul>

          <div className="auth-brand-footer">
            <ArrowForwardOutlinedIcon sx={{ fontSize: 15 }} />
            <span>Connected securely to your library server</span>
          </div>
        </div>
      </section>

      <section className="auth-panel login-panel">
        <header className="login-topbar app-titlebar">
          <div className="login-top-brand">
            <span className="login-top-logo">
              <img src={logoSrc} alt="Granthika" />
            </span>
            <div className="login-top-info">
              <span className="login-top-name">Granthika</span>
              <span className="login-top-sub">Library Management Software</span>
            </div>
          </div>
          <div className="titlebar-drag" />
          {typeof window !== 'undefined' && window.soul?.isElectron ? (
            <div className="titlebar-controls login-corner-controls">
              <button
                type="button"
                className="titlebar-btn titlebar-minimize-btn"
                onClick={(e) => {
                  e.stopPropagation()
                  window.soul?.minimize?.()
                }}
                title="Minimize"
                aria-label="Minimize"
              >
                <svg width="10" height="10" viewBox="0 0 10 10">
                  <path d="M1 5h8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                className="titlebar-btn titlebar-close-btn"
                onClick={(e) => {
                  e.stopPropagation()
                  window.soul?.close ? window.soul.close() : window.close()
                }}
                title="Close"
                aria-label="Close"
              >
                <svg width="10" height="10" viewBox="0 0 10 10">
                  <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          ) : null}
        </header>

        <div className="auth-card">
          <div className="auth-header">
            <h2 className="auth-title">Sign in</h2>
            <p className="auth-subtitle">Enter your Granthika credentials to continue.</p>
          </div>

          <form className="auth-form" onSubmit={submit} noValidate>
            {error ? (
              <Alert severity="error" className="auth-alert" role="alert">
                {error}
              </Alert>
            ) : dbError && onOpenSetup ? (
              <Alert
                severity="warning"
                className="auth-alert"
                action={
                  <Button color="inherit" size="small" onClick={onOpenSetup}>
                    Configure
                  </Button>
                }
              >
                Database unreachable
              </Alert>
            ) : null}

            <div className="auth-field-group">
              <label className="auth-field-label" htmlFor="soul-login-user">User name</label>
              <div className="auth-input-box">
                <input
                  id="soul-login-user"
                  type="text"
                  className="auth-input-clean"
                  placeholder="Enter user name"
                  autoFocus
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value)
                    if (error) setError('')
                  }}
                  onKeyDown={trackCapsLock}
                  spellCheck={false}
                  autoComplete="username"
                  disabled={busy}
                />
              </div>
            </div>

            <div className="auth-field-group">
              <label className="auth-field-label" htmlFor="soul-login-pwd">Password</label>
              <div className="auth-input-box">
                <input
                  id="soul-login-pwd"
                  type={showPassword ? 'text' : 'password'}
                  className="auth-input-clean"
                  placeholder="Enter password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    if (error) setError('')
                  }}
                  onKeyDown={(event) => {
                    trackCapsLock(event)
                    if (event.key === 'Enter') submit(event)
                  }}
                  onKeyUp={trackCapsLock}
                  autoComplete="current-password"
                  disabled={busy}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <VisibilityOffOutlinedIcon sx={{ fontSize: 18 }} />
                  ) : (
                    <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                  )}
                </button>
              </div>
            </div>

            <div className="auth-sub-actions">
              {capsLock ? <span className="auth-caps">Caps Lock is on</span> : <span />}
              <button
                type="button"
                className="auth-forgot"
                onClick={() => setForgotOpen(true)}
                disabled={busy}
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              className="auth-submit-btn"
              disabled={busy}
            >
              {busy ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowForwardOutlinedIcon sx={{ fontSize: 16 }} />
                </>
              )}
            </button>
          </form>
        </div>

        <div className="auth-bottom-settled">
          <div
            className="auth-library-card"
            title={`${libraryName}${locationText ? ` · ${locationText}` : ''}`}
          >
            <span className="auth-library-icon">
              <LocationOnOutlinedIcon sx={{ fontSize: 16 }} />
            </span>
            <span className="auth-library-name">{libraryName}</span>
            {locationText ? <span className="auth-library-sep">·</span> : null}
            {locationText ? <span className="auth-library-loc">{locationText}</span> : null}
          </div>
        </div>
      </section>

      <ForgotPasswordDialog open={forgotOpen} onClose={() => setForgotOpen(false)} />
    </div>
  )
}
