import React, { useEffect, useState } from 'react'
import { Tooltip } from '@mui/material'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import { useColorMode } from '../colorMode'

export default function TitleBar({ isLogin = false, title = 'Granthika', subtitle = '' }) {
  const { mode, toggle } = useColorMode()
  const logoSrc = mode === 'dark' ? './assets/dark.png' : './assets/Light.png'
  const [maximized, setMaximized] = useState(false)
  const isElectron = typeof window !== 'undefined' && Boolean(window.soul?.isElectron)

  useEffect(() => {
    if (!isElectron || !window.soul?.onMaximizedChange) return
    window.soul.isMaximized?.().then((val) => setMaximized(Boolean(val))).catch(() => {})
    const cleanup = window.soul.onMaximizedChange((isMax) => setMaximized(isMax))
    return cleanup
  }, [isElectron])

  const handleMinimize = (e) => {
    e.stopPropagation()
    window.soul?.minimize?.()
  }

  const handleMaximize = (e) => {
    e.stopPropagation()
    if (isLogin) return
    window.soul?.maximize?.()
  }

  const handleClose = (e) => {
    e.stopPropagation()
    if (window.soul?.close) {
      window.soul.close()
    } else {
      window.close()
    }
  }

  const handleDoubleClick = () => {
    if (!isLogin && isElectron) {
      window.soul?.maximize?.()
    }
  }

  return (
    <header className="app-titlebar" onDoubleClick={handleDoubleClick}>
      <div className="titlebar-left">
        <span className="titlebar-mark">
          <img src={logoSrc} alt="" />
        </span>
        <span className="titlebar-title">{title}</span>
        {subtitle ? (
          <>
            <span className="titlebar-sep">·</span>
            <span className="titlebar-sub">{subtitle}</span>
          </>
        ) : null}
      </div>

      <div className="titlebar-drag" />

      <div className="titlebar-controls">
        <Tooltip title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} arrow>
          <button
            type="button"
            className="titlebar-btn titlebar-theme-btn"
            onClick={toggle}
            aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {mode === 'dark' ? (
              <DarkModeOutlinedIcon sx={{ fontSize: 13 }} />
            ) : (
              <LightModeOutlinedIcon sx={{ fontSize: 13 }} />
            )}
          </button>
        </Tooltip>

        {isElectron ? (
          <>
            <button
              type="button"
              className="titlebar-btn titlebar-minimize-btn"
              onClick={handleMinimize}
              title="Minimize"
              aria-label="Minimize"
            >
              <svg width="10" height="10" viewBox="0 0 10 10">
                <path d="M1 5h8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
            </button>

            {!isLogin ? (
              <button
                type="button"
                className="titlebar-btn titlebar-maximize-btn"
                onClick={handleMaximize}
                title={maximized ? 'Restore' : 'Maximize'}
                aria-label={maximized ? 'Restore' : 'Maximize'}
              >
                {maximized ? (
                  <svg width="10" height="10" viewBox="0 0 10 10">
                    <rect x="3" y="1" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1" rx="0.5" />
                    <path d="M1 3.5v5.5h5.5" fill="none" stroke="currentColor" strokeWidth="1" />
                  </svg>
                ) : (
                  <svg width="10" height="10" viewBox="0 0 10 10">
                    <rect x="1.5" y="1.5" width="7" height="7" fill="none" stroke="currentColor" strokeWidth="1.2" rx="1" />
                  </svg>
                )}
              </button>
            ) : null}

            <button
              type="button"
              className="titlebar-btn titlebar-close-btn"
              onClick={handleClose}
              title="Close"
              aria-label="Close"
            >
              <svg width="10" height="10" viewBox="0 0 10 10">
                <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
            </button>
          </>
        ) : null}
      </div>
    </header>
  )
}
