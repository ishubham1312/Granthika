import React, { useEffect, useMemo, useRef, useState } from 'react'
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
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined'
import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined'
import UploadOutlinedIcon from '@mui/icons-material/UploadOutlined'
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined'
import { api } from '../api'
import { dash, formatDate, formatDateTime, formatMoney, formatNumber } from '../utils'
import { BookEditor } from './BookEditor'
import {
  EditorDialog,
  EditorSection,
  ErrorAlert,
  FieldGrid,
  FormsPanel,
  InfoGrid,
  Pager,
  SimpleTable,
  SoulModule,
  SuccessAlert,
} from '../components/common'

const CATALOG_SECTIONS = [
  { value: 'cataloguing', label: 'Cataloguing' },
  { value: 'importexport', label: 'Import/Export' },
  { value: 'userservices', label: 'User Services' },
  { value: 'reports', label: 'Reports' },
]

const CATALOG_SUBTABS = {
  cataloguing: [
    { value: 'inprocess', label: 'Title(s) In-Process' },
    { value: 'book', label: 'Book' },
    { value: 'theses', label: 'Theses' },
    { value: 'dataop', label: 'Data Operation' },
  ],
  importexport: [
    { value: 'import', label: 'Import MARC to SOUL' },
    { value: 'export', label: 'Export to MARC' },
    { value: 'ccf', label: 'CCF To MARC' },
    { value: 'marcxml', label: 'MARCXML to SOUL' },
    { value: 'addacc', label: 'Add Acc No to Imported Data' },
  ],
  userservices: [
    { value: 'cas', label: 'Current Awareness' },
    { value: 'bibservice', label: 'Bibliographic Service' },
  ],
  reports: [
    { value: 'basic', label: 'Basic' },
    { value: 'advance', label: 'Advance' },
    { value: 'spine', label: 'Spine Label' },
    { value: 'bookcard', label: 'Book Card' },
    { value: 'catcard', label: 'Catalogue Card' },
    { value: 'register', label: 'Accession Register' },
  ],
}

const SEARCH_FIELDS = [
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
  { value: 'isbn', label: 'ISBN / ISSN' },
  { value: 'subject', label: 'Subject' },
  { value: 'publisher', label: 'Publisher' },
  { value: 'accession', label: 'Accession No' },
]

const MATERIALS = [
  { value: '020', label: 'Textual Documents' },
  { value: '021', label: 'Thesis' },
  { value: '022', label: 'Journal' },
  { value: '023', label: 'Map' },
  { value: '024', label: 'Audio' },
  { value: '025', label: 'Video' },
  { value: '026', label: 'CD-ROM' },
]

const STATUSES = [
  { value: 'AV', label: 'Available' },
  { value: 'AR', label: 'Available (Reference)' },
  { value: 'IS', label: 'Issued' },
  { value: 'LO', label: 'Lost' },
  { value: 'DM', label: 'Damaged' },
  { value: 'WD', label: 'Withdrawn' },
]

const EMPTY_COPY = {
  accNo: '',
  status: 'AV',
  material: '020',
  callNo: '',
  bookNo: '',
  library: '',
  institution: '',
  collection: '',
  other: '',
  price: '',
  dateAcquired: '',
  supplier: '',
  invoiceNo: '',
  invoiceDate: '',
  budget: '',
  department: '',
  issueRestricted: '',
}

function clean(value) {
  return value === null || value === undefined ? '' : String(value)
}

function fieldValue(fields, tag, sub = 'a') {
  const row = fields.find((item) => item.tag === tag && clean(item.subfield) === sub)
  return row ? clean(row.value) : ''
}

function setFieldValue(fields, tag, sub, value, ind = '') {
  const index = fields.findIndex((item) => item.tag === tag && clean(item.subfield) === sub)
  if (index === -1) {
    if (!value) return fields
    return [...fields, { tag, ind, subfield: sub, value }]
  }
  return fields.map((item, rowIndex) => (rowIndex === index ? { ...item, value } : item))
}

function setSubfieldValue(fields, tag, sub, value, ind = '') {
  return setFieldValue(fields, tag, sub, value, ind)
}

function normalizeFields(rows) {
  return (rows || []).map((row, index) => ({
    key: `${row.Tag || row.tag || ''}-${row.SbFld || row.subfield || ''}-${index}`,
    tag: clean(row.Tag || row.tag),
    ind: clean(row.Ind || row.ind),
    subfield: clean(row.SbFld ?? row.subfield),
    value: clean(row.FValue || row.value),
  }))
}

function payloadFields(fields) {
  return fields
    .filter((row) => row.tag && (row.value || row.delete))
    .map((row) => ({
      tag: clean(row.tag),
      ind: clean(row.ind),
      subfield: clean(row.subfield),
      value: row.delete ? null : row.value,
      delete: Boolean(row.delete),
    }))
}

function copyFromRow(copy) {
  if (!copy) return { ...EMPTY_COPY }
  return {
    ...EMPTY_COPY,
    accNo: clean(copy.acc_no || copy.p852),
    status: clean(copy.Status) || 'AV',
    material: clean(copy.Material) || '020',
    callNo: clean(copy.k852),
    bookNo: clean(copy.m852),
    library: clean(copy.b852),
    institution: clean(copy.a852),
    collection: clean(copy.c852),
    other: clean(copy.f852),
    price: clean(copy.Price),
    dateAcquired: clean(copy.DateofAcq).slice(0, 10),
    supplier: clean(copy.Supplier),
    invoiceNo: clean(copy.InvoiceNo),
    invoiceDate: clean(copy.InvoiceDate).slice(0, 10),
    budget: clean(copy.Budget),
    department: clean(copy.Department),
    issueRestricted: clean(copy.IssueRestricted),
  }
}

function recordTitle(fields) {
  return fieldValue(fields, '245', 'a')
}

