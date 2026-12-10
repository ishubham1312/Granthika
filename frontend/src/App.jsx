import React, { useCallback, useEffect, useState } from 'react'
import { Box, CircularProgress, Typography } from '@mui/material'
import { api, getToken, setToken } from './api'
import { ErrorBoundary } from './components/common'
import DatabaseSetup from './components/DatabaseSetup'
import Login from './components/Login'
import Shell from './components/Shell'
import TitleBar from './components/TitleBar'
import { useColorMode } from './colorMode'

export default function App() {
  const { mode } = useColorMode()
  const [booting, setBooting] = useState(true)
  const [session, setSession] = useState(null)
  const [notice, setNotice] = useState('')
  const [setupStatus, setSetupStatus] = useState(null)
  const [showSetup, setShowSetup] = useState(false)

  const logoSrc = mode === 'dark' ? './assets/dark.png' : './assets/Light.png'

  useEffect(() => {
    let active = true
    const boot = async () => {
      try {
        const status = await api.setupStatus()
        if (!active) return
        setSetupStatus(status)
        if (!status?.configured) {
          setToken('')
          setShowSetup(true)
          setBooting(false)
          return
        }
      } catch (error) {
        // If setupStatus is unavailable, continue with normal startup.
      }

      const token = getToken()
      if (!token) {
        if (active) setBooting(false)
        return
      }
      try {
        const data = await api.me()
        if (active) setSession({ user: data.user, library: data.library })
        if (window.soul?.mainMode) {
          try {
            window.soul.mainMode().catch(() => {})
          } catch (error) {
            // browser preview has no Electron bridge
          }
        }
      } catch (error) {
        setToken('')
      } finally {
        if (active) setBooting(false)
      }
    }
    boot()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const handleUnauthorized = () => {
      setToken('')
      setSession(null)
      setNotice('Your session has expired. Please log in again.')
      if (window.soul?.loginMode) window.soul.loginMode()
    }
    window.addEventListener('soul:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('soul:unauthorized', handleUnauthorized)
  }, [])

  const handleLogin = useCallback(async (data) => {
    setNotice('')
    setSession({ user: data.user, library: data.library })
    if (window.soul?.mainMode) {
      try {
        await window.soul.mainMode()
      } catch (error) {
        // browser preview has no Electron bridge
      }
    }
  }, [])

  const handleLogout = useCallback(async () => {
    setToken('')
    setSession(null)
    setNotice('')
    if (window.soul?.loginMode) {
      try {
        await window.soul.loginMode()
      } catch (error) {
        // browser preview has no Electron bridge
      }
    }
  }, [])

  const handleLibraryChange = useCallback((library) => {
    setSession((current) => (current ? { ...current, library } : current))
  }, [])

  const handleSetupConnected = useCallback(async () => {
    try {
      const nextStatus = await api.setupStatus()
      setSetupStatus(nextStatus)
    } catch (error) {
      setSetupStatus((prev) => (prev ? { ...prev, configured: true } : { configured: true }))
    }
    setNotice('')
    setShowSetup(false)
  }, [])

  const openSetup = useCallback(async () => {
    try {
      const nextStatus = await api.setupStatus()
      setSetupStatus(nextStatus)
    } catch (error) {
      // keep existing status
    }
    setShowSetup(true)
  }, [])

  const isElectron = typeof window !== 'undefined' && Boolean(window.soul?.isElectron)

  return (
    <div className="app-window-root">
      <div className="app-window-body">
        <ErrorBoundary>
        {booting ? (
          <Box className="boot-screen">
            <div className="boot-topbar app-titlebar">
              <div className="titlebar-drag" />
              {isElectron ? (
                <div className="titlebar-controls">
                  <button
                    type="button"
                    className="titlebar-btn titlebar-minimize-btn"
                    onClick={() => window.soul?.minimize?.()}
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
                    onClick={() => (window.soul?.close ? window.soul.close() : window.close())}
                    title="Close"
                    aria-label="Close"
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10">
                      <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              ) : null}
            </div>
            <Box className="boot-mark">
              <img src={logoSrc} alt="" />
            </Box>
            <Box className="boot-copy">
              <Typography className="boot-title">Granthika</Typography>
              <Typography variant="body2" color="text.secondary">
                Starting your library workspace…
              </Typography>
            </Box>
            <CircularProgress size={26} />
          </Box>
        ) : !session ? (
          showSetup ? (
            <DatabaseSetup
              initialStatus={setupStatus}
              canCancel={Boolean(setupStatus?.configured)}
              onConnected={handleSetupConnected}
              onCancel={() => setShowSetup(false)}
            />
          ) : (
            <>
              {notice ? (
                <Box className="session-notice" role="status">
                  {notice}
                </Box>
              ) : null}
              <Login
                onLogin={handleLogin}
                onOpenSetup={openSetup}
                dbName={setupStatus?.config?.database || ''}
              />
            </>
          )
        ) : (
          <Shell
            user={session.user}
            library={session.library}
            onLogout={handleLogout}
            onLibraryChange={handleLibraryChange}
          />
        )}
        </ErrorBoundary>
      </div>
    </div>
  )
}
