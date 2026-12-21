import React, { useEffect, useMemo, useState } from 'react'
import { Alert, CircularProgress } from '@mui/material'
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined'
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined'
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined'
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined'
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined'
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import { api } from '../api'
import { useColorMode } from '../colorMode'

const MODES = [
  { value: 'server', label: 'Server / IP' },
  { value: 'dsn', label: 'ODBC DSN' },
  { value: 'connection_string', label: 'Conn. String' },
]

function parseConnPreview(raw) {
  const map = {}
  String(raw || '')
    .split(';')
    .forEach((part) => {
      const idx = part.indexOf('=')
      if (idx > 0) {
        const key = part.slice(0, idx).trim().toLowerCase()
        const val = part.slice(idx + 1).trim().replace(/^"|"$/g, '')
        if (key && val) map[key] = val
      }
    })
  const server = map.server || map['data source'] || map.addr || map.address || map['network address'] || ''
  const database = map.database || map['initial catalog'] || ''
  const user = map.uid || map['user id'] || map.user || map.username || ''
  const dsn = map.dsn || ''
  return { server, database, user, dsn }
}

function initialFormFromStatus(status) {
  const useSoul = !status?.configured && status?.soulDetected?.found
  const src = useSoul ? status.soulDetected : status?.config || {}
  return {
    mode: src.mode || 'server',
    server: src.server || '.\\SQLEXPRESS',
    port: src.port ? String(src.port) : '',
    database: src.database || 'SOUL30New1',
    username: src.username || 'sa',
    password: '',
    keepExistingPassword: Boolean(!useSoul && src.hasPassword),
    useDetectedPassword: Boolean(useSoul && src.hasPassword),
    dsn: src.dsn || status?.dsns?.[0]?.name || '',
    customDsn: Boolean(src.dsn && !(status?.dsns || []).some((d) => d.name === src.dsn)),
    connectionString: src.connectionStringMasked || '',
    encrypt: src.encrypt || 'off',
    trustCert: src.trustCert !== false,
  }
}

