import React, { useEffect, useMemo, useState } from 'react'
import {
  Autocomplete,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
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
import AddOutlinedIcon from '@mui/icons-material/AddOutlined'
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined'
import { api } from '../api'
import { dash, formatDate, formatMoney } from '../utils'
import {
  EditorDialog,
  EditorSection,
  ErrorAlert,
  FieldGrid,
  InfoGrid,
  SimpleTable,
  StatusChip,
} from '../components/common'

const SEARCH_FIELDS = [
  { value: 'name', label: 'Name' },
  { value: 'code', label: 'Member Code' },
  { value: 'memberid', label: 'Member ID' },
  { value: 'department', label: 'Department' },
  { value: 'designation', label: 'Designation' },
  { value: 'category', label: 'Category' },
  { value: 'entrydate', label: 'Entry Date' },
]

function today() {
  return new Date().toISOString().slice(0, 10)
}

function oneYearFromToday() {
  const next = new Date()
  next.setFullYear(next.getFullYear() + 1)
  return next.toISOString().slice(0, 10)
}

function dateOnly(value) {
  if (!value) return ''
  return String(value).slice(0, 10)
}

function clean(value) {
  return value === null || value === undefined ? '' : String(value)
}

const EMPTY_MEMBER = {
  memCd: '',
  firstName: '',
  middleName: '',
  lastName: '',
  tag: '',
  category: '',
  status: 'A',
  institute: '',
  department: '',
  designation: '',
  year: '',
  address1: '',
  address2: '',
  city: '',
  pin: '',
  phone: '',
  tempAddress1: '',
  tempAddress2: '',
  tempCity: '',
  tempPin: '',
  tempPhone: '',
  email: '',
  effectiveFrom: '',
  entryDate: '',
  validUpto: '',
  memberId: '',
  remarks: '',
  receiptDate: '',
  dateOfBirth: '',
  noDue: 'N',
  bookCategory: '',
  cardIssued: 'N',
  fineAmount: '0',
  guardianLastName: '',
  guardianFirstName: '',
  guardianAddress: '',
  guardianCity: '',
  guardianPin: '',
  guardianPhone: '',
  guardianEmail: '',
  guardianMemberId: '',
  guardianFormNo: '',
  graduationDate: '',
  gender: '',
  memberType: '',
  membershipAmount: '',
  maxDueAmount: '',
  deposit: '',
  hostelAddress: '',
  hostelRoom: '',
}

function newMemberForm() {
  return {
    ...EMPTY_MEMBER,
    effectiveFrom: today(),
    entryDate: today(),
    validUpto: oneYearFromToday(),
    status: 'A',
    noDue: 'N',
    cardIssued: 'N',
  }
}

export function memberToForm(row) {
  if (!row) return newMemberForm()
  return {
    memCd: clean(row.mem_cd),
    firstName: clean(row.mem_firstnm),
    middleName: clean(row.mem_midnm),
    lastName: clean(row.mem_lstnm),
    tag: clean(row.mem_tag),
    category: clean(row.mem_ctgry),
    status: clean(row.mem_status) || 'A',
    institute: clean(row.mem_inst),
    department: clean(row.mem_dept),
    designation: clean(row.mem_degree),
    year: dateOnly(row.mem_year),
    address1: clean(row.mem_prmntadd1),
    address2: clean(row.mem_prmntadd2),
    city: clean(row.mem_prmntcity),
    pin: clean(row.mem_prmntpin),
    phone: clean(row.mem_prmntphone),
    tempAddress1: clean(row.mem_tmpadd1),
    tempAddress2: clean(row.mem_tmpadd2),
    tempCity: clean(row.mem_tmpcity),
    tempPin: clean(row.mem_tmppin),
    tempPhone: clean(row.mem_tmpphone),
    email: clean(row.mem_email),
    effectiveFrom: dateOnly(row.mem_efctv_dt),
    entryDate: dateOnly(row.mem_entry_dt),
    validUpto: dateOnly(row.mem_effctupto),
    memberId: clean(row.mem_id),
    remarks: clean(row.remarks),
    receiptDate: dateOnly(row.rcpt_dt),
    dateOfBirth: dateOnly(row.date_of_birth),
    noDue: clean(row.no_due_tag) || 'N',
    bookCategory: clean(row.book_ctgry),
    cardIssued: clean(row.Card_issude) || 'N',
    fineAmount: clean(row.mem_fine_amt),
    guardianLastName: clean(row.grentr_lastnm),
    guardianFirstName: clean(row.grentr_firstnm),
    guardianAddress: clean(row.grentr_add1),
    guardianCity: clean(row.grentr_city),
    guardianPin: clean(row.grentr_pin),
    guardianPhone: clean(row.grentr_phone),
    guardianEmail: clean(row.grentr_email),
    guardianMemberId: clean(row.grentr_mem_id),
    guardianFormNo: clean(row.grentr_form_no),
    graduationDate: dateOnly(row.mem_graduationdt),
    gender: clean(row.mem_gender),
    memberType: clean(row.mem_type),
    membershipAmount: clean(row.membership_amt),
    maxDueAmount: clean(row.mem_maxdue_amt),
    deposit: clean(row.mem_deposit),
    hostelAddress: clean(row.mem_hosteladress),
    hostelRoom: clean(row.mem_hostelroomno),
  }
}

export function MemberEditor({ open, code, initialForm, onClose, onSaved, onDeleted }) {
  const [currentCode, setCurrentCode] = useState(code || '')
  const [form, setForm] = useState(newMemberForm)
  const [masters, setMasters] = useState(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!open) return
    let active = true
    setError('')
    setSuccess('')
    setCurrentCode(code || '')
    api
      .memberMasters()
      .then((data) => active && setMasters(data))
      .catch(() => {})
    if (!code) {
      setForm(initialForm ? { ...EMPTY_MEMBER, ...initialForm } : newMemberForm())
      return () => {
        active = false
      }
    }
    setLoading(true)
    api
      .member(code)
      .then((data) => {
        if (active) setForm(memberToForm(data))
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [open, code])

  const options = useMemo(() => {
    const pretty = (codeValue, label) =>
      label ? `${codeValue} — ${label}` : String(codeValue || '')
    return {
      categories: (masters?.categories || []).map((item) => ({
        code: item.ctgry_cd,
        label: pretty(item.ctgry_cd, item.ctgry_desc),
      })),
      institutes: (masters?.institutes || []).map((item) => ({
        code: item.Fclty_dept_cd,
        label: pretty(item.Fclty_dept_cd, item.Fclty_dept_dscr),
      })),
      departments: (masters?.departments || []).map((item) => ({
        code: item.Fclty_dept_cd,
        label: pretty(item.Fclty_dept_cd, item.Fclty_dept_dscr),
      })),
      designations: (masters?.designations || []).map((item) => ({
        code: item.branch_cd,
        label: pretty(item.branch_cd, item.Branch_name),
      })),
    }
  }, [masters])

  const pick = (group, value) => {
    if (!value) return null
    return (
      options[group].find((item) => String(item.code) === String(value)) || {
        code: value,
        label: String(value),
      }
    )
  }

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const setAuto = (key) => (_event, next) =>
    setForm((current) => ({ ...current, [key]: next ? next.code : '' }))

  const save = async () => {
    setError('')
    setSuccess('')
    if (!form.firstName.trim()) {
      setError("Please enter the member's first name.")
      return
    }
    if (!form.lastName.trim()) {
      setError("Please enter the member's last name.")
      return
    }
    if (!form.category) {
      setError('Please select the member category.')
      return
    }
    setBusy(true)
    try {
      if (!currentCode) {
        const data = await api.createMember(form)
        setCurrentCode(data.mem_cd)
        setForm(memberToForm(data))
        setSuccess(`Member ${data.mem_cd} created.`)
        onSaved?.(data, `Member ${data.mem_cd} created.`)
      } else {
        const data = await api.updateMember(currentCode, form)
        setForm(memberToForm(data))
        setSuccess(`Member ${currentCode} updated.`)
        onSaved?.(data, `Member ${currentCode} updated.`)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!currentCode) return
    if (!window.confirm(`Delete member ${currentCode}? This cannot be undone.`)) return
    setBusy(true)
    setError('')
    try {
      await api.deleteMember(currentCode)
      onDeleted?.(`Member ${currentCode} deleted.`)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <EditorDialog
      open={open}
      title={currentCode ? `Member ${currentCode}` : 'New Member'}
      subtitle={
        currentCode
          ? [form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ')
          : 'Circulation / Membership'
      }
      onClose={onClose}
      onSave={save}
      saveLabel={currentCode ? 'Save Changes' : 'Create Member'}
      busy={busy}
      error={error}
      success={success}
      maxWidth="lg"
      extraActions={
        currentCode ? (
          <Button color="error" startIcon={<AddOutlinedIcon />} onClick={remove} disabled={busy}>
            Delete
          </Button>
        ) : null
      }
    >
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 5 }}>
          <CircularProgress size={28} />
        </Box>
      ) : (
        <>
          <EditorSection title="Member Identification">
            <FieldGrid columns={4}>
              <TextField
                size="small"
                label="Member Code"
                value={form.memCd}
                onChange={set('memCd')}
                disabled={Boolean(currentCode)}
                placeholder="Auto-generated"
              />
              <TextField size="small" label="Member ID" value={form.memberId} onChange={set('memberId')} />
              <FormControl size="small" fullWidth>
                <InputLabel>Status</InputLabel>
                <Select label="Status" value={form.status} onChange={set('status')}>
                  <MenuItem value="A">Active</MenuItem>
                  <MenuItem value="S">Suspended</MenuItem>
                </Select>
              </FormControl>
              <TextField size="small" label="Member Type" value={form.memberType} onChange={set('memberType')} />
              <TextField size="small" label="Tag" value={form.tag} onChange={set('tag')} />
              <TextField size="small" label="Book Category" value={form.bookCategory} onChange={set('bookCategory')} />
              <FormControl size="small" fullWidth>
                <InputLabel>No Due</InputLabel>
                <Select label="No Due" value={form.noDue} onChange={set('noDue')}>
                  <MenuItem value="N">No</MenuItem>
                  <MenuItem value="Y">Yes</MenuItem>
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>Card Issued</InputLabel>
                <Select label="Card Issued" value={form.cardIssued} onChange={set('cardIssued')}>
                  <MenuItem value="N">No</MenuItem>
                  <MenuItem value="Y">Yes</MenuItem>
                </Select>
              </FormControl>
            </FieldGrid>
          </EditorSection>

          <EditorSection title="Personal Details">
            <FieldGrid columns={3}>
              <TextField size="small" label="First Name *" value={form.firstName} onChange={set('firstName')} />
              <TextField size="small" label="Middle Name" value={form.middleName} onChange={set('middleName')} />
              <TextField size="small" label="Last Name *" value={form.lastName} onChange={set('lastName')} />
              <FormControl size="small" fullWidth>
                <InputLabel>Gender</InputLabel>
                <Select label="Gender" value={form.gender} onChange={set('gender')}>
                  <MenuItem value="">Not specified</MenuItem>
                  <MenuItem value="Male">Male</MenuItem>
                  <MenuItem value="Female">Female</MenuItem>
                  <MenuItem value="Others">Others</MenuItem>
                </Select>
              </FormControl>
              <TextField
                size="small"
                type="date"
                label="Date of Birth"
                InputLabelProps={{ shrink: true }}
                value={form.dateOfBirth}
                onChange={set('dateOfBirth')}
              />
              <TextField size="small" label="Email" value={form.email} onChange={set('email')} />
              <TextField size="small" label="Phone" value={form.phone} onChange={set('phone')} />
              <TextField size="small" label="Mobile / Alternate Phone" value={form.tempPhone} onChange={set('tempPhone')} />
              <TextField size="small" label="Year / Batch" value={form.year} onChange={set('year')} />
            </FieldGrid>
          </EditorSection>

          <EditorSection title="Category and Affiliation">
            <FieldGrid columns={2}>
              <Autocomplete
                size="small"
                options={options.categories}
                value={pick('categories', form.category)}
                getOptionLabel={(option) => option.label || ''}
                isOptionEqualToValue={(option, value) => option.code === value.code}
                onChange={setAuto('category')}
                renderInput={(params) => <TextField {...params} label="Category *" />}
              />
              <Autocomplete
                size="small"
                options={options.institutes}
                value={pick('institutes', form.institute)}
                getOptionLabel={(option) => option.label || ''}
                isOptionEqualToValue={(option, value) => option.code === value.code}
                onChange={setAuto('institute')}
                renderInput={(params) => <TextField {...params} label="Institute / Faculty" />}
              />
              <Autocomplete
                size="small"
                options={options.departments}
                value={pick('departments', form.department)}
                getOptionLabel={(option) => option.label || ''}
                isOptionEqualToValue={(option, value) => option.code === value.code}
                onChange={setAuto('department')}
                renderInput={(params) => <TextField {...params} label="Department" />}
              />
              <Autocomplete
                size="small"
                options={options.designations}
                value={pick('designations', form.designation)}
                getOptionLabel={(option) => option.label || ''}
                isOptionEqualToValue={(option, value) => option.code === value.code}
                onChange={setAuto('designation')}
                renderInput={(params) => <TextField {...params} label="Designation" />}
              />
              <TextField
                size="small"
                type="date"
                label="Graduation Date"
                InputLabelProps={{ shrink: true }}
                value={form.graduationDate}
                onChange={set('graduationDate')}
              />
              <TextField
                size="small"
                type="date"
                label="Receipt Date"
                InputLabelProps={{ shrink: true }}
                value={form.receiptDate}
                onChange={set('receiptDate')}
              />
            </FieldGrid>
          </EditorSection>

          <EditorSection title="Membership Validity">
            <FieldGrid columns={3}>
              <TextField
                size="small"
                type="date"
                label="Entry Date"
                InputLabelProps={{ shrink: true }}
                value={form.entryDate}
                onChange={set('entryDate')}
              />
              <TextField
                size="small"
                type="date"
                label="Effective From"
                InputLabelProps={{ shrink: true }}
                value={form.effectiveFrom}
                onChange={set('effectiveFrom')}
              />
              <TextField
                size="small"
                type="date"
                label="Valid Upto"
                InputLabelProps={{ shrink: true }}
                value={form.validUpto}
                onChange={set('validUpto')}
              />
            </FieldGrid>
          </EditorSection>

          <EditorSection title="Permanent Address">
            <FieldGrid columns={2}>
              <TextField size="small" label="Address Line 1" value={form.address1} onChange={set('address1')} />
              <TextField size="small" label="Address Line 2" value={form.address2} onChange={set('address2')} />
              <TextField size="small" label="City" value={form.city} onChange={set('city')} />
              <TextField size="small" label="PIN" value={form.pin} onChange={set('pin')} />
            </FieldGrid>
          </EditorSection>

          <EditorSection title="Temporary / Hostel Address">
            <FieldGrid columns={2}>
              <TextField size="small" label="Address Line 1" value={form.tempAddress1} onChange={set('tempAddress1')} />
              <TextField size="small" label="Address Line 2" value={form.tempAddress2} onChange={set('tempAddress2')} />
              <TextField size="small" label="City" value={form.tempCity} onChange={set('tempCity')} />
              <TextField size="small" label="PIN" value={form.tempPin} onChange={set('tempPin')} />
              <TextField size="small" label="Hostel Address" value={form.hostelAddress} onChange={set('hostelAddress')} />
              <TextField size="small" label="Hostel Room No" value={form.hostelRoom} onChange={set('hostelRoom')} />
            </FieldGrid>
          </EditorSection>

          <EditorSection title="Guardian Details">
            <FieldGrid columns={3}>
              <TextField size="small" label="Guardian First Name" value={form.guardianFirstName} onChange={set('guardianFirstName')} />
              <TextField size="small" label="Guardian Last Name" value={form.guardianLastName} onChange={set('guardianLastName')} />
              <TextField size="small" label="Guardian Member ID" value={form.guardianMemberId} onChange={set('guardianMemberId')} />
              <TextField size="small" label="Guardian Address" value={form.guardianAddress} onChange={set('guardianAddress')} />
              <TextField size="small" label="Guardian City" value={form.guardianCity} onChange={set('guardianCity')} />
              <TextField size="small" label="Guardian PIN" value={form.guardianPin} onChange={set('guardianPin')} />
              <TextField size="small" label="Guardian Phone" value={form.guardianPhone} onChange={set('guardianPhone')} />
              <TextField size="small" label="Guardian Email" value={form.guardianEmail} onChange={set('guardianEmail')} />
              <TextField size="small" label="Guardian Form No" value={form.guardianFormNo} onChange={set('guardianFormNo')} />
            </FieldGrid>
          </EditorSection>

          <EditorSection title="Deposits and Limits">
            <FieldGrid columns={4}>
              <TextField size="small" label="Membership Amount" value={form.membershipAmount} onChange={set('membershipAmount')} />
              <TextField size="small" label="Deposit" value={form.deposit} onChange={set('deposit')} />
              <TextField size="small" label="Fine Amount" value={form.fineAmount} onChange={set('fineAmount')} />
              <TextField size="small" label="Maximum Due Amount" value={form.maxDueAmount} onChange={set('maxDueAmount')} />
            </FieldGrid>
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={2}
              label="Remarks"
              value={form.remarks}
              onChange={set('remarks')}
              sx={{ mt: 1 }}
            />
          </EditorSection>
        </>
      )}
    </EditorDialog>
  )
}

export function MemberDetailDialog({ code, open, onClose, onChanged }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('profile')
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (!open || !code) return
    let active = true
    setLoading(true)
    setData(null)
    setError('')
    setTab('profile')
    setEditing(false)
    api
      .member(code)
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
  }, [code, open])

  const address = data
    ? [data.mem_prmntadd1, data.mem_prmntadd2, data.mem_prmntcity, data.mem_prmntpin]
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .join(', ')
    : ''
  const tempAddress = data
    ? [data.mem_tmpadd1, data.mem_tmpadd2, data.mem_tmpcity, data.mem_tmppin]
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .join(', ')
    : ''
  const guardian = data
    ? [data.grentr_firstnm, data.grentr_lastnm, data.grentr_add1, data.grentr_city]
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .join(', ')
    : ''

  const issueColumns = [
    { key: 'acc_no', label: 'Accession No', width: 105 },
    { key: 'title', label: 'Title', render: (row) => dash(row.title), maxWidth: 300 },
    { key: 'author', label: 'Author', render: (row) => dash(row.author), maxWidth: 180 },
    { key: 'iss_dt', label: 'Issue Date', render: (row) => formatDate(row.iss_dt) },
    { key: 'due_dt', label: 'Due Date', render: (row) => formatDate(row.due_dt) },
    { key: 'Status', label: 'Status' },
  ]
  const privilegeColumns = [
    { key: 'media', label: 'Material' },
    { key: 'currentIssued', label: 'Issued', align: 'right' },
    { key: 'max_allowed', label: 'Max Allowed', align: 'right' },
    { key: 'iss_period', label: 'Issue Period', align: 'right' },
    { key: 'res_period', label: 'Reserve Period', align: 'right' },
    { key: 'fine_charges', label: 'Fine', align: 'right', render: (row) => formatMoney(row.fine_charges) },
  ]
  const reservationColumns = [
    { key: 'record_no', label: 'Record No', width: 110 },
    { key: 'resv_dt', label: 'Reserved On', render: (row) => formatDate(row.resv_dt) },
    { key: 'hold_dt', label: 'Hold Date', render: (row) => formatDate(row.hold_dt) },
    { key: 'sr_no', label: 'Serial No', align: 'right' },
  ]

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pb: 1 }}>
        {data?.photo ? <Avatar src={data.photo} sx={{ width: 38, height: 38 }} /> : null}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6" sx={{ fontSize: 18, color: 'text.primary', lineHeight: 1.2 }}>
            {data?.name || 'Member Details'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {data ? `Member Code: ${data.mem_cd}  ·  Member ID: ${dash(data.mem_id)}` : ''}
          </Typography>
        </Box>
        {data ? <StatusChip active={String(data.mem_status || '').toUpperCase() === 'A'} /> : null}
        {data ? (
          <Button size="small" variant="outlined" startIcon={<AddOutlinedIcon />} onClick={() => setEditing(true)}>
            Edit
          </Button>
        ) : null}
        <IconButton size="small" onClick={onClose}>
          <CloseOutlinedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}>
            <CircularProgress size={30} />
          </Box>
        ) : error ? (
          <Box sx={{ p: 2 }}>
            <ErrorAlert error={error} />
          </Box>
        ) : data ? (
          <>
            <Tabs
              value={tab}
              onChange={(_event, next) => setTab(next)}
              sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider', minHeight: 42 }}
            >
              <Tab value="profile" label="Profile" sx={{ minHeight: 42 }} />
              <Tab value="issues" label={`Current Issues (${data.issues?.length || 0})`} sx={{ minHeight: 42 }} />
              <Tab value="privileges" label="Privileges" sx={{ minHeight: 42 }} />
              <Tab value="reservations" label={`Reservations (${data.reservations?.length || 0})`} sx={{ minHeight: 42 }} />
            </Tabs>
            <Box sx={{ p: 2 }}>
              {tab === 'profile' ? (
                <>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                    <Chip size="small" label={`Category: ${dash(data.ctgry_desc)}`} />
                    <Chip size="small" label={`Institute: ${dash(data.mem_inst)}`} />
                    <Chip size="small" label={`Department: ${dash(data.mem_dept)}`} />
                    <Chip
                      size="small"
                      color={Number(data.dueAmount) > 0 ? 'warning' : 'default'}
                      label={`Due: ₹ ${formatMoney(data.dueAmount)}`}
                    />
                  </Box>
                  <InfoGrid
                    items={[
                      { label: 'Member Code', value: data.mem_cd },
                      { label: 'Member ID', value: data.mem_id },
                      { label: 'Category', value: data.ctgry_desc },
                      { label: 'Status', value: data.statusLabel },
                      { label: 'Institute', value: data.mem_inst },
                      { label: 'Department', value: data.Fclty_dept_dscr || data.mem_dept },
                      { label: 'Designation', value: data.Branch_name || data.mem_degree },
                      { label: 'Email', value: data.mem_email },
                      { label: 'Phone', value: data.mem_prmntphone },
                      { label: 'Date of Birth', value: formatDate(data.date_of_birth) },
                      { label: 'Gender', value: data.mem_gender },
                      { label: 'Member Type', value: data.mem_type },
                      { label: 'Entry Date', value: formatDate(data.mem_entry_dt) },
                      { label: 'Valid Upto', value: formatDate(data.mem_effctupto) },
                      { label: 'Effective From', value: formatDate(data.mem_efctv_dt) },
                      { label: 'No Due', value: data.no_due_tag },
                      { label: 'Fine Balance', value: `₹ ${formatMoney(data.mem_fine_amt)}` },
                      { label: 'Due Amount', value: `₹ ${formatMoney(data.dueAmount)}` },
                      { label: 'Maximum Book Allowance', value: data.max_BookAllow },
                      { label: 'Security Deposit', value: `₹ ${formatMoney(data.mem_deposit)}` },
                      { label: 'Permanent Address', value: address, span: '1 / -1' },
                      { label: 'Temporary Address', value: tempAddress, span: '1 / -1' },
                      { label: 'Guardian', value: guardian, span: '1 / -1' },
                      { label: 'Remarks', value: data.remarks, span: '1 / -1' },
                    ]}
                  />
                </>
              ) : null}
              {tab === 'issues' ? (
                <SimpleTable
                  columns={issueColumns}
                  rows={data.issues || []}
                  empty="No items are currently issued to this member."
                  maxHeight="52vh"
                />
              ) : null}
              {tab === 'privileges' ? (
                <SimpleTable
                  columns={privilegeColumns}
                  rows={data.privileges || []}
                  empty="No circulation privileges are defined for this category."
                  maxHeight="52vh"
                />
              ) : null}
              {tab === 'reservations' ? (
                <SimpleTable
                  columns={reservationColumns}
                  rows={data.reservations || []}
                  empty="No reservations."
                  maxHeight="52vh"
                />
              ) : null}
            </Box>
          </>
        ) : null}
      </DialogContent>
      <MemberEditor
        open={editing}
        code={code}
        onClose={() => setEditing(false)}
        onSaved={(memberData, message) => {
          setData(memberData)
          onChanged?.(message)
        }}
        onDeleted={(message) => {
          onChanged?.(message)
          onClose()
        }}
      />
    </Dialog>
  )
}