function MarcTable({ fields, setFields }) {
  const update = (index, key, value) => {
    setFields((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)))
  }
  const remove = (index) => setFields((current) => current.filter((_, rowIndex) => rowIndex !== index))
  const add = () => {
    const max = fields.reduce((value, row) => Math.max(value, Number(row.tag) || 0), 0)
    setFields((current) => [
      ...current,
      { tag: String(Math.min(999, max + 1)).padStart(3, '0'), ind: '', subfield: 'a', value: '' },
    ])
  }
  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
        <Button size="small" startIcon={<AddOutlinedIcon />} onClick={add}>
          Add MARC Field
        </Button>
      </Box>
      <Box className="soul-panel" sx={{ maxHeight: '38vh', overflow: 'auto', p: 1 }}>
        {fields.map((row, index) => (
          <Box className="marc-row" key={index}>
            <TextField
              size="small"
              value={row.tag}
              placeholder="Tag"
              onChange={(event) => update(index, 'tag', event.target.value)}
            />
            <TextField
              size="small"
              value={row.ind}
              placeholder="Ind"
              onChange={(event) => update(index, 'ind', event.target.value)}
            />
            <TextField
              size="small"
              value={row.subfield}
              placeholder="$"
              onChange={(event) => update(index, 'subfield', event.target.value)}
            />
            <TextField
              size="small"
              value={row.value}
              onChange={(event) => update(index, 'value', event.target.value)}
            />
            <IconButton size="small" color="error" onClick={() => remove(index)}>
              <CloseOutlinedIcon fontSize="small" />
            </IconButton>
          </Box>
        ))}
        {fields.length === 0 ? (
          <Typography className="soul-hint" sx={{ p: 2 }}>
            No MARC fields yet. Use New to start a blank record.
          </Typography>
        ) : null}
      </Box>
    </Box>
  )
}

