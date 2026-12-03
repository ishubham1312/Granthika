import React, { useEffect, useState } from 'react'
import { Alert, Box, Button, TextField, Typography } from '@mui/material'
import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined'
import { api } from '../api'
import { dash, formatDate, formatMoney } from '../utils'
import { ErrorAlert, Pager, SimpleTable, SuccessAlert } from '../components/common'

export function MarcTitlePanel({ TitleEditorComponent }) {
  const [query, setQuery] = useState('')
  const [applied, setApplied] = useState('')
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [detail, setDetail] = useState(null)
  const [editor, setEditor] = useState({ open: false, recId: '' })

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api
      .serialTitles({ q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return
        setRows(data.items || [])
        setTotal(data.total || 0)
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [applied, page])

  const select = (row) => {
    setSelected(row)
    setDetail(null)
    api.serialTitle(row.s_recid).then(setDetail).catch(() => {})
  }

  const tags = detail
    ? [
        { tag: 'LDR', ind: ' ', data: 'nam a22 4a 4500' },
        { tag: '022', ind: '  ', data: `$a ${dash(detail.s_issn)}` },
        { tag: '041', ind: '  ', data: `$a ${dash(detail.s_lan_cd)}` },
        { tag: '210', ind: '  ', data: `$a ${dash(detail.s_abr_title)}` },
        { tag: '245', ind: '10', data: `$a ${dash(detail.s_title)}` },
        {
          tag: '260',
          ind: '  ',
          data: `$a ${dash(detail.s_pub_city)} $b ${dash(detail.s_pub_cd)} $c ${formatDate(detail.s_first_year)}`,
        },
        { tag: '310', ind: '  ', data: `$a ${dash(detail.frequency)}` },
        { tag: '362', ind: '  ', data: `$a ${formatDate(detail.s_first_year)}` },
        { tag: '650', ind: ' 0', data: `$a ${dash(detail.s_class_cd)}` },
        { tag: '852', ind: '  ', data: `$a ${dash(detail.s_location)}` },
        { tag: '856', ind: '40', data: `$u ${dash(detail.s_url)}` },
      ]
    : []

  return (
    <Box>
      <Box
        component="form"
        className="soul-toolbar"
        onSubmit={(event) => {
          event.preventDefault()
          setPage(1)
          setApplied(query.trim())
        }}
      >
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Journal title, ISSN or record ID"
          sx={{ minWidth: 340, flex: '1 1 340px', maxWidth: 520 }}
          InputProps={{ startAdornment: <AddOutlinedIcon fontSize="small" sx={{ mr: 1, color: 'text.disabled' }} /> }}
        />
        <Button type="submit" variant="contained" sx={{ height: 38 }}>
          Search
        </Button>
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setEditor({ open: true, recId: '' })}
        >
          New MARC Record
        </Button>
        <Typography className="result-count">{total} serial title(s)</Typography>
      </Box>
      <ErrorAlert error={error} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.1fr 1fr' }, gap: 1.5 }}>
        <SimpleTable
          loading={loading}
          rows={rows}
          rowKey="s_recid"
          onRowClick={select}
          columns={[
            { key: 's_recid', label: 'Rec ID', width: 85 },
            { key: 's_title', label: 'Journal Title', maxWidth: 330, render: (row) => dash(row.s_title) },
            { key: 's_issn', label: 'ISSN', render: (row) => dash(row.s_issn) },
            { key: 'frequency', label: 'Frequency', render: (row) => dash(row.frequency) },
            { key: 's_status', label: 'Status', width: 80 },
          ]}
          empty="No serial titles found."
        />
        <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper', minHeight: 240 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              px: 1.5,
              py: 1,
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
            }}
          >
            <Typography sx={{ fontWeight: 600 }}>
              MARC21 Record {selected ? `— ${selected.s_recid}` : ''}
            </Typography>
            {selected ? (
              <Button
                size="small"
                variant="outlined"
                startIcon={<AddOutlinedIcon />}
                sx={{ ml: 'auto', color: 'primary.contrastText', borderColor: 'currentColor' }}
                onClick={() => setEditor({ open: true, recId: selected.s_recid })}
              >
                Edit
              </Button>
            ) : null}
          </Box>
          {selected ? (
            <>
              <Typography variant="subtitle2" sx={{ px: 1.5, pt: 1.2 }}>
                {dash(detail?.s_title || selected.s_title)}
              </Typography>
              <SimpleTable
                rows={tags}
                rowKey="tag"
                dense
                columns={[
                  { key: 'tag', label: 'Tag', width: 60 },
                  { key: 'ind', label: 'Ind', width: 50 },
                  {
                    key: 'data',
                    label: 'Data',
                    render: (row) => (
                      <span style={{ fontFamily: 'Consolas, monospace', fontSize: 12 }}>{row.data}</span>
                    ),
                  },
                ]}
                empty="Loading MARC record…"
              />
            </>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
              Select a serial title to view its MARC21 fields. Records are edited with the same
              serial-title editor used by Title Entry and Title Update.
            </Typography>
          )}
        </Box>
      </Box>
      <Pager page={page} size={100} total={total} onChange={setPage} disabled={loading} />
      <TitleEditorComponent
        open={editor.open}
        recId={editor.recId}
        onClose={() => setEditor({ open: false, recId: '' })}
        onSaved={() => {
          setEditor({ open: false, recId: '' })
          if (selected) api.serialTitle(selected.s_recid).then(setDetail).catch(() => {})
        }}
      />
    </Box>
  )
}