export default function DatabaseSetup({ initialStatus, canCancel = false, onConnected, onCancel }) {
  const { mode: colorMode } = useColorMode()
  const logoSrc = colorMode === 'dark' ? './assets/dark.png' : './assets/Light.png'

  const [status, setStatus] = useState(initialStatus || null)
  const [form, setForm] = useState(() => initialFormFromStatus(initialStatus))
  const [showPassword, setShowPassword] = useState(false)
  const [databases, setDatabases] = useState([])
  const [fetchingDbs, setFetchingDbs] = useState(false)
  const [refreshingDsns, setRefreshingDsns] = useState(false)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)

  useEffect(() => {
    if (initialStatus) {
      setStatus(initialStatus)
      setForm(initialFormFromStatus(initialStatus))
      return
    }
    let active = true
    api
      .setupStatus()
      .then((data) => {
        if (!active) return
        setStatus(data)
        setForm(initialFormFromStatus(data))
      })
      .catch((err) => {
        if (active) setFeedback({ type: 'error', text: err.message })
      })
    return () => {
      active = false
    }
  }, [initialStatus])

  const dsns = status?.dsns || []
  const soulDetected = status?.soulDetected
  const selectedDsnInfo = useMemo(
    () => dsns.find((item) => item.name === form.dsn) || null,
    [dsns, form.dsn],
  )
  const parsedPreview = useMemo(
    () => parseConnPreview(form.connectionString),
    [form.connectionString],
  )

  const setField = (key, value) => {
    setFeedback(null)
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const buildPayload = () => {
    const portNum = form.port.trim() ? Number(form.port.trim()) : null
    return {
      mode: form.mode,
      server: form.server.trim(),
      port: Number.isFinite(portNum) && portNum > 0 ? portNum : null,
      instance: null,
      database: form.database.trim(),
      username: form.username.trim(),
      password: form.password,
      keepExistingPassword: form.keepExistingPassword,
      useDetectedPassword: form.useDetectedPassword,
      dsn: form.dsn.trim() || null,
      connectionString: form.connectionString.trim() || null,
      encrypt: form.encrypt,
      trustCert: form.trustCert,
    }
  }

  const applySoulDefaults = () => {
    if (!soulDetected?.found) return
    setFeedback(null)
    setDatabases([])
    setForm({
      mode: soulDetected.mode || 'server',
      server: soulDetected.server || '.\\SQLEXPRESS',
      port: soulDetected.port ? String(soulDetected.port) : '',
      database: soulDetected.database || 'SOUL30New1',
      username: soulDetected.username || 'sa',
      password: '',
      keepExistingPassword: false,
      useDetectedPassword: Boolean(soulDetected.hasPassword),
      dsn: soulDetected.dsn || '',
      customDsn: Boolean(soulDetected.dsn && !dsns.some((d) => d.name === soulDetected.dsn)),
      connectionString: soulDetected.connectionStringMasked || '',
      encrypt: soulDetected.encrypt || 'off',
      trustCert: soulDetected.trustCert !== false,
    })
  }

  const refreshDsns = async () => {
    setRefreshingDsns(true)
    setFeedback(null)
    try {
      const data = await api.setupStatus()
      setStatus(data)
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setRefreshingDsns(false)
    }
  }

  const fetchDatabases = async () => {
    setFetchingDbs(true)
    setFeedback(null)
    try {
      const res = await api.setupDatabases(buildPayload())
      const list = res.databases || []
      setDatabases(list)
      if (!list.length) {
        setFeedback({ type: 'info', text: 'Connected, but no user databases were listed.' })
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setFetchingDbs(false)
    }
  }

  const testConnection = async () => {
    setTesting(true)
    setFeedback(null)
    try {
      const res = await api.setupTest(buildPayload())
      setFeedback({
        type: res.isSoulDatabase ? 'success' : 'warning',
        text: res.message || `Connected to ${res.database}.`,
      })
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setTesting(false)
    }
  }

  const saveAndConnect = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const res = await api.setupSave(buildPayload())
      onConnected?.(res)
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  const busy = testing || saving || fetchingDbs
  const passwordPlaceholder = form.useDetectedPassword
    ? 'Using detected SOUL password'
    : form.keepExistingPassword
      ? 'Saved password (leave blank to keep)'
      : 'Enter SQL password'

  return (
    <div className="auth-root">
      <section className="auth-brand" aria-hidden="true">
        <div className="auth-glow auth-glow-a" />
        <div className="auth-glow auth-glow-b" />
        <div className="auth-grid-pattern" />
        <div className="auth-brand-inner">
          <div className="auth-brand-top">
            <span className="setup-brand-mark">
              <img src={logoSrc} alt="" />
            </span>
            <div>
              <div className="auth-brand-name">Granthika</div>
              <div className="auth-brand-sub">Software for University Library</div>
            </div>
          </div>

          <div className="auth-brand-copy">
            <span className="auth-brand-eyebrow">Database setup</span>
            <h1>Connect to your SOUL 3.0 database.</h1>
            <p>
              Point Granthika to your local SQL Server Express instance, a networked SQL Server IP, an
              ODBC Data Source Name, or a custom connection string.
            </p>
          </div>

          <ul className="auth-feature-list">
            <li>
              <span className="auth-feature-icon">
                <LayersOutlinedIcon fontSize="small" />
              </span>
              <span>
                <strong>Direct Server / IP</strong>
                Connect standalone or across LAN via host, instance, and port.
              </span>
            </li>
            <li>
              <span className="auth-feature-icon">
                <SwapHorizOutlinedIcon fontSize="small" />
              </span>
              <span>
                <strong>ODBC Data Source (DSN)</strong>
                Select any User or System 32/64-bit Windows ODBC DSN.
              </span>
            </li>
            <li>
              <span className="auth-feature-icon">
                <CheckCircleOutlinedIcon fontSize="small" />
              </span>
              <span>
                <strong>Connection String</strong>
                Paste an ADO.NET or ODBC connection string directly.
              </span>
            </li>
          </ul>

          <div className="auth-brand-footer">
            <ArrowForwardOutlinedIcon sx={{ fontSize: 15 }} />
            <span>Configuration is saved locally for future launches</span>
          </div>
        </div>
      </section>

      <section className="auth-panel setup-panel">
        <header className="login-topbar setup-topbar app-titlebar">
          <div className="setup-top-brand">
            <span className="setup-top-logo">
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

        <div className="auth-card setup-card">
          <div className="setup-header">
            <h2 className="auth-title setup-title">Connect database</h2>
            <p className="auth-subtitle">
              Choose how Granthika connects to your SQL Server database.
            </p>
            {soulDetected?.found ? (
              <button
                type="button"
                className="setup-soul-pill"
                onClick={applySoulDefaults}
                disabled={busy}
              >
                <span>SOUL 3.0 registry detected · Use defaults</span>
              </button>
            ) : null}
          </div>

          <div className="setup-mode-tabs" role="tablist" aria-label="Connection type">
            {MODES.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={form.mode === item.value}
                className={`setup-mode-tab${form.mode === item.value ? ' is-active' : ''}`}
                onClick={() => setField('mode', item.value)}
                disabled={busy}
              >
                {item.label}
              </button>
            ))}
          </div>

          <form className="setup-form" onSubmit={saveAndConnect} noValidate>
            {feedback ? (
              <Alert severity={feedback.type} className="auth-alert setup-alert" role="alert">
                {feedback.text}
              </Alert>
            ) : null}

            {form.mode === 'server' ? (
              <>
                <div className="setup-row-server">
                  <div className="auth-field-group">
                    <div className="setup-label-row">
                      <label className="auth-field-label" htmlFor="setup-server">
                        Server / IP
                      </label>
                      <span className="setup-presets">
                        <button
                          type="button"
                          className="setup-preset-btn"
                          onClick={() => {
                            setField('server', '127.0.0.1')
                            setField('port', '1433')
                          }}
                        >
                          localhost
                        </button>
                        <button
                          type="button"
                          className="setup-preset-btn"
                          onClick={() => {
                            setField('server', '.\\SQLEXPRESS')
                            setField('port', '')
                          }}
                        >
                          SQLEXPRESS
                        </button>
                      </span>
                    </div>
                    <input
                      id="setup-server"
                      type="text"
                      className="auth-input-clean setup-input"
                      placeholder=".\SQLEXPRESS or 192.168.1.100"
                      value={form.server}
                      onChange={(e) => setField('server', e.target.value)}
                      disabled={busy}
                      autoFocus
                    />
                  </div>
                  <div className="auth-field-group">
                    <label className="auth-field-label" htmlFor="setup-port">
                      Port
                    </label>
                    <input
                      id="setup-port"
                      type="text"
                      inputMode="numeric"
                      className="auth-input-clean setup-input"
                      placeholder="Auto"
                      value={form.port}
                      onChange={(e) => setField('port', e.target.value.replace(/[^0-9]/g, ''))}
                      disabled={busy}
                    />
                  </div>
                </div>

                <div className="auth-field-group">
                  <label className="auth-field-label" htmlFor="setup-db">
                    Database name
                  </label>
                  <div className="auth-input-box">
                    <input
                      id="setup-db"
                      type="text"
                      className="auth-input-clean setup-input"
                      placeholder="SOUL30New1"
                      value={form.database}
                      onChange={(e) => setField('database', e.target.value)}
                      disabled={busy}
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={fetchDatabases}
                      disabled={busy}
                      title="Fetch databases from server"
                      aria-label="Fetch databases from server"
                    >
                      {fetchingDbs ? (
                        <CircularProgress size={15} />
                      ) : (
                        <RefreshOutlinedIcon sx={{ fontSize: 17 }} />
                      )}
                    </button>
                  </div>
                  {databases.length > 0 ? (
                    <select
                      className="auth-input-clean setup-input setup-db-select"
                      value={databases.includes(form.database) ? form.database : ''}
                      onChange={(e) => e.target.value && setField('database', e.target.value)}
                      disabled={busy}
                    >
                      <option value="">Select fetched database…</option>
                      {databases.map((dbName) => (
                        <option key={dbName} value={dbName}>
                          {dbName}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>

                <div className="setup-row-equal">
                  <div className="auth-field-group">
                    <label className="auth-field-label" htmlFor="setup-user">
                      Username
                    </label>
                    <input
                      id="setup-user"
                      type="text"
                      className="auth-input-clean setup-input"
                      placeholder="sa"
                      value={form.username}
                      onChange={(e) => setField('username', e.target.value)}
                      disabled={busy}
                    />
                  </div>
                  <div className="auth-field-group">
                    <label className="auth-field-label" htmlFor="setup-pwd">
                      Password
                    </label>
                    <div className="auth-input-box">
                      <input
                        id="setup-pwd"
                        type={showPassword ? 'text' : 'password'}
                        className="auth-input-clean setup-input"
                        placeholder={passwordPlaceholder}
                        value={form.password}
                        onChange={(e) => {
                          const val = e.target.value
                          setFeedback(null)
                          setForm((prev) => ({
                            ...prev,
                            password: val,
                            keepExistingPassword: false,
                            useDetectedPassword: false,
                          }))
                        }}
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
                          <VisibilityOffOutlinedIcon sx={{ fontSize: 17 }} />
                        ) : (
                          <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="setup-tls-row">
                  <label className="setup-check">
                    <input
                      type="checkbox"
                      checked={form.trustCert}
                      onChange={(e) => setField('trustCert', e.target.checked)}
                      disabled={busy}
                    />
                    <span>Trust certificate</span>
                  </label>
                  <select
                    className="setup-mini-select"
                    value={form.encrypt}
                    onChange={(e) => setField('encrypt', e.target.value)}
                    disabled={busy}
                    aria-label="Encryption mode"
                  >
                    <option value="off">Encrypt: Off</option>
                    <option value="optional">Encrypt: Optional</option>
                    <option value="required">Encrypt: Required</option>
                  </select>
                </div>
              </>
            ) : null}

            {form.mode === 'dsn' ? (
              <>
                <div className="auth-field-group">
                  <div className="setup-label-row">
                    <label className="auth-field-label" htmlFor="setup-dsn">
                      ODBC Data Source (DSN)
                    </label>
                    <button
                      type="button"
                      className="setup-preset-btn"
                      onClick={refreshDsns}
                      disabled={busy || refreshingDsns}
                    >
                      {refreshingDsns ? 'Scanning…' : 'Refresh DSNs'}
                    </button>
                  </div>
                  {dsns.length > 0 && !form.customDsn ? (
                    <select
                      id="setup-dsn"
                      className="auth-input-clean setup-input"
                      value={dsns.some((d) => d.name === form.dsn) ? form.dsn : ''}
                      onChange={(e) => {
                        const val = e.target.value
                        if (val === '__custom__') {
                          setForm((prev) => ({ ...prev, customDsn: true, dsn: '' }))
                          return
                        }
                        const chosen = dsns.find((d) => d.name === val)
                        setFeedback(null)
                        setForm((prev) => ({
                          ...prev,
                          dsn: val,
                          database: chosen?.database || prev.database,
                          username: chosen?.username || prev.username,
                        }))
                      }}
                      disabled={busy}
                    >
                      <option value="">Select Windows ODBC DSN…</option>
                      {dsns.map((item) => (
                        <option key={`${item.name}-${item.scope}`} value={item.name}>
                          {item.name} · {item.scope}
                        </option>
                      ))}
                      <option value="__custom__">Enter DSN name manually…</option>
                    </select>
                  ) : (
                    <div className="auth-input-box">
                      <input
                        id="setup-dsn"
                        type="text"
                        className="auth-input-clean setup-input"
                        placeholder="e.g. SOUL30"
                        value={form.dsn}
                        onChange={(e) => setField('dsn', e.target.value)}
                        disabled={busy}
                      />
                      {dsns.length > 0 ? (
                        <button
                          type="button"
                          className="setup-inline-link"
                          onClick={() => setField('customDsn', false)}
                        >
                          List
                        </button>
                      ) : null}
                    </div>
                  )}
                  {selectedDsnInfo ? (
                    <span className="setup-hint">
                      Server: {selectedDsnInfo.server || '—'} · Driver: {selectedDsnInfo.driver}
                    </span>
                  ) : dsns.length === 0 ? (
                    <span className="setup-hint">
                      No SQL Server DSNs detected on this PC — enter a DSN name or switch to Server / IP.
                    </span>
                  ) : null}
                </div>

                <div className="auth-field-group">
                  <label className="auth-field-label" htmlFor="setup-dsn-db">
                    Database name
                  </label>
                  <div className="auth-input-box">
                    <input
                      id="setup-dsn-db"
                      type="text"
                      className="auth-input-clean setup-input"
                      placeholder="SOUL30New1"
                      value={form.database}
                      onChange={(e) => setField('database', e.target.value)}
                      disabled={busy}
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={fetchDatabases}
                      disabled={busy}
                      title="Fetch databases from DSN server"
                      aria-label="Fetch databases from DSN server"
                    >
                      {fetchingDbs ? (
                        <CircularProgress size={15} />
                      ) : (
                        <RefreshOutlinedIcon sx={{ fontSize: 17 }} />
                      )}
                    </button>
                  </div>
                  {databases.length > 0 ? (
                    <select
                      className="auth-input-clean setup-input setup-db-select"
                      value={databases.includes(form.database) ? form.database : ''}
                      onChange={(e) => e.target.value && setField('database', e.target.value)}
                      disabled={busy}
                    >
                      <option value="">Select fetched database…</option>
                      {databases.map((dbName) => (
                        <option key={dbName} value={dbName}>
                          {dbName}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>

                <div className="setup-row-equal">
                  <div className="auth-field-group">
                    <label className="auth-field-label" htmlFor="setup-dsn-user">
                      Username
                    </label>
                    <input
                      id="setup-dsn-user"
                      type="text"
                      className="auth-input-clean setup-input"
                      placeholder="sa"
                      value={form.username}
                      onChange={(e) => setField('username', e.target.value)}
                      disabled={busy}
                    />
                  </div>
                  <div className="auth-field-group">
                    <label className="auth-field-label" htmlFor="setup-dsn-pwd">
                      Password
                    </label>
                    <div className="auth-input-box">
                      <input
                        id="setup-dsn-pwd"
                        type={showPassword ? 'text' : 'password'}
                        className="auth-input-clean setup-input"
                        placeholder={passwordPlaceholder}
                        value={form.password}
                        onChange={(e) => {
                          const val = e.target.value
                          setFeedback(null)
                          setForm((prev) => ({
                            ...prev,
                            password: val,
                            keepExistingPassword: false,
                            useDetectedPassword: false,
                          }))
                        }}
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
                          <VisibilityOffOutlinedIcon sx={{ fontSize: 17 }} />
                        ) : (
                          <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : null}

            {form.mode === 'connection_string' ? (
              <>
                <div className="auth-field-group">
                  <div className="setup-label-row">
                    <label className="auth-field-label" htmlFor="setup-cs">
                      Connection String
                    </label>
                    <button
                      type="button"
                      className="setup-preset-btn"
                      onClick={() =>
                        setField(
                          'connectionString',
                          'Server=127.0.0.1,1433;Database=SOUL30New1;Uid=sa;Pwd=YourPassword;TrustServerCertificate=Yes;',
                        )
                      }
                    >
                      Insert template
                    </button>
                  </div>
                  <textarea
                    id="setup-cs"
                    rows={3}
                    className="auth-input-clean setup-textarea"
                    placeholder="Driver={ODBC Driver 17 for SQL Server};Server=192.168.1.100,1433;Database=SOUL30New1;Uid=sa;Pwd=...;"
                    value={form.connectionString}
                    onChange={(e) => setField('connectionString', e.target.value)}
                    disabled={busy}
                    spellCheck={false}
                  />
                  {parsedPreview.server || parsedPreview.dsn || parsedPreview.database ? (
                    <div className="setup-preview">
                      {parsedPreview.dsn ? <span>DSN: {parsedPreview.dsn}</span> : null}
                      {parsedPreview.server ? <span>Server: {parsedPreview.server}</span> : null}
                      {parsedPreview.database ? <span>DB: {parsedPreview.database}</span> : null}
                      {parsedPreview.user ? <span>User: {parsedPreview.user}</span> : null}
                    </div>
                  ) : (
                    <span className="setup-hint">
                      Supports Server, Data Source, Database, Initial Catalog, Uid, Pwd, and DSN keys.
                    </span>
                  )}
                </div>

                <div className="setup-tls-row">
                  <label className="setup-check">
                    <input
                      type="checkbox"
                      checked={form.trustCert}
                      onChange={(e) => setField('trustCert', e.target.checked)}
                      disabled={busy}
                    />
                    <span>Trust certificate</span>
                  </label>
                  <select
                    className="setup-mini-select"
                    value={form.encrypt}
                    onChange={(e) => setField('encrypt', e.target.value)}
                    disabled={busy}
                    aria-label="Encryption mode"
                  >
                    <option value="off">Encrypt: Off</option>
                    <option value="optional">Encrypt: Optional</option>
                    <option value="required">Encrypt: Required</option>
                  </select>
                </div>
              </>
            ) : null}

            <div className="setup-actions">
              <button
                type="button"
                className="setup-test-btn"
                onClick={testConnection}
                disabled={busy}
              >
                {testing ? <CircularProgress size={16} color="inherit" /> : 'Test'}
              </button>
              <button type="submit" className="auth-submit-btn setup-save-btn" disabled={busy}>
                {saving ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  <>
                    <span>Connect &amp; Save</span>
                    <ArrowForwardOutlinedIcon sx={{ fontSize: 16 }} />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        <div className="auth-bottom-settled">
          {canCancel ? (
            <button
              type="button"
              className="setup-back-link"
              onClick={onCancel}
              disabled={busy}
            >
              Back to sign in
            </button>
          ) : null}
          <div className="auth-copyright">Granthika · Limited Edition · v3.0.4</div>
        </div>
      </section>
    </div>
  )
}
