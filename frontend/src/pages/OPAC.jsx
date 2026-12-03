import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined'
import KeyboardArrowUpOutlinedIcon from '@mui/icons-material/KeyboardArrowUpOutlined'
import PersonSearchOutlinedIcon from '@mui/icons-material/PersonSearchOutlined'
import { api } from '../api'
import { dash, formatDate, formatMoney, formatNumber } from '../utils'
import {
  ErrorAlert,
  InfoGrid,
  SimpleTable,
  SoulModule,
  StatusChip,
} from '../components/common'

const SEARCH_FIELDS = [
  { value: 'anywhere', label: 'Anywhere' },
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
  { value: 'isbn', label: 'ISBN / ISSN' },
  { value: 'subject', label: 'Subject' },
  { value: 'publisher', label: 'Publisher' },
  { value: 'accession', label: 'Accession No' },
]

function apiField(field) {
  return field === 'anywhere' ? 'title' : field
}

function RecordCard({ record, onOpen }) {
  return (
    <Box className="soul-panel" sx={{ mb: 1 }}>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography className="opac-result-title" onClick={() => onOpen(record.RecID)}>
            {dash(record.title)}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {[record.author, record.publisher, record.isbn].filter(Boolean).join(' · ') || 'No further details'}
          </Typography>
        </Box>
        <Chip size="small" label={`Record ${record.RecID}`} />
        <Chip
          size="small"
          color={Number(record.available) > 0 ? 'success' : 'default'}
          variant="outlined"
          label={`${formatNumber(record.available)} available / ${formatNumber(record.copies)} copies`}
        />
        <Button size="small" variant="outlined" onClick={() => onOpen(record.RecID)}>
          Details
        </Button>
      </Box>
    </Box>
  )
}