export function MemberSearch({ compact = false }) {
  const [field, setField] = useState('name')
  const [query, setQuery] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [rows, setRows] = useState([])
  const [count, setCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [selected, setSelected] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)

  const search = async () => {
    setError('')
    const term = query.trim()
    if (field !== 'entrydate' && !term) {
      setError('Please enter search text.')
      return
    }
    if (field === 'entrydate' && (!fromDate || !toDate)) {
      setError('Please select member entry dates.')
      return
    }
    setLoading(true)
    try {
      const data = await api.members({
        q: term,
        field,
        limit: compact ? 50 : 100,
        from_date: field === 'entrydate' ? fromDate : undefined,
        to_date: field === 'entrydate' ? toDate : undefined,
      })
      setRows(data.items || [])
      setCount(data.count || 0)
      setHasMore(Boolean(data.hasMore))
      setSearched(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const columns = [
    { key: 'mem_cd', label: 'Member Code', width: 120 },
    { key: 'MemberName', label: 'Member Name', render: (row) => String(row.MemberName || '').trim() },
    { key: 'Institute', label: 'Institute', maxWidth: 200 },
    { key: 'Dept', label: 'Department', maxWidth: 220 },
    { key: 'Category', label: 'Category' },
    { key: 'Designation', label: 'Designation', maxWidth: 160 },
    { key: 'mem_id', label: 'Member ID' },
    { key: 'statusLabel', label: 'Status' },
  ]

  return (
    <Box>
      <Box component="form" className="toolbar-row" onSubmit={(event) => { event.preventDefault(); search() }}>
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel>Search By</InputLabel>
          <Select label="Search By" value={field} onChange={(event) => setField(event.target.value)}>
            {SEARCH_FIELDS.map((item) => (
              <MenuItem key={item.value} value={item.value}>
                {item.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        {field === 'entrydate' ? (
          <>
            <TextField
              size="small"
              type="date"
              label="From"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              size="small"
              type="date"
              label="To"
              value={toDate}
              onChange={(event) => setToDate(event.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </>
        ) : (
          <TextField
            size="small"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Enter search text"
            sx={{ minWidth: 280, flex: '1 1 280px', maxWidth: 460 }}
            InputProps={{
              startAdornment: <AddOutlinedIcon fontSize="small" sx={{ mr: 1, color: 'text.disabled' }} />,
            }}
          />
        )}
        <Button type="submit" variant="contained" disabled={loading} sx={{ height: 38 }}>
          Search
        </Button>
        <Button
          variant="outlined"
          sx={{ height: 38 }}
          onClick={() => {
            setQuery('')
            setFromDate('')
            setToDate('')
            setRows([])
            setCount(0)
            setSearched(false)
            setError('')
          }}
        >
          Clear
        </Button>
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          sx={{ height: 38 }}
          onClick={() => setEditorOpen(true)}
        >
          New Member
        </Button>
        {searched ? (
          <Typography className="result-count">
            {count} member{count === 1 ? '' : 's'} found{hasMore ? ' (showing first records)' : ''}
          </Typography>
        ) : null}
      </Box>
      <ErrorAlert error={error} />
      <SimpleTable
        columns={columns}
        rows={rows}
        loading={loading}
        empty={searched ? 'No members matched the search.' : 'Enter a search value and press Search.'}
        onRowClick={(row) => setSelected(row.mem_cd)}
        rowKey="mem_cd"
        maxHeight={compact ? 'calc(100vh - 350px)' : 'calc(100vh - 330px)'}
      />
      <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
        Click a member row to open the complete membership record.
      </Typography>
      <MemberDetailDialog
        code={selected}
        open={Boolean(selected)}
        onClose={() => setSelected('')}
        onChanged={() => {
          if (searched) search()
        }}
      />
      <MemberEditor
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={() => {
          if (searched) search()
        }}
      />
    </Box>
  )
}

export default function Members() {
  return (
    <Box className="page-body">
      <Typography className="page-title">Member Search</Typography>
      <MemberSearch />
    </Box>
  )
}
