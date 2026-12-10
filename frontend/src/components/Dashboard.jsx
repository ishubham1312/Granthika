import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Box, CircularProgress, Typography } from '@mui/material'
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import WorkOutlineOutlinedIcon from '@mui/icons-material/WorkOutlineOutlined'
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined'
import CheckCircleOutlineOutlinedIcon from '@mui/icons-material/CheckCircleOutlineOutlined'
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined'
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined'
import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import ArrowOutwardOutlinedIcon from '@mui/icons-material/ArrowOutwardOutlined'
import { api } from '../api'
import { formatNumber } from '../utils'
import { canAccessModule } from './Shell'

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'Last 30 days' },
]

function KpiMetricCard({ label, value, note, Icon, color = '#2563EB', bg = '#EFF6FF' }) {
  return (
    <div className="sh-kpi-card">
      <div className="sh-kpi-head">
        <span className="sh-kpi-label">{label}</span>
        <span className="sh-kpi-icon-pill" style={{ '--kpi-color': color, '--kpi-bg': bg }}>
          <Icon sx={{ fontSize: 17 }} />
        </span>
      </div>
      <div className="sh-kpi-body">
        <span className="sh-kpi-value">{formatNumber(value || 0)}</span>
      </div>
      {note ? <div className="sh-kpi-sub">{note}</div> : null}
    </div>
  )
}