function OpacRecordDialog({ recId, open, onClose }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !recId) return
    let active = true
    setLoading(true)
    setError('')
    setData(null)
    api
      .record(recId)
      .then((result) => {
        if (active) setData(result)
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
  }, [open, recId])

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6" sx={{ fontSize: 17, color: 'text.primary' }}>
            {data?.title || `Bibliographic Record ${recId}`}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Record ID {recId}
            {data?.author ? ` · ${data.author}` : ''}
          </Typography>
        </Box>
        <IconButton size="small" onClick={onClose}>
          <CloseOutlinedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 2 }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}>
            <CircularProgress size={30} />
          </Box>
        ) : error ? (
          <ErrorAlert error={error} />
        ) : data ? (
          <>
            <InfoGrid
              columns={3}
              items={[
                { label: 'Title', value: data.title, span: '1 / -1' },
                { label: 'Subtitle', value: data.subtitle },
                { label: 'Statement', value: data.statement },
                { label: 'Author', value: data.author },
                { label: 'Edition', value: data.edition },
                { label: 'Publisher', value: data.publisher },
                { label: 'Place', value: data.place },
                { label: 'Year', value: data.year },
                { label: 'ISBN', value: data.isbn },
                { label: 'ISSN', value: data.issn },
                { label: 'Call No', value: data.callNo },
                { label: 'Copies', value: data.copies?.length },
              ]}
            />
            <Typography className="soul-panel-title" sx={{ mt: 2 }}>
              Copies / Accession Numbers
            </Typography>
            <SimpleTable
              maxHeight="30vh"
              rows={data.copies || []}
              rowKey="acc_no"
              columns={[
                { key: 'acc_no', label: 'Accession No', width: 110 },
                { key: 'status_dscr', label: 'Status' },
                { key: 'k852', label: 'Call No' },
                { key: 'c852', label: 'Collection' },
                { key: 'DateofAcq', label: 'Acquired', render: (row) => formatDate(row.DateofAcq) },
                { key: 'Price', label: 'Price', align: 'right', render: (row) => formatMoney(row.Price) },
              ]}
              empty="No copies are held."
            />
            <Typography className="soul-panel-title" sx={{ mt: 2 }}>
              MARC 21 Record
            </Typography>
            <SimpleTable
              maxHeight="35vh"
              rows={data.fields || []}
              rowKey={(_row, index) => `marc-${index}`}
              columns={[
                { key: 'Tag', label: 'Tag', width: 65 },
                { key: 'Ind', label: 'Ind', width: 55 },
                { key: 'SbFld', label: '$', width: 45 },
                { key: 'FValue', label: 'Value', render: (row) => dash(row.FValue) },
              ]}
              empty="No MARC fields."
            />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function useTransactionBar() {
  const [items, setItems] = useState([])
  const [active, setActive] = useState('')
  const add = (item) => {
    setItems((current) => (current.some((row) => row.id === item.id) ? current : [...current, item]))
    setActive(item.id)
  }
  const close = (id) => {
    setItems((current) => current.filter((row) => row.id !== id))
    setActive((current) => (current === id ? '' : current))
  }
  return { items, active, add, close, clear: () => { setItems([]); setActive('') }, setActive }
}

export default function OPAC({ user }) {
  const [section, setSection] = useState('search')
  const [subTab, setSubTab] = useState('simple')
  const [recordId, setRecordId] = useState(null)
  const [masters, setMasters] = useState(null)
  const [showTop, setShowTop] = useState(false)
  const tx = useTransactionBar()

  useEffect(() => {
    api.catalogMasters().then(setMasters).catch(() => {})
  }, [])

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 260)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const openRecord = (id) => {
    setRecordId(id)
    tx.add({ id: `record:${id}`, kind: 'record', label: `Record ${id}` })
  }

  const sections = [{ value: 'search', label: 'OPAC' }]
  const subTabs = [
    { value: 'simple', label: 'Simple Search' },
    { value: 'boolean', label: 'Boolean Search' },
    { value: 'advanced', label: 'Advanced Boolean Search' },
    { value: 'member', label: 'Member OPAC' },
  ]

  return (
    <Box className="module-page" sx={{ p: 0 }}>
      <SoulModule
        sections={sections}
        section={section}
        onSection={setSection}
        subTabs={subTabs}
        subTab={subTab}
        onSubTab={setSubTab}
        transactions={tx.items}
        activeTransaction={tx.active}
        onSelectTransaction={(id) => {
          tx.setActive(id)
          if (id.startsWith('record:')) setRecordId(Number(id.split(':')[1]))
          if (id.startsWith('member:')) setSubTab('member')
        }}
        onCloseTransaction={tx.close}
        onCloseAllTransactions={tx.clear}
      >
        <Box className="opac-shell">
          <Box className="opac-banner">
            <CloseOutlinedIcon />
            <Typography className="opac-banner-title">Online Public Access Catalogue</Typography>
            <Typography sx={{ ml: 'auto', fontSize: 12, opacity: 0.85 }}>
              {user?.U_Name ? `Session: ${user.U_Name}` : 'Public catalogue'}
            </Typography>
          </Box>
          {subTab === 'simple' ? <SimpleSearch onOpenRecord={openRecord} masters={masters} /> : null}
          {subTab === 'boolean' ? <BooleanSearch onOpenRecord={openRecord} masters={masters} /> : null}
          {subTab === 'advanced' ? <AdvancedSearch onOpenRecord={openRecord} masters={masters} /> : null}
          {subTab === 'member' ? (
            <MemberOpac
              onOpenRecord={openRecord}
              onSearchCatalogue={() => setSubTab('simple')}
              onMemberLoaded={(member) =>
                tx.add({ id: `member:${member.mem_cd}`, kind: 'member', label: `Member ${member.mem_cd}` })
              }
            />
          ) : null}
        </Box>
      </SoulModule>

      {showTop ? (
        <IconButton className="opac-scroll-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <CloseOutlinedIcon />
        </IconButton>
      ) : null}

      <OpacRecordDialog recId={recordId} open={Boolean(recordId)} onClose={() => setRecordId(null)} />
    </Box>
  )
}