export function TitleEntryPanel({ TitleEditorComponent }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [editor, setEditor] = useState({ open: false, recId: '' })
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api
      .serialTitles({ page: 1, size: 25 })
      .then((data) => active && setRows(data.items || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [reloadKey])

  return (
    <Box>
      <Box className="soul-toolbar">
        <Typography variant="subtitle1" sx={{ fontWeight: 600, mr: 1 }}>
          Serial Title Entry
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Create a new journal, magazine or newspaper title.
        </Typography>
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          sx={{ ml: 'auto', height: 38 }}
          onClick={() => setEditor({ open: true, recId: '' })}
        >
          New Title
        </Button>
      </Box>
      <SuccessAlert message={message} />
      <ErrorAlert error={error} />
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="s_recid"
        onRowClick={(row) => setEditor({ open: true, recId: row.s_recid })}
        columns={[
          { key: 's_recid', label: 'Rec ID', width: 85 },
          { key: 's_title', label: 'Journal Title', maxWidth: 380, render: (row) => dash(row.s_title) },
          { key: 's_issn', label: 'ISSN', render: (row) => dash(row.s_issn) },
          { key: 'frequency', label: 'Frequency', render: (row) => dash(row.frequency) },
          { key: 's_price', label: 'Price', align: 'right', render: (row) => formatMoney(row.s_price) },
        ]}
        empty="No serial titles found."
      />
      <TitleEditorComponent
        open={editor.open}
        recId={editor.recId}
        onClose={() => setEditor({ open: false, recId: '' })}
        onSaved={(text) => {
          setMessage(text)
          setReloadKey((value) => value + 1)
        }}
      />
    </Box>
  )
}

export function ArticleIndexPanel() {
  const [query, setQuery] = useState('')
  const [applied, setApplied] = useState('')
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api
      .serialCheckin({ q: applied, page: 1, size: 200 })
      .then((data) => {
        if (!active) return
        setRows(data.items || [])
        setTotal(data.total || 0)
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [applied])

  return (
    <Box>
      <Alert severity="info" sx={{ mb: 1.5 }}>
        Article indexing works from the received issues of a title. Search for a journal title or
        record ID, then use the issue that contains the article you want to index.
      </Alert>
      <Box
        component="form"
        className="soul-toolbar"
        onSubmit={(event) => {
          event.preventDefault()
          setApplied(query.trim())
        }}
      >
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Journal title, record ID, volume or issue"
          sx={{ minWidth: 340, flex: '1 1 340px', maxWidth: 540 }}
          InputProps={{ startAdornment: <AddOutlinedIcon fontSize="small" sx={{ mr: 1, color: 'text.disabled' }} /> }}
        />
        <Button type="submit" variant="contained" sx={{ height: 38 }}>
          Search
        </Button>
        <Typography className="result-count">{total} issue(s)</Typography>
      </Box>
      <ErrorAlert error={error} />
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row, index) => `${row.s_s_srno ?? ''}-${row.s_s_recid ?? ''}-${index}`}
        columns={[
          { key: 's_s_recid', label: 'Rec ID', width: 85 },
          { key: 's_title', label: 'Journal Title', maxWidth: 320, render: (row) => dash(row.s_title) },
          { key: 's_s_vol', label: 'Volume', render: (row) => dash(row.s_s_vol) },
          { key: 's_s_iss', label: 'Issue', render: (row) => dash(row.s_s_iss) },
          { key: 's_s_exp_dt', label: 'Expected', render: (row) => formatDate(row.s_s_exp_dt) },
          { key: 's_s_rcpt_dt', label: 'Received', render: (row) => formatDate(row.s_s_rcpt_dt) },
          { key: 's_s_status', label: 'Status' },
          { key: 's_s_remark', label: 'Remark', maxWidth: 220, render: (row) => dash(row.s_s_remark) },
        ]}
        empty="No issues found for article indexing."
      />
    </Box>
  )
}

