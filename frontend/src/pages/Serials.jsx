import React, { useEffect, useMemo, useState } from "react";

import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from "@mui/material";

import AddOutlinedIcon from "@mui/icons-material/AddOutlined";

import CheckOutlinedIcon from "@mui/icons-material/CheckOutlined";

import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";

import EditOutlinedIcon from "@mui/icons-material/EditOutlined";

import RefreshOutlinedIcon from "@mui/icons-material/RefreshOutlined";

import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";

import { api } from "../api";

import { SOUL_MENU, findItem, moduleSections } from "../data/soulMenu";

import { ReportsPicker } from "../components/soulFields";

import {
  CurrencyPriceInput,
  asChangeEvent,
  priceNumber,
} from "../components/currencySymbol";

import { dash, formatDate, formatMoney, formatNumber } from "../utils";

import {
  EditorDialog,
  EditorSection,
  ErrorAlert,
  FieldGrid,
  Pager,
  SimpleTable,
  SoulModule,
  StatCard,
  SuccessAlert,
} from "../components/common";

import {
  ArticleIndexPanel,
  MarcTitlePanel,
  SerialTitleReports,
  TitleEntryPanel,
} from "./SerialTitlesExtra"; // Menu options follow the installed Granthika client exactly (see data/soulMenu.js).
const SERIAL_SECTION_ORDER = [
  "titles",
  "suggestions",
  "subscription",
  "payment",
  "checkin",
  "combinding",
  "inhousebinding",
];
const SECTIONS = moduleSections("serials").sort(
  (a, b) => SERIAL_SECTION_ORDER.indexOf(a.value) - SERIAL_SECTION_ORDER.indexOf(b.value),
);

const SUBTABS = Object.fromEntries(
  SOUL_MENU.serials.map((section) => [
    section.value,
    section.items.map(({ value, label }) => ({ value, label })),
  ]),
);

const BINDING_REPORTS =
  findItem("serials", "combinding", "reports")?.reports || [];
const SUBSCRIPTION_REPORTS = ["Order Report", "Purchase Report"];
const SUGGESTION_REPORTS = ["Request Report"];
const PAYMENT_REPORTS = ["Invoice Report", "Payment Report", "Refund Report"];
const CHECKIN_STATUSES = [
  "Expected",
  "Received",
  "Non-Received",
  "Damaged",
  "Binding",
];
const SUGGESTION_STATUSES = [
  { value: "S", label: "Suggested" },
  { value: "A", label: "Approved" },
  { value: "R", label: "Rejected" },
  { value: "O", label: "Ordered" },
  { value: "C", label: "Cancelled" },
  { value: "X", label: "Closed" },
];
const ACQUISITION_TYPES = [
  { value: "S", label: "Subscription" },
  { value: "G", label: "Gift" },
  { value: "M", label: "Exchange / Membership" },
];
const BINDING_TYPES = [
  { value: "TCB", label: "Commercial / Trade Binding" },
  { value: "IHB", label: "In-House Binding" },
  { value: "HB", label: "Hard Binding" },
  { value: "PB", label: "Paperback Binding" },
  { value: "RB", label: "Repair / Rebind" },
];
function today() {
  return new Date().toISOString().slice(0, 10);
}

function dateOnly(value) {
  if (!value) return "";

  return String(value).slice(0, 10);
}

function clean(value) {
  return value === null || value === undefined ? "" : String(value);
}
async function loadAllTitles() {
  const first = await api.serialTitles({ q: "", page: 1, size: 500 });

  let items = first.items || [];

  if ((first.total || 0) > items.length) {
    const second = await api.serialTitles({ q: "", page: 2, size: 500 });
    items = items.concat(second.items || []);
  }

  return items;
}

const EMPTY_TITLE = {
  recId: "",
  title: "",
  abbreviated: "",
  acquisitionType: "S",
  bound: "",
  annualIndex: "",
  direct: "",
  university: "",
  inflibnet: "",
  requestCopies: "",
  approvedCopies: "",
  pricePerIssue: "",
  conversionRate: "",
  issn: "",
  coden: "",
  classNo: "",
  publisherCode: "",
  supplierCode: "",
  department: "",
  frequency: "",
  price: "",
  currency: "INR",
  status: "A",
  firstYear: "",
  edition: "",
  publisherCity: "",
  url: "",
  location: "",
  language: "",
  startDate: "",
  endDate: "",
  startVolume: "",
  startIssue: "",
  endVolume: "",
  endIssue: "",
  issuesPerVolume: "",
  leadTime: "",
  mode: "",
  budget: "",
  country: "",
  publisherCountry: "",
  supplierCity: "",
  supplierCountry: "",
  code: "",
  orderNo: "",
  invoiceNo: "",
  note: "",
};

function titleToForm(row) {
  if (!row) return { ...EMPTY_TITLE };

  return {
    recId: clean(row.s_recid),
    title: clean(row.s_title),
    abbreviated: clean(row.s_abr_title),
    acquisitionType: clean(row.s_ty_acqu) || "S",
    bound: clean(row.s_bound),
    annualIndex: clean(row.s_annual_idx),
    direct: clean(row.s_direct),
    university: clean(row.s_university),
    inflibnet: clean(row.s_inflibnet),
    requestCopies: clean(row.s_req_copy),
    approvedCopies: clean(row.s_appr_copy),
    pricePerIssue: clean(row.s_priceperissue),
    conversionRate: clean(row.s_conv_rate),
    issn: clean(row.s_issn),
    coden: clean(row.s_coden),
    classNo: clean(row.s_class_cd),
    publisherCode: clean(row.s_pub_cd),
    supplierCode: clean(row.s_sup_cd),
    department: clean(row.s_dept_cd),
    frequency: clean(row.s_freq_cd),
    price: clean(row.s_price),
    currency: clean(row.s_currency) || "INR",
    status: clean(row.s_status),
    firstYear: dateOnly(row.s_first_year),
    edition: clean(row.s_edition),
    publisherCity: clean(row.s_pub_city),
    url: clean(row.s_url),
    location: clean(row.s_location),
    language: clean(row.s_lan_cd),
    startDate: dateOnly(row.s_st_dt),
    endDate: dateOnly(row.s_en_dt),
    startVolume: clean(row.s_st_vol),
    startIssue: clean(row.s_st_iss),
    endVolume: clean(row.s_en_vol),
    endIssue: clean(row.s_en_iss),
    issuesPerVolume: clean(row.s_iss_per_vol),
    leadTime: clean(row.s_leadtime),
    mode: clean(row.s_mode),
    budget: clean(row.s_buget_cd),
    country: clean(row.s_country),
    publisherCountry: clean(row.s_pub_country),
    supplierCity: clean(row.s_sup_city),
    supplierCountry: clean(row.s_sup_country),
    code: clean(row.s_code),
    orderNo: clean(row.s_order_no),
    invoiceNo: clean(row.s_inv_no),
    note: clean(row.s_note),
  };
}

