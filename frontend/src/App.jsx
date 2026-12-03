import React, { useCallback, useEffect, useState } from 'react'
import { Box, CircularProgress, Typography } from '@mui/material'
import { api, getToken, setToken } from './api'
import Login from './components/Login'
import Shell from './components/Shell'
import TitleBar from './components/TitleBar'
import { useColorMode } from './colorMode'

export default function App() {
  const { mode } = useColorMode()
  const [booting, setBooting] = useState(true)
  const [session, setSession] = useState(null)
  const [notice, setNotice] = useState('')

  const logoSrc = mode === 'dark' ? './assets/dark.png' : './assets/Light.png'

  useEffect(() => {
    let active = true
    const token = getToken()
    if (!token) {
      setBooting(false)
      return () => {
        active = false
      }
    }
    api
      .me()
      .then((data) => {
        if (active) setSession({ user: data.user, library: data.library })
        if (window.soul?.mainMode) {
          try {
            window.soul.mainMode().catch(() => {})
          } catch (error) {
            // browser preview has no Electron bridge
          }
        }
      })
      .catch(() => {
        setToken('')
      })
      .finally(() => {
        if (active) setBooting(false)
      })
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

  const isLogin = !session

  return (
    <div className="app-window-root">
      <TitleBar
        isLogin={isLogin}
        title="Granthika"
        subtitle={session?.library?.name || ''}
      />
      <div className="app-window-body">
        {booting ? (
          <Box className="boot-screen">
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
          <>
            {notice ? (
              <Box className="session-notice" role="status">
                {notice}
              </Box>
            ) : null}
            <Login onLogin={handleLogin} />
          </>
        ) : (
          <Shell
            user={session.user}
            library={session.library}
            onLogout={handleLogout}
            onLibraryChange={handleLibraryChange}
          />
        )}
      </div>
    </div>
  )
}
