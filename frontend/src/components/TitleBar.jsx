import React, { useEffect, useRef, useState } from 'react'
import { Tooltip } from '@mui/material'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined'
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import ClearAllOutlinedIcon from '@mui/icons-material/ClearAllOutlined'
import MenuOutlinedIcon from '@mui/icons-material/MenuOutlined'
import { useColorMode } from '../colorMode'

export default function TitleBar({
  isLogin = false,
  title = 'Granthika',
  tabs = [],
  activeTab = '',
  modules = null,
  onGoHome,
  onSelectTab,
  onCloseTab,
  onReorderTabs,
  onClearTabs,
  onToggleMobileMenu,
}) {
  const { mode, toggle } = useColorMode()
  const logoSrc = mode === 'dark' ? './assets/dark.png' : './assets/Light.png'
  const [maximized, setMaximized] = useState(false)
  const [dragState, setDragState] = useState(null)
  const tabRefs = useRef({})
  const tabsRef = useRef(tabs)
  tabsRef.current = tabs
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

  const stopTitlebarDrag = (e) => {
    e.stopPropagation()
  }

  const startTabDrag = (event, tab) => {
    event.stopPropagation()
    if (event.button === 1) {
      event.preventDefault()
      return
    }
    if (event.button !== 0) return
    if (event.target.closest('.app-tab-close')) return

    onSelectTab?.(tab.id)

    const startClientX = event.clientX
    let anchorX = startClientX
    let moved = false
    let expectedIndex = tabsRef.current.findIndex((item) => item.id === tab.id)

    const onMove = (moveEvent) => {
      const rawDx = moveEvent.clientX - anchorX
      if (!moved && Math.abs(moveEvent.clientX - startClientX) < 5) return
      moved = true

      const currentTabs = tabsRef.current
      const currentIndex = currentTabs.findIndex((item) => item.id === tab.id)
      if (currentIndex === -1 || currentIndex !== expectedIndex) {
        setDragState({ id: tab.id, dx: moveEvent.clientX - anchorX })
        return
      }

      let nextIndex = currentIndex
      const currentEl = tabRefs.current[tab.id]
      if (currentEl) {
        const currentRect = currentEl.getBoundingClientRect()
        const visualCenter = currentRect.left + currentRect.width / 2 + rawDx

        if (rawDx < 0 && currentIndex > 0) {
          const prevTab = currentTabs[currentIndex - 1]
          const prevEl = tabRefs.current[prevTab.id]
          if (prevEl) {
            const prevRect = prevEl.getBoundingClientRect()
            if (visualCenter < prevRect.left + prevRect.width / 2) {
              nextIndex = currentIndex - 1
              anchorX -= currentRect.left - prevRect.left
            }
          }
        } else if (rawDx > 0 && currentIndex < currentTabs.length - 1) {
          const nextTab = currentTabs[currentIndex + 1]
          const nextEl = tabRefs.current[nextTab.id]
          if (nextEl) {
            const nextRect = nextEl.getBoundingClientRect()
            if (visualCenter > nextRect.left + nextRect.width / 2) {
              nextIndex = currentIndex + 1
              anchorX += nextRect.right - currentRect.right
            }
          }
        }
      }

      if (nextIndex !== currentIndex) {
        expectedIndex = nextIndex
        onReorderTabs?.(currentIndex, nextIndex)
      }
      setDragState({ id: tab.id, dx: moveEvent.clientX - anchorX })
    }

    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      setDragState(null)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  return (
    <header className={`app-titlebar ${isLogin ? 'is-login' : 'is-main'}`} onDoubleClick={handleDoubleClick}>
      {isLogin ? (
        <div className="titlebar-left">
          <span className="titlebar-mark">
            <img src={logoSrc} alt="" />
          </span>
          <span className="titlebar-title">{title}</span>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="titlebar-btn titlebar-menu-btn"
            onClick={onToggleMobileMenu}
            onMouseDown={stopTitlebarDrag}
            onDoubleClick={stopTitlebarDrag}
            aria-label="Open navigation"
          >
            <MenuOutlinedIcon sx={{ fontSize: 18 }} />
          </button>

          <button
            type="button"
            className="titlebar-brand"
            onClick={onGoHome}
            onMouseDown={stopTitlebarDrag}
            onDoubleClick={stopTitlebarDrag}
            aria-label="Go to dashboard"
          >
            <span className="titlebar-mark">
              <img src={logoSrc} alt="" />
            </span>
            <span className="titlebar-title">{title}</span>
          </button>

          <span className="titlebar-divider" aria-hidden="true" />

          <div
            className="app-tab-scroll"
            role="tablist"
            aria-label="Open workspaces"
            onWheel={(e) => {
              if (e.deltaY !== 0) e.currentTarget.scrollLeft += e.deltaY
            }}
            onDoubleClick={stopTitlebarDrag}
          >
            <button
              type="button"
              role="tab"
              aria-selected={!activeTab}
              className={`app-tab app-tab-home${!activeTab ? ' is-active' : ''}`}
              onClick={onGoHome}
              onMouseDown={stopTitlebarDrag}
              onDoubleClick={stopTitlebarDrag}
            >
              <HomeOutlinedIcon sx={{ fontSize: 15 }} />
              <span>Dashboard</span>
            </button>

            {tabs.map((tab) => {
              const ModuleIcon = tab.kind === 'module' && modules?.[tab.module]?.Icon ? modules[tab.module].Icon : null
              const isDragging = dragState?.id === tab.id
              return (
                <div
                  key={tab.id}
                  ref={(node) => {
                    if (node) tabRefs.current[tab.id] = node
                    else delete tabRefs.current[tab.id]
                  }}
                  className={`app-tab-group${tab.id === activeTab ? ' is-active' : ''}${isDragging ? ' is-dragging' : ''}`}
                  style={isDragging ? { transform: `translateX(${dragState.dx}px)`, zIndex: 10 } : undefined}
                  onMouseDown={(e) => startTabDrag(e, tab)}
                  onDoubleClick={stopTitlebarDrag}
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault()
                      e.stopPropagation()
                      onCloseTab?.(tab.id)
                    }
                  }}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab.id === activeTab}
                    className="app-tab app-tab-main"
                    title={tab.title}
                  >
                    {ModuleIcon ? <ModuleIcon className="app-tab-icon" sx={{ fontSize: 14 }} /> : null}
                    <span className="app-tab-label">{tab.title}</span>
                  </button>
                  <button
                    type="button"
                    className="app-tab-close"
                    onClick={(e) => {
                      e.stopPropagation()
                      onCloseTab?.(tab.id)
                    }}
                    onMouseDown={stopTitlebarDrag}
                    onDoubleClick={stopTitlebarDrag}
                    aria-label={`Close ${tab.title}`}
                    title={`Close ${tab.title}`}
                  >
                    <CloseOutlinedIcon sx={{ fontSize: 13 }} />
                  </button>
                </div>
              )
            })}
          </div>

          {tabs.length > 0 ? (
            <button
              type="button"
              className="app-tab-close-all"
              onClick={onClearTabs}
              onMouseDown={stopTitlebarDrag}
              onDoubleClick={stopTitlebarDrag}
              title="Close all tabs"
            >
              <ClearAllOutlinedIcon sx={{ fontSize: 15 }} />
              <span>Close all</span>
            </button>
          ) : null}
        </>
      )}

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