export function SerialTitleReports() {
  const [report, setReport] = useState('title')
  const [titles, setTitles] = useState([])
  const [holdings, setHoldings] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([api.serialTitles({ page: 1, size: 500 }), api.serialHoldings()])
      .then(([titleData, holdingData]) => {
        if (!active) return
        setTitles(titleData.items || [])
        setHoldings(holdingData.items || [])
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  return (
    <Box>
      <Box className="soul-toolbar">
        <Button
          variant={report === 'title' ? 'contained' : 'outlined'}
          onClick={() => setReport('title')}
        >
          Title Report
        </Button>
        <Button
          variant={report === 'holdings' ? 'contained' : 'outlined'}
          onClick={() => setReport('holdings')}
        >
          Title Holding Report
        </Button>
        <Button sx={{ ml: 'auto' }} onClick={() => window.print()}>
          Print
        </Button>
        <Typography className="result-count">
          {report === 'title' ? `${titles.length} title(s)` : `${holdings.length} holding(s)`}
        </Typography>
      </Box>
      <ErrorAlert error={error} />
      {report === 'title' ? (
        <SimpleTable
          loading={loading}
          rows={titles}
          rowKey="s_recid"
          columns={[
            { key: 's_recid', label: 'Rec ID', width: 85 },
            { key: 's_title', label: 'Journal Title', maxWidth: 380, render: (row) => dash(row.s_title) },
            { key: 's_issn', label: 'ISSN', render: (row) => dash(row.s_issn) },
            { key: 'frequency', label: 'Frequency', render: (row) => dash(row.frequency) },
            { key: 's_status', label: 'Status' },
            { key: 's_price', label: 'Price', align: 'right', render: (row) => formatMoney(row.s_price) },
            { key: 's_currency', label: 'Currency' },
          ]}
          empty="No serial titles found."
        />
      ) : (
        <SimpleTable
          loading={loading}
          rows={holdings}
          rowKey="s_recid"
          columns={[
            { key: 's_recid', label: 'Rec ID', width: 85 },
            { key: 's_title', label: 'Journal Title', maxWidth: 380, render: (row) => dash(row.s_title) },
            { key: 's_issn', label: 'ISSN', render: (row) => dash(row.s_issn) },
            { key: 's_available', label: 'Available', align: 'right', render: (row) => dash(row.s_available) },
            { key: 's_missing', label: 'Missing', align: 'right', render: (row) => dash(row.s_missing) },
            { key: 's_hasdetail', label: 'Held', maxWidth: 260, render: (row) => dash(row.s_hasdetail) },
            { key: 's_remark', label: 'Remark', maxWidth: 220, render: (row) => dash(row.s_remark) },
          ]}
          empty="No holdings recorded."
        />
      )}
    </Box>
  )
}
