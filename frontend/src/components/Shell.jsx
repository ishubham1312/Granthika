import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import {
  Avatar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import MenuOutlinedIcon from '@mui/icons-material/MenuOutlined'
import MenuOpenOutlinedIcon from '@mui/icons-material/MenuOpenOutlined'
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined'
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined'
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import ClearAllOutlinedIcon from '@mui/icons-material/ClearAllOutlined'
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined'
import WorkOutlineOutlinedIcon from '@mui/icons-material/WorkOutlineOutlined'
import CollectionsBookmarkOutlinedIcon from '@mui/icons-material/CollectionsBookmarkOutlined'
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined'
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined'
import CloudOutlinedIcon from '@mui/icons-material/CloudOutlined'
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined'
import LockResetOutlinedIcon from '@mui/icons-material/LockResetOutlined'
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined'
import ExitToAppOutlinedIcon from '@mui/icons-material/ExitToAppOutlined'
import ChevronLeftOutlinedIcon from '@mui/icons-material/ChevronLeftOutlined'
import ChevronRightOutlinedIcon from '@mui/icons-material/ChevronRightOutlined'
import ExpandMoreOutlinedIcon from '@mui/icons-material/ExpandMoreOutlined'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined'
import { api } from '../api'
import { useColorMode } from '../colorMode'
import { ErrorBoundary } from './common'
import Dashboard from './Dashboard'
import PasswordField from './PasswordField'
import Placeholder from '../pages/Placeholder'
import Acquisition from '../pages/Acquisition'
import Catalog from '../pages/Catalog'
import Circulation from '../pages/Circulation'
import Serials from '../pages/Serials'
import Administration from '../pages/Administration'
import OPAC from '../pages/OPAC'

const MODULES = {
  acquisition: {
    title: 'Acquisition',
    Icon: WorkOutlineOutlinedIcon,
    color: '#8B5CF6',
    description: 'Orders, suggestions and payments',
  },
  catalogue: {
    title: 'Catalogue',
    Icon: CollectionsBookmarkOutlinedIcon,
    color: '#F59E0B',
    description: 'Titles, accessions and MARC records',
  },
  circulation: {
    title: 'Circulation',
    Icon: SwapHorizOutlinedIcon,
    color: '#10B981',
    description: 'Issue, return and renew books',
  },
  serials: {
    title: 'Serials Control',
    Icon: LayersOutlinedIcon,
    color: '#EF4444',
    description: 'Subscriptions and periodicals',
  },
  opac: {
    title: 'OPAC',
    Icon: CloudOutlinedIcon,
    color: '#0EA5E9',
    description: 'Public access catalogue',
  },
  administration: {
    title: 'Administration',
    Icon: SettingsOutlinedIcon,
    color: '#64748B',
    description: 'Users, privileges and settings',
  },
}

function ModuleLoading() {
  return (
    <Box className="app-module-loading">
      <CircularProgress size={26} />
      <Typography variant="body2" color="text.secondary">
        Opening module…
      </Typography>
    </Box>
  )
}

function initialsOf(user) {
  const name = String(user?.U_Name || 'S').trim()
  const parts = name.split(/[\s._-]+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

function PasswordDialog({ open, onClose }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) {
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setError('')
      setMessage('')
      setBusy(false)
    }
  }, [open])

  const submit = async () => {
    setError('')
    setMessage('')
    if (!currentPassword.trim()) {
      setError('Please enter the current password.')
      return
    }
    if (!newPassword.trim()) {
      setError('Please enter the new password.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.')
      return
    }
    setBusy(true)
    try {
      const data = await api.changePassword(currentPassword, newPassword)
      setMessage(data.message || 'Password changed successfully.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Change Password</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Choose a strong password you have not used elsewhere.
        </Typography>
        {error ? (
          <Box className="form-alert is-error" role="alert">
            {error}
          </Box>
        ) : null}
        {message ? (
          <Box className="form-alert is-success" role="status">
            {message}
          </Box>
        ) : null}
        <PasswordField
          autoFocus
          fullWidth
          margin="dense"
          label="Current password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          disabled={busy}
        />
        <PasswordField
          fullWidth
          margin="dense"
          label="New password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          disabled={busy}
        />
        <PasswordField
          fullWidth
          margin="dense"
          label="Confirm new password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          disabled={busy}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit()
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} color="inherit">
          Cancel
        </Button>
        <Button variant="contained" onClick={submit} disabled={busy}>
          {busy ? <CircularProgress size={18} color="inherit" /> : 'Update password'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function HelpDialog({ open, onClose, user, library }) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Help &amp; shortcuts</DialogTitle>
      <DialogContent>
        <Box className="help-brand">
          <Box className="help-brand-mark">
            <img src={logoSrc} alt="" />
          </Box>
          <Box>
            <Typography className="help-brand-title">Granthika</Typography>
            <Typography variant="caption" color="text.secondary">
              Software for University Library · v3.0.4 Limited Edition
            </Typography>
          </Box>
        </Box>
        <Box className="help-meta">
          <div>
            <span>Library</span>
            <strong>
              {library?.name || '—'}
              {library?.city ? `, ${library.city}` : ''}
            </strong>
          </div>
          <div>
            <span>Signed in as</span>
            <strong>
              {user?.U_Name || '—'}
              {user?.GroupName ? ` · ${user.GroupName}` : ''}
            </strong>
          </div>
        </Box>
        <Divider sx={{ my: 2 }} />
        <Typography className="help-list-title">Working with modules</Typography>
        <ul className="help-list">
          <li>Open any module from the sidebar. Each module opens as a tab so you can switch without losing work.</li>
          <li>Collapse the sidebar with the handle on its edge, or with the menu button in the sidebar.</li>
          <li>Use the theme switch at the bottom of the sidebar to change between light and dark themes.</li>
          <li>Close a tab with its close button, or use Close all to return to the dashboard.</li>
        </ul>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} variant="contained">
          Got it
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function NavItem({ active, collapsed, color, icon: Icon, label, onClick }) {
  return (
    <Tooltip title={collapsed ? label : ''} placement="right" arrow>
      <button
        type="button"
        className={`nav-item${active ? ' is-active' : ''}`}
        style={{ '--nav-color': color }}
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? label : undefined}
      >
        <span className="nav-icon" aria-hidden="true">
          <Icon fontSize="small" />
        </span>
        <span className="nav-label">{label}</span>
        <span className="nav-active-dot" aria-hidden="true" />
      </button>
    </Tooltip>
  )
}

export default function Shell({ user, library, onLogout, onLibraryChange }) {
  const { mode, toggle: toggleMode } = useColorMode()
  const isMobile = useMediaQuery('(max-width: 900px)')
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('soul.sidebar') === 'collapsed'
    } catch (error) {
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [tabs, setTabs] = useState([])
  const [active, setActive] = useState('')
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [exitOpen, setExitOpen] = useState(false)
  const [accountAnchor, setAccountAnchor] = useState(null)

  useEffect(() => {
    document.title = 'Granthika'
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem('soul.sidebar', collapsed ? 'collapsed' : 'expanded')
    } catch (error) {
      // Preference persistence is best effort.
    }
  }, [collapsed])

  useEffect(() => {
    if (!isMobile) setMobileOpen(false)
  }, [isMobile])

  const openModule = useCallback((key) => {
    setMobileOpen(false)
    const module = MODULES[key]
    if (!module) return
    const id = `mod:${key}`
    setTabs((current) =>
      current.some((tab) => tab.id === id)
        ? current
        : [...current, { id, kind: 'module', module: key, title: module.title }],
    )
    setActive(id)
  }, [])

  const openForm = useCallback((form) => {
    setMobileOpen(false)
    const id = `form:${form.path || form.title}`
    setTabs((current) =>
      current.some((tab) => tab.id === id)
        ? current
        : [...current, { id, kind: 'form', title: form.title, path: form.path, privilege: form.privilege }],
    )
    setActive(id)
  }, [])

  const closeTab = (id) => {
    const index = tabs.findIndex((tab) => tab.id === id)
    if (index === -1) return
    const next = tabs.filter((tab) => tab.id !== id)
    setTabs(next)
    if (active === id) {
      const neighbour = next[Math.max(0, index - 1)] || next[0]
      setActive(neighbour ? neighbour.id : '')
    }
  }

  const clearTabs = useCallback(() => {
    setTabs([])
    setActive('')
    setMobileOpen(false)
  }, [])

  const doLogout = async () => {
    setLogoutOpen(false)
    await onLogout()
  }

  const doExit = async () => {
    setExitOpen(false)
    if (window.soul?.quit) {
      await window.soul.quit()
    } else {
      window.close()
    }
  }

  const activeTab = useMemo(() => tabs.find((tab) => tab.id === active), [tabs, active])
  const pageTitle = activeTab?.title || 'Dashboard'
  const accountOpen = Boolean(accountAnchor)

  const openAccount = (event) => setAccountAnchor(event.currentTarget)
  const closeAccount = () => setAccountAnchor(null)

  const goHome = () => {
    setActive('')
    setMobileOpen(false)
  }

  const toggleSidebar = () => {
    if (isMobile) {
      setMobileOpen((current) => !current)
    } else {
      setCollapsed((current) => !current)
    }
  }

  const themeLabel = mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
  const logoSrc = mode === 'dark' ? './assets/dark.png' : './assets/Light.png'

  return (
    <Box
      className={[
        'app-shell',
        collapsed && !isMobile ? 'is-collapsed' : '',
        mobileOpen ? 'is-mobile-open' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <aside className="app-sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <button type="button" className="sidebar-brand-button" onClick={goHome} aria-label="Go to dashboard">
            <span className="sidebar-mark">
              <img src={logoSrc} alt="" />
            </span>
            <span className="sidebar-brand-text">
              <span className="sidebar-brand-name">Granthika</span>
              <span className="sidebar-brand-sub">Library Workspace</span>
            </span>
          </button>
          <button
            type="button"
            className="sidebar-menu-btn"
            onClick={toggleSidebar}
            aria-label="Open navigation"
          >
            <MenuOutlinedIcon />
          </button>
          <button
            type="button"
            className="sidebar-collapse"
            onClick={() => setCollapsed((current) => !current)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronRightOutlinedIcon fontSize="small" /> : <ChevronLeftOutlinedIcon fontSize="small" />}
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-section-label">Workspace</div>
          <NavItem
            active={!active}
            collapsed={collapsed}
            color="#2563EB"
            icon={DashboardOutlinedIcon}
            label="Dashboard"
            onClick={goHome}
          />
          {Object.entries(MODULES)
            .filter(([key]) => key !== 'administration')
            .map(([key, module]) => (
              <NavItem
                key={key}
                active={activeTab?.kind === 'module' && activeTab.module === key}
                collapsed={collapsed}
                color={module.color}
                icon={module.Icon}
                label={module.title}
                onClick={() => openModule(key)}
              />
            ))}

          <div className="sidebar-section-label sidebar-section-gap">Account</div>
          <NavItem
            active={activeTab?.kind === 'module' && activeTab.module === 'administration'}
            collapsed={collapsed}
            color="#2563EB"
            icon={MODULES.administration.Icon}
            label={MODULES.administration.title}
            onClick={() => openModule('administration')}
          />
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-theme"
            onClick={toggleMode}
            aria-pressed={mode === 'dark'}
            aria-label={themeLabel}
          >
            <span className="sidebar-theme-icon" aria-hidden="true">
              {mode === 'dark' ? <DarkModeOutlinedIcon fontSize="small" /> : <LightModeOutlinedIcon fontSize="small" />}
            </span>
            <span className="sidebar-label">
              <span className="sidebar-theme-title">{mode === 'dark' ? 'Dark' : 'Light'} mode</span>
              <span className="sidebar-theme-hint">Click to switch</span>
            </span>
            <span className={`mini-switch${mode === 'dark' ? ' is-on' : ''}`} aria-hidden="true">
              <span />
            </span>
          </button>

          <button type="button" className="sidebar-user" onClick={openAccount} aria-haspopup="menu" aria-expanded={accountOpen}>
            <Avatar className="sidebar-avatar">{initialsOf(user)}</Avatar>
            <span className="sidebar-user-text">
              <span className="sidebar-user-name">{user?.U_Name || 'Signed in'}</span>
              <span className="sidebar-user-role">{user?.GroupName || 'Library user'}</span>
            </span>
            <ExpandMoreOutlinedIcon className="sidebar-user-more" fontSize="small" />
          </button>
        </div>
      </aside>

      {isMobile && mobileOpen ? (
        <button type="button" className="app-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />
      ) : null}

      <div className="app-main">
        <div className="app-tabbar">
          <div className="app-tab-scroll" role="tablist" aria-label="Open workspaces">
            <button
              type="button"
              role="tab"
              aria-selected={!active}
              className={`app-tab app-tab-home${!active ? ' is-active' : ''}`}
              onClick={goHome}
            >
              <HomeOutlinedIcon fontSize="small" />
              <span>Dashboard</span>
            </button>
            {tabs.map((tab) => (
              <div key={tab.id} className={`app-tab-group${tab.id === active ? ' is-active' : ''}`}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab.id === active}
                  className="app-tab app-tab-main"
                  onClick={() => setActive(tab.id)}
                >
                  <span className="app-tab-label">{tab.title}</span>
                </button>
                <button
                  type="button"
                  className="app-tab-close"
                  onClick={() => closeTab(tab.id)}
                  aria-label={`Close ${tab.title}`}
                >
                  <CloseOutlinedIcon sx={{ fontSize: 15 }} />
                </button>
              </div>
            ))}
          </div>
          {tabs.length > 0 ? (
            <button type="button" className="app-tab-close-all" onClick={clearTabs}>
              <ClearAllOutlinedIcon sx={{ fontSize: 16 }} />
              <span>Close all</span>
            </button>
          ) : null}
        </div>

        <main className="app-content">
          <ErrorBoundary>
            <Suspense fallback={<ModuleLoading />}>
              <div className={`app-view${!active ? ' is-active' : ''}`} hidden={Boolean(active)}>
                <Dashboard user={user} library={library} onOpenModule={openModule} />
              </div>
              {tabs.map((tab) => (
                <div key={tab.id} className={`app-view${tab.id === active ? ' is-active' : ''}`} hidden={tab.id !== active}>
                  <ErrorBoundary>
                    {tab.kind === 'module' && tab.module === 'circulation' ? (
                      <Circulation user={user} onOpenForm={openForm} />
                    ) : null}
                    {tab.kind === 'module' && tab.module === 'catalogue' ? (
                      <Catalog user={user} onOpenForm={openForm} />
                    ) : null}
                    {tab.kind === 'module' && tab.module === 'acquisition' ? (
                      <Acquisition user={user} onOpenForm={openForm} />
                    ) : null}
                    {tab.kind === 'module' && tab.module === 'serials' ? (
                      <Serials user={user} onOpenForm={openForm} />
                    ) : null}
                    {tab.kind === 'module' && tab.module === 'opac' ? (
                      <OPAC user={user} />
                    ) : null}
                    {tab.kind === 'module' && tab.module === 'administration' ? (
                      <Administration user={user} onOpenForm={openForm} onLibraryChange={onLibraryChange} />
                    ) : null}
                    {tab.kind === 'form' ? <Placeholder title={tab.title} path={tab.path} /> : null}
                  </ErrorBoundary>
                </div>
              ))}
            </Suspense>
          </ErrorBoundary>
        </main>

        <footer className="app-statusbar">
          <div className="status-left">
            <CheckCircleOutlinedIcon className="status-dot" sx={{ fontSize: 14 }} />
            <span>Session active</span>
            <span className="status-sep" />
            <span>Ver. 3.0.4</span>
            <span className="status-tag">Limited Edition</span>
          </div>
          <div className="status-right">
            <span>{user?.U_Name || ''}</span>
            <span className="status-sep" />
            <span>
              {library?.name || ''}
              {library?.city ? `, ${library.city}` : ''}
            </span>
          </div>
        </footer>
      </div>

      <Menu
        anchorEl={accountAnchor}
        open={accountOpen}
        onClose={closeAccount}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        PaperProps={{ className: 'account-menu' }}
      >
        <div className="account-menu-head">
          <Avatar className="account-menu-avatar">{initialsOf(user)}</Avatar>
          <div className="account-menu-text">
            <strong>{user?.U_Name || 'Signed in'}</strong>
            <span>{user?.GroupName || 'Library user'}</span>
            <small>{library?.name || ''}</small>
          </div>
        </div>
        <Divider className="account-menu-divider" />
        <MenuItem
          onClick={() => {
            closeAccount()
            setPasswordOpen(true)
          }}
        >
          <LockResetOutlinedIcon fontSize="small" />
          Change password
        </MenuItem>
        <MenuItem
          onClick={() => {
            closeAccount()
            setHelpOpen(true)
          }}
        >
          <HelpOutlineOutlinedIcon fontSize="small" />
          Help &amp; shortcuts
        </MenuItem>
        <MenuItem
          onClick={() => {
            closeAccount()
            toggleMode()
          }}
        >
          {mode === 'dark' ? <DarkModeOutlinedIcon fontSize="small" /> : <LightModeOutlinedIcon fontSize="small" />}
          Switch to {mode === 'dark' ? 'light' : 'dark'} mode
        </MenuItem>
        <Divider className="account-menu-divider" />
        <MenuItem
          onClick={() => {
            closeAccount()
            setLogoutOpen(true)
          }}
        >
          <LogoutOutlinedIcon fontSize="small" />
          Log out
        </MenuItem>
        <MenuItem
          onClick={() => {
            closeAccount()
            setExitOpen(true)
          }}
        >
          <ExitToAppOutlinedIcon fontSize="small" />
          Exit Granthika
        </MenuItem>
      </Menu>

      <PasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} user={user} library={library} />

      <Dialog open={logoutOpen} onClose={() => setLogoutOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Log out</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Your open tabs will be closed. You can sign in again at any time.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLogoutOpen(false)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={doLogout}>
            Log out
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={exitOpen} onClose={() => setExitOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Exit Granthika</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            Do you want to close the application?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setExitOpen(false)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={doExit}>
            Exit
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