export function CatalogRecordEditor({ defaultMaterial = '020', modeLabel = 'Book', initialRecId = null, onSaved }) {
  const [recId, setRecId] = useState(null)
  const [mode, setMode] = useState('new')
  const [fields, setFields] = useState([])
  const [copy, setCopy] = useState({ ...EMPTY_COPY, material: defaultMaterial })
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [lookup, setLookup] = useState('')
  const [showMarc, setShowMarc] = useState(false)

  const load = async (reference, nextMode = 'edit') => {
    const raw = String(reference ?? '').trim()
    if (!raw) return
    setLoading(true)
    setError('')
    setSuccess('')
    try {
      // Resolve accession/record and fetch the full record in one request.
      const data = await api.catalogLookup(raw)
      const resolvedId = raw
      const accessionNo = data.accessionNo || ''
      const finalId = Number(data.recId ?? resolvedId)
      // When the lookup was an accession number, focus that copy rather than
      // whichever copy happens to sort first for the record.
      const copies = data.copies || []
      const selectedCopy = accessionNo
        ? copies.find((item) => clean(item.acc_no) === accessionNo) || copies[0]
        : copies[0]
      setRecId(finalId)
      setMode(nextMode)
      setFields(normalizeFields(data.fields))
      setCopy(copyFromRow(selectedCopy))
      setLookup('')
      if (accessionNo) {
        setSuccess(`Loaded record ${finalId} from accession ${accessionNo}.`)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const startNew = async () => {
    setLoading(true)
    setError('')
    setSuccess('')
    try {
      const data = await api.catalogNextId()
      setRecId(data.recId)
      setMode('new')
      setFields([
        { tag: 'LDR', ind: '', subfield: '', value: '' },
        { tag: '008', ind: '', subfield: '', value: '' },
      ])
      setCopy({ ...EMPTY_COPY, material: defaultMaterial, dateAcquired: new Date().toISOString().slice(0, 10) })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialRecId) load(initialRecId)
    else startNew()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultMaterial, initialRecId])

  const navigate = async (direction) => {
    if (!recId && direction !== 'first' && direction !== 'last') {
      await startNew()
      return
    }
    setError('')
    try {
      const data = await api.catalogNav({ rec_id: recId || 0, direction })
      if (!data.recId) {
        setError('No further record exists in that direction.')
        return
      }
      await load(data.recId)
    } catch (err) {
      setError(err.message)
    }
  }

  const save = async () => {
    setError('')
    setSuccess('')
    if (!fieldValue(fields, '245', 'a').trim()) {
      setError('Please enter the title in MARC 245 $a.')
      return
    }
    setBusy(true)
    try {
      const payload = { fields: payloadFields(fields) }
      if (copy.accNo.trim()) payload.copy = { ...copy }
      if (mode === 'new') {
        const data = await api.createRecord(payload)
        setRecId(Number(data.RecID))
        setMode('edit')
        setFields(normalizeFields(data.fields))
        setCopy(copyFromRow(data.copies?.[0]))
        setSuccess(`Record ${data.RecID} saved successfully.`)
      } else {
        const data = await api.updateRecord(recId, payload)
        setFields(normalizeFields(data.fields))
        setCopy(copyFromRow(data.copies?.[0] || copy))
        setSuccess(`Record ${recId} updated successfully.`)
      }
      onSaved?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!recId || mode === 'new') return
    if (!window.confirm(`Delete bibliographic record ${recId}? Accession copies must be removed first.`)) return
    setBusy(true)
    setError('')
    try {
      await api.deleteRecord(recId)
      await startNew()
      setSuccess(`Record ${recId} deleted.`)
      onSaved?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const set = (tag, sub) => (event) => setFields((current) => setSubfieldValue(current, tag, sub, event.target.value))
  const setCopyField = (key) => (event) => setCopy((current) => ({ ...current, [key]: event.target.value }))

  return (
    <Box>
      <Box className="record-browser-bar">
        <Chip size="small" color={mode === 'new' ? 'warning' : 'primary'} label={mode === 'new' ? 'NEW RECORD' : `EDIT ${recId}`} />
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Record ID / Acc. No</Typography>
        <TextField
          size="small"
          value={lookup}
          onChange={(event) => setLookup(event.target.value)}
          placeholder={recId ? String(recId) : 'Record ID or accession'}
          sx={{ width: 190 }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') load(lookup || recId)
          }}
        />
        <Button size="small" variant="outlined" onClick={() => load(lookup || recId)} disabled={loading}>
          Open
        </Button>
        <Divider orientation="vertical" flexItem />
        <Button size="small" onClick={startNew}>
          New
        </Button>
        <Button
          size="small"
          disabled={loading || busy || (!lookup.trim() && (!recId || mode === 'new'))}
          onClick={() => load(lookup || recId)}
        >
          Edit
        </Button>
        <Button size="small" variant="contained" onClick={save} disabled={busy}>
          {busy ? <CircularProgress size={16} color="inherit" /> : 'Save'}
        </Button>
        <Button size="small" onClick={() => navigate('first')}>
          First
        </Button>
        <Button size="small" onClick={() => navigate('prev')}>
          Previous
        </Button>
        <Button size="small" onClick={() => navigate('next')}>
          Next
        </Button>
        <Button size="small" onClick={() => navigate('last')}>
          Last
        </Button>
        <Button size="small" color="error" disabled={!recId || mode === 'new'} onClick={remove}>
          Delete
        </Button>
        <FormControlLabel
          sx={{ ml: 'auto' }}
          control={<Switch size="small" checked={showMarc} onChange={(event) => setShowMarc(event.target.checked)} />}
          label={<Typography sx={{ fontSize: 12 }}>MARC View</Typography>}
        />
      </Box>
      <ErrorAlert error={error} />
      <SuccessAlert message={success} />

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}>
          <CircularProgress size={30} />
        </Box>
      ) : (
        <>
          {showMarc ? (
            <MarcTable fields={fields} setFields={setFields} />
          ) : (
            <>
              <EditorSection title="Main Entry / Optional Entry">
                <FieldGrid columns={4}>
                  <TextField
                    size="small"
                    label="100 Personal Name"
                    value={fieldValue(fields, '100', 'a')}
                    onChange={set('100', 'a')}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <TextField size="small" label="110 Corporate Name" value={fieldValue(fields, '110', 'a')} onChange={set('110', 'a')} />
                  <TextField size="small" label="111 Meeting Name" value={fieldValue(fields, '111', 'a')} onChange={set('111', 'a')} />
                  <TextField size="small" label="130 Uniform Title" value={fieldValue(fields, '130', 'a')} onChange={set('130', 'a')} />
                </FieldGrid>
                <FieldGrid columns={2}>
                  <TextField size="small" label="Leader (LDR)" value={fieldValue(fields, 'LDR', '')} onChange={set('LDR', '')} />
                  <TextField size="small" label="Fixed Field (008)" value={fieldValue(fields, '008', '')} onChange={set('008', '')} />
                </FieldGrid>
              </EditorSection>

              <EditorSection title="Title Statement — 245">
                <FieldGrid columns={2}>
                  <TextField size="small" label="Title $a" required value={fieldValue(fields, '245', 'a')} onChange={set('245', 'a')} />
                  <TextField size="small" label="Remainder of title $b" value={fieldValue(fields, '245', 'b')} onChange={set('245', 'b')} />
                  <TextField size="small" label="Statement of responsibility $c" value={fieldValue(fields, '245', 'c')} onChange={set('245', 'c')} />
                  <TextField size="small" label="ISBN 020 $a" value={fieldValue(fields, '020', 'a')} onChange={set('020', 'a')} />
                  <TextField size="small" label="ISSN 022 $a" value={fieldValue(fields, '022', 'a')} onChange={set('022', 'a')} />
                  <TextField size="small" label="Edition 250 $a" value={fieldValue(fields, '250', 'a')} onChange={set('250', 'a')} />
                </FieldGrid>
              </EditorSection>

              <EditorSection title="Publisher — 260">
                <FieldGrid columns={3}>
                  <TextField size="small" label="Place $a" value={fieldValue(fields, '260', 'a')} onChange={set('260', 'a')} />
                  <TextField size="small" label="Publisher $b" value={fieldValue(fields, '260', 'b')} onChange={set('260', 'b')} />
                  <TextField size="small" label="Year $c" value={fieldValue(fields, '260', 'c')} onChange={set('260', 'c')} />
                </FieldGrid>
              </EditorSection>

              <EditorSection title="Physical Description — 300">
                <FieldGrid columns={3}>
                  <TextField size="small" label="Pages / extent $a" value={fieldValue(fields, '300', 'a')} onChange={set('300', 'a')} />
                  <TextField size="small" label="Other details $b" value={fieldValue(fields, '300', 'b')} onChange={set('300', 'b')} />
                  <TextField size="small" label="Size $c" value={fieldValue(fields, '300', 'c')} onChange={set('300', 'c')} />
                </FieldGrid>
              </EditorSection>

              <EditorSection title="Series / Notes / Subject">
                <FieldGrid columns={3}>
                  <TextField size="small" label="Series 490 $a" value={fieldValue(fields, '490', 'a')} onChange={set('490', 'a')} />
                  <TextField size="small" label="Subject 650 $a" value={fieldValue(fields, '650', 'a')} onChange={set('650', 'a')} />
                  <TextField size="small" label="Call No 082 $a" value={fieldValue(fields, '082', 'a')} onChange={set('082', 'a')} />
                  <TextField size="small" label="General Note 500 $a" value={fieldValue(fields, '500', 'a')} onChange={set('500', 'a')} />
                  <TextField size="small" label="Added Author 700 $a" value={fieldValue(fields, '700', 'a')} onChange={set('700', 'a')} />
                  <TextField size="small" label="Language 041 $a" value={fieldValue(fields, '041', 'a')} onChange={set('041', 'a')} />
                </FieldGrid>
              </EditorSection>

              <EditorSection
                title="Accession Copy — 852 Location"
                hint="An accession number is required to attach a copy to this title."
              >
                <FieldGrid columns={4}>
                  <TextField size="small" label="Accession No" value={copy.accNo} onChange={setCopyField('accNo')} />
                  <FormControl size="small" fullWidth>
                    <InputLabel>Status</InputLabel>
                    <Select label="Status" value={copy.status} onChange={setCopyField('status')}>
                      {STATUSES.map((item) => (
                        <MenuItem key={item.value} value={item.value}>
                          {item.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl size="small" fullWidth>
                    <InputLabel>Material</InputLabel>
                    <Select label="Material" value={copy.material} onChange={setCopyField('material')}>
                      {MATERIALS.map((item) => (
                        <MenuItem key={item.value} value={item.value}>
                          {item.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <TextField size="small" label="Call No (k852)" value={copy.callNo} onChange={setCopyField('callNo')} />
                  <TextField size="small" label="Book No (m852)" value={copy.bookNo} onChange={setCopyField('bookNo')} />
                  <TextField size="small" label="Library (b852)" value={copy.library} onChange={setCopyField('library')} />
                  <TextField size="small" label="Institution (a852)" value={copy.institution} onChange={setCopyField('institution')} />
                  <TextField size="small" label="Collection (c852)" value={copy.collection} onChange={setCopyField('collection')} />
                  <TextField size="small" label="Other (f852)" value={copy.other} onChange={setCopyField('other')} />
                  <TextField size="small" label="Price" value={copy.price} onChange={setCopyField('price')} />
                  <TextField size="small" type="date" label="Date of Acquisition" InputLabelProps={{ shrink: true }} value={copy.dateAcquired} onChange={setCopyField('dateAcquired')} />
                  <TextField size="small" label="Supplier" value={copy.supplier} onChange={setCopyField('supplier')} />
                  <TextField size="small" label="Invoice No" value={copy.invoiceNo} onChange={setCopyField('invoiceNo')} />
                  <TextField size="small" type="date" label="Invoice Date" InputLabelProps={{ shrink: true }} value={copy.invoiceDate} onChange={setCopyField('invoiceDate')} />
                  <TextField size="small" label="Budget" value={copy.budget} onChange={setCopyField('budget')} />
                  <TextField size="small" label="Department" value={copy.department} onChange={setCopyField('department')} />
                  <TextField size="small" label="Issue Restricted" value={copy.issueRestricted} onChange={setCopyField('issueRestricted')} />
                </FieldGrid>
              </EditorSection>

              <Typography className="soul-hint">
                {modeLabel} record {recId || '(new)'} · Last saved data is loaded from Biblidetails and Location.
              </Typography>
            </>
          )}
        </>
      )}
    </Box>
  )
}

function InProcessPanel({ onOpen }) {
  const [title, setTitle] = useState('')
  const [accNo, setAccNo] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)

  const search = async (event) => {
    event?.preventDefault?.()
    setLoading(true)
    setError('')
    try {
      const data = await api.catalogInProcess({
        title: title.trim(),
        acc_no: accNo.trim(),
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        limit: 250,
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
        <TextField size="small" label="Title contains" value={title} onChange={(event) => setTitle(event.target.value)} sx={{ flex: '1 1 220px' }} />
        <TextField size="small" label="Accession No" value={accNo} onChange={(event) => setAccNo(event.target.value)} sx={{ width: 160 }} />
        <TextField size="small" type="date" label="From" InputLabelProps={{ shrink: true }} value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
        <TextField size="small" type="date" label="To" InputLabelProps={{ shrink: true }} value={toDate} onChange={(event) => setToDate(event.target.value)} />
        <Button type="submit" variant="contained" startIcon={<AddOutlinedIcon />} disabled={loading}>
          Search
        </Button>
        <Button variant="outlined" onClick={() => { setTitle(''); setAccNo(''); setFromDate(''); setToDate(''); setRows([]); setSearched(false) }}>
          Reset
        </Button>
        {searched ? <Typography className="result-count">{rows.length} title(s)</Typography> : null}
      </Box>
      <ErrorAlert error={error} />
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="RecID"
        onRowClick={(row) => onOpen(row.RecID)}
        columns={[
          { key: 'RecID', label: 'Rec ID', width: 80 },
          { key: 'title', label: 'Title', render: (row) => dash(row.title), maxWidth: 380 },
          { key: 'author', label: 'Author', render: (row) => dash(row.author), maxWidth: 180 },
          { key: 'accNos', label: 'Accession No(s)', render: (row) => (row.accNos || []).join(', ') || dash(row.acc_no) },
          { key: 'copies', label: 'Copies', align: 'right' },
          { key: 'DateofAcq', label: 'Acquired', render: (row) => formatDate(row.DateofAcq) },
          { key: 'status_dscr', label: 'Status' },
        ]}
        empty={searched ? 'No titles matched the search.' : 'Enter a title or accession number and search.'}
      />
      <Typography className="soul-hint" sx={{ mt: 1 }}>
        Click a title to load it in the bibliographic editor.
      </Typography>
    </Box>
  )
}

function DataOperationPanel() {
  const [kind, setKind] = useState('bibli')
  const [templates, setTemplates] = useState([])
  const [selected, setSelected] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [entry, setEntry] = useState(null)
  const [fields, setFields] = useState([])
  const [values, setValues] = useState({})

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setEntry(null)
    setFields([])
    setValues({})
    api
      .catalogDataOperationTemplates(kind)
      .then((data) => {
        if (!active) return
        const items = data.items || []
        setTemplates(items)
        setSelected(items[0] ? String(items[0].TemplateID) : '')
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
  }, [kind])

  const launch = async () => {
    setError('')
    const template = templates.find((item) => String(item.TemplateID) === String(selected))
    if (!template) {
      setError('Please select a template.')
      return
    }
    setLoading(true)
    try {
      const data = await api.catalogDataOperationFields(kind, template.TemplateID)
      setFields(data.items || [])
      setValues({})
      setEntry({ kind, template })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (entry) {
    const isAuthority = entry.kind === 'authority'
    return (
      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1, flexWrap: 'wrap' }}>
          <Button
            size="small"
            variant="outlined"
            onClick={() => {
              setEntry(null)
              setFields([])
              setValues({})
            }}
          >
            Change Template
          </Button>
          <Typography className="soul-panel-title" sx={{ mb: 0 }}>
            Catalogue -&gt; Cataloguing Process -&gt; Data Operation -&gt;{' '}
            {isAuthority ? 'Authority Template' : 'Bibliographic Template'}
          </Typography>
        </Box>
        <ErrorAlert error={error} />
        <Box className="soul-panel">
          <Box sx={{ maxHeight: 380, overflow: 'auto', border: '1px solid', borderColor: 'divider' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 90 }}>Tag</TableCell>
                  <TableCell sx={{ width: 90 }}>Subfield</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell sx={{ width: 280 }}>User Value</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {fields.map((field) => {
                  const key = String(field.SRNo)
                  return (
                    <TableRow key={key}>
                      <TableCell>{clean(field.Tag)}</TableCell>
                      <TableCell>{clean(field.Subfield)}</TableCell>
                      <TableCell>{clean(field.Description)}</TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          value={values[key] || ''}
                          onChange={(event) =>
                            setValues((current) => ({ ...current, [key]: event.target.value }))
                          }
                          sx={{ width: '100%' }}
                        />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            {!loading && !fields.length ? (
              <Typography variant="body2" sx={{ p: 2 }}>
                No fields are defined for this template.
              </Typography>
            ) : null}
          </Box>
          <Box className="soul-toolbar" sx={{ mt: 1.5 }}>
            <Typography variant="body2">Record ID:</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 60 }} />
            <Box sx={{ ml: 'auto', display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Button size="small" variant="outlined" disabled>
                Edit
              </Button>
              <Button size="small" variant="outlined" onClick={() => setValues({})} disabled={loading}>
                New
              </Button>
              <Button size="small" variant="contained" disabled>
                Save
              </Button>
              <Button size="small" variant="outlined" color="error" disabled>
                Delete
              </Button>
              <Button size="small" variant="outlined" disabled>
                First
              </Button>
              <Button size="small" variant="outlined" disabled>
                Previous
              </Button>
              <Button size="small" variant="outlined" disabled>
                Next
              </Button>
              <Button size="small" variant="outlined" disabled>
                Last
              </Button>
            </Box>
          </Box>
          <Alert severity="info" sx={{ mt: 1.5 }}>
            Fields are read from {isAuthority ? 'AuthorityTemplate' : 'BibliTemplate'} for this
            template. Save and Delete are disabled because the live SOUL30New1 database is read-only.
          </Alert>
        </Box>
      </Box>
    )
  }

  return (
    <Box>
      <Typography sx={{ textAlign: 'center', fontWeight: 700, fontSize: 18, mt: 2 }}>
        Catalogue -&gt; Cataloging Process -&gt; Data Operation
      </Typography>
      <Box className="soul-panel" sx={{ maxWidth: 740, mx: 'auto', mt: 3 }}>
        <ErrorAlert error={error} />
        <FormControl>
          <RadioGroup row value={kind} onChange={(event) => setKind(event.target.value)}>
            <FormControlLabel
              value="bibli"
              control={<Radio />}
              label="Template Based Data Entry"
            />
            <FormControlLabel
              value="authority"
              control={<Radio />}
              label="Authority Template Based Data Entry"
            />
          </RadioGroup>
        </FormControl>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 2 }}>
          <Typography component="span" sx={{ width: 70, textAlign: 'right' }}>
            Select
          </Typography>
          <TextField
            select
            size="small"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            sx={{ minWidth: 247 }}
            disabled={loading || !templates.length}
          >
            {templates.map((template) => (
              <MenuItem key={String(template.TemplateID)} value={String(template.TemplateID)}>
                {clean(template.TemplateName)}
              </MenuItem>
            ))}
          </TextField>
          {loading ? <CircularProgress size={18} /> : null}
        </Box>
        <Box className="soul-toolbar" sx={{ justifyContent: 'center', mt: 3 }}>
          <Button variant="contained" onClick={launch} disabled={loading || !selected}>
            OK
          </Button>
          <Button
            variant="outlined"
            onClick={() => {
              setKind('bibli')
              setError('')
            }}
            disabled={loading}
          >
            Cancel
          </Button>
        </Box>
        <Typography className="soul-hint" sx={{ textAlign: 'center', mt: 2 }}>
          Select a bibliographic or authority data entry template, then choose OK to open its field
          layout.
        </Typography>
      </Box>
    </Box>
  )
}

function marcText(records) {
  const lines = []
  ;(records || []).forEach((record) => {
    const fields = record.fields || []
    const title = fieldValue(normalizeFields(fields), '245', 'a') || `Record ${record.RecID}`
    lines.push(`### ${title} (Record ${record.RecID})`)
    fields.forEach((field) => {
      const tag = clean(field.Tag || field.tag)
      const ind = clean(field.Ind || field.ind)
      const sub = clean(field.SbFld ?? field.subfield)
      const value = clean(field.FValue ?? field.value)
      lines.push(`=${tag} ${ind}${sub ? `$${sub}` : ''}${value}`)
    })
    lines.push('')
  })
  return lines.join('\n')
}

function downloadText(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function parseMarcText(text) {
  const records = []
  let current = []
  const flush = () => {
    if (!current.length) return
    const fields = current
      .map((line) => {
        const match = line.match(/^=?\s*([A-Z0-9]{3})\s{0,2}([0-9 ]{0,2})\s*(.*)$/)
        if (!match) return null
        const [, tag, ind, rest] = match
        const subMatches = [...rest.matchAll(/\$([a-zA-Z0-9])\s*([^$]*)/g)]
        if (subMatches.length) {
          return subMatches.map((sub) => ({
            tag,
            ind: ind.trim(),
            subfield: sub[1],
            value: sub[2].trim(),
          }))
        }
        return [{ tag, ind: ind.trim(), subfield: 'a', value: rest.trim() }]
      })
      .filter(Boolean)
      .flat()
      .filter((field) => field.value)
    if (fields.length) records.push({ fields })
    current = []
  }
  text.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim()
    if (!trimmed) {
      flush()
      return
    }
    if (trimmed.startsWith('#')) return
    current.push(trimmed)
  })
  flush()
  return records
}

function parseMarcXml(text) {
  const parser = new DOMParser()
  const xml = parser.parseFromString(text, 'text/xml')
  if (xml.querySelector('parsererror')) throw new Error('The MARCXML file could not be parsed.')
  const records = []
  xml.querySelectorAll('record').forEach((record) => {
    const fields = []
    record.querySelectorAll('controlfield').forEach((field) => {
      fields.push({ tag: field.getAttribute('tag'), ind: '', subfield: '', value: field.textContent || '' })
    })
    record.querySelectorAll('datafield').forEach((field) => {
      const tag = field.getAttribute('tag')
      const ind = `${field.getAttribute('ind1') || ' '}${field.getAttribute('ind2') || ' '}`.trim()
      field.querySelectorAll('subfield').forEach((sub) => {
        fields.push({ tag, ind, subfield: sub.getAttribute('code') || 'a', value: sub.textContent || '' })
      })
    })
    if (fields.length) records.push({ fields })
  })
  return records
}

function ImportExportPanel({ mode, onImported }) {
  const [q, setQ] = useState('')
  const [field, setField] = useState('title')
  const [limit, setLimit] = useState(100)
  const [preview, setPreview] = useState('')
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const fileRef = useRef(null)

  const exportRecords = async () => {
    setLoading(true)
    setError('')
    setMessage('')
    try {
      const data = await api.catalogExport({ q: q.trim(), field, limit })
      const items = data.items || []
      setRecords(items)
      setPreview(marcText(items))
      setMessage(`${items.length} record(s) prepared for export.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const readFile = async (file) => {
    setError('')
    setMessage('')
    setPreview('')
    if (!file) return
    try {
      const text = await file.text()
      let parsed
      if (file.name.toLowerCase().endsWith('.json')) {
        const data = JSON.parse(text)
        const list = Array.isArray(data) ? data : data.records || []
        parsed = list.map((item) => ({ fields: item.fields || item }))
      } else if (file.name.toLowerCase().endsWith('.xml') || mode === 'marcxml') {
        parsed = parseMarcXml(text)
      } else {
        parsed = parseMarcText(text)
      }
      if (!parsed.length) throw new Error('No MARC records were found in the file.')
      setRecords(parsed)
      setPreview(marcText(parsed.map((item, index) => ({ ...item, RecID: index + 1 }))))
      setMessage(`${parsed.length} record(s) ready to import.`)
    } catch (err) {
      setError(err.message)
      setRecords([])
    }
  }

  const importRecords = async () => {
    if (!records.length) {
      setError('Please choose a file first.')
      return
    }
    if (!window.confirm(`Import ${records.length} record(s) into SOUL?`)) return
    setLoading(true)
    setError('')
    try {
      const data = await api.catalogImport({ records })
      setMessage(data.message)
      setRecords([])
      setPreview('')
      if (fileRef.current) fileRef.current.value = ''
      onImported?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (mode === 'export') {
    return (
      <Box>
        <Box className="soul-toolbar">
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
          <TextField size="small" label="Search text (blank = latest records)" value={q} onChange={(event) => setQ(event.target.value)} sx={{ flex: '1 1 260px' }} />
          <TextField size="small" type="number" label="Limit" value={limit} onChange={(event) => setLimit(Number(event.target.value))} sx={{ width: 100 }} />
          <Button variant="contained" startIcon={<AddOutlinedIcon />} onClick={exportRecords} disabled={loading}>
            Prepare Export
          </Button>
          <Button variant="outlined" startIcon={<AddOutlinedIcon />} disabled={!preview} onClick={() => downloadText('soul-export.txt', preview)}>
            Download
          </Button>
        </Box>
        <ErrorAlert error={error} />
        <SuccessAlert message={message} />
        <TextField
          multiline
          minRows={16}
          fullWidth
          value={preview}
          onChange={(event) => setPreview(event.target.value)}
          sx={{ bgcolor: 'background.paper', fontFamily: 'Consolas, monospace' }}
          InputProps={{ sx: { fontFamily: 'Consolas, monospace', fontSize: 12 } }}
        />
      </Box>
    )
  }

  const label = {
    import: 'Import MARC to SOUL',
    ccf: 'CCF To MARC',
    marcxml: 'MARCXML to SOUL',
    addacc: 'Add Acc No to Imported Data',
  }[mode]

  if (mode === 'addacc') {
    return <ImportedAccessionPanel />
  }

  return (
    <Box>
      <Box className="soul-panel">
        <Typography className="soul-panel-title">{label}</Typography>
        <Typography className="soul-hint" sx={{ mb: 1.5 }}>
          Supported formats: SOUL JSON ({'{'} records: [ {'{'} fields: [...] {'}'} ] {'}'}), MARC text
          (lines beginning with =245), and MARCXML. The parsed records are previewed before import.
        </Typography>
        <Box className="soul-toolbar">
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.mrc,.json,.xml"
            onChange={(event) => readFile(event.target.files?.[0])}
          />
          <Button variant="contained" startIcon={<AddOutlinedIcon />} onClick={importRecords} disabled={loading || !records.length}>
            Import Records
          </Button>
          <Button variant="outlined" onClick={() => { setRecords([]); setPreview(''); setError(''); setMessage(''); if (fileRef.current) fileRef.current.value = '' }}>
            Clear
          </Button>
        </Box>
        <ErrorAlert error={error} />
        <SuccessAlert message={message} />
        {preview ? (
          <TextField
            multiline
            minRows={14}
            fullWidth
            value={preview}
            InputProps={{ readOnly: true, sx: { fontFamily: 'Consolas, monospace', fontSize: 12 } }}
          />
        ) : null}
      </Box>
    </Box>
  )
}

function ImportedAccessionPanel() {
  const [recId, setRecId] = useState('')
  const [copy, setCopy] = useState({ ...EMPTY_COPY })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const set = (key) => (event) => setCopy((current) => ({ ...current, [key]: event.target.value }))

  const save = async () => {
    setError('')
    setMessage('')
    if (!recId) {
      setError('Please enter the record ID assigned during import.')
      return
    }
    if (!copy.accNo.trim()) {
      setError('Please enter the accession number.')
      return
    }
    setLoading(true)
    try {
      const data = await api.createAccession({ recId: Number(recId), ...copy })
      setMessage(`Accession ${data.p852} attached to record ${recId}.`)
      setCopy({ ...EMPTY_COPY })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box className="soul-panel">
      <Typography className="soul-panel-title">Add Accession Number to Imported Data</Typography>
      <Box className="soul-toolbar">
        <TextField size="small" label="Record ID" value={recId} onChange={(event) => setRecId(event.target.value)} sx={{ width: 150 }} />
        <TextField size="small" label="Accession No" value={copy.accNo} onChange={set('accNo')} sx={{ width: 160 }} />
        <TextField size="small" label="Call No" value={copy.callNo} onChange={set('callNo')} />
        <TextField size="small" label="Price" value={copy.price} onChange={set('price')} sx={{ width: 110 }} />
        <Button variant="contained" onClick={save} disabled={loading}>
          Add Accession
        </Button>
      </Box>
      <ErrorAlert error={error} />
      <SuccessAlert message={message} />
    </Box>
  )
}

function CurrentAwarenessPanel() {
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)

  const search = async (event) => {
    event?.preventDefault?.()
    setLoading(true)
    setError('')
    try {
      const data = await api.accessionRegister({
        from_date: fromDate || '1900-01-01',
        to_date: toDate || new Date().toISOString().slice(0, 10),
        page: 1,
        size: 200,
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
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>New additions between</Typography>
        <TextField size="small" type="date" label="From" InputLabelProps={{ shrink: true }} value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
        <TextField size="small" type="date" label="To" InputLabelProps={{ shrink: true }} value={toDate} onChange={(event) => setToDate(event.target.value)} />
        <Button type="submit" variant="contained" disabled={loading}>
          Show Additions
        </Button>
        <Button variant="outlined" startIcon={<AddOutlinedIcon />} onClick={() => window.print()} disabled={!rows.length}>
          Print List
        </Button>
      </Box>
      <ErrorAlert error={error} />
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="acc_no"
        columns={[
          { key: 'acc_no', label: 'Accession No', width: 110 },
          { key: 'DateofAcq', label: 'Added', render: (row) => formatDate(row.DateofAcq) },
          { key: 'title', label: 'Title', render: (row) => dash(row.title), maxWidth: 400 },
          { key: 'author', label: 'Author', render: (row) => dash(row.author) },
          { key: 'k852', label: 'Call No' },
          { key: 'Price', label: 'Price', align: 'right', render: (row) => formatMoney(row.Price) },
        ]}
        empty={searched ? 'No additions were found for this period.' : 'Select a period and press Show Additions.'}
      />
    </Box>
  )
}

function BibliographicServicePanel() {
  const [recId, setRecId] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      setData(await api.record(recId))
    } catch (err) {
      setError(err.message)
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box>
      <Box className="soul-toolbar">
        <TextField size="small" label="Record ID" value={recId} onChange={(event) => setRecId(event.target.value)} sx={{ width: 160 }} onKeyDown={(event) => event.key === 'Enter' && load()} />
        <Button variant="contained" onClick={load} disabled={loading}>
          Load Record
        </Button>
        <Button variant="outlined" startIcon={<AddOutlinedIcon />} onClick={() => window.print()} disabled={!data}>
          Print Bibliography
        </Button>
      </Box>
      <ErrorAlert error={error} />
      {data ? (
        <Box className="print-card" sx={{ fontFamily: 'Georgia, serif', fontSize: 13 }}>
          <Typography sx={{ fontWeight: 700 }}>{data.title}</Typography>
          <Typography>{[data.author, data.edition, data.place, data.publisher, data.year].filter(Boolean).join('. ')}</Typography>
          <Typography>{data.statement}</Typography>
          <Typography>
            {[data.isbn ? `ISBN ${data.isbn}` : '', data.callNo ? `Call No ${data.callNo}` : ''].filter(Boolean).join(' · ')}
          </Typography>
          <Typography sx={{ mt: 1 }}>
            Holdings: {(data.copies || []).map((copy) => copy.acc_no).filter(Boolean).join(', ') || 'No copies'}
          </Typography>
        </Box>
      ) : (
        <Alert severity="info">Load a record to prepare a bibliographic service printout.</Alert>
      )}
    </Box>
  )
}

function ReportPreview({ mode, record }) {
  if (!record) return null
  const copies = record.copies || []
  if (mode === 'spine') {
    return (
      <Box sx={{ mt: 1 }}>
        {copies.map((copy) => (
          <span className="spine-label" key={copy.acc_no}>
            <span>{record.callNo || copy.k852 || 'Call No'}</span>
            <span>{copy.acc_no}</span>
            <span style={{ fontSize: 9 }}>{String(record.author || '').slice(0, 24)}</span>
          </span>
        ))}
        {!copies.length ? <Typography className="soul-hint">No copies to label.</Typography> : null}
      </Box>
    )
  }
  if (mode === 'bookcard') {
    return (
      <Box sx={{ mt: 1 }}>
        {copies.map((copy) => (
          <Box className="print-card" key={copy.acc_no}>
            <b>BOOK CARD</b>
            <div>Accession No: {copy.acc_no}</div>
            <div>Call No: {record.callNo || copy.k852 || ''}</div>
            <div>Title: {record.title}</div>
            <div>Author: {record.author || ''}</div>
            <div>Edition: {record.edition || ''}</div>
            <div>Publisher: {[record.place, record.publisher, record.year].filter(Boolean).join(' ')}</div>
            <div style={{ marginTop: 6 }}>Due Date / Borrower / Signature</div>
            <div style={{ marginTop: 12, borderTop: '1px dotted #777', height: 16 }} />
            <div style={{ borderTop: '1px dotted #777', height: 16 }} />
            <div style={{ borderTop: '1px dotted #777', height: 16 }} />
          </Box>
        ))}
        {!copies.length ? <Typography className="soul-hint">No copies for a book card.</Typography> : null}
      </Box>
    )
  }
  return (
    <Box sx={{ mt: 1 }}>
      {[0, 1, 2, 3, 4].map((index) => (
        <Box className="catalogue-card-preview" key={index}>
          <div style={{ borderBottom: '1px solid #333', marginBottom: 4, fontWeight: 700 }}>CATALOGUE CARD</div>
          <div>{record.callNo || copies[0]?.k852 || ''}</div>
          <div style={{ marginTop: 4 }}>{record.author || ''}</div>
          <div style={{ fontWeight: 700 }}>{record.title}</div>
          <div>{[record.edition, record.place, record.publisher, record.year].filter(Boolean).join(' ')}</div>
          <div style={{ marginTop: 4 }}>{record.statement || ''}</div>
          <div style={{ marginTop: 4 }}>Acc. No: {copies.map((copy) => copy.acc_no).join(', ') || '—'}</div>
        </Box>
      ))}
    </Box>
  )
}

function ReportsPanel({ mode }) {
  const [q, setQ] = useState('')
  const [field, setField] = useState('title')
  const [rows, setRows] = useState([])
  const [record, setRecord] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)

  const search = async (event) => {
    event?.preventDefault?.()
    if (!q.trim()) {
      setError('Please enter search text.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await api.catalog({ q: q.trim(), field, limit: 100 })
      setRows(data.items || [])
      setSearched(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const open = async (row) => {
    setLoading(true)
    setError('')
    try {
      setRecord(await api.record(row.RecID))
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
        <TextField size="small" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search text" sx={{ flex: '1 1 280px' }} />
        <Button type="submit" variant="contained" startIcon={<AddOutlinedIcon />} disabled={loading}>
          Search
        </Button>
        <Button variant="outlined" startIcon={<AddOutlinedIcon />} onClick={() => window.print()} disabled={!rows.length}>
          Print
        </Button>
      </Box>
      <ErrorAlert error={error} />
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="RecID"
        onRowClick={open}
        columns={[
          { key: 'RecID', label: 'Rec ID', width: 80 },
          { key: 'title', label: 'Title', render: (row) => dash(row.title), maxWidth: 380 },
          { key: 'author', label: 'Author', render: (row) => dash(row.author) },
          { key: 'publisher', label: 'Publisher', render: (row) => dash(row.publisher) },
          { key: 'isbn', label: 'ISBN', render: (row) => dash(row.isbn) },
          { key: 'copies', label: 'Copies', align: 'right' },
        ]}
        empty={searched ? 'No records matched.' : 'Enter search text to build the report.'}
      />
      {record && ['spine', 'bookcard', 'catcard'].includes(mode) ? (
        <>
          <Divider sx={{ my: 1.5 }} />
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography className="soul-panel-title" sx={{ mb: 0 }}>
              {mode === 'spine' ? 'Spine Labels' : mode === 'bookcard' ? 'Book Cards' : 'Catalogue Cards'}
            </Typography>
            <Button size="small" startIcon={<AddOutlinedIcon />} onClick={() => window.print()}>
              Print
            </Button>
          </Box>
          <ReportPreview mode={mode} record={record} />
        </>
      ) : null}
    </Box>
  )
}

function AccessionRegisterPanel({ onOpenAccession }) {
  const [query, setQuery] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)

  const search = async (nextPage = 1) => {
    setError('')
    if (!fromDate || !toDate) {
      setError('Please select the accession date range.')
      return
    }
    setLoading(true)
    try {
      const data = await api.accessionRegister({
        q: query.trim(),
        from_date: fromDate,
        to_date: toDate,
        page: nextPage,
        size: 100,
      })
      setRows(data.items || [])
      setTotal(data.total || 0)
      setPage(nextPage)
      setSearched(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Box>
      <Box component="form" className="soul-toolbar" onSubmit={(event) => { event.preventDefault(); search(1) }}>
        <TextField size="small" type="date" label="From Date" InputLabelProps={{ shrink: true }} value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
        <TextField size="small" type="date" label="To Date" InputLabelProps={{ shrink: true }} value={toDate} onChange={(event) => setToDate(event.target.value)} />
        <TextField size="small" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Accession no or title (optional)" sx={{ flex: '1 1 240px' }} />
        <Button type="submit" variant="contained" disabled={loading}>
          Show Register
        </Button>
        <Button variant="outlined" startIcon={<AddOutlinedIcon />} onClick={() => window.print()} disabled={!rows.length}>
          Print
        </Button>
      </Box>
      <ErrorAlert error={error} />
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="acc_no"
        onRowClick={(row) => onOpenAccession?.(row.acc_no)}
        columns={[
          { key: 'acc_no', label: 'Accession No', width: 115 },
          { key: 'DateofAcq', label: 'Date', render: (row) => formatDate(row.DateofAcq) },
          { key: 'title', label: 'Title', render: (row) => dash(row.title), maxWidth: 380 },
          { key: 'author', label: 'Author', render: (row) => dash(row.author) },
          { key: 'status_dscr', label: 'Status' },
          { key: 'k852', label: 'Call No' },
          { key: 'Price', label: 'Price', align: 'right', render: (row) => formatMoney(row.Price) },
        ]}
        empty={searched ? 'No accessions found for this date range.' : 'Select a date range and press Show Register.'}
      />
      {searched ? <Pager page={page} size={100} total={total} onChange={search} disabled={loading} /> : null}
    </Box>
  )
}

function AccessionDialog({ accNo, open, onClose, onOpenRecord }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !accNo) return
    let active = true
    setLoading(true)
    setData(null)
    setError('')
    api
      .accession(accNo)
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
  }, [accNo, open])

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" sx={{ fontSize: 18, color: 'text.primary' }}>
            Accession Number {accNo}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {data?.title || ''}
          </Typography>
        </Box>
        {data?.RecID ? (
          <Button size="small" onClick={() => onOpenRecord?.(data.RecID)}>
            Open Record
          </Button>
        ) : null}
        <IconButton size="small" onClick={onClose}>
          <CloseOutlinedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 5 }}>
            <CircularProgress size={28} />
          </Box>
        ) : error ? (
          <ErrorAlert error={error} />
        ) : data ? (
          <>
            <InfoGrid
              columns={3}
              items={[
                { label: 'Accession No', value: data.p852 },
                { label: 'Record ID', value: data.RecID },
                { label: 'Status', value: data.status_dscr || data.Status },
                { label: 'Material', value: data.Material },
                { label: 'Call No', value: data.k852 },
                { label: 'Book No', value: data.m852 },
                { label: 'Library', value: data.b852 },
                { label: 'Institution', value: data.a852 },
                { label: 'Collection', value: data.c852 },
                { label: 'Date of Acquisition', value: formatDate(data.DateofAcq) },
                { label: 'Price', value: formatMoney(data.Price) },
                { label: 'Supplier', value: data.Supplier },
                { label: 'Invoice No', value: data.InvoiceNo },
                { label: 'Invoice Date', value: formatDate(data.InvoiceDate) },
                { label: 'Budget', value: data.Budget },
                { label: 'Department', value: data.Department },
                { label: 'Issue Restricted', value: data.IssueRestricted },
                { label: 'Last Operated', value: formatDateTime(data.LastOperatedDT) },
              ]}
            />
            {data.issue ? (
              <Alert severity="warning" sx={{ mt: 2 }}>
                Issued to <b>{data.issue.member}</b> ({data.issue.mem_cd}) · due {formatDate(data.issue.due_dt)}
              </Alert>
            ) : (
              <Alert severity="success" sx={{ mt: 2 }}>
                This copy is not currently issued.
              </Alert>
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

export default function Catalog({ user, initialTab, onOpenForm }) {
  const [section, setSection] = useState('cataloguing')
  const [subTab, setSubTab] = useState('inprocess')
  const [editorKey, setEditorKey] = useState('book')
  const [recToOpen, setRecToOpen] = useState(null)
  const [accNo, setAccNo] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [transactions, setTransactions] = useState([])

  const openEditor = (recId, kind = 'book') => {
    setRecToOpen(recId)
    setEditorKey(`${kind}:${recId}:${Date.now()}`)
    setSubTab(kind === 'theses' ? 'theses' : 'book')
    setSection('cataloguing')
  }

  const subTabs = CATALOG_SUBTABS[section] || []

  const action = useMemo(() => {
    if (section === 'cataloguing' && ['book', 'theses'].includes(subTab)) {
      return (
        <Button
          size="small"
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => openEditor(null, subTab === 'theses' ? 'theses' : 'book')}
        >
          New Title
        </Button>
      )
    }
    return null
  }, [section, subTab])

  return (
    <Box className="module-page" sx={{ p: 0 }}>
      <SoulModule
        sections={CATALOG_SECTIONS}
        section={section}
        onSection={(next) => {
          setSection(next)
          setSubTab(CATALOG_SUBTABS[next][0].value)
        }}
        subTabs={subTabs}
        subTab={subTab}
        onSubTab={setSubTab}
        actions={action}
        transactions={transactions}
        onCloseTransaction={(id) => setTransactions((current) => current.filter((item) => item.id !== id))}
        onCloseAllTransactions={() => setTransactions([])}
      >
        {section === 'cataloguing' && subTab === 'inprocess' ? (
          <InProcessPanel
            key={reloadKey}
            onOpen={(id) => {
              setTransactions((current) =>
                current.some((item) => item.id === `record:${id}`)
                  ? current
                  : [...current, { id: `record:${id}`, label: `Record ${id}` }],
              )
              openEditor(id, 'book')
            }}
          />
        ) : null}
        {section === 'cataloguing' && subTab === 'book' ? (
          <BookEditor
            key={`book:${recToOpen || 'new'}:${editorKey}`}
            defaultMaterial="010"
            initialRecId={recToOpen}
            modeLabel="Book"
            onSaved={() => setReloadKey((value) => value + 1)}
          />
        ) : null}
        {section === 'cataloguing' && subTab === 'theses' ? (
          <BookEditor
            key={`theses:${recToOpen || 'new'}:${editorKey}`}
            defaultMaterial="020"
            initialRecId={recToOpen}
            modeLabel="Thesis"
          />
        ) : null}
        {section === 'cataloguing' && subTab === 'dataop' ? <DataOperationPanel /> : null}
        {section === 'importexport' && subTab === 'export' ? <ImportExportPanel mode="export" /> : null}
        {section === 'importexport' && subTab !== 'export' ? <ImportExportPanel mode={subTab} /> : null}
        {section === 'userservices' && subTab === 'cas' ? <CurrentAwarenessPanel /> : null}
        {section === 'userservices' && subTab === 'bibservice' ? <BibliographicServicePanel /> : null}
        {section === 'reports' && subTab === 'register' ? <AccessionRegisterPanel onOpenAccession={setAccNo} /> : null}
        {section === 'reports' && ['basic', 'advance', 'spine', 'bookcard', 'catcard'].includes(subTab) ? (
          <ReportsPanel mode={subTab} />
        ) : null}
        {section === 'forms' ? (
          <FormsPanel prefixes={['Catalogue']} user={user} onOpenForm={onOpenForm} />
        ) : null}
      </SoulModule>

      <AccessionDialog
        accNo={accNo}
        open={Boolean(accNo)}
        onClose={() => setAccNo('')}
        onOpenRecord={(id) => {
          setAccNo('')
          openEditor(id)
        }}
      />
    </Box>
  )
}
