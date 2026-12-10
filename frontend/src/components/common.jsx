import React, { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputAdornment,
  Paper,
  Snackbar,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
  useTheme,
} from '@mui/material'
import { alpha } from '@mui/material/styles'
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined'
import ChevronRightOutlinedIcon from '@mui/icons-material/ChevronRightOutlined'
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import { api } from '../api'

export function SimpleTable({
  columns,
  rows,
  loading = false,
  empty = 'No records found.',
  onRowClick,
  rowKey,
  dense = true,
  maxHeight = 'calc(100vh - 330px)',
}) {
  const keyFor = (row, index) => {
    if (typeof rowKey === 'function') return rowKey(row, index)
    if (rowKey && row[rowKey] !== undefined) return row[rowKey]
    return index
  }
  return (
    <TableContainer
      component={Paper}
      elevation={0}
      className="data-table"
      sx={{
        maxHeight,
        '& .MuiTableCell-root': { whiteSpace: 'nowrap' },
      }}
    >
      <Table stickyHeader size={dense ? 'small' : 'medium'}>
        <TableHead>
          <TableRow>
            {columns.map((column) => (
              <TableCell
                key={column.key}
                align={column.align || 'left'}
                sx={{ minWidth: column.width, maxWidth: column.maxWidth }}
              >
                {column.label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {loading && rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} align="center" sx={{ py: 5 }}>
                <CircularProgress size={26} />
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Loading...
                </Typography>
              </TableCell>
            </TableRow>
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                {empty}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row, index) => (
              <TableRow
                hover
                key={keyFor(row, index)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                sx={onRowClick ? { cursor: 'pointer' } : undefined}
              >
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    align={column.align || 'left'}
                    sx={{ maxWidth: column.maxWidth }}
                  >
                    {column.render
                      ? column.render(row)
                      : row[column.key] === null || row[column.key] === undefined
                        ? '—'
                        : String(row[column.key]).trim() || '—'}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

export function Pager({ page, size, total, onChange, disabled = false }) {
  const pages = Math.max(1, Math.ceil(Number(total || 0) / Number(size || 1)))
  return (
    <Box className="pager-row">
      <Typography variant="body2" color="text.secondary">
        Page {page} of {pages} &nbsp;·&nbsp; {total} record{Number(total) === 1 ? '' : 's'}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button size="small" variant="outlined" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)}>
          Previous
        </Button>
        <Button
          size="small"
          variant="outlined"
          disabled={disabled || page >= pages}
          onClick={() => onChange(page + 1)}
        >
          Next
        </Button>
      </Box>
    </Box>
  )
}

export function ErrorAlert({ error, onRetry, sx }) {
  if (!error) return null
  return (
    <Alert
      severity="error"
      sx={{ mb: 2, ...sx }}
      action={
        onRetry ? (
          <Button color="inherit" size="small" onClick={onRetry}>
            Retry
          </Button>
        ) : undefined
      }
    >
      {String(error)}
    </Alert>
  )
}

export function SuccessAlert({ message, duration = 2000, onClose, sx }) {
  const [open, setOpen] = useState(false)
  const [content, setContent] = useState('')

  useEffect(() => {
    if (message) {
      setContent(message)
      setOpen(true)
      const timer = setTimeout(() => {
        setOpen(false)
        onClose?.()
      }, duration)
      return () => clearTimeout(timer)
    } else {
      setOpen(false)
    }
  }, [message, duration])

  if (!content) return null

  return (
    <Snackbar
      open={open}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      sx={{ zIndex: 9999, mb: 2, mr: 2, ...sx }}
    >
      <Alert
        onClose={() => {
          setOpen(false)
          onClose?.()
        }}
        severity="success"
        variant="filled"
        sx={{
          borderRadius: '10px',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.15)',
          fontWeight: 600,
          fontSize: '13px',
          alignItems: 'center',
          backgroundColor: '#10b981',
          color: '#ffffff',
          '& .MuiAlert-icon': {
            color: '#ffffff',
          },
        }}
      >
        {content}
      </Alert>
    </Snackbar>
  )
}

export function ModuleTabs({ value, onChange, items }) {
  return (
    <Box className="module-tabs">
      <Tabs
        value={value}
        onChange={(_event, next) => onChange(next)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ minHeight: 40 }}
      >
        {items.map((item) => (
          <Tab key={item.value} value={item.value} label={item.label} />
        ))}
      </Tabs>
    </Box>
  )
}

export function StatCard({ label, value, color, hint }) {
  const theme = useTheme()
  const tone = color || theme.palette.primary.main
  return (
    <Box className="stat-card" style={{ '--tone': tone }}>
      <Box className="stat-card-top">
        <span className="stat-card-dot" aria-hidden="true" />
        <Typography className="stat-card-label">{label}</Typography>
      </Box>
      <Typography className="stat-card-value">{value}</Typography>
      {hint ? (
        <Typography variant="caption" color="text.secondary">
          {hint}
        </Typography>
      ) : null}
    </Box>
  )
}

export function InfoGrid({ items, columns = 2 }) {
  return (
    <Box className="info-grid" sx={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {items.map((item) => (
        <Box key={item.label} className="info-item" sx={{ gridColumn: item.span || 'auto' }}>
          <span className="info-label">{item.label}</span>
          <span className="info-value">{item.value === null || item.value === undefined || item.value === '' ? '—' : item.value}</span>
        </Box>
      ))}
    </Box>
  )
}

export function StatusChip({ active, activeLabel = 'Active', inactiveLabel = 'Suspended' }) {
  const theme = useTheme()
  const color = active ? theme.palette.success : theme.palette.error
  return (
    <Chip
      size="small"
      label={active ? activeLabel : inactiveLabel}
      sx={{
        height: 22,
        fontSize: 11,
        fontWeight: 700,
        backgroundColor: alpha(color.main, theme.palette.mode === 'dark' ? 0.16 : 0.1),
        color: color.main,
        border: `1px solid ${alpha(color.main, 0.24)}`,
      }}
    />
  )
}

export function SearchBar({ value, onChange, onSubmit, placeholder = 'Enter search text', children, disabled }) {
  return (
    <Box component="form" className="toolbar-row search-bar-row" onSubmit={(event) => { event.preventDefault(); onSubmit?.() }}>
      <TextField
        size="small"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="search-field"
        sx={{ minWidth: 240, flex: '1 1 260px', maxWidth: 440 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchOutlinedIcon fontSize="small" />
            </InputAdornment>
          ),
        }}
      />
      {children}
      <Button type="submit" variant="contained" disabled={disabled} sx={{ height: 40, minWidth: 96 }}>
        Search
      </Button>
    </Box>
  )
}

export function FormsPanel({ prefixes, user, onOpenForm, resolveTab }) {
  const [privileges, setPrivileges] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    api
      .privileges()
      .then((data) => {
        if (active) setPrivileges(data.items || [])
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const groups = useMemo(() => {
    const allowed = new Set((user?.Privileges || []).map(String))
    const superUser = allowed.has('999')
    const orderedPrefixes = [...prefixes].sort((a, b) => b.length - a.length)
    const term = search.trim().toLowerCase()
    const map = new Map()

    privileges.forEach((item) => {
      const id = String(item.PrivilegeId)
      const name = String(item.PrivilegeName || '')
      if (!superUser && !allowed.has(id)) return
      if (term && !name.toLowerCase().includes(term)) return
      const prefix = orderedPrefixes.find(
        (candidate) => name === candidate || name.startsWith(`${candidate} > `),
      )
      if (!prefix) return
      const remainder = name === prefix ? '' : name.slice(prefix.length).replace(/^\s*>\s*/, '')
      const parts = remainder ? remainder.split('>').map((part) => part.trim()) : []
      const group = parts.length > 1 ? parts.slice(0, -1).join(' > ') : prefix
      const label = parts.length ? parts[parts.length - 1] : name
      if (!map.has(group)) map.set(group, [])
      map.get(group).push({ id, name, label })
    })
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [privileges, prefixes, search, user])

  return (
    <Box>
      <Box className="toolbar-row">
        <TextField
          size="small"
          placeholder="Filter forms"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchOutlinedIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
          sx={{ width: 320 }}
        />
        <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto' }}>
          {loading ? 'Loading SOUL forms...' : `${groups.reduce((sum, [, list]) => sum + list.length, 0)} forms`}
        </Typography>
      </Box>
      <ErrorAlert error={error} />
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 5 }}>
          <CircularProgress size={28} />
        </Box>
      ) : groups.length === 0 ? (
        <Alert severity="info">No forms are available for this login.</Alert>
      ) : (
        <Box className="forms-grid">
          {groups.map(([group, list]) => (
            <Box key={group} className="section-card forms-group">
              <Typography className="forms-group-title">{group}</Typography>
              {list.map((item) => (
                <button
                  type="button"
                  className="form-link"
                  key={`${item.id}-${item.name}`}
                  onClick={() => {
                    const handled = resolveTab ? resolveTab(item.label, item.name) : false
                    if (!handled) {
                      onOpenForm?.({ title: item.label, path: item.name, privilege: item.id })
                    }
                  }}
                >
                  <span>{item.label}</span>
                  <ChevronRightOutlinedIcon fontSize="small" sx={{ color: 'text.disabled' }} />
                </button>
              ))}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  )
}

export function SoulModule({
  sections,
  section,
  onSection,
  subTabs = [],
  subTab,
  onSubTab,
  actions,
  transactions = [],
  activeTransaction,
  onSelectTransaction,
  onCloseTransaction,
  onCloseAllTransactions,
  onNewTransaction,
  children,
}) {
  return (
    <Box className="soul-module">
      <Box className="soul-nav">
        <Box className="soul-nav-sections">
          {sections.map((item) => {
            const key = typeof item === 'string' ? item : item.value
            const label = typeof item === 'string' ? item : item.label
            return (
              <button
                type="button"
                key={key}
                className={`soul-nav-section${section === key ? ' is-active' : ''}`}
                onClick={() => onSection?.(key)}
              >
                {label}
              </button>
            )
          })}
        </Box>
      </Box>

      {(subTabs.length > 0 || actions) ? (
        <Box className="soul-subnav">
          <Tabs
            value={subTab || false}
            onChange={(_event, next) => onSubTab?.(next)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ minHeight: 36 }}
          >
            {subTabs.map((item) => (
              <Tab
                key={typeof item === 'string' ? item : item.value}
                value={typeof item === 'string' ? item : item.value}
                label={typeof item === 'string' ? item : item.label}
                sx={{ minHeight: 36, py: 0.5 }}
              />
            ))}
          </Tabs>
          {actions ? <Box className="soul-subnav-actions">{actions}</Box> : null}
        </Box>
      ) : null}

      {transactions.length > 0 ? (
        <Box className="tx-bar">
          <Typography className="tx-bar-label">Transactions</Typography>
          <Box className="tx-bar-items">
            {transactions.map((item) => (
              <span
                key={item.id}
                className={`tx-chip${activeTransaction === item.id ? ' is-active' : ''}`}
              >
                <button
                  type="button"
                  className="tx-chip-label"
                  aria-pressed={activeTransaction === item.id}
                  onClick={() => onSelectTransaction?.(item.id)}
                >
                  {item.label}
                </button>
                <button
                  type="button"
                  className="tx-chip-close"
                  aria-label={`Close ${item.label}`}
                  onClick={() => onCloseTransaction?.(item.id)}
                >
                  <CloseOutlinedIcon sx={{ fontSize: 13 }} />
                </button>
              </span>
            ))}
          </Box>
          {onNewTransaction ? (
            <Button size="small" startIcon={<AddOutlinedIcon />} className="tx-bar-new" onClick={onNewTransaction}>
              New
            </Button>
          ) : null}
          {onCloseAllTransactions ? (
            <Button size="small" className="tx-bar-close-all" onClick={onCloseAllTransactions}>
              Close All
            </Button>
          ) : null}
        </Box>
      ) : null}

      <Box className="soul-module-body">{children}</Box>
    </Box>
  )
}

export function EditorDialog({
  open,
  title,
  subtitle,
  onClose,
  onSave,
  saveLabel = 'Save',
  saveDisabled = false,
  busy = false,
  error,
  success,
  children,
  maxWidth = 'lg',
  extraActions,
}) {
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth={maxWidth}>
      <DialogTitle className="editor-dialog-title">
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography className="editor-dialog-heading">{title}</Typography>
          {subtitle ? (
            <Typography variant="caption" color="text.secondary">
              {subtitle}
            </Typography>
          ) : null}
        </Box>
        <IconButton size="small" onClick={onClose} disabled={busy}>
          <CloseOutlinedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <ErrorAlert error={error} />
        <SuccessAlert message={success} />
        {children}
      </DialogContent>
      <DialogActions>
        {extraActions}
        <Button onClick={onClose} disabled={busy}>
          Close
        </Button>
        <Button variant="contained" onClick={onSave} disabled={busy || saveDisabled}>
          {busy ? <CircularProgress size={18} color="inherit" /> : saveLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export function EditorSection({ title, hint, children, actions }) {
  return (
    <Box className="editor-section">
      <Box className="editor-section-head">
        <Typography className="editor-section-title">{title}</Typography>
        {hint ? <Typography className="editor-section-hint">{hint}</Typography> : null}
        {actions ? <Box sx={{ ml: 'auto' }}>{actions}</Box> : null}
      </Box>
      {children}
    </Box>
  )
}

export function FieldGrid({ children, columns = 3 }) {
  return (
    <Box className="editor-grid" sx={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {children}
    </Box>
  )
}

export function PlainButton({ children, ...props }) {
  return (
    <Button variant="outlined" size="small" {...props}>
      {children}
    </Button>
  )
}

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo)
  }

  reset = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      return (
        <Box sx={{ p: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 320, textAlign: 'center' }}>
          <Typography variant="h6" color="error" sx={{ mb: 1, fontWeight: 700 }}>
            Unable to display this view
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460, mb: 3 }}>
            {this.state.error?.message || 'An unexpected error occurred while rendering.'}
          </Typography>
          <Button variant="outlined" size="small" onClick={this.reset}>
            Reload module view
          </Button>
        </Box>
      )
    }
    return this.props.children
  }
}