function TitleEditor({ open, recId, onClose, onSaved }) {
  const [currentId, setCurrentId] = useState(recId || "");

  const [form, setForm] = useState({ ...EMPTY_TITLE });

  const [schedule, setSchedule] = useState([]);

  const [suppliers, setSuppliers] = useState([]);

  const [frequencies, setFrequencies] = useState([]);

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");
  useEffect(() => {
    if (!open) return;
    let active = true;
    setError("");
    setSuccess("");
    setSchedule([]);
    setCurrentId(recId || "");
    api
      .serialSuppliers()
      .then((data) => active && setSuppliers(data.items || []))
      .catch(() => {});
    api
      .frequencies()
      .then((data) => active && setFrequencies(data.items || []))
      .catch(() => {});

    if (!recId) {
      setForm({ ...EMPTY_TITLE });

      return () => {
        active = false;
      };
    }
    setLoading(true);
    api
      .serialTitle(recId)
      .then((data) => {
        if (!active) return setForm(titleToForm(data));
        setSchedule(data.schedule || []);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [open, recId]);

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = async () => {
    setError("");
    setSuccess("");

    if (!form.title.trim()) {
      setError("Please enter the journal title.");

      return;
    }
    setBusy(true);

    try {
      if (!currentId) {
        const data = await api.createSerialTitle({
          ...form,
          recId: form.recId.trim(),
          price: priceNumber(form.price),
          pricePerIssue: priceNumber(form.pricePerIssue),
        });
        setCurrentId(data.s_recid);
        setForm(titleToForm(data));
        setSchedule(data.schedule || []);
        setSuccess(`Serial title ${data.s_recid} created.`);
        onSaved?.(`Serial title ${data.s_recid} created.`);
      } else {
        const data = await api.updateSerialTitle(currentId, {
          ...form,
          price: priceNumber(form.price),
          pricePerIssue: priceNumber(form.pricePerIssue),
        });
        setForm(titleToForm(data));
        setSchedule(data.schedule || []);
        setSuccess(`Serial title ${currentId} updated.`);
        onSaved?.(`Serial title ${currentId} updated.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!currentId) return;
    if (!window.confirm(`Delete serial title ${currentId}?`))
      return setBusy(true);
    setError("");

    try {
      await api.deleteSerialTitle(currentId);
      onSaved?.(`Serial title ${currentId} deleted.`);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorDialog
      open={open}
      title={currentId ? `Serial Title ${currentId}` : "New Serial Title"}
      subtitle={form.title || "Serials / Titles"}
      onClose={onClose}
      onSave={save}
      saveLabel={currentId ? "Save Changes" : "Create Title"}
      busy={busy}
      error={error}
      success={success}
      maxWidth="lg"
      extraActions={
        currentId ? (
          <Button
            color="error"
            startIcon={<AddOutlinedIcon />}
            onClick={remove}
            disabled={busy}
          >
            {" "}
            Delete{" "}
          </Button>
        ) : null
      }
    >
      {" "}
      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", p: 5 }}>
          {" "}
          <CircularProgress size={28} />{" "}
        </Box>
      ) : (
        <>
          {" "}
          <EditorSection title="Title Identification">
            {" "}
            <FieldGrid columns={3}>
              {" "}
              <TextField
                size="small"
                label="Record ID"
                value={form.recId}
                onChange={set("recId")}
                disabled={Boolean(currentId)}
                placeholder="Auto-generated"
              />{" "}
              <TextField
                size="small"
                label="Journal Title *"
                value={form.title}
                onChange={set("title")}
              />{" "}
              <TextField
                size="small"
                label="Abbreviated Title"
                value={form.abbreviated}
                onChange={set("abbreviated")}
              />{" "}
              <TextField
                size="small"
                label="ISSN"
                value={form.issn}
                onChange={set("issn")}
              />{" "}
              <TextField
                size="small"
                label="CODEN"
                value={form.coden}
                onChange={set("coden")}
              />{" "}
              <TextField
                size="small"
                label="Classification No"
                value={form.classNo}
                onChange={set("classNo")}
              />{" "}
              <TextField
                size="small"
                label="Edition"
                value={form.edition}
                onChange={set("edition")}
              />{" "}
              <TextField
                size="small"
                label="Language Code"
                value={form.language}
                onChange={set("language")}
              />{" "}
              <TextField
                size="small"
                label="Publisher Code"
                value={form.publisherCode}
                onChange={set("publisherCode")}
              />{" "}
              <TextField
                size="small"
                label="Publisher City"
                value={form.publisherCity}
                onChange={set("publisherCity")}
              />{" "}
              <TextField
                size="small"
                label="Publisher Country"
                value={form.publisherCountry}
                onChange={set("publisherCountry")}
              />{" "}
              <TextField
                size="small"
                label="URL"
                value={form.url}
                onChange={set("url")}
              />{" "}
            </FieldGrid>{" "}
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={2}
              label="Note"
              value={form.note}
              onChange={set("note")}
              sx={{ mt: 1 }}
            />{" "}
          </EditorSection>{" "}
          <EditorSection title="Acquisition and Subscription">
            {" "}
            <FieldGrid columns={3}>
              {" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Acquisition Type</InputLabel>{" "}
                <Select
                  label="Acquisition Type"
                  value={form.acquisitionType}
                  onChange={set("acquisitionType")}
                >
                  {" "}
                  {ACQUISITION_TYPES.map((item) => (
                    <MenuItem key={item.value} value={item.value}>
                      {" "}
                      {item.label}
                    </MenuItem>
                  ))}
                </Select>{" "}
              </FormControl>{" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Supplier</InputLabel>{" "}
                <Select
                  label="Supplier"
                  value={form.supplierCode}
                  onChange={set("supplierCode")}
                >
                  {" "}
                  <MenuItem value="">Not specified</MenuItem>{" "}
                  {suppliers.map((item) => (
                    <MenuItem key={item.a_s_cd} value={item.a_s_cd}>
                      {" "}
                      {item.a_s_cd} — {item.a_s_nm}
                    </MenuItem>
                  ))}
                </Select>{" "}
              </FormControl>{" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Frequency</InputLabel>{" "}
                <Select
                  label="Frequency"
                  value={form.frequency}
                  onChange={set("frequency")}
                >
                  {" "}
                  <MenuItem value="">Not specified</MenuItem>{" "}
                  {frequencies.map((item) => (
                    <MenuItem key={item.s_f_cd} value={item.s_f_cd}>
                      {" "}
                      {item.s_f_nm} ({item.s_f_cd})
                    </MenuItem>
                  ))}
                </Select>{" "}
              </FormControl>{" "}
              <TextField
                size="small"
                label="Department Code"
                value={form.department}
                onChange={set("department")}
              />{" "}
              <TextField
                size="small"
                label="Status Code"
                value={form.status}
                onChange={set("status")}
              />{" "}
              <TextField
                size="small"
                label="Budget Code"
                value={form.budget}
                onChange={set("budget")}
              />{" "}
              <TextField
                size="small"
                label="Mode"
                value={form.mode}
                onChange={set("mode")}
              />{" "}
              <TextField
                size="small"
                label="Lead Time"
                value={form.leadTime}
                onChange={set("leadTime")}
              />{" "}
              <TextField
                size="small"
                label="Location"
                value={form.location}
                onChange={set("location")}
              />{" "}
              <TextField
                size="small"
                label="Order No"
                value={form.orderNo}
                onChange={set("orderNo")}
              />{" "}
              <TextField
                size="small"
                label="Invoice No"
                value={form.invoiceNo}
                onChange={set("invoiceNo")}
              />{" "}
              <TextField
                size="small"
                label="Library Code"
                value={form.code}
                onChange={set("code")}
              />{" "}
              <TextField
                size="small"
                label="Annual Index"
                value={form.annualIndex}
                onChange={set("annualIndex")}
              />{" "}
              <TextField
                size="small"
                label="Bound Volume"
                value={form.bound}
                onChange={set("bound")}
              />{" "}
              <TextField
                size="small"
                label="Direct"
                value={form.direct}
                onChange={set("direct")}
              />{" "}
              <TextField
                size="small"
                label="University"
                value={form.university}
                onChange={set("university")}
              />{" "}
              <TextField
                size="small"
                label="INFLIBNET"
                value={form.inflibnet}
                onChange={set("inflibnet")}
              />{" "}
            </FieldGrid>{" "}
          </EditorSection>{" "}
          <EditorSection title="Price, Copies and Coverage">
            {" "}
            <FieldGrid columns={4}>
              {" "}
              <CurrencyPriceInput
                value={form.price}
                onChange={set("price")}
                onCurrency={(entry) =>
                  set("currency")(asChangeEvent(entry.code))
                }
              />{" "}
              <TextField
                size="small"
                label="Currency"
                value={form.currency}
                onChange={set("currency")}
              />{" "}
              <TextField
                size="small"
                label="Conversion Rate"
                value={form.conversionRate}
                onChange={set("conversionRate")}
              />{" "}
              <CurrencyPriceInput
                label="Price per Issue"
                value={form.pricePerIssue}
                onChange={set("pricePerIssue")}
                onCurrency={(entry) =>
                  set("currency")(asChangeEvent(entry.code))
                }
              />{" "}
              <TextField
                size="small"
                type="number"
                label="Requested Copies"
                value={form.requestCopies}
                onChange={set("requestCopies")}
              />{" "}
              <TextField
                size="small"
                type="number"
                label="Approved Copies"
                value={form.approvedCopies}
                onChange={set("approvedCopies")}
              />{" "}
              <TextField
                size="small"
                type="date"
                label="First Year"
                InputLabelProps={{ shrink: true }}
                value={form.firstYear}
                onChange={set("firstYear")}
              />{" "}
              <TextField
                size="small"
                label="Issues per Volume"
                value={form.issuesPerVolume}
                onChange={set("issuesPerVolume")}
              />{" "}
              <TextField
                size="small"
                type="date"
                label="Subscription Start"
                InputLabelProps={{ shrink: true }}
                value={form.startDate}
                onChange={set("startDate")}
              />{" "}
              <TextField
                size="small"
                type="date"
                label="Subscription End"
                InputLabelProps={{ shrink: true }}
                value={form.endDate}
                onChange={set("endDate")}
              />{" "}
              <TextField
                size="small"
                label="Start Volume"
                value={form.startVolume}
                onChange={set("startVolume")}
              />{" "}
              <TextField
                size="small"
                label="Start Issue"
                value={form.startIssue}
                onChange={set("startIssue")}
              />{" "}
              <TextField
                size="small"
                label="End Volume"
                value={form.endVolume}
                onChange={set("endVolume")}
              />{" "}
              <TextField
                size="small"
                label="End Issue"
                value={form.endIssue}
                onChange={set("endIssue")}
              />{" "}
              <TextField
                size="small"
                label="Country"
                value={form.country}
                onChange={set("country")}
              />{" "}
              <TextField
                size="small"
                label="Supplier City"
                value={form.supplierCity}
                onChange={set("supplierCity")}
              />{" "}
              <TextField
                size="small"
                label="Supplier Country"
                value={form.supplierCountry}
                onChange={set("supplierCountry")}
              />{" "}
            </FieldGrid>{" "}
          </EditorSection>{" "}
          {currentId ? (
            <EditorSection
              title="Recent Check-In Schedule"
              hint={`${schedule.length} latest issue(s)`}
            >
              {" "}
              <SimpleTable
                maxHeight="180px"
                rows={schedule}
                rowKey={(row, index) =>
                  `${row.s_s_srno ?? ""}-${row.s_s_recid ?? ""}-${index}`
                }
                columns={[
                  { key: "s_s_srno", label: "Sr No", width: 70 },
                  { key: "s_s_vol", label: "Volume" },
                  { key: "s_s_iss", label: "Issue" },
                  {
                    key: "s_s_exp_dt",
                    label: "Expected",
                    render: (row) => formatDate(row.s_s_exp_dt),
                  },
                  {
                    key: "s_s_rcpt_dt",
                    label: "Received",
                    render: (row) => formatDate(row.s_s_rcpt_dt),
                  },
                  { key: "s_s_status", label: "Status" },
                ]}
                empty="No check-in issues recorded for this title."
              />{" "}
            </EditorSection>
          ) : null}
        </>
      )}
    </EditorDialog>
  );
}

function TitlePanel() {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  const [editor, setEditor] = useState({ open: false, recId: "" });
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .serialTitles({ q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, page, reloadKey]);

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="soul-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setApplied(query.trim());
        }}
      >
        {" "}
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Journal title, ISSN, abbreviated title or code"
          sx={{ minWidth: 340, flex: "1 1 340px", maxWidth: 520 }}
          InputProps={{
            startAdornment: (
              <AddOutlinedIcon
                fontSize="small"
                sx={{ mr: 1, color: "text.disabled" }}
              />
            ),
          }}
        />{" "}
        <Button type="submit" variant="contained" sx={{ height: 38 }}>
          {" "}
          Search{" "}
        </Button>{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setEditor({ open: true, recId: "" })}
        >
          {" "}
          New Title{" "}
        </Button>{" "}
        <Typography className="result-count">
          {total} serial title(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="s_recid"
        onRowClick={(row) => setEditor({ open: true, recId: row.s_recid })}
        columns={[
          { key: "s_recid", label: "Rec ID", width: 85 },
          {
            key: "s_title",
            label: "Journal Title",
            maxWidth: 380,
            render: (row) => dash(row.s_title),
          },
          { key: "s_issn", label: "ISSN", render: (row) => dash(row.s_issn) },
          {
            key: "frequency",
            label: "Frequency",
            render: (row) => dash(row.frequency),
          },
          {
            key: "supplier",
            label: "Vendor",
            maxWidth: 210,
            render: (row) => dash(row.supplier),
          },
          {
            key: "s_price",
            label: "Price",
            align: "right",
            render: (row) => formatMoney(row.s_price),
          },
          { key: "s_currency", label: "Currency" },
          { key: "s_status", label: "Status" },
          {
            key: "s_first_year",
            label: "First Year",
            render: (row) => formatDate(row.s_first_year),
          },
        ]}
        empty="No serial titles found."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <TitleEditor
        open={editor.open}
        recId={editor.recId}
        onClose={() => setEditor({ open: false, recId: "" })}
        onSaved={() => setReloadKey((value) => value + 1)}
      />{" "}
    </Box>
  );
}

const EMPTY_SUB = {
  orderNo: "",
  orderDate: today(),
  type: "R",
  cancelled: "N",
  orderType: "F",
  remark: "",
  cancelDate: "",
  supplier: "",
  supplierCity: "",
  supplierCountry: "",
  pubSup: "",
  cancelRemark: "",
  invoiceStatus: "N",
  orderPrice: "",
};

function SubscriptionEditor({ open, orderNo, onClose, onSaved }) {
  const [currentNo, setCurrentNo] = useState(orderNo || "");

  const [form, setForm] = useState({ ...EMPTY_SUB });

  const [items, setItems] = useState([]);

  const [titles, setTitles] = useState([]);

  const [suppliers, setSuppliers] = useState([]);

  const [itemForm, setItemForm] = useState({
    recId: "",
    copies: 1,
    price: "",
    startDate: "",
    endDate: "",
    startVolume: "",
    startIssue: "",
    endVolume: "",
    endIssue: "",
  });

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");
  useEffect(() => {
    if (!open) return;
    let active = true;
    setError("");
    setSuccess("");
    setItems([]);
    setCurrentNo(orderNo || "");
    setItemForm({
      recId: "",
      copies: 1,
      price: "",
      startDate: "",
      endDate: "",
      startVolume: "",
      startIssue: "",
      endVolume: "",
      endIssue: "",
    });
    loadAllTitles()
      .then((data) => active && setTitles(data))
      .catch(() => {});
    api
      .serialSuppliers()
      .then((data) => active && setSuppliers(data.items || []))
      .catch(() => {});

    if (!orderNo) {
      setForm({ ...EMPTY_SUB });

      return () => {
        active = false;
      };
    }
    setLoading(true);
    api
      .subscription(orderNo)
      .then((data) => {
        if (!active)
          return setForm({
            orderNo: clean(data.s_order_no),
            orderDate: dateOnly(data.s_order_dt),
            type: clean(data.s_type) || "R",
            cancelled: clean(data.s_cancel) || "N",
            orderType: clean(data.s_order_type) || "F",
            remark: clean(data.s_remark),
            cancelDate: dateOnly(data.s_cancel_dt),
            supplier: clean(data.s_sup_cd),
            supplierCity: clean(data.s_sup_city),
            supplierCountry: clean(data.s_sup_country),
            pubSup: clean(data.s_pubsup),
            cancelRemark: clean(data.s_canremark),
            invoiceStatus: clean(data.s_invstatus) || "N",
            orderPrice: clean(data.s_order_price),
          });
        setItems(data.items || []);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [open, orderNo]);

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const setItem = (key) => (event) =>
    setItemForm((current) => ({ ...current, [key]: event.target.value }));

  const save = async () => {
    setError("");
    setSuccess("");
    setBusy(true);

    try {
      if (!currentNo) {
        const data = await api.createSubscription(form);
        setCurrentNo(data.s_order_no);
        setForm((current) => ({ ...current, orderNo: data.s_order_no }));
        setItems(data.items || []);
        setSuccess(
          `Subscription ${data.s_order_no} created. Add serial titles below.`,
        );
        onSaved?.(`Subscription ${data.s_order_no} created.`);
      } else {
        await api.updateSubscription(currentNo, form);
        setSuccess(`Subscription ${currentNo} updated.`);
        onSaved?.(`Subscription ${currentNo} updated.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const addItem = async () => {
    setError("");
    setSuccess("");

    if (!currentNo) {
      setError("Save the subscription header before adding titles.");

      return;
    }

    if (!itemForm.recId) {
      setError("Please select the serial title to add.");

      return;
    }
    setBusy(true);

    try {
      const data = await api.addSubscriptionItem(currentNo, itemForm);
      setItems(data.items || []);
      setItemForm({
        recId: "",
        copies: 1,
        price: "",
        startDate: "",
        endDate: "",
        startVolume: "",
        startIssue: "",
        endVolume: "",
        endIssue: "",
      });
      setSuccess("Serial title added to the subscription.");
      onSaved?.(`Subscription ${currentNo} updated.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async (row) => {
    if (
      !window.confirm(`Remove ${row.s_recid} from subscription ${currentNo}?`)
    )
      return setBusy(true);
    setError("");

    try {
      const data = await api.removeSubscriptionItem(currentNo, row.s_recid);
      setItems(data.items || []);
      setSuccess("Serial title removed from the subscription.");
      onSaved?.(`Subscription ${currentNo} updated.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorDialog
      open={open}
      title={currentNo ? `Subscription ${currentNo}` : "New Subscription"}
      subtitle={
        form.supplier
          ? `Serials / Subscription — ${form.supplier}`
          : "Serials / Subscription"
      }
      onClose={onClose}
      onSave={save}
      saveLabel={currentNo ? "Save Changes" : "Create Subscription"}
      busy={busy}
      error={error}
      success={success}
      maxWidth="lg"
    >
      {" "}
      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", p: 5 }}>
          {" "}
          <CircularProgress size={28} />{" "}
        </Box>
      ) : (
        <>
          {" "}
          <EditorSection title="Subscription Header">
            {" "}
            <FieldGrid columns={3}>
              {" "}
              <TextField
                size="small"
                label="Order No"
                value={form.orderNo}
                onChange={set("orderNo")}
                disabled={Boolean(currentNo)}
                placeholder="Auto-generated"
              />{" "}
              <TextField
                size="small"
                type="date"
                label="Order Date"
                InputLabelProps={{ shrink: true }}
                value={form.orderDate}
                onChange={set("orderDate")}
              />{" "}
              <TextField
                size="small"
                label="Type (R / N)"
                value={form.type}
                onChange={set("type")}
              />{" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Supplier</InputLabel>{" "}
                <Select
                  label="Supplier"
                  value={form.supplier}
                  onChange={set("supplier")}
                >
                  {" "}
                  <MenuItem value="">Not specified</MenuItem>{" "}
                  {suppliers.map((item) => (
                    <MenuItem key={item.a_s_cd} value={item.a_s_cd}>
                      {" "}
                      {item.a_s_cd} — {item.a_s_nm}
                    </MenuItem>
                  ))}
                </Select>{" "}
              </FormControl>{" "}
              <TextField
                size="small"
                label="Supplier City"
                value={form.supplierCity}
                onChange={set("supplierCity")}
              />{" "}
              <TextField
                size="small"
                label="Supplier Country"
                value={form.supplierCountry}
                onChange={set("supplierCountry")}
              />{" "}
              <TextField
                size="small"
                label="Order Type (F / S)"
                value={form.orderType}
                onChange={set("orderType")}
              />{" "}
              <TextField
                size="small"
                label="Invoice Status"
                value={form.invoiceStatus}
                onChange={set("invoiceStatus")}
              />{" "}
              <TextField
                size="small"
                label="Order Price"
                value={form.orderPrice}
                onChange={set("orderPrice")}
              />{" "}
              <TextField
                size="small"
                label="Publisher / Supplier Ref"
                value={form.pubSup}
                onChange={set("pubSup")}
              />{" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Cancelled</InputLabel>{" "}
                <Select
                  label="Cancelled"
                  value={form.cancelled}
                  onChange={set("cancelled")}
                >
                  {" "}
                  <MenuItem value="N">No</MenuItem>{" "}
                  <MenuItem value="Y">Yes</MenuItem>{" "}
                </Select>{" "}
              </FormControl>{" "}
              <TextField
                size="small"
                type="date"
                label="Cancellation Date"
                InputLabelProps={{ shrink: true }}
                value={form.cancelDate}
                onChange={set("cancelDate")}
              />{" "}
            </FieldGrid>{" "}
            <FieldGrid columns={2}>
              {" "}
              <TextField
                size="small"
                multiline
                minRows={2}
                label="Remark"
                value={form.remark}
                onChange={set("remark")}
              />{" "}
              <TextField
                size="small"
                multiline
                minRows={2}
                label="Cancellation Remark"
                value={form.cancelRemark}
                onChange={set("cancelRemark")}
              />{" "}
            </FieldGrid>{" "}
          </EditorSection>{" "}
          <EditorSection
            title="Titles in this Subscription"
            hint={
              currentNo
                ? `${items.length} title(s) attached`
                : "Save the header first to attach titles"
            }
          >
            {" "}
            <SimpleTable
              maxHeight="220px"
              rows={items}
              rowKey={(row) => `${row.s_recid}-${row.s_order_no}`}
              columns={[
                { key: "s_recid", label: "Rec ID", width: 85 },
                {
                  key: "s_s_nm",
                  label: "Title",
                  maxWidth: 320,
                  render: (row) => dash(row.s_s_nm || row.s_title),
                },
                { key: "s_st_vol", label: "From Vol" },
                { key: "s_st_iss", label: "From Issue" },
                { key: "s_en_vol", label: "To Vol" },
                { key: "s_en_iss", label: "To Issue" },
                { key: "s_copy", label: "Copies", align: "right" },
                {
                  key: "s_price",
                  label: "Price",
                  align: "right",
                  render: (row) => formatMoney(row.s_price),
                },
                { key: "s_status", label: "Status" },
                {
                  key: "actions",
                  label: "",
                  align: "right",
                  render: (row) => (
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => removeItem(row)}
                      title="Remove title"
                    >
                      {" "}
                      <CloseOutlinedIcon fontSize="small" />{" "}
                    </IconButton>
                  ),
                },
              ]}
              empty="No serial titles are attached to this subscription."
            />{" "}
            <Box className="soul-toolbar" sx={{ mt: 1, mb: 0 }}>
              {" "}
              <Autocomplete
                size="small"
                sx={{ minWidth: 300, flex: "1 1 300px", maxWidth: 460 }}
                options={titles}
                value={
                  titles.find((item) => item.s_recid === itemForm.recId) || null
                }
                getOptionLabel={(option) =>
                  `${option.s_recid} — ${option.s_title || ""}`
                }
                isOptionEqualToValue={(option, value) =>
                  option.s_recid === value.s_recid
                }
                onChange={(_event, next) =>
                  setItemForm((current) => ({
                    ...current,
                    recId: next ? next.s_recid : "",
                  }))
                }
                renderInput={(params) => (
                  <TextField {...params} label="Serial Title" />
                )}
              />{" "}
              <TextField
                size="small"
                type="number"
                label="Copies"
                value={itemForm.copies}
                onChange={setItem("copies")}
                sx={{ width: 95 }}
              />{" "}
              <TextField
                size="small"
                label="Price"
                value={itemForm.price}
                onChange={setItem("price")}
                sx={{ width: 110 }}
              />{" "}
              <TextField
                size="small"
                label="From Vol"
                value={itemForm.startVolume}
                onChange={setItem("startVolume")}
                sx={{ width: 100 }}
              />{" "}
              <TextField
                size="small"
                label="From Issue"
                value={itemForm.startIssue}
                onChange={setItem("startIssue")}
                sx={{ width: 105 }}
              />{" "}
              <TextField
                size="small"
                label="To Vol"
                value={itemForm.endVolume}
                onChange={setItem("endVolume")}
                sx={{ width: 95 }}
              />{" "}
              <TextField
                size="small"
                label="To Issue"
                value={itemForm.endIssue}
                onChange={setItem("endIssue")}
                sx={{ width: 100 }}
              />{" "}
              <Button
                variant="contained"
                startIcon={<AddOutlinedIcon />}
                onClick={addItem}
                disabled={busy || !currentNo}
              >
                {" "}
                Add Title{" "}
              </Button>{" "}
            </Box>{" "}
            <FieldGrid columns={2}>
              {" "}
              <TextField
                size="small"
                type="date"
                label="Subscription From"
                InputLabelProps={{ shrink: true }}
                value={itemForm.startDate}
                onChange={setItem("startDate")}
              />{" "}
              <TextField
                size="small"
                type="date"
                label="Subscription To"
                InputLabelProps={{ shrink: true }}
                value={itemForm.endDate}
                onChange={setItem("endDate")}
              />{" "}
            </FieldGrid>{" "}
          </EditorSection>{" "}
        </>
      )}
    </EditorDialog>
  );
}

function SubscriptionPanel({ tab = "order" }) {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  const [editor, setEditor] = useState({ open: false, orderNo: "" });

  const [report, setReport] = useState(SUBSCRIPTION_REPORTS[0]);

  const visible =
    tab === "cancel"
      ? rows.filter((row) => String(row.s_cancel || "").toUpperCase() === "Y")
      : tab === "order"
        ? rows.filter((row) => String(row.s_cancel || "").toUpperCase() !== "Y")
        : rows;
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .subscriptions({ q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, page, reloadKey]);

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="soul-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setApplied(query.trim());
        }}
      >
        {" "}
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Order number, vendor code or vendor name"
          sx={{ minWidth: 340, flex: "1 1 340px", maxWidth: 520 }}
          InputProps={{
            startAdornment: (
              <AddOutlinedIcon
                fontSize="small"
                sx={{ mr: 1, color: "text.disabled" }}
              />
            ),
          }}
        />{" "}
        <Button type="submit" variant="contained" sx={{ height: 38 }}>
          {" "}
          Search{" "}
        </Button>{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setEditor({ open: true, orderNo: "" })}
        >
          {" "}
          New Subscription{" "}
        </Button>{" "}
        {tab === "reports" ? (
          <FormControl size="small" sx={{ minWidth: 170 }}>
            {" "}
            <InputLabel>Report</InputLabel>{" "}
            <Select
              label="Report"
              value={report}
              onChange={(event) => setReport(event.target.value)}
            >
              {" "}
              {SUBSCRIPTION_REPORTS.map((name) => (
                <MenuItem key={name} value={name}>
                  {" "}
                  {name}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>
        ) : null}
        {tab === "reports" ? (
          <Button variant="outlined" onClick={() => window.print()}>
            {" "}
            Print{" "}
          </Button>
        ) : null}
        <Typography className="result-count">
          {visible.length} subscription(s)
        </Typography>{" "}
      </Box>{" "}
      {tab === "reports" ? (
        <Typography className="soul-panel-title">{report}</Typography>
      ) : null}
      {tab === "cancel" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Cancelled subscriptions are kept for audit. Open a subscription to
          review its cancellation date and remark.{" "}
        </Alert>
      ) : null}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={visible}
        rowKey="s_order_no"
        onRowClick={(row) => setEditor({ open: true, orderNo: row.s_order_no })}
        columns={[
          { key: "s_order_no", label: "Order No", width: 190 },
          {
            key: "s_order_dt",
            label: "Order Date",
            render: (row) => formatDate(row.s_order_dt),
          },
          { key: "s_order_type", label: "Order Type" },
          {
            key: "item_type",
            label: "Type",
            render: (row) => dash(row.s_type),
          },
          {
            key: "supplier",
            label: "Vendor",
            maxWidth: 250,
            render: (row) => dash(row.supplier),
          },
          { key: "items", label: "Titles", align: "right" },
          {
            key: "s_order_price",
            label: "Order Amount",
            align: "right",
            render: (row) => formatMoney(row.s_order_price),
          },
          {
            key: "s_cancel",
            label: "Cancelled",
            render: (row) => (
              <Chip
                size="small"
                variant="outlined"
                color={
                  String(row.s_cancel || "").toUpperCase() === "Y"
                    ? "error"
                    : "success"
                }
                label={
                  String(row.s_cancel || "").toUpperCase() === "Y"
                    ? "Yes"
                    : "No"
                }
                sx={{ height: 20 }}
              />
            ),
          },
          { key: "s_invstatus", label: "Invoice Status" },
        ]}
        empty={
          tab === "cancel"
            ? "No cancelled subscriptions."
            : tab === "reports"
              ? "No subscriptions found."
              : "No active subscriptions found."
        }
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <SubscriptionEditor
        open={editor.open}
        orderNo={editor.orderNo}
        onClose={() => setEditor({ open: false, orderNo: "" })}
        onSaved={() => setReloadKey((value) => value + 1)}
      />{" "}
    </Box>
  );
}

const EMPTY_SUGGESTION = {
  date: today(),
  department: "",
  requestedBy: "",
  status: "S",
  fromDate: "",
  toDate: "",
  title: "",
  publisher: "",
  publisherCity: "",
  publisherCountry: "",
  supplier: "",
  budget: "",
  price: "",
  currency: "INR",
  conversionRate: "",
  discount: "",
  postage: "",
  approvedCopies: "",
  approvedDate: "",
  approvedBy: "",
  remark: "",
  requestCopies: 1,
  issn: "",
  frequency: "",
  subject: "",
  edition: "",
};

function SuggestionEditor({ open, requestNo, onClose, onSaved }) {
  const [currentNo, setCurrentNo] = useState(requestNo || null);

  const [form, setForm] = useState({ ...EMPTY_SUGGESTION });

  const [suppliers, setSuppliers] = useState([]);

  const [frequencies, setFrequencies] = useState([]);

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");
  useEffect(() => {
    if (!open) return;
    let active = true;
    setError("");
    setSuccess("");
    setCurrentNo(requestNo || null);
    api
      .serialSuppliers()
      .then((data) => active && setSuppliers(data.items || []))
      .catch(() => {});
    api
      .frequencies()
      .then((data) => active && setFrequencies(data.items || []))
      .catch(() => {});

    if (!requestNo) {
      setForm({ ...EMPTY_SUGGESTION });

      return () => {
        active = false;
      };
    }
    setLoading(true);
    api
      .serialSuggestion(requestNo)
      .then((data) => {
        if (!active)
          return setForm({
            date: dateOnly(data.s_r_date),
            department: clean(data.s_r_dept_cd),
            requestedBy: clean(data.s_r_nm),
            status: clean(data.s_r_status) || "S",
            fromDate: dateOnly(data.s_r_from_dt),
            toDate: dateOnly(data.s_r_to_dt),
            title: clean(data.s_r_title),
            publisher: clean(data.s_r_pub_cd),
            publisherCity: clean(data.s_r_pub_city),
            publisherCountry: clean(data.s_r_pub_country),
            supplier: clean(data.s_r_sup_cd),
            budget: clean(data.s_r_budget_cd),
            price: clean(data.s_r_price),
            currency: clean(data.s_r_currency_cd) || "INR",
            conversionRate: clean(data.s_r_conv_rate),
            discount: clean(data.s_r_discount),
            postage: clean(data.s_r_post_amt),
            approvedCopies: clean(data.s_r_appr_copy),
            approvedDate: dateOnly(data.s_r_appr_dt),
            approvedBy: clean(data.s_r_appr_by),
            remark: clean(data.s_r_remark),
            requestCopies: clean(data.s_r_req_copy) || 1,
            issn: clean(data.s_r_issn),
            frequency: clean(data.s_r_freq_cd),
            subject: clean(data.s_r_sub_cd),
            edition: clean(data.s_r_edition),
          });
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [open, requestNo]);

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = async () => {
    setError("");
    setSuccess("");

    if (!form.title.trim()) {
      setError("Please enter the journal title.");

      return;
    }
    setBusy(true);

    try {
      if (!currentNo) {
        const data = await api.createSerialSuggestion({
          ...form,
          price: priceNumber(form.price),
        });
        setCurrentNo(Number(data.s_r_no));
        setSuccess(`Serial suggestion ${data.s_r_no} created.`);
        onSaved?.(`Serial suggestion ${data.s_r_no} created.`);
      } else {
        await api.updateSerialSuggestion(currentNo, {
          ...form,
          price: priceNumber(form.price),
        });
        setSuccess(`Serial suggestion ${currentNo} updated.`);
        onSaved?.(`Serial suggestion ${currentNo} updated.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!currentNo) return;
    if (!window.confirm(`Delete serial suggestion ${currentNo}?`))
      return setBusy(true);
    setError("");

    try {
      await api.deleteSerialSuggestion(currentNo);
      onSaved?.(`Serial suggestion ${currentNo} deleted.`);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorDialog
      open={open}
      title={
        currentNo ? `Serial Suggestion ${currentNo}` : "New Serial Suggestion"
      }
      subtitle={form.title || "Serials / Suggestions"}
      onClose={onClose}
      onSave={save}
      saveLabel={currentNo ? "Save Changes" : "Create Suggestion"}
      busy={busy}
      error={error}
      success={success}
      maxWidth="lg"
      extraActions={
        currentNo ? (
          <Button
            color="error"
            startIcon={<AddOutlinedIcon />}
            onClick={remove}
            disabled={busy}
          >
            {" "}
            Delete{" "}
          </Button>
        ) : null
      }
    >
      {" "}
      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", p: 5 }}>
          {" "}
          <CircularProgress size={28} />{" "}
        </Box>
      ) : (
        <>
          {" "}
          <EditorSection title="Request Details">
            {" "}
            <FieldGrid columns={3}>
              {" "}
              <TextField
                size="small"
                type="date"
                label="Request Date"
                InputLabelProps={{ shrink: true }}
                value={form.date}
                onChange={set("date")}
              />{" "}
              <TextField
                size="small"
                label="Requested By"
                value={form.requestedBy}
                onChange={set("requestedBy")}
              />{" "}
              <TextField
                size="small"
                label="Department Code"
                value={form.department}
                onChange={set("department")}
              />{" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Status</InputLabel>{" "}
                <Select
                  label="Status"
                  value={form.status}
                  onChange={set("status")}
                >
                  {" "}
                  {SUGGESTION_STATUSES.map((item) => (
                    <MenuItem key={item.value} value={item.value}>
                      {" "}
                      {item.label}
                    </MenuItem>
                  ))}
                </Select>{" "}
              </FormControl>{" "}
              <TextField
                size="small"
                type="date"
                label="Subscription From"
                InputLabelProps={{ shrink: true }}
                value={form.fromDate}
                onChange={set("fromDate")}
              />{" "}
              <TextField
                size="small"
                type="date"
                label="Subscription To"
                InputLabelProps={{ shrink: true }}
                value={form.toDate}
                onChange={set("toDate")}
              />{" "}
              <TextField
                size="small"
                type="number"
                label="Requested Copies"
                value={form.requestCopies}
                onChange={set("requestCopies")}
              />{" "}
              <TextField
                size="small"
                type="number"
                label="Approved Copies"
                value={form.approvedCopies}
                onChange={set("approvedCopies")}
              />{" "}
              <TextField
                size="small"
                type="date"
                label="Approved On"
                InputLabelProps={{ shrink: true }}
                value={form.approvedDate}
                onChange={set("approvedDate")}
              />{" "}
              <TextField
                size="small"
                label="Approved By"
                value={form.approvedBy}
                onChange={set("approvedBy")}
              />{" "}
            </FieldGrid>{" "}
          </EditorSection>{" "}
          <EditorSection title="Journal Details">
            {" "}
            <FieldGrid columns={3}>
              {" "}
              <TextField
                size="small"
                label="Journal Title *"
                value={form.title}
                onChange={set("title")}
              />{" "}
              <TextField
                size="small"
                label="ISSN"
                value={form.issn}
                onChange={set("issn")}
              />{" "}
              <TextField
                size="small"
                label="Edition"
                value={form.edition}
                onChange={set("edition")}
              />{" "}
              <TextField
                size="small"
                label="Publisher"
                value={form.publisher}
                onChange={set("publisher")}
              />{" "}
              <TextField
                size="small"
                label="Publisher City"
                value={form.publisherCity}
                onChange={set("publisherCity")}
              />{" "}
              <TextField
                size="small"
                label="Publisher Country"
                value={form.publisherCountry}
                onChange={set("publisherCountry")}
              />{" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Frequency</InputLabel>{" "}
                <Select
                  label="Frequency"
                  value={form.frequency}
                  onChange={set("frequency")}
                >
                  {" "}
                  <MenuItem value="">Not specified</MenuItem>{" "}
                  {frequencies.map((item) => (
                    <MenuItem key={item.s_f_cd} value={item.s_f_cd}>
                      {" "}
                      {item.s_f_nm} ({item.s_f_cd})
                    </MenuItem>
                  ))}
                </Select>{" "}
              </FormControl>{" "}
              <TextField
                size="small"
                label="Subject Code"
                value={form.subject}
                onChange={set("subject")}
              />{" "}
            </FieldGrid>{" "}
          </EditorSection>{" "}
          <EditorSection title="Price and Supplier">
            {" "}
            <FieldGrid columns={4}>
              {" "}
              <CurrencyPriceInput
                value={form.price}
                onChange={set("price")}
                onCurrency={(entry) =>
                  set("currency")(asChangeEvent(entry.code))
                }
              />{" "}
              <TextField
                size="small"
                label="Currency"
                value={form.currency}
                onChange={set("currency")}
              />{" "}
              <TextField
                size="small"
                label="Conversion Rate"
                value={form.conversionRate}
                onChange={set("conversionRate")}
              />{" "}
              <TextField
                size="small"
                label="Discount"
                value={form.discount}
                onChange={set("discount")}
              />{" "}
              <TextField
                size="small"
                label="Postage"
                value={form.postage}
                onChange={set("postage")}
              />{" "}
              <TextField
                size="small"
                label="Budget Code"
                value={form.budget}
                onChange={set("budget")}
              />{" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Supplier</InputLabel>{" "}
                <Select
                  label="Supplier"
                  value={form.supplier}
                  onChange={set("supplier")}
                >
                  {" "}
                  <MenuItem value="">Not specified</MenuItem>{" "}
                  {suppliers.map((item) => (
                    <MenuItem key={item.a_s_cd} value={item.a_s_cd}>
                      {" "}
                      {item.a_s_cd} — {item.a_s_nm}
                    </MenuItem>
                  ))}
                </Select>{" "}
              </FormControl>{" "}
            </FieldGrid>{" "}
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={2}
              label="Remark"
              value={form.remark}
              onChange={set("remark")}
              sx={{ mt: 1 }}
            />{" "}
          </EditorSection>{" "}
        </>
      )}
    </EditorDialog>
  );
}

function SuggestionPanel({ tab = "new" }) {
  const initialStatus =
    tab === "approval" || tab === "select"
      ? "S"
      : tab === "rejected"
        ? "R"
        : tab === "merge"
          ? "A"
          : "";

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [status, setStatus] = useState(initialStatus);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  const [editor, setEditor] = useState({ open: false, requestNo: null });

  const [report, setReport] = useState(SUGGESTION_REPORTS[0]);
  useEffect(() => {
    setStatus(initialStatus);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .serialSuggestions({ q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, page, reloadKey]);

  const visible = status
    ? rows.filter((row) => String(row.s_r_status || "").trim() === status)
    : rows;
  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="soul-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setApplied(query.trim());
        }}
      >
        {" "}
        <FormControl size="small" sx={{ minWidth: 190 }}>
          {" "}
          <InputLabel>Status</InputLabel>{" "}
          <Select
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {" "}
            <MenuItem value="">All statuses</MenuItem>{" "}
            {SUGGESTION_STATUSES.map((item) => (
              <MenuItem key={item.value} value={item.value}>
                {" "}
                {item.label}
              </MenuItem>
            ))}
          </Select>{" "}
        </FormControl>{" "}
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Request no, journal title or ISSN"
          sx={{ minWidth: 300, flex: "1 1 300px", maxWidth: 480 }}
          InputProps={{
            startAdornment: (
              <AddOutlinedIcon
                fontSize="small"
                sx={{ mr: 1, color: "text.disabled" }}
              />
            ),
          }}
        />{" "}
        <Button type="submit" variant="contained" sx={{ height: 38 }}>
          {" "}
          Search{" "}
        </Button>{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setEditor({ open: true, requestNo: null })}
        >
          {" "}
          New Suggestion{" "}
        </Button>{" "}
        {tab === "reports" ? (
          <FormControl size="small" sx={{ minWidth: 170 }}>
            {" "}
            <InputLabel>Report</InputLabel>{" "}
            <Select
              label="Report"
              value={report}
              onChange={(event) => setReport(event.target.value)}
            >
              {" "}
              {SUGGESTION_REPORTS.map((name) => (
                <MenuItem key={name} value={name}>
                  {" "}
                  {name}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>
        ) : null}
        {tab === "reports" ? (
          <Button variant="outlined" onClick={() => window.print()}>
            {" "}
            Print{" "}
          </Button>
        ) : null}
        <Typography className="result-count">
          {total} suggestion(s)
        </Typography>{" "}
      </Box>{" "}
      {tab === "reports" ? (
        <Typography className="soul-panel-title">{report}</Typography>
      ) : null}
      {tab === "rejected" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Rejected requests are listed here. Open a request to review it, or
          approve it again from the Approval Process tab.{" "}
        </Alert>
      ) : null}
      {tab === "merge" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Approved requests can be merged into the serial title data from the
          request editor.{" "}
        </Alert>
      ) : null}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={visible}
        rowKey="s_r_no"
        onRowClick={(row) =>
          setEditor({ open: true, requestNo: Number(row.s_r_no) })
        }
        columns={[
          { key: "s_r_no", label: "Req No", width: 80 },
          {
            key: "s_r_date",
            label: "Date",
            render: (row) => formatDate(row.s_r_date),
          },
          {
            key: "s_r_title",
            label: "Journal Title",
            maxWidth: 340,
            render: (row) => dash(row.s_r_title),
          },
          {
            key: "s_r_issn",
            label: "ISSN",
            render: (row) => dash(row.s_r_issn),
          },
          {
            key: "supplier",
            label: "Supplier",
            maxWidth: 200,
            render: (row) => dash(row.supplier),
          },
          { key: "s_r_req_copy", label: "Req.", align: "right" },
          { key: "s_r_appr_copy", label: "Appr.", align: "right" },
          {
            key: "s_r_price",
            label: "Price",
            align: "right",
            render: (row) => formatMoney(row.s_r_price),
          },
          {
            key: "s_r_status",
            label: "Status",
            render: (row) => {
              const item = SUGGESTION_STATUSES.find(
                (option) =>
                  option.value === String(row.s_r_status || "").trim(),
              );

              return (
                <Chip
                  size="small"
                  variant="outlined"
                  label={item?.label || row.s_r_status || "—"}
                  sx={{ height: 20 }}
                />
              );
            },
          },
        ]}
        empty="No serial suggestions found."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <SuggestionEditor
        open={editor.open}
        requestNo={editor.requestNo}
        onClose={() => setEditor({ open: false, requestNo: null })}
        onSaved={() => setReloadKey((value) => value + 1)}
      />{" "}
    </Box>
  );
}

const EMPTY_INVOICE = {
  invoiceNo: "",
  invoiceDate: today(),
  party: "",
  receiptDate: "",
  orderNo: "",
  currency: "INR",
  conversionRate: "1",
  netAmount: "",
  remark: "",
  status: "N",
};

const EMPTY_PAYMENT = {
  paymentNo: "",
  invoiceNo: "",
  paymentDate: today(),
  amount: "",
  bank: "",
  branch: "",
  mode: "Cheque",
  modeNo: "",
  chequeDate: today(),
  remark: "",
  status: "N",
};

function PaymentPanel({ tab }) {
  const [data, setData] = useState({ invoices: [], payments: [] });

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [dialog, setDialog] = useState("");

  const [busy, setBusy] = useState(false);

  const [invoice, setInvoice] = useState({ ...EMPTY_INVOICE });

  const [payment, setPayment] = useState({ ...EMPTY_PAYMENT });

  const [report, setReport] = useState(PAYMENT_REPORTS[0]);

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      setData(await api.serialBilling());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const saveInvoice = async () => {
    setError("");
    setMessage("");

    if (!invoice.invoiceNo.trim()) {
      setError("Please enter the invoice number.");

      return;
    }
    setBusy(true);

    try {
      const result = await api.createSerialInvoice({
        ...invoice,
        netAmount: priceNumber(invoice.netAmount),
      });
      setMessage(result.message);
      setDialog("");
      setInvoice({ ...EMPTY_INVOICE });

      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const savePayment = async () => {
    setError("");
    setMessage("");

    if (!payment.invoiceNo.trim()) {
      setError("Please enter the invoice number.");

      return;
    }

    if (payment.amount === "") {
      setError("Please enter the payment amount.");

      return;
    }
    setBusy(true);

    try {
      const result = await api.createSerialPayment(payment);
      setMessage(result.message);
      setDialog("");
      setPayment({ ...EMPTY_PAYMENT });

      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {" "}
      <Box className="soul-toolbar">
        {" "}
        {tab === "invoice" ? (
          <Button
            variant="contained"
            startIcon={<AddOutlinedIcon />}
            onClick={() => {
              setError("");
              setMessage("");
              setDialog("invoice");
            }}
          >
            {" "}
            New Invoice{" "}
          </Button>
        ) : null}
        {tab === "pay" ? (
          <Button
            variant="contained"
            startIcon={<AddOutlinedIcon />}
            onClick={() => {
              setError("");
              setMessage("");
              setDialog("payment");
            }}
          >
            {" "}
            New Payment{" "}
          </Button>
        ) : null}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={load}
          disabled={loading}
        >
          {" "}
          Refresh{" "}
        </Button>{" "}
        {tab === "reports" ? (
          <FormControl size="small" sx={{ minWidth: 170 }}>
            {" "}
            <InputLabel>Report</InputLabel>{" "}
            <Select
              label="Report"
              value={report}
              onChange={(event) => setReport(event.target.value)}
            >
              {" "}
              {PAYMENT_REPORTS.map((name) => (
                <MenuItem key={name} value={name}>
                  {" "}
                  {name}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>
        ) : null}
        {tab === "reports" ? (
          <Button variant="outlined" onClick={() => window.print()}>
            {" "}
            Print{" "}
          </Button>
        ) : null}
        <Typography className="result-count">
          {" "}
          {tab === "reports"
            ? `${data.invoices?.length || 0} invoice(s) Â· ${data.payments?.length || 0} payment(s)`
            : tab === "pay"
              ? `${data.payments?.length || 0} payment(s)`
              : `${data.invoices?.length || 0} invoice(s)`}
        </Typography>{" "}
      </Box>{" "}
      {tab === "reports" ? (
        <Typography className="soul-panel-title">{report}</Typography>
      ) : null}
      {tab === "refund" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Refund process lists invoices and their recorded refund status. Refund
          amounts are entered on the invoice; use the report tab to print the
          refund register.{" "}
        </Alert>
      ) : null}
      {tab === "forward" || tab === "forwardvendor" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          {tab === "forward"
            ? "Forwarding to account records the invoice forwarding number, date and account."
            : "Forwarding to vendor records the payment forwarding number and date sent to the vendor."}
        </Alert>
      ) : null}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      {tab !== "pay" ? (
        <SimpleTable
          loading={loading}
          rows={data.invoices || []}
          rowKey="s_inv_id"
          columns={[
            { key: "s_inv_no", label: "Invoice No", width: 150 },
            {
              key: "s_inv_dt",
              label: "Invoice Date",
              render: (row) => formatDate(row.s_inv_dt),
            },
            {
              key: "s_inv_party",
              label: "Party",
              maxWidth: 250,
              render: (row) => dash(row.s_inv_party),
            },
            { key: "s_inv_orderno", label: "Order No", maxWidth: 160 },
            { key: "s_inv_currency", label: "Currency" },
            {
              key: "s_inv_net",
              label: "Net",
              align: "right",
              render: (row) => formatMoney(row.s_inv_net),
            },
            {
              key: "s_inv_amount",
              label: "Amount",
              align: "right",
              render: (row) => formatMoney(row.s_inv_amount),
            },
            {
              key: "s_inv_remain",
              label: "Balance",
              align: "right",
              render: (row) => formatMoney(row.s_inv_remain),
            },
            { key: "s_inv_status", label: "Status" },
          ]}
          empty="No serial invoices recorded."
        />
      ) : null}
      {tab !== "invoice" ? (
        <SimpleTable
          loading={loading}
          rows={data.payments || []}
          rowKey="s_pay_no"
          columns={[
            { key: "s_pay_no", label: "Payment No", width: 140 },
            {
              key: "s_pay_dt",
              label: "Payment Date",
              render: (row) => formatDate(row.s_pay_dt),
            },
            { key: "s_pay_invno", label: "Invoice No" },
            {
              key: "s_pay_amt",
              label: "Amount",
              align: "right",
              render: (row) => formatMoney(row.s_pay_amt),
            },
            { key: "s_pay_bank", label: "Bank" },
            { key: "s_pay_branch", label: "Branch" },
            { key: "s_pay_mode", label: "Mode" },
            { key: "s_pay_modeno", label: "Instrument No" },
            { key: "s_pay_status", label: "Status" },
          ]}
          empty="No serial payments recorded."
        />
      ) : null}
      <EditorDialog
        open={dialog === "invoice"}
        title="Serial Invoice"
        subtitle="Payment / Invoice Process"
        onClose={() => setDialog("")}
        onSave={saveInvoice}
        busy={busy}
        error={error}
        maxWidth="md"
      >
        {" "}
        <FieldGrid columns={3}>
          {" "}
          <TextField
            size="small"
            label="Invoice No *"
            value={invoice.invoiceNo}
            onChange={(event) =>
              setInvoice({ ...invoice, invoiceNo: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Invoice Date"
            InputLabelProps={{ shrink: true }}
            value={invoice.invoiceDate}
            onChange={(event) =>
              setInvoice({ ...invoice, invoiceDate: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Party"
            value={invoice.party}
            onChange={(event) =>
              setInvoice({ ...invoice, party: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Receipt Date"
            InputLabelProps={{ shrink: true }}
            value={invoice.receiptDate}
            onChange={(event) =>
              setInvoice({ ...invoice, receiptDate: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Order No"
            value={invoice.orderNo}
            onChange={(event) =>
              setInvoice({ ...invoice, orderNo: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Currency"
            value={invoice.currency}
            onChange={(event) =>
              setInvoice({ ...invoice, currency: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Conversion Rate"
            value={invoice.conversionRate}
            onChange={(event) =>
              setInvoice({ ...invoice, conversionRate: event.target.value })
            }
          />{" "}
          <CurrencyPriceInput
            label="Net Amount"
            value={invoice.netAmount}
            onChange={(event) =>
              setInvoice({ ...invoice, netAmount: event.target.value })
            }
            onCurrency={(entry) =>
              setInvoice({ ...invoice, currency: entry.code })
            }
          />{" "}
          <TextField
            size="small"
            label="Status"
            value={invoice.status}
            onChange={(event) =>
              setInvoice({ ...invoice, status: event.target.value })
            }
          />{" "}
        </FieldGrid>{" "}
        <TextField
          size="small"
          fullWidth
          multiline
          minRows={2}
          label="Remark"
          value={invoice.remark}
          onChange={(event) =>
            setInvoice({ ...invoice, remark: event.target.value })
          }
          sx={{ mt: 1 }}
        />{" "}
      </EditorDialog>{" "}
      <EditorDialog
        open={dialog === "payment"}
        title="Serial Payment"
        subtitle="Payment / Payment Process"
        onClose={() => setDialog("")}
        onSave={savePayment}
        busy={busy}
        error={error}
        maxWidth="md"
      >
        {" "}
        <FieldGrid columns={3}>
          {" "}
          <TextField
            size="small"
            label="Payment No"
            value={payment.paymentNo}
            onChange={(event) =>
              setPayment({ ...payment, paymentNo: event.target.value })
            }
            placeholder="Auto-generated"
          />{" "}
          <TextField
            size="small"
            label="Invoice No *"
            value={payment.invoiceNo}
            onChange={(event) =>
              setPayment({ ...payment, invoiceNo: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Payment Date"
            InputLabelProps={{ shrink: true }}
            value={payment.paymentDate}
            onChange={(event) =>
              setPayment({ ...payment, paymentDate: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Amount *"
            value={payment.amount}
            onChange={(event) =>
              setPayment({ ...payment, amount: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Bank"
            value={payment.bank}
            onChange={(event) =>
              setPayment({ ...payment, bank: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Branch"
            value={payment.branch}
            onChange={(event) =>
              setPayment({ ...payment, branch: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Mode"
            value={payment.mode}
            onChange={(event) =>
              setPayment({ ...payment, mode: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Instrument No"
            value={payment.modeNo}
            onChange={(event) =>
              setPayment({ ...payment, modeNo: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Cheque Date"
            InputLabelProps={{ shrink: true }}
            value={payment.chequeDate}
            onChange={(event) =>
              setPayment({ ...payment, chequeDate: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Status"
            value={payment.status}
            onChange={(event) =>
              setPayment({ ...payment, status: event.target.value })
            }
          />{" "}
        </FieldGrid>{" "}
        <TextField
          size="small"
          fullWidth
          multiline
          minRows={2}
          label="Remark"
          value={payment.remark}
          onChange={(event) =>
            setPayment({ ...payment, remark: event.target.value })
          }
          sx={{ mt: 1 }}
        />{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

const EMPTY_CHECKIN = {
  recId: "",
  volume: "",
  issue: "",
  publishedDate: "",
  expectedDate: "",
  status: "Expected",
  receivedDate: "",
  remark: "",
  price: "",
};

function statusForFilter(filter) {
  if (filter === "expected" || filter === "schedule" || filter === "reminder")
    return "Expected";

  if (filter === "received" || filter === "removereceived") return "Received";

  if (filter === "pending" || filter === "nonreceipt") return "Non-Received";

  return "";
}

function CheckinPanel({ filter, mode }) {
  const reportMode = mode === "reports" || mode === "checkinreport";

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [status, setStatus] = useState(statusForFilter(filter));

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [titles, setTitles] = useState([]);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  const [editor, setEditor] = useState({ open: false, row: null });
  useEffect(() => {
    setStatus(statusForFilter(filter));
    setPage(1);
  }, [filter]);
  useEffect(() => {
    loadAllTitles()
      .then(setTitles)
      .catch(() => {});
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setRows([]);
    api
      .serialCheckin({ q: applied, status, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, status, page, reloadKey]);

  const receive = async (row) => {
    setError("");
    setMessage("");

    try {
      await api.updateSerialCheckin(row.s_s_srno, {
        status: "Received",
        receivedDate: today(),
      });
      setMessage(`Issue ${row.s_s_srno} marked received.`);
      setReloadKey((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="soul-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setApplied(query.trim());
        }}
      >
        {" "}
        <FormControl size="small" sx={{ minWidth: 170 }}>
          {" "}
          <InputLabel>Status</InputLabel>{" "}
          <Select
            label="Status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            {" "}
            <MenuItem value="">All statuses</MenuItem>{" "}
            {CHECKIN_STATUSES.map((item) => (
              <MenuItem key={item} value={item}>
                {" "}
                {item}
              </MenuItem>
            ))}
          </Select>{" "}
        </FormControl>{" "}
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Serial record, title, volume or issue"
          sx={{ minWidth: 300, flex: "1 1 300px", maxWidth: 480 }}
          InputProps={{
            startAdornment: (
              <AddOutlinedIcon
                fontSize="small"
                sx={{ mr: 1, color: "text.disabled" }}
              />
            ),
          }}
        />{" "}
        <Button type="submit" variant="contained" sx={{ height: 38 }}>
          {" "}
          Search{" "}
        </Button>{" "}
        {!reportMode ? (
          <Button
            variant="outlined"
            startIcon={<AddOutlinedIcon />}
            onClick={() => setEditor({ open: true, row: null })}
          >
            {" "}
            New Issue{" "}
          </Button>
        ) : null}
        {reportMode ? (
          <Button variant="outlined" onClick={() => window.print()}>
            {" "}
            Print{" "}
          </Button>
        ) : null}
        <Typography className="result-count">{total} issue(s)</Typography>{" "}
      </Box>{" "}
      {mode === "checkinreport" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          The check-in report lists scheduled issues. Use the status filter or
          search terms to narrow the report before printing.{" "}
        </Alert>
      ) : null}
      {mode === "schedule" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Expected issues are generated from the subscription period, frequency
          and volume/issue settings. Use New Issue to add the next expected
          issue.{" "}
        </Alert>
      ) : null}
      {mode === "reminder" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Expected issues that have not arrived are listed here for reminder
          letters to the vendor.{" "}
        </Alert>
      ) : null}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row, index) =>
          `${row.s_s_srno ?? ""}-${row.s_s_recid ?? ""}-${index}`
        }
        onRowClick={
          reportMode ? undefined : (row) => setEditor({ open: true, row })
        }
        columns={[
          { key: "s_s_srno", label: "Sr No", width: 70 },
          { key: "s_s_recid", label: "Rec ID", width: 80 },
          {
            key: "s_title",
            label: "Journal Title",
            maxWidth: 320,
            render: (row) => dash(row.s_title),
          },
          { key: "s_s_vol", label: "Volume" },
          { key: "s_s_iss", label: "Issue" },
          {
            key: "s_s_exp_dt",
            label: "Expected",
            render: (row) => formatDate(row.s_s_exp_dt),
          },
          {
            key: "s_s_rcpt_dt",
            label: "Received",
            render: (row) => formatDate(row.s_s_rcpt_dt),
          },
          {
            key: "s_s_status",
            label: "Status",
            render: (row) => (
              <Chip
                size="small"
                variant="outlined"
                color={
                  row.s_s_status === "Received"
                    ? "success"
                    : row.s_s_status === "Expected"
                      ? "warning"
                      : "default"
                }
                label={row.s_s_status || "—"}
                sx={{ height: 20 }}
              />
            ),
          },
          {
            key: "s_s_priceperissue",
            label: "Price",
            align: "right",
            render: (row) => formatMoney(row.s_s_priceperissue),
          },
          ...(!reportMode
            ? [
                {
                  key: "actions",
                  label: "",
                  align: "right",
                  render: (row) =>
                    row.s_s_status !== "Received" ? (
                      <Button
                        size="small"
                        startIcon={<AddOutlinedIcon />}
                        onClick={(event) => {
                          event.stopPropagation();
                          receive(row);
                        }}
                      >
                        {" "}
                        Receive{" "}
                      </Button>
                    ) : null,
                },
              ]
            : []),
        ]}
        empty="No check-in issues found."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <CheckinEditor
        open={editor.open}
        row={editor.row}
        titles={titles}
        onClose={() => setEditor({ open: false, row: null })}
        onSaved={(text) => {
          setMessage(text);
          setReloadKey((value) => value + 1);
        }}
      />{" "}
    </Box>
  );
}

function CheckinEditor({ open, row, titles, onClose, onSaved }) {
  const [form, setForm] = useState({ ...EMPTY_CHECKIN });

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");
  useEffect(() => {
    if (!open) return setError("");
    setSuccess("");

    if (row) {
      setForm({
        recId: clean(row.s_s_recid),
        volume: clean(row.s_s_vol),
        issue: clean(row.s_s_iss),
        publishedDate: dateOnly(row.s_s_pub_dt),
        expectedDate: dateOnly(row.s_s_exp_dt),
        status: clean(row.s_s_status) || "Expected",
        receivedDate: dateOnly(row.s_s_rcpt_dt),
        remark: clean(row.s_s_remark),
        price: clean(row.s_s_priceperissue),
      });
    } else {
      setForm({ ...EMPTY_CHECKIN });
    }
  }, [open, row]);

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = async () => {
    setError("");
    setSuccess("");

    if (!form.recId) {
      setError("Please select the serial title.");

      return;
    }

    if (!form.volume.trim() && !form.issue.trim()) {
      setError("Please enter the volume or issue number.");

      return;
    }
    setBusy(true);

    try {
      if (row) {
        await api.updateSerialCheckin(row.s_s_srno, {
          status: form.status,
          receivedDate: form.receivedDate,
          expectedDate: form.expectedDate,
          remark: form.remark,
          volume: form.volume,
          issue: form.issue,
          price: form.price,
        });
        setSuccess(`Issue ${row.s_s_srno} updated.`);
        onSaved?.(`Issue ${row.s_s_srno} updated.`);
      } else {
        const data = await api.createSerialCheckin(form);
        setSuccess(`Issue ${data.srNo} added to the check-in schedule.`);
        onSaved?.(`Issue ${data.srNo} added to the check-in schedule.`);
        setForm({ ...EMPTY_CHECKIN, recId: form.recId });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!row) return;
    if (!window.confirm(`Delete check-in issue ${row.s_s_srno}?`))
      return setBusy(true);
    setError("");

    try {
      await api.deleteSerialCheckin(row.s_s_srno);
      onSaved?.(`Issue ${row.s_s_srno} deleted.`);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorDialog
      open={open}
      title={row ? `Check-In Issue ${row.s_s_srno}` : "New Check-In Issue"}
      subtitle={row?.s_title || "Serials / Check-In"}
      onClose={onClose}
      onSave={save}
      saveLabel={row ? "Save Changes" : "Add Issue"}
      busy={busy}
      error={error}
      success={success}
      maxWidth="md"
      extraActions={
        row ? (
          <Button
            color="error"
            startIcon={<AddOutlinedIcon />}
            onClick={remove}
            disabled={busy}
          >
            {" "}
            Delete{" "}
          </Button>
        ) : null
      }
    >
      {" "}
      <FieldGrid columns={3}>
        {" "}
        <Autocomplete
          size="small"
          options={titles}
          value={titles.find((item) => item.s_recid === form.recId) || null}
          getOptionLabel={(option) =>
            `${option.s_recid} — ${option.s_title || ""}`
          }
          isOptionEqualToValue={(option, value) =>
            option.s_recid === value.s_recid
          }
          onChange={(_event, next) =>
            setForm((current) => ({
              ...current,
              recId: next ? next.s_recid : "",
            }))
          }
          disabled={Boolean(row)}
          renderInput={(params) => (
            <TextField {...params} label="Serial Title *" />
          )}
          sx={{ gridColumn: "span 2" }}
        />{" "}
        <TextField
          size="small"
          label="Volume"
          value={form.volume}
          onChange={set("volume")}
        />{" "}
        <TextField
          size="small"
          label="Issue"
          value={form.issue}
          onChange={set("issue")}
        />{" "}
        <TextField
          size="small"
          type="date"
          label="Published Date"
          InputLabelProps={{ shrink: true }}
          value={form.publishedDate}
          onChange={set("publishedDate")}
          disabled={Boolean(row)}
        />{" "}
        <TextField
          size="small"
          type="date"
          label="Expected Date"
          InputLabelProps={{ shrink: true }}
          value={form.expectedDate}
          onChange={set("expectedDate")}
        />{" "}
        <FormControl size="small" fullWidth>
          {" "}
          <InputLabel>Status</InputLabel>{" "}
          <Select label="Status" value={form.status} onChange={set("status")}>
            {" "}
            {CHECKIN_STATUSES.map((item) => (
              <MenuItem key={item} value={item}>
                {" "}
                {item}
              </MenuItem>
            ))}
          </Select>{" "}
        </FormControl>{" "}
        <TextField
          size="small"
          type="date"
          label="Received Date"
          InputLabelProps={{ shrink: true }}
          value={form.receivedDate}
          onChange={set("receivedDate")}
        />{" "}
        <TextField
          size="small"
          label="Price per Issue"
          value={form.price}
          onChange={set("price")}
        />{" "}
        <TextField
          size="small"
          label="Remark"
          value={form.remark}
          onChange={set("remark")}
          sx={{ gridColumn: "span 2" }}
        />{" "}
      </FieldGrid>{" "}
      {!row ? (
        <Alert severity="info" sx={{ mt: 1.5 }}>
          {" "}
          Expected issues can be added one at a time. Received issues become
          available for binding records.{" "}
        </Alert>
      ) : null}
    </EditorDialog>
  );
}

const EMPTY_BINDING = {
  bindingNo: "",
  binderCode: "",
  budget: "",
  price: "",
  setPrice: "",
  orderNo: "",
  sendDate: "",
  expectedDate: "",
  receivedDate: "",
  bindingType: "TCB",
  accessionNo: "",
  remark: "",
  location: "",
  startPage: "",
  endPage: "",
  classNo: "",
  index: "",
};

function BindingEditor({ open, row, mode, suppliers, onClose, onSaved }) {
  const [form, setForm] = useState({ ...EMPTY_BINDING });

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");
  useEffect(() => {
    if (!open) return setError("");
    setSuccess("");

    if (row) {
      setForm({
        bindingNo: clean(row.s_b_no),
        binderCode: clean(row.s_b_binder_cd),
        budget: clean(row.s_b_budget_cd),
        price: clean(row.s_b_price),
        setPrice: clean(row.s_b_set_price),
        orderNo: clean(row.s_b_order_no),
        sendDate: dateOnly(row.s_b_send_dt),
        expectedDate: dateOnly(row.s_b_exp_dt),
        receivedDate: dateOnly(row.s_b_rcpt_dt),
        bindingType: clean(row.s_b_bindtype) || "TCB",
        accessionNo: clean(row.s_b_access_no),
        remark: clean(row.s_b_remark),
        location: clean(row.s_b_location),
        startPage: clean(row.s_b_stpg),
        endPage: clean(row.s_b_enpg),
        classNo: clean(row.s_b_class_cd),
        index: clean(row.s_b_index),
      });
    } else {
      setForm({
        ...EMPTY_BINDING,
        bindingType: mode === "inhouse" ? "IHB" : "TCB",
      });
    }
  }, [open, row, mode]);

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = async () => {
    setError("");
    setSuccess("");

    if (!form.bindingNo.trim()) {
      setError("Please enter the binding number.");

      return;
    }
    setBusy(true);

    try {
      if (row) {
        await api.updateSerialBinding(row.s_b_sr_no, form);
        setSuccess(`Binding record ${row.s_b_sr_no} updated.`);
        onSaved?.(`Binding record ${row.s_b_sr_no} updated.`);
      } else {
        const data = await api.createSerialBinding(form);
        setSuccess(`Binding ${data.bindingNo} created.`);
        onSaved?.(`Binding ${data.bindingNo} created.`);
        setForm({ ...EMPTY_BINDING, bindingType: form.bindingType });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!row) return;
    if (!window.confirm(`Delete binding record ${row.s_b_sr_no}?`))
      return setBusy(true);
    setError("");

    try {
      await api.deleteSerialBinding(row.s_b_sr_no);
      onSaved?.(`Binding record ${row.s_b_sr_no} deleted.`);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorDialog
      open={open}
      title={
        row
          ? `Binding Record ${row.s_b_sr_no}`
          : mode === "inhouse"
            ? "New In-House Binding"
            : "New Commercial Binding"
      }
      subtitle={row?.binder || "Serials / Binding"}
      onClose={onClose}
      onSave={save}
      saveLabel={row ? "Save Changes" : "Create Binding"}
      busy={busy}
      error={error}
      success={success}
      maxWidth="md"
      extraActions={
        row ? (
          <Button
            color="error"
            startIcon={<AddOutlinedIcon />}
            onClick={remove}
            disabled={busy}
          >
            {" "}
            Delete{" "}
          </Button>
        ) : null
      }
    >
      {" "}
      <FieldGrid columns={3}>
        {" "}
        <TextField
          size="small"
          label="Binding No *"
          value={form.bindingNo}
          onChange={set("bindingNo")}
        />{" "}
        <FormControl size="small" fullWidth>
          {" "}
          <InputLabel>Binding Type</InputLabel>{" "}
          <Select
            label="Binding Type"
            value={form.bindingType}
            onChange={set("bindingType")}
          >
            {" "}
            {BINDING_TYPES.map((item) => (
              <MenuItem key={item.value} value={item.value}>
                {" "}
                {item.label}
              </MenuItem>
            ))}
          </Select>{" "}
        </FormControl>{" "}
        <FormControl size="small" fullWidth>
          {" "}
          <InputLabel>Binder</InputLabel>{" "}
          <Select
            label="Binder"
            value={form.binderCode}
            onChange={set("binderCode")}
          >
            {" "}
            <MenuItem value="">Not specified</MenuItem>{" "}
            {suppliers.map((item) => (
              <MenuItem key={item.a_s_cd} value={item.a_s_cd}>
                {" "}
                {item.a_s_cd} — {item.a_s_nm}
              </MenuItem>
            ))}
          </Select>{" "}
        </FormControl>{" "}
        <TextField
          size="small"
          label="Budget Code"
          value={form.budget}
          onChange={set("budget")}
        />{" "}
        <TextField
          size="small"
          label="Order No"
          value={form.orderNo}
          onChange={set("orderNo")}
        />{" "}
        <TextField
          size="small"
          label="Accession No"
          value={form.accessionNo}
          onChange={set("accessionNo")}
        />{" "}
        <TextField
          size="small"
          label="Price"
          value={form.price}
          onChange={set("price")}
        />{" "}
        <TextField
          size="small"
          label="Set Price"
          value={form.setPrice}
          onChange={set("setPrice")}
        />{" "}
        <TextField
          size="small"
          label="Class No"
          value={form.classNo}
          onChange={set("classNo")}
        />{" "}
        <TextField
          size="small"
          type="date"
          label="Send Date"
          InputLabelProps={{ shrink: true }}
          value={form.sendDate}
          onChange={set("sendDate")}
        />{" "}
        <TextField
          size="small"
          type="date"
          label="Expected Return"
          InputLabelProps={{ shrink: true }}
          value={form.expectedDate}
          onChange={set("expectedDate")}
        />{" "}
        <TextField
          size="small"
          type="date"
          label="Received Date"
          InputLabelProps={{ shrink: true }}
          value={form.receivedDate}
          onChange={set("receivedDate")}
        />{" "}
        <TextField
          size="small"
          label="Location"
          value={form.location}
          onChange={set("location")}
        />{" "}
        <TextField
          size="small"
          label="Start Page"
          value={form.startPage}
          onChange={set("startPage")}
        />{" "}
        <TextField
          size="small"
          label="End Page"
          value={form.endPage}
          onChange={set("endPage")}
        />{" "}
        <TextField
          size="small"
          label="Index / Embossing"
          value={form.index}
          onChange={set("index")}
        />{" "}
        <TextField
          size="small"
          label="Remark"
          value={form.remark}
          onChange={set("remark")}
          sx={{ gridColumn: "span 2" }}
        />{" "}
      </FieldGrid>{" "}
    </EditorDialog>
  );
}

const BINDING_REPORT_TABS = ["bindingreport", "boundlabel", "purchasebinding"];
function BindingReportsPanel({ report }) {
  const [rows, setRows] = useState([]);

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .serialBindings({})
      .then((data) => active && setRows(data.items || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const term = applied.trim().toLowerCase();

    if (!term) return rows;
    return rows.filter((row) =>
      JSON.stringify(row).toLowerCase().includes(term),
    );
  }, [rows, applied]);

  const orders = useMemo(() => {
    const map = new Map();

    for (const row of filtered) {
      const key = String(row.s_b_order_no || "—");

      if (!map.has(key)) {
        map.set(key, {
          order: key,
          binder: row.binder,
          records: 0,
          total: 0,
          sent: row.s_b_send_dt,
          expected: row.s_b_exp_dt,
          received: row.s_b_rcpt_dt,
        });
      }

      const group = map.get(key);
      group.records += 1;
      group.total += Number(row.s_b_price || 0);
    }

    return [...map.values()];
  }, [filtered]);

  const title =
    report === "boundlabel"
      ? "Bound Volume Label"
      : report === "purchasebinding"
        ? "Binding Purchase Order"
        : "Binding Report";

  const columns =
    report === "boundlabel"
      ? [
          { key: "s_b_no", label: "Binding No", width: 150 },
          { key: "s_b_access_no", label: "Accession No", width: 140 },
          {
            key: "s_b_class_cd",
            label: "Class",
            width: 90,
            render: (row) => dash(row.s_b_class_cd),
          },
          {
            key: "s_b_embosetext",
            label: "Emboss Text",
            maxWidth: 320,
            render: (row) => dash(row.s_b_embosetext),
          },
          {
            key: "s_b_enpg",
            label: "Pages",
            align: "right",
            render: (row) => formatNumber(row.s_b_enpg),
          },
          {
            key: "s_b_location",
            label: "Location",
            maxWidth: 190,
            render: (row) => dash(row.s_b_location),
          },
          {
            key: "s_b_bindtype",
            label: "Type",
            width: 110,
            render: (row) => dash(row.s_b_bindtype),
          },
        ]
      : report === "purchasebinding"
        ? [
            {
              key: "order",
              label: "Order No",
              maxWidth: 320,
              render: (row) => dash(row.order),
            },
            {
              key: "binder",
              label: "Binder",
              maxWidth: 240,
              render: (row) => dash(row.binder),
            },
            { key: "records", label: "Records", align: "right" },
            {
              key: "total",
              label: "Total Price",
              align: "right",
              render: (row) => formatMoney(row.total),
            },
            {
              key: "sent",
              label: "Sent",
              render: (row) => formatDate(row.sent),
            },
            {
              key: "expected",
              label: "Expected",
              render: (row) => formatDate(row.expected),
            },
            {
              key: "received",
              label: "Received",
              render: (row) => formatDate(row.received),
            },
          ]
        : [
            { key: "s_b_sr_no", label: "Sr No", width: 70 },
            { key: "s_b_no", label: "Binding No", width: 130 },
            {
              key: "s_b_bindtype",
              label: "Type",
              width: 100,
              render: (row) => dash(row.s_b_bindtype),
            },
            {
              key: "s_b_order_no",
              label: "Order No",
              maxWidth: 260,
              render: (row) => dash(row.s_b_order_no),
            },
            {
              key: "binder",
              label: "Binder",
              maxWidth: 220,
              render: (row) => dash(row.binder),
            },
            {
              key: "s_b_send_dt",
              label: "Sent",
              render: (row) => formatDate(row.s_b_send_dt),
            },
            {
              key: "s_b_exp_dt",
              label: "Expected",
              render: (row) => formatDate(row.s_b_exp_dt),
            },
            {
              key: "s_b_rcpt_dt",
              label: "Received",
              render: (row) => formatDate(row.s_b_rcpt_dt),
            },
            { key: "s_b_access_no", label: "Accession No" },
            {
              key: "s_b_price",
              label: "Price",
              align: "right",
              render: (row) => formatMoney(row.s_b_price),
            },
          ];

  const tableRows = report === "purchasebinding" ? orders : filtered;
  return (
    <Box>
      {" "}
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
        {" "}
        {title}
      </Typography>{" "}
      <Box
        component="form"
        className="soul-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setApplied(query.trim());
        }}
      >
        {" "}
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Binding no, order no, accession no, binder or location"
          sx={{ minWidth: 300, flex: "1 1 300px", maxWidth: 520 }}
          InputProps={{ startIcon: <CloseOutlinedIcon fontSize="small" /> }}
        />{" "}
        <Button type="submit" variant="contained" sx={{ height: 38 }}>
          {" "}
          Search{" "}
        </Button>{" "}
        <Button variant="outlined" onClick={() => window.print()}>
          {" "}
          Print{" "}
        </Button>{" "}
        <Typography className="result-count">
          {tableRows.length} record(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={tableRows}
        rowKey={(row, index) =>
          report === "purchasebinding"
            ? `${row.order ?? ""}-${index}`
            : `${row.s_b_no ?? ""}-${row.s_b_access_no ?? ""}-${index}`
        }
        columns={columns}
        empty="No binding records found for this report."
      />{" "}
    </Box>
  );
}

function BindingPanel({ mode, stage = "order" }) {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [rows, setRows] = useState([]);

  const [suppliers, setSuppliers] = useState([]);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  const [editor, setEditor] = useState({ open: false, row: null });

  const visible =
    stage === "receiving"
      ? rows.filter((row) => row.s_b_rcpt_dt)
      : stage === "order" || stage === "prepare"
        ? rows.filter((row) => !row.s_b_rcpt_dt)
        : rows;
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .serialBindings({ q: applied })
      .then((data) => active && setRows(data.items || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, reloadKey]);
  useEffect(() => {
    api
      .serialSuppliers()
      .then((data) => setSuppliers(data.items || []))
      .catch(() => {});
  }, []);

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="soul-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setApplied(query.trim());
        }}
      >
        {" "}
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Binding no, order no or accession no"
          sx={{ minWidth: 300, flex: "1 1 300px", maxWidth: 480 }}
          InputProps={{
            startAdornment: (
              <AddOutlinedIcon
                fontSize="small"
                sx={{ mr: 1, color: "text.disabled" }}
              />
            ),
          }}
        />{" "}
        <Button type="submit" variant="contained" sx={{ height: 38 }}>
          {" "}
          Search{" "}
        </Button>{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setEditor({ open: true, row: null })}
        >
          {" "}
          New Binding{" "}
        </Button>{" "}
        {stage === "reports" ? (
          <Button variant="outlined" onClick={() => window.print()}>
            {" "}
            Print{" "}
          </Button>
        ) : null}
        <Typography className="result-count">
          {visible.length} binding record(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      {stage === "invoice" || stage === "payment" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          {stage === "invoice"
            ? "Binding invoices are recorded against the binder and binding order. Open a binding record to review its order and accession details."
            : "Binding payments are recorded against the binder invoice. Open a binding record to review its price and payment details."}
        </Alert>
      ) : null}
      {stage === "reminder" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Bindings that have been sent but not yet received are listed here for
          reminder letters to the binder.{" "}
        </Alert>
      ) : null}
      <Typography className="soul-hint" sx={{ mb: 1 }}>
        {" "}
        {mode === "inhouse"
          ? "In-house binding records are stored in the shared binding register. Choose “In-House Binding” as the binding type for new records."
          : "Commercial binding records are stored in the shared binding register. Choose “Commercial / Trade Binding” as the binding type for new records."}
      </Typography>{" "}
      <SimpleTable
        loading={loading}
        rows={visible}
        rowKey="s_b_sr_no"
        onRowClick={(row) => setEditor({ open: true, row })}
        columns={[
          { key: "s_b_sr_no", label: "Sr No", width: 70 },
          { key: "s_b_no", label: "Binding No", width: 130 },
          {
            key: "binder",
            label: "Binder",
            maxWidth: 220,
            render: (row) => dash(row.binder),
          },
          { key: "s_b_bindtype", label: "Type" },
          { key: "s_b_order_no", label: "Order No" },
          {
            key: "s_b_send_dt",
            label: "Sent",
            render: (row) => formatDate(row.s_b_send_dt),
          },
          {
            key: "s_b_exp_dt",
            label: "Expected",
            render: (row) => formatDate(row.s_b_exp_dt),
          },
          {
            key: "s_b_rcpt_dt",
            label: "Received",
            render: (row) => formatDate(row.s_b_rcpt_dt),
          },
          { key: "s_b_access_no", label: "Accession No" },
          {
            key: "s_b_price",
            label: "Price",
            align: "right",
            render: (row) => formatMoney(row.s_b_price),
          },
        ]}
        empty={
          stage === "receiving"
            ? "No received bindings found."
            : stage === "reports"
              ? "No binding records found."
              : "No pending binding records found."
        }
      />{" "}
      <BindingEditor
        open={editor.open}
        row={editor.row}
        mode={mode}
        suppliers={suppliers}
        onClose={() => setEditor({ open: false, row: null })}
        onSaved={(text) => {
          setMessage(text);
          setReloadKey((value) => value + 1);
        }}
      />{" "}
    </Box>
  );
}

export default function Serials({ user, initialTab, onOpenForm }) {
  const [section, setSection] = useState("titles");

  const [subTab, setSubTab] = useState("marc");

  const [stats, setStats] = useState(null);

  const refresh = () => {
    api
      .serialStats()
      .then(setStats)
      .catch(() => {});
  };
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (!initialTab) return;
    if (SECTIONS.some((item) => item.value === initialTab)) {
      setSection(initialTab);
      setSubTab(SUBTABS[initialTab]?.[0]?.value || "marc");

      return;
    }

    if (initialTab === "subscriptions") {
      setSection("subscription");
      setSubTab("order");

      return;
    }

    if (initialTab === "suppliers" || initialTab === "frequencies") {
      setSection("titles");
      setSubTab("update");

      return;
    }

    const parent = Object.keys(SUBTABS).find((key) =>
      SUBTABS[key].some((item) => item.value === initialTab),
    );

    if (parent) {
      setSection(parent);
      setSubTab(initialTab);
    }
  }, [initialTab]);

  const subTabs = SUBTABS[section] || [];

  const statsCards = stats
    ? [
        {
          label: "Serial Titles",
          value: formatNumber(stats.titles),
          color: "var(--primary)",
        },
        {
          label: "Subscriptions",
          value: formatNumber(stats.subscriptions),
          color: "var(--error)",
        },
        {
          label: "Active",
          value: formatNumber(stats.active),
          color: "var(--success)",
        },
        {
          label: "Suppliers",
          value: formatNumber(stats.suppliers),
          color: "var(--accent)",
        },
      ]
    : [];

  return (
    <Box className="module-page" sx={{ p: 0 }}>
      {" "}
      <SoulModule
        sections={SECTIONS}
        section={section}
        onSection={(next) => {
          setSection(next);
          setSubTab(SUBTABS[next]?.[0]?.value || "marc");
        }}
        subTabs={subTabs}
        subTab={subTab}
        onSubTab={setSubTab}
        actions={
          <Button
            size="small"
            variant="outlined"
            startIcon={<AddOutlinedIcon />}
            onClick={refresh}
          >
            {" "}
            Refresh{" "}
          </Button>
        }
      >
        {" "}
        <SuccessAlert message="" />{" "}
        {statsCards.length ? (
          <Box className="stats-grid" sx={{ mb: 1.5 }}>
            {" "}
            {statsCards.map((item) => (
              <StatCard
                key={item.label}
                label={item.label}
                value={item.value}
                color={item.color}
              />
            ))}
          </Box>
        ) : null}
        {section === "titles" && subTab === "marc" ? (
          <MarcTitlePanel TitleEditorComponent={TitleEditor} />
        ) : null}
        {section === "titles" && subTab === "entry" ? (
          <TitleEntryPanel TitleEditorComponent={TitleEditor} />
        ) : null}
        {section === "titles" && subTab === "update" ? <TitlePanel /> : null}
        {section === "titles" && subTab === "article" ? (
          <ArticleIndexPanel />
        ) : null}
        {section === "titles" && subTab === "reports" ? (
          <SerialTitleReports />
        ) : null}
        {section === "suggestions" ? <SuggestionPanel tab={subTab} /> : null}
        {section === "subscription" ? <SubscriptionPanel tab={subTab} /> : null}
        {section === "payment" ? <PaymentPanel tab={subTab} /> : null}
        {section === "checkin" ? (
          <CheckinPanel filter={subTab} mode={subTab} />
        ) : null}
        {section === "combinding" && subTab === "reports" ? (
          <ReportsPicker
            reports={BINDING_REPORTS}
            pathPrefix="Serials Control -> Commercial Binding -> Reports"
            render={(report) => <BindingReportsPanel report={report} />}
          />
        ) : null}
        {section === "combinding" && subTab !== "reports" ? (
          <BindingPanel mode="commercial" stage={subTab} />
        ) : null}
        {section === "inhousebinding" ? (
          <BindingPanel mode="inhouse" stage={subTab} />
        ) : null}
      </SoulModule>{" "}
    </Box>
  );
}