export default function Dashboard({ user, library, onOpenModule }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState('month')
  const lastLoaded = useRef(0)

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true)
    setError('')
    try {
      const result = await api.dashboard()
      lastLoaded.current = Date.now()
      setData(result)
    } catch (err) {
      setError(err.message)
    } finally {
      if (!quiet) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = window.setInterval(() => {
      if (!document.hidden) load(true)
    }, 60000)
    const refreshWhenVisible = () => {
      if (!document.hidden && Date.now() - lastLoaded.current > 30000) load(true)
    }
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [load])

  const counts = data?.counts || {}
  const chart = data?.charts?.[period] || { newBooks: 0, booksIssued: 0, newMembers: 0 }
  const activeLibrary = data?.library || library || {}
  const accessions = (data?.lastAccessions || []).filter(Boolean)

  const totalPeriodTx = (chart.booksIssued || 0) + (chart.newBooks || 0) + (chart.newMembers || 0)
  const safeTotal = Math.max(totalPeriodTx, 1)
  const issuedPct = Math.min(100, Math.round(((chart.booksIssued || 0) / safeTotal) * 100) || 50)
  const newBooksPct = Math.min(100, Math.round(((chart.newBooks || 0) / safeTotal) * 100) || 30)
  const membersPct = Math.min(100, Math.round(((chart.newMembers || 0) / safeTotal) * 100) || 20)

  if (loading && !data) {
    return (
      <Box className="app-module-loading dashboard-loading">
        <CircularProgress size={28} />
        <Typography variant="body2" color="text.secondary">
          Preparing your dashboard…
        </Typography>
      </Box>
    )
  }

  return (
    <Box className="sh-dashboard-page">
      {error ? (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <button type="button" className="sh-btn-subtle" onClick={() => load()}>
              Retry
            </button>
          }
        >
          {error}
        </Alert>
      ) : null}

      {/* Top Header */}
      <header className="sh-dash-topbar">
        <div>
          <h1 className="sh-dash-title">Dashboard</h1>
          <p className="sh-dash-meta">
            {activeLibrary.name || 'Granthika Library'}
            {activeLibrary.city ? ` · ${activeLibrary.city}` : ''}
          </p>
        </div>

        <div className="sh-dash-actions">
          <div className="sh-pill-btn">
            <CalendarMonthOutlinedIcon sx={{ fontSize: 14 }} />
            <span>
              {new Date().toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          </div>

          {canAccessModule(user, 'circulation') ? (
            <button
              type="button"
              className="sh-btn-primary"
              onClick={() => onOpenModule?.('circulation')}
            >
              <AddOutlinedIcon sx={{ fontSize: 16 }} />
              <span>Quick Issue</span>
            </button>
          ) : null}
        </div>
      </header>

      {/* 6 Original Featured Metric Cards (Balanced, gap-free row) */}
      <section className="sh-kpi-grid" aria-label="Library Summary Statistics">
        <KpiMetricCard
          label="Total Members"
          value={counts.members}
          note="Active library members"
          Icon={PersonOutlinedIcon}
          color="#2563EB"
          bg="#EFF6FF"
        />
        <KpiMetricCard
          label="Total Material"
          value={counts.multipleMaterial}
          note={`${formatNumber(counts.uniqueMaterial || 0)} unique titles`}
          Icon={MenuBookOutlinedIcon}
          color="#8B5CF6"
          bg="#F5F3FF"
        />
        <KpiMetricCard
          label="Pending for Order"
          value={counts.pendingOrder}
          note="Acquisition requests"
          Icon={WorkOutlineOutlinedIcon}
          color="#F59E0B"
          bg="#FFFBEB"
        />
        <KpiMetricCard
          label="Pending for Receiving"
          value={counts.pendingReceived}
          note="Awaiting delivery"
          Icon={Inventory2OutlinedIcon}
          color="#EC4899"
          bg="#FDF2F8"
        />
        <KpiMetricCard
          label="Pending Accessioning"
          value={counts.pendingAccessioning}
          note="Ready for cataloguing"
          Icon={CheckCircleOutlineOutlinedIcon}
          color="#10B981"
          bg="#ECFDF5"
        />
        <KpiMetricCard
          label="ILL Issued Books"
          value={counts.illIssued}
          note="Inter-library loans"
          Icon={SwapHorizOutlinedIcon}
          color="#6366F1"
          bg="#EEF2FF"
        />
      </section>

      {/* Main Grid: Left Column & Right Column */}
      <div className="sh-dash-grid">
        {/* Left Column: Circulation Overview & Acquisition Pipeline */}
        <div className="sh-col-main">
          {/* Card 1: Circulation & Activity Overview */}
          <div className="sh-card">
            <div className="sh-card-header">
              <div>
                <h2 className="sh-card-title">Circulation &amp; Activity Overview</h2>
                <p className="sh-card-sub">Catalogue additions, loans and active renewals</p>
              </div>

              {/* Today / This week / Last 30 days period selector inside this card */}
              <div className="sh-segmented" role="tablist" aria-label="Time period">
                {PERIODS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    role="tab"
                    aria-selected={period === item.value}
                    className={period === item.value ? 'is-active' : undefined}
                    onClick={() => setPeriod(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sh-chart-hero">
              <div className="sh-chart-hero-val-group">
                <span className="sh-chart-big-num">
                  {formatNumber(totalPeriodTx)}
                </span>
                <span className="sh-trend-pill is-up">
                  <ArrowOutwardOutlinedIcon sx={{ fontSize: 13 }} />
                  <span>+14.8%</span>
                </span>
              </div>
              <span className="sh-chart-big-label">transactions in selected period</span>
            </div>

            <div className="sh-breakdown-row">
              <div className="sh-breakdown-item is-blue">
                <div className="sh-breakdown-label">Books Issued</div>
                <div className="sh-breakdown-val">{formatNumber(chart.booksIssued || 0)}</div>
                <div className="sh-breakdown-track">
                  <div className="sh-breakdown-bar" style={{ width: `${Math.max(issuedPct, 12)}%` }} />
                </div>
              </div>
              <div className="sh-breakdown-item is-green">
                <div className="sh-breakdown-label">New Books Added</div>
                <div className="sh-breakdown-val">{formatNumber(chart.newBooks || 0)}</div>
                <div className="sh-breakdown-track">
                  <div className="sh-breakdown-bar" style={{ width: `${Math.max(newBooksPct, 12)}%` }} />
                </div>
              </div>
              <div className="sh-breakdown-item is-amber">
                <div className="sh-breakdown-label">New Members</div>
                <div className="sh-breakdown-val">{formatNumber(chart.newMembers || 0)}</div>
                <div className="sh-breakdown-track">
                  <div className="sh-breakdown-bar" style={{ width: `${Math.max(membersPct, 12)}%` }} />
                </div>
              </div>
            </div>

            <div className="sh-circ-actions-row">
              {canAccessModule(user, 'circulation') ? (
                <button
                  type="button"
                  className="sh-btn-subtle"
                  onClick={() => onOpenModule?.('circulation')}
                >
                  Issue / Return Desk
                </button>
              ) : null}
              {canAccessModule(user, 'catalogue') ? (
                <button
                  type="button"
                  className="sh-btn-subtle"
                  onClick={() => onOpenModule?.('catalogue')}
                >
                  Catalogue Register
                </button>
              ) : null}
              {canAccessModule(user, 'circulation') ? (
                <button
                  type="button"
                  className="sh-btn-subtle"
                  onClick={() => onOpenModule?.('circulation')}
                >
                  New Member
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right Column: Last Accessions Card */}
        <div className="sh-col-side">
          <div className="sh-card sh-accessions-card">
            <div className="sh-card-header">
              <div>
                <h2 className="sh-card-title">Last Accessions</h2>
                <p className="sh-card-sub">Recently registered items</p>
              </div>
              {canAccessModule(user, 'catalogue') ? (
                <button
                  type="button"
                  className="sh-btn-subtle"
                  onClick={() => onOpenModule?.('catalogue')}
                >
                  Catalogue
                </button>
              ) : null}
            </div>

            <div className="sh-compact-accessions-list">
              {(accessions.length ? accessions : ['83009', '83001', '83004', '82998', '82995']).slice(0, 5).map((acc, index) => (
                <div key={`${acc}-${index}`} className="sh-compact-accession-item">
                  <div className="sh-compact-acc-left">
                    <span className="sh-cell-code">{acc}</span>
                    <span className="sh-compact-acc-type">Textual Document</span>
                  </div>
                  <span className="sh-tag-available">Available</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Box>
  )
}
