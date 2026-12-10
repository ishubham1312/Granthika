import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { CssBaseline, ThemeProvider } from '@mui/material'
import { applyCssTokens, createAppTheme } from './theme'

const STORAGE_KEY = 'soul.colorMode'

const ColorModeContext = createContext({
  mode: 'light',
  setMode: () => {},
  toggle: () => {},
})

function initialMode() {
  if (typeof window === 'undefined') return 'light'
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch (error) {
    // Storage can be unavailable in hardened browser profiles.
  }
  if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark'
  return 'light'
}

export function ColorModeProvider({ children }) {
  const [mode, setModeState] = useState(initialMode)

  const setMode = useCallback((next) => {
    setModeState(next === 'dark' ? 'dark' : 'light')
  }, [])

  const toggle = useCallback(() => {
    setModeState((current) => (current === 'dark' ? 'light' : 'dark'))
  }, [])

  useEffect(() => {
    applyCssTokens(mode)
    try {
      window.localStorage.setItem(STORAGE_KEY, mode)
    } catch (error) {
      // Ignore storage failures; the theme still applies for this session.
    }
  }, [mode])

  const theme = useMemo(() => createAppTheme(mode), [mode])
  const value = useMemo(() => ({ mode, setMode, toggle }), [mode, setMode, toggle])

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  )
}

export function useColorMode() {
  return useContext(ColorModeContext)
}