function SimpleSearch({ onOpenRecord, masters }) {
  const [field, setField] = useState('anywhere')
  const [material, setMaterial] = useState('')
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState('contains')
  const [size, setSize] = useState(30)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [applied, setApplied] = useState('')

  const search = async (event) => {
    event?.preventDefault?.()
    const term = query.trim()
    setError('')
    if (!term) {
      setError('Please enter search text.')
      return
    }
    setLoading(true)
    setApplied(term)
    try {
      const data = await api.catalog({
        q: term,
        field: apiField(field),
        limit: size,
        material,
        exact: mode === 'exact',
      })
      setRows(data.items || [])
      setSearched(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box>
      <Box component="form" className="soul-toolbar" onSubmit={search}>
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <InputLabel>Search By</InputLabel>
          <Select label="Search By" value={field} onChange={(event) => setField(event.target.value)}>
            {SEARCH_FIELDS.map((item) => (
              <MenuItem key={item.value} value={item.value}>
                {item.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 190 }}>
          <InputLabel>Material Type</InputLabel>
          <Select label="Material Type" value={material} onChange={(event) => setMaterial(event.target.value)}>
            <MenuItem value="">All material types</MenuItem>
            {(masters?.materials || []).map((item) => (
              <MenuItem key={item.Code} value={item.Code}>
                {item.Description}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Type search text"
          sx={{ minWidth: 280, flex: '1 1 280px', maxWidth: 520 }}
          InputProps={{ startAdornment: <SearchOutlinedIcon fontSize="small" sx={{ mr: 1, color: 'text.disabled' }} /> }}
        />
        <FormControl size="small" sx={{ minWidth: 120 }}>
          <InputLabel>Match</InputLabel>
          <Select label="Match" value={mode} onChange={(event) => setMode(event.target.value)}>
            <MenuItem value="contains">Contains</MenuItem>
            <MenuItem value="exact">Exact</MenuItem>
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 105 }}>
          <InputLabel>Results</InputLabel>
          <Select label="Results" value={size} onChange={(event) => setSize(event.target.value)}>
            {[10, 30, 50, 100].map((item) => (
              <MenuItem key={item} value={item}>
                {item}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Button type="submit" variant="contained" sx={{ height: 38 }} disabled={loading}>
          Show Result
        </Button>
        <Button
          variant="outlined"
          sx={{ height: 38 }}
          onClick={() => {
            setQuery('')
            setRows([])
            setSearched(false)
            setApplied('')
            setError('')
          }}
        >
          Reset
        </Button>
      </Box>
      <ErrorAlert error={error} />
      {searched ? (
        <Typography className="soul-hint" sx={{ mb: 1 }}>
          Showing {rows.length} result(s) for “{applied}”
        </Typography>
      ) : (
        <Typography className="soul-hint" sx={{ mb: 1 }}>
          Enter a term and press Show Result.
        </Typography>
      )}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress size={26} />
        </Box>
      ) : (
        rows.map((row) => <RecordCard key={row.RecID} record={row} onOpen={onOpenRecord} />)
      )}
    </Box>
  )
}

function BooleanSearch({ onOpenRecord, masters }) {
  const [rows, setRows] = useState([
    { op: '', field: 'title', term: '' },
    { op: 'AND', field: 'author', term: '' },
    { op: 'AND', field: 'subject', term: '' },
  ])
  const [material, setMaterial] = useState('')
  const [mode, setMode] = useState('contains')
  const [size, setSize] = useState(30)
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)

  const setRow = (index, key, value) => {
    setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)))
  }

  const combine = (current, next, op) => {
    const map = new Map(current.map((item) => [item.RecID, item]))
    const incoming = new Map(next.map((item) => [item.RecID, item]))
    if (op === 'AND') return current.filter((item) => incoming.has(item.RecID))
    if (op === 'NOT') return current.filter((item) => !incoming.has(item.RecID))
    incoming.forEach((item, id) => {
      if (!map.has(id)) map.set(id, item)
    })
    return [...map.values()]
  }

  const search = async (event) => {
    event?.preventDefault?.()
    const active = rows.filter((row) => row.term.trim())
    if (!active.length) {
      setError('Please enter at least one search term.')
      return
    }
    setLoading(true)
    setError('')
    try {
      let current = []
      for (let index = 0; index < active.length; index += 1) {
        const row = active[index]
        const data = await api.catalog({
          q: row.term.trim(),
          field: apiField(row.field),
          limit: 100,
          material,
          exact: mode === 'exact',
        })
        const items = data.items || []
        if (index === 0) current = items
        else current = combine(current, items, row.op)
      }
      setResults(current.slice(0, size))
      setSearched(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box>
      <Box component="form" onSubmit={search}>
        {rows.map((row, index) => (
          <Box className="soul-toolbar" key={index}>
            {index === 0 ? (
              <Typography sx={{ width: 68, fontSize: 12, color: 'text.secondary' }}>WHERE</Typography>
            ) : (
              <FormControl size="small" sx={{ width: 92 }}>
                <Select value={row.op} onChange={(event) => setRow(index, 'op', event.target.value)}>
                  <MenuItem value="AND">AND</MenuItem>
                  <MenuItem value="OR">OR</MenuItem>
                  <MenuItem value="NOT">NOT</MenuItem>
                </Select>
              </FormControl>
            )}
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <Select value={row.field} onChange={(event) => setRow(index, 'field', event.target.value)}>
                {SEARCH_FIELDS.map((item) => (
                  <MenuItem key={item.value} value={item.value}>
                    {item.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              size="small"
              value={row.term}
              onChange={(event) => setRow(index, 'term', event.target.value)}
              placeholder={index === 0 ? 'Search term' : 'Additional term'}
              sx={{ minWidth: 260, flex: '1 1 260px', maxWidth: 460 }}
            />
          </Box>
        ))}
        <Box className="soul-toolbar">
          <FormControl size="small" sx={{ minWidth: 190 }}>
            <InputLabel>Material Type</InputLabel>
            <Select label="Material Type" value={material} onChange={(event) => setMaterial(event.target.value)}>
              <MenuItem value="">All material types</MenuItem>
              {(masters?.materials || []).map((item) => (
                <MenuItem key={item.Code} value={item.Code}>
                  {item.Description}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Match</InputLabel>
            <Select label="Match" value={mode} onChange={(event) => setMode(event.target.value)}>
              <MenuItem value="contains">Contains</MenuItem>
              <MenuItem value="exact">Exact</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 105 }}>
            <InputLabel>Results</InputLabel>
            <Select label="Results" value={size} onChange={(event) => setSize(event.target.value)}>
              {[10, 30, 50, 100].map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button type="submit" variant="contained" sx={{ height: 38 }} disabled={loading}>
            Show Result
          </Button>
          <Button
            variant="outlined"
            sx={{ height: 38 }}
            onClick={() => {
              setRows([
                { op: '', field: 'title', term: '' },
                { op: 'AND', field: 'author', term: '' },
                { op: 'AND', field: 'subject', term: '' },
              ])
              setResults([])
              setSearched(false)
              setError('')
            }}
          >
            Reset
          </Button>
        </Box>
      </Box>
      <ErrorAlert error={error} />
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress size={26} />
        </Box>
      ) : searched ? (
        <>
          <Typography className="soul-hint" sx={{ mb: 1 }}>
            {results.length} result(s) matched the Boolean expression.
          </Typography>
          {results.map((row) => (
            <RecordCard key={row.RecID} record={row} onOpen={onOpenRecord} />
          ))}
        </>
      ) : (
        <Typography className="soul-hint">Combine up to three terms with AND, OR and NOT.</Typography>
      )}
    </Box>
  )
}

function AdvancedSearch({ onOpenRecord, masters }) {
  const [field, setField] = useState('title')
  const [query, setQuery] = useState('')
  const [author, setAuthor] = useState('')
  const [subject, setSubject] = useState('')
  const [publisher, setPublisher] = useState('')
  const [material, setMaterial] = useState('')
  const [mode, setMode] = useState('contains')
  const [size, setSize] = useState(30)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)

  const search = async (event) => {
    event?.preventDefault?.()
    const terms = []
    if (query.trim()) terms.push({ field: apiField(field), q: query.trim() })
    if (author.trim()) terms.push({ field: 'author', q: author.trim() })
    if (subject.trim()) terms.push({ field: 'subject', q: subject.trim() })
    if (publisher.trim()) terms.push({ field: 'publisher', q: publisher.trim() })
    if (!terms.length) {
      setError('Please enter at least one search value.')
      return
    }
    setLoading(true)
    setError('')
    try {
      let results = null
      for (const term of terms) {
        const data = await api.catalog({
          q: term.q,
          field: term.field,
          limit: 100,
          material,
          exact: mode === 'exact',
        })
        const items = data.items || []
        results = results
          ? results.filter((item) => items.some((next) => next.RecID === item.RecID))
          : items
      }
      setRows((results || []).slice(0, size))
      setSearched(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box>
      <Box component="form" onSubmit={search}>
        <Box className="soul-panel">
          <Typography className="soul-panel-title">Search Criteria</Typography>
          <Box className="soul-form-grid">
            <FormControl size="small" fullWidth>
              <InputLabel>Primary Field</InputLabel>
              <Select label="Primary Field" value={field} onChange={(event) => setField(event.target.value)}>
                {SEARCH_FIELDS.filter((item) => item.value !== 'anywhere').map((item) => (
                  <MenuItem key={item.value} value={item.value}>
                    {item.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField size="small" label="Primary Term" value={query} onChange={(event) => setQuery(event.target.value)} />
            <TextField size="small" label="Author" value={author} onChange={(event) => setAuthor(event.target.value)} />
            <TextField size="small" label="Subject" value={subject} onChange={(event) => setSubject(event.target.value)} />
            <TextField size="small" label="Publisher" value={publisher} onChange={(event) => setPublisher(event.target.value)} />
            <FormControl size="small" fullWidth>
              <InputLabel>Material Type</InputLabel>
              <Select label="Material Type" value={material} onChange={(event) => setMaterial(event.target.value)}>
                <MenuItem value="">All material types</MenuItem>
                {(masters?.materials || []).map((item) => (
                  <MenuItem key={item.Code} value={item.Code}>
                    {item.Description}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl size="small" fullWidth>
              <InputLabel>Match</InputLabel>
              <Select label="Match" value={mode} onChange={(event) => setMode(event.target.value)}>
                <MenuItem value="contains">Contains</MenuItem>
                <MenuItem value="exact">Exact</MenuItem>
              </Select>
            </FormControl>
            <FormControl size="small" fullWidth>
              <InputLabel>Results</InputLabel>
              <Select label="Results" value={size} onChange={(event) => setSize(event.target.value)}>
                {[10, 30, 50, 100].map((item) => (
                  <MenuItem key={item} value={item}>
                    {item}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
          <Button type="submit" variant="contained" disabled={loading}>
            Show Result
          </Button>
          <Button
            variant="outlined"
            onClick={() => {
              setQuery('')
              setAuthor('')
              setSubject('')
              setPublisher('')
              setRows([])
              setSearched(false)
              setError('')
            }}
          >
            Reset
          </Button>
        </Box>
      </Box>
      <ErrorAlert error={error} />
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress size={26} />
        </Box>
      ) : searched ? (
        <>
          <Typography className="soul-hint" sx={{ mb: 1 }}>
            {rows.length} result(s) matched all supplied criteria.
          </Typography>
          {rows.map((row) => (
            <RecordCard key={row.RecID} record={row} onOpen={onOpenRecord} />
          ))}
        </>
      ) : (
        <Typography className="soul-hint">Supply one or more criteria to narrow the catalogue search.</Typography>
      )}
    </Box>
  )
}

function MemberOpac({ onOpenRecord, onSearchCatalogue, onMemberLoaded }) {
  const [code, setCode] = useState('')
  const [member, setMember] = useState(null)
  const [privTab, setPrivTab] = useState('issue')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const login = async (event) => {
    event?.preventDefault?.()
    const value = code.trim()
    if (!value) {
      setError('Please enter the member code or member ID.')
      return
    }
    setLoading(true)
    setError('')
    setMember(null)
    try {
      const data = await api.member(value)
      setMember(data)
      onMemberLoaded?.(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const privileges = Array.isArray(member?.privileges)
    ? member.privileges[0] || {}
    : member?.privileges || {}

  return (
    <Box>
      <Box component="form" className="soul-toolbar" onSubmit={login}>
        <SearchOutlinedIcon sx={{ color: 'text.secondary' }} />
        <TextField
          size="small"
          label="Member Code / Member ID"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          sx={{ minWidth: 260 }}
          autoFocus
        />
        <Button type="submit" variant="contained" sx={{ height: 38 }} disabled={loading}>
          {loading ? <CircularProgress size={18} color="inherit" /> : 'Login'}
        </Button>
        <Button variant="outlined" sx={{ height: 38 }} onClick={onSearchCatalogue}>
          Search Catalogue
        </Button>
      </Box>
      <ErrorAlert error={error} />
      {member ? (
        <>
          <Box className="soul-panel">
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <Typography className="soul-panel-title" sx={{ mb: 0, border: 0, flex: 1 }}>
                {member.name}
              </Typography>
              <StatusChip active={String(member.mem_status || '').toUpperCase() === 'A'} />
              <Chip size="small" label={`Member ${member.mem_cd}`} />
              <Chip size="small" color={Number(member.dueAmount) > 0 ? 'warning' : 'default'} label={`Due ${formatMoney(member.dueAmount)}`} />
            </Box>
            <InfoGrid
              columns={3}
              items={[
                { label: 'Member ID', value: member.mem_id },
                { label: 'Category', value: member.ctgry_desc },
                { label: 'Institute', value: member.mem_inst },
                { label: 'Department', value: member.Fclty_dept_dscr || member.mem_dept },
                { label: 'Designation', value: member.Branch_name || member.mem_degree },
                { label: 'Email', value: member.mem_email },
                { label: 'Phone', value: member.mem_prmntphone },
                { label: 'Valid Upto', value: formatDate(member.mem_effctupto) },
                { label: 'Fine Balance', value: formatMoney(member.mem_fine_amt) },
                { label: 'Security Deposit', value: formatMoney(member.mem_deposit) },
              ]}
            />
          </Box>
          <Box className="soul-panel" sx={{ mt: 1.5 }}>
            <Typography className="soul-panel-title">Privileges Details</Typography>
            <Tabs
              value={privTab}
              onChange={(_event, value) => setPrivTab(value)}
              variant="fullWidth"
              sx={{ minHeight: 34, borderBottom: '1px solid', borderBottomColor: 'divider' }}
            >
              <Tab value="issue" label="Issue" sx={{ minHeight: 34, py: 0.5 }} />
              <Tab value="privilege" label="Privilege" sx={{ minHeight: 34, py: 0.5 }} />
              <Tab value="reserve" label="Reserve" sx={{ minHeight: 34, py: 0.5 }} />
              <Tab value="bookbank" label="BookBank" sx={{ minHeight: 34, py: 0.5 }} />
            </Tabs>
            <Box sx={{ pt: 1.5 }}>
              {privTab === 'issue' ? (
                <InfoGrid
                  columns={4}
                  items={[
                    { label: 'Media', value: privileges.media },
                    { label: 'Max Allowed', value: privileges.max_allowed },
                    { label: 'Issue Period (Days)', value: privileges.iss_period },
                    { label: 'Currently Issued', value: privileges.currentIssued },
                  ]}
                />
              ) : null}
              {privTab === 'privilege' ? (
                <InfoGrid
                  columns={3}
                  items={[
                    { label: 'Media', value: privileges.media },
                    { label: 'Fine Charges / Day', value: formatMoney(privileges.fine_charges) },
                    { label: 'Current Due', value: formatMoney(member.dueAmount) },
                    { label: 'Phase 1 Period', value: privileges.fine_phase_1_prd },
                    { label: 'Phase 1 Charge', value: formatMoney(privileges.fine_phase_1_charge) },
                    { label: 'Phase 2 Period', value: privileges.fine_phase_2_prd },
                    { label: 'Phase 2 Charge', value: formatMoney(privileges.fine_phase_2_charge) },
                  ]}
                />
              ) : null}
              {privTab === 'reserve' ? (
                <InfoGrid
                  columns={4}
                  items={[
                    { label: 'Max Reserve', value: privileges.max_reserve },
                    { label: 'Reserve Period (Days)', value: privileges.res_period },
                    { label: 'Category', value: member.ctgry_desc },
                    { label: 'Member Type', value: member.mem_type },
                  ]}
                />
              ) : null}
              {privTab === 'bookbank' ? (
                <InfoGrid
                  columns={4}
                  items={[
                    { label: 'Book Bank Category', value: member.book_ctgry },
                    { label: 'Member Type', value: member.mem_type },
                    { label: 'Membership Amount', value: formatMoney(member.membership_amt) },
                    { label: 'Status', value: member.statusLabel || member.mem_status },
                  ]}
                />
              ) : null}
            </Box>
          </Box>
          <Typography className="soul-panel-title" sx={{ mt: 1.5 }}>
            Items Currently Issued
          </Typography>
          <SimpleTable
            maxHeight="28vh"
            rows={member.issues || []}
            rowKey={(row) => `${row.acc_no}-${row.iss_dt}`}
            columns={[
              { key: 'acc_no', label: 'Accession No', width: 110 },
              { key: 'title', label: 'Title', render: (row) => dash(row.title), maxWidth: 330 },
              { key: 'iss_dt', label: 'Issued', render: (row) => formatDate(row.iss_dt) },
              { key: 'due_dt', label: 'Due', render: (row) => formatDate(row.due_dt) },
              { key: 'Status', label: 'Status' },
            ]}
            empty="No items are currently issued."
          />
          <Typography className="soul-panel-title" sx={{ mt: 1.5 }}>
            Reservations
          </Typography>
          <SimpleTable
            maxHeight="22vh"
            rows={member.reservations || []}
            rowKey={(row) => `${row.record_no}-${row.sr_no}`}
            columns={[
              { key: 'record_no', label: 'Record No', width: 120 },
              { key: 'resv_dt', label: 'Reserved', render: (row) => formatDate(row.resv_dt) },
              { key: 'hold_dt', label: 'Hold Date', render: (row) => formatDate(row.hold_dt) },
              { key: 'sr_no', label: 'Serial', align: 'right' },
            ]}
            empty="No reservations."
          />
        </>
      ) : (
        <Alert severity="info">
          Member login opens the member profile, current loans and reservations. Use the member code
          printed on the library card, or the Member ID.
        </Alert>
      )}
    </Box>
  )
}
