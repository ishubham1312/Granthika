import React, { useEffect, useMemo, useState } from "react";

import {
  Alert,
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

import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";

import EditOutlinedIcon from "@mui/icons-material/EditOutlined";

import CheckOutlinedIcon from "@mui/icons-material/CheckOutlined";

import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";

import { api } from "../api";

import {
  CurrencyPriceInput,
  asChangeEvent,
  priceNumber,
} from "../components/currencySymbol";

import { SOUL_MENU, moduleSections } from "../data/soulMenu";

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
// Menu options follow the installed Granthika client exactly (see data/soulMenu.js).
const SECTIONS = moduleSections('acquisition')

const SUBTABS = Object.fromEntries(
  SOUL_MENU.acquisition.map((section) => [
    section.value,
    section.items.map(({ value, label }) => ({ value, label })),
  ]),
);

const SUGGESTION_REPORTS = ["Letter of Approval", "Request Listing"];
const ORDER_REPORTS = ["Purchase Order", "Reminder Letter", "Order Report"];
const ACCESSION_REPORTS = ["Accession Report", "Barcode"];
const PAYMENT_REPORTS = [
  "Forwarding to Account",
  "Invoice Register",
  "Payment Register",
  "Refund Report",
];
const STATUS_OPTIONS = [
  { value: "R", label: "Requested" },
  { value: "B", label: "Selected for Approval" },
  { value: "A", label: "Approved" },
  { value: "E", label: "Rejected" },
  { value: "C", label: "Cancelled" },
  { value: "D", label: "Ordered" },
  { value: "H", label: "Direct Order" },
  { value: "G", label: "Gratis Item" },
  { value: "I", label: "Received" },
  { value: "O", label: "On Approval" },
  { value: "X", label: "Order Closed" },
];
const ORDER_STATUS = { D: "Open", C: "Cancelled", X: "Closed" };

function statusLabel(code, items) {
  const found = (items || []).find(
    (item) => String(item.a_r_status || "").trim() === code,
  );

  if (found) return String(found.a_status_dscr || code).trim();

  return (
    (STATUS_OPTIONS.find((item) => item.value === code) || {}).label ||
    code ||
    "—"
  );
}

const EMPTY_REQUEST = {
  date: new Date().toISOString().slice(0, 10),
  department: "",
  requestedBy: "",
  status: "R",
  title: "",
  author: "",
  publisher: "",
  budget: "",
  price: "",
  currency: "INR",
  edition: "",
  year: "",
  isbn: "",
  requestCopies: 1,
  approvedCopies: "",
  approvedDate: "",
  approvedBy: "",
  remark: "",
  supplier: "",
};

function RequestEditor({
  open,
  row,
  defaults,
  statusOptions,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(EMPTY_REQUEST);

  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return setError("");

    if (row) {
      setForm({
        ...EMPTY_REQUEST,
        date: String(row.a_r_date || "").slice(0, 10),
        department: dash(row.a_r_dept_cd),
        requestedBy: row.a_r_nm || "",
        status: String(row.a_r_status || "R").trim(),
        title: row.a_r_title || "",
        author: row.a_r_author || "",
        publisher: row.a_r_pub_cd || "",
        budget: row.a_r_budget_cd || "",
        price: row.a_r_price ?? "",
        currency: row.a_r_currency_cd || "INR",
        edition: row.a_r_edition || "",
        year: row.a_r_year || "",
        isbn: row.a_r_isbn || "",
        requestCopies: row.a_r_request_copy ?? 1,
        approvedCopies: row.a_r_appr_copy ?? "",
        approvedDate: String(row.a_r_appr_dt || "").slice(0, 10),
        approvedBy: row.a_r_appr_by || "",
        remark: row.a_r_remark || "",
        supplier: row.a_r_sup_cd || "",
      });
    } else {
      setForm({ ...EMPTY_REQUEST, ...(defaults || {}) });
    }
  }, [open, row, defaults]);

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = async () => {
    setError("");

    if (!form.title.trim()) {
      setError("Please enter the title.");

      return;
    }
    setBusy(true);

    try {
      const payload = { ...form, price: priceNumber(form.price) };

      if (row) await api.updateAcquisitionRequest(row.a_r_no, payload);
      else await api.createAcquisitionRequest(payload);
      onSaved?.(
        row ? `Request ${row.a_r_no} updated.` : "Acquisition request created.",
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorDialog
      open={open}
      title={row ? `Request No. ${row.a_r_no}` : "New Acquisition Request"}
      subtitle="Suggestions / Request"
      onClose={onClose}
      onSave={save}
      busy={busy}
      error={error}
      maxWidth="md"
    >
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
            <Select label="Status" value={form.status} onChange={set("status")}>
              {" "}
              {STATUS_OPTIONS.map((item) => (
                <MenuItem key={item.value} value={item.value}>
                  {" "}
                  {item.label}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>{" "}
          <TextField
            size="small"
            label="Vendor Code"
            value={form.supplier}
            onChange={set("supplier")}
          />{" "}
          <TextField
            size="small"
            label="Budget Code"
            value={form.budget}
            onChange={set("budget")}
          />{" "}
        </FieldGrid>{" "}
      </EditorSection>{" "}
      <EditorSection title="Bibliographic Details">
        {" "}
        <FieldGrid columns={2}>
          {" "}
          <TextField
            size="small"
            label="Title *"
            value={form.title}
            onChange={set("title")}
            required
          />{" "}
          <TextField
            size="small"
            label="Author"
            value={form.author}
            onChange={set("author")}
          />{" "}
          <TextField
            size="small"
            label="Publisher"
            value={form.publisher}
            onChange={set("publisher")}
          />{" "}
          <TextField
            size="small"
            label="ISBN"
            value={form.isbn}
            onChange={set("isbn")}
          />{" "}
          <TextField
            size="small"
            label="Edition"
            value={form.edition}
            onChange={set("edition")}
          />{" "}
          <TextField
            size="small"
            label="Year"
            value={form.year}
            onChange={set("year")}
          />{" "}
        </FieldGrid>{" "}
      </EditorSection>{" "}
      <EditorSection title="Price and Copies">
        {" "}
        <FieldGrid columns={4}>
          {" "}
          <CurrencyPriceInput
            value={form.price}
            onChange={set("price")}
            onCurrency={(entry) => set("currency")(asChangeEvent(entry.code))}
          />{" "}
          <TextField
            size="small"
            label="Currency"
            value={form.currency}
            onChange={set("currency")}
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
    </EditorDialog>
  );
}

function SuggestionPanel({ tab, user, onOpenRequest, onChanged }) {
  const initialStatus =
    tab === "approval"
      ? "B"
      : tab === "select"
        ? "R"
        : tab === "rejected"
          ? "E"
          : tab === "gratis"
            ? "G"
            : "";

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [status, setStatus] = useState(initialStatus);

  const [report, setReport] = useState(SUGGESTION_REPORTS[0]);

  const [rows, setRows] = useState([]);

  const [summary, setSummary] = useState([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");
  useEffect(() => {
    setStatus(initialStatus);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await api.acquisitionRequests({
        q: applied,
        status,
        page,
        size: 100,
      });
      setRows(data.items || []);
      setTotal(data.total || 0);

      if (data.summary?.length) setSummary(data.summary);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, status, page]);
  const updateStatus = async (row, nextStatus) => {
    setMessage("");
    setError("");

    try {
      await api.updateAcquisitionRequest(row.a_r_no, {
        status: nextStatus,
        approvedDate:
          nextStatus === "A"
            ? new Date().toISOString().slice(0, 10)
            : row.a_r_appr_dt,
        approvedCopies:
          nextStatus === "A" ? row.a_r_request_copy : row.a_r_appr_copy,
        approvedBy: nextStatus === "A" ? user?.U_Name || "" : row.a_r_appr_by,
      });
      setMessage(
        `Request ${row.a_r_no} moved to ${statusLabel(nextStatus, summary)}.`,
      );

      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const visibleRows =
    tab === "reports" && report === "Letter of Approval"
      ? rows.filter((row) => String(row.a_r_status || "").trim() === "A")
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
        <FormControl size="small" sx={{ minWidth: 220 }}>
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
            {STATUS_OPTIONS.map((item) => (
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
          placeholder="Request no, title, author, requester or ISBN"
          sx={{ flex: "1 1 300px", maxWidth: 480 }}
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
        {tab === "reports" ? (
          <FormControl size="small" sx={{ minWidth: 190 }}>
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
        ) : (
          <Button
            variant="outlined"
            startIcon={<AddOutlinedIcon />}
            onClick={() =>
              onOpenRequest(
                null,
                tab === "gratis"
                  ? { status: "G" }
                  : tab === "direct"
                    ? {
                        status: "A",
                        approvedDate: new Date().toISOString().slice(0, 10),
                        approvedBy: user?.U_Name || "",
                      }
                    : null,
              )
            }
          >
            {" "}
            New Request{" "}
          </Button>
        )}
        {tab === "reports" ? (
          <Button variant="outlined" onClick={() => window.print()}>
            {" "}
            Print{" "}
          </Button>
        ) : null}
        <Typography className="result-count">
          {total} request(s)
        </Typography>{" "}
      </Box>{" "}
      {tab === "reports" ? (
        <Typography className="soul-panel-title">{report}</Typography>
      ) : null}
      {tab === "rejected" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Rejected requests can be reviewed and deleted individually from the
          request editor.{" "}
        </Alert>
      ) : null}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={visibleRows}
        rowKey="a_r_no"
        onRowClick={(row) => onOpenRequest(row)}
        columns={[
          { key: "a_r_no", label: "Request No", width: 95 },
          {
            key: "a_r_date",
            label: "Date",
            render: (row) => formatDate(row.a_r_date),
          },
          {
            key: "a_r_status",
            label: "Status",
            render: (row) => (
              <Chip
                size="small"
                variant="outlined"
                label={statusLabel(
                  String(row.a_r_status || "").trim(),
                  summary,
                )}
                sx={{ height: 20 }}
              />
            ),
          },
          ...(tab === "reports" && report === "Letter of Approval"
            ? [
                {
                  key: "a_r_appr_dt",
                  label: "Approved Date",
                  render: (row) => formatDate(row.a_r_appr_dt),
                },
                {
                  key: "a_r_appr_by",
                  label: "Approved By",
                  render: (row) => dash(row.a_r_appr_by),
                },
              ]
            : []),
          {
            key: "a_r_title",
            label: "Title",
            maxWidth: 340,
            render: (row) => dash(row.a_r_title),
          },
          {
            key: "a_r_author",
            label: "Author",
            maxWidth: 170,
            render: (row) => dash(row.a_r_author),
          },
          {
            key: "a_r_nm",
            label: "Requested By",
            maxWidth: 170,
            render: (row) => dash(row.a_r_nm),
          },
          { key: "a_r_request_copy", label: "Req.", align: "right" },
          { key: "a_r_appr_copy", label: "Appr.", align: "right" },
          {
            key: "a_r_price",
            label: "Price",
            align: "right",
            render: (row) => formatMoney(row.a_r_price),
          },
          ...(tab === "reports"
            ? []
            : [
                {
                  key: "actions",
                  label: "",
                  align: "right",
                  render: (row) => (
                    <Box
                      sx={{
                        display: "flex",
                        gap: 0.25,
                        justifyContent: "flex-end",
                      }}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {" "}
                      <IconButton
                        size="small"
                        title="Edit"
                        onClick={() => onOpenRequest(row)}
                      >
                        {" "}
                        <CloseOutlinedIcon fontSize="small" />{" "}
                      </IconButton>{" "}
                      {["R", "B", "O"].includes(
                        String(row.a_r_status || "").trim(),
                      ) ? (
                        <>
                          {" "}
                          <IconButton
                            size="small"
                            color="success"
                            title="Approve"
                            onClick={() => updateStatus(row, "A")}
                          >
                            {" "}
                            <CloseOutlinedIcon fontSize="small" />{" "}
                          </IconButton>{" "}
                          <IconButton
                            size="small"
                            color="error"
                            title="Reject"
                            onClick={() => updateStatus(row, "E")}
                          >
                            {" "}
                            <CloseOutlinedIcon fontSize="small" />{" "}
                          </IconButton>{" "}
                        </>
                      ) : null}
                    </Box>
                  ),
                },
              ]),
        ]}
        empty="No acquisition requests found."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
    </Box>
  );
}

const EMPTY_ORDER = {
  supplier: "",
  poDate: new Date().toISOString().slice(0, 10),
  expectedDate: "",
  status: "D",
  amount: "",
  supplierAddress1: "",
  supplierAddress2: "",
  supplierCity: "",
  supplierState: "",
  supplierCountry: "",
  supplierPin: "",
  supplierEmail: "",
  poNoText: "",
};

function OrderEditor({ open, poNo, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY_ORDER);

  const [items, setItems] = useState([{ requestNo: "", price: "", copies: 1 }]);

  const [vendors, setVendors] = useState([]);

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return setError("");
    api
      .vendors({ page: 1, size: 500 })
      .then((data) => setVendors(data.items || []))
      .catch(() => {});

    if (!poNo) {
      setForm({ ...EMPTY_ORDER });
      setItems([{ requestNo: "", price: "", copies: 1 }]);

      return;
    }
    setLoading(true);
    api
      .acquisitionOrder(poNo)
      .then((data) => {
        setForm({
          supplier: data.a_o_sup_cd || "",
          poDate: String(data.a_o_po_dt || "").slice(0, 10),
          expectedDate: String(data.a_o_exp_dt || "").slice(0, 10),
          status: data.a_o_status || "D",
          amount: data.a_o_tot_rem ?? "",
          supplierAddress1: data.a_o_s_add1 || "",
          supplierAddress2: data.a_o_s_add2 || "",
          supplierCity: data.a_o_s_city || "",
          supplierState: data.a_o_s_state || "",
          supplierCountry: data.a_o_s_country || "",
          supplierPin: data.a_o_s_pin || "",
          supplierEmail: data.a_o_s_email || "",
          poNoText: data.a_o_po_no1 || "",
        });
        setItems(
          (data.items || []).map((item) => ({
            requestNo: item.a_r_no ?? "",
            price: item.a_o_price ?? "",
            copies: item.a_o_ordered_copy ?? 1,
          })),
        );
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [open, poNo]);

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const setItem = (index, key, value) => {
    setItems((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [key]: value } : row,
      ),
    );
  };

  const save = async () => {
    setError("");

    if (!form.supplier.trim()) {
      setError("Please select the vendor.");

      return;
    }
    setBusy(true);

    try {
      const payload = {
        ...form,
        amount: priceNumber(form.amount),
        items: items
          .filter((item) => String(item.requestNo || "").trim())
          .map((item) => ({
            requestNo: Number(item.requestNo),
            price:
              priceNumber(item.price) === ""
                ? 0
                : Number(priceNumber(item.price)),
            copies: item.copies === "" ? 1 : Number(item.copies),
          })),
      };

      if (poNo) await api.updateAcquisitionOrder(poNo, payload);
      else await api.createAcquisitionOrder(payload);
      onSaved?.(
        poNo ? `Purchase order ${poNo} updated.` : "Purchase order created.",
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorDialog
      open={open}
      title={poNo ? `Purchase Order ${poNo}` : "New Purchase Order"}
      subtitle="Orders / Purchase Order"
      onClose={onClose}
      onSave={save}
      busy={busy}
      error={error}
      maxWidth="md"
    >
      {" "}
      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
          {" "}
          <CircularProgress size={26} />{" "}
        </Box>
      ) : (
        <>
          {" "}
          <EditorSection title="Order Header">
            {" "}
            <FieldGrid columns={3}>
              {" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Vendor *</InputLabel>{" "}
                <Select
                  label="Vendor *"
                  value={form.supplier}
                  onChange={set("supplier")}
                >
                  {" "}
                  {vendors.map((vendor) => (
                    <MenuItem key={vendor.a_s_cd} value={vendor.a_s_cd}>
                      {" "}
                      {vendor.a_s_cd} — {vendor.a_s_name || ""}
                    </MenuItem>
                  ))}
                </Select>{" "}
              </FormControl>{" "}
              <TextField
                size="small"
                type="date"
                label="PO Date"
                InputLabelProps={{ shrink: true }}
                value={form.poDate}
                onChange={set("poDate")}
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
                <Select
                  label="Status"
                  value={form.status}
                  onChange={set("status")}
                >
                  {" "}
                  <MenuItem value="D">Open</MenuItem>{" "}
                  <MenuItem value="C">Cancelled</MenuItem>{" "}
                  <MenuItem value="X">Closed</MenuItem>{" "}
                </Select>{" "}
              </FormControl>{" "}
              <TextField
                size="small"
                label="PO Reference"
                value={form.poNoText}
                onChange={set("poNoText")}
              />{" "}
              <CurrencyPriceInput
                label="Order Amount"
                value={form.amount}
                onChange={set("amount")}
              />{" "}
            </FieldGrid>{" "}
          </EditorSection>{" "}
          <EditorSection
            title="Order Items"
            hint="Each item refers to an approved acquisition request number."
          >
            {" "}
            {items.map((item, index) => (
              <Box key={index} sx={{ display: "flex", gap: 1, mb: 1 }}>
                {" "}
                <TextField
                  size="small"
                  label="Request No"
                  value={item.requestNo}
                  onChange={(event) =>
                    setItem(index, "requestNo", event.target.value)
                  }
                  sx={{ flex: 1 }}
                />{" "}
                <CurrencyPriceInput
                  label="Price"
                  value={item.price}
                  onChange={(event) =>
                    setItem(index, "price", event.target.value)
                  }
                  sx={{ width: 130, flex: "0 0 130px" }}
                />{" "}
                <TextField
                  size="small"
                  type="number"
                  label="Copies"
                  value={item.copies}
                  onChange={(event) =>
                    setItem(index, "copies", event.target.value)
                  }
                  sx={{ width: 110 }}
                />{" "}
                <IconButton
                  size="small"
                  color="error"
                  onClick={() =>
                    setItems((current) =>
                      current.filter((_, rowIndex) => rowIndex !== index),
                    )
                  }
                >
                  {" "}
                  <CloseOutlinedIcon fontSize="small" />{" "}
                </IconButton>{" "}
              </Box>
            ))}
            <Button
              size="small"
              startIcon={<AddOutlinedIcon />}
              onClick={() =>
                setItems((current) => [
                  ...current,
                  { requestNo: "", price: "", copies: 1 },
                ])
              }
            >
              {" "}
              Add Item{" "}
            </Button>{" "}
          </EditorSection>{" "}
        </>
      )}
    </EditorDialog>
  );
}

function OrderPanel({ tab, onOpenOrder, onChanged }) {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [report, setReport] = useState(ORDER_REPORTS[0]);

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await api.acquisitionOrders({ q: applied, page, size: 100 });
      setRows(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, page]);
  const updateOrder = async (row, status, verb) => {
    if (!window.confirm(`${verb} purchase order ${row.a_o_po_no}?`))
      return setMessage("");
    setError("");

    try {
      await api.updateAcquisitionOrder(row.a_o_po_no, { status });
      setMessage(`Purchase order ${row.a_o_po_no} ${verb.toLowerCase()}ed.`);

      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const cancelFiltered =
    tab === "cancel"
      ? rows.filter(
          (row) => !["C", "X"].includes(String(row.a_o_status || "").trim()),
        )
      : rows;
  const visibleOrders =
    tab === "reports" && report === "Reminder Letter"
      ? cancelFiltered.filter(
          (row) => String(row.a_o_status || "").trim() === "D",
        )
      : cancelFiltered;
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
          placeholder="PO number, vendor code or vendor name"
          sx={{ flex: "1 1 320px", maxWidth: 480 }}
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
        {tab === "reports" ? (
          <FormControl size="small" sx={{ minWidth: 190 }}>
            {" "}
            <InputLabel>Report</InputLabel>{" "}
            <Select
              label="Report"
              value={report}
              onChange={(event) => setReport(event.target.value)}
            >
              {" "}
              {ORDER_REPORTS.map((name) => (
                <MenuItem key={name} value={name}>
                  {" "}
                  {name}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>
        ) : (
          <Button
            variant="outlined"
            startIcon={<AddOutlinedIcon />}
            onClick={() =>
              onOpenOrder(null, tab === "direct" ? { status: "H" } : null)
            }
          >
            {" "}
            New Order{" "}
          </Button>
        )}
        {tab === "reports" ? (
          <Button variant="outlined" onClick={() => window.print()}>
            {" "}
            Print{" "}
          </Button>
        ) : null}
        <Typography className="result-count">
          {total} purchase order(s)
        </Typography>{" "}
      </Box>{" "}
      {tab === "reports" ? (
        <Typography className="soul-panel-title">{report}</Typography>
      ) : null}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={visibleOrders}
        rowKey="a_o_po_no"
        onRowClick={(row) => onOpenOrder(row.a_o_po_no)}
        columns={[
          { key: "a_o_po_no", label: "PO No", width: 100 },
          {
            key: "a_o_po_dt",
            label: "PO Date",
            render: (row) => formatDate(row.a_o_po_dt),
          },
          {
            key: "a_o_exp_dt",
            label: "Expected",
            render: (row) => formatDate(row.a_o_exp_dt),
          },
          ...(tab === "reports" && report === "Reminder Letter"
            ? [
                {
                  key: "a_o_last_rem",
                  label: "Last Reminder",
                  render: (row) => formatDate(row.a_o_last_rem),
                },
              ]
            : []),
          {
            key: "supplier",
            label: "Vendor",
            maxWidth: 260,
            render: (row) => dash(row.supplier),
          },
          { key: "items", label: "Items", align: "right" },
          { key: "orderedCopies", label: "Ordered", align: "right" },
          { key: "receivedCopies", label: "Received", align: "right" },
          {
            key: "a_o_tot_rem",
            label: "Amount",
            align: "right",
            render: (row) => formatMoney(row.a_o_tot_rem),
          },
          {
            key: "a_o_status",
            label: "Status",
            render: (row) => (
              <Chip
                size="small"
                variant="outlined"
                color={
                  row.a_o_status === "C"
                    ? "error"
                    : row.a_o_status === "X"
                      ? "default"
                      : "success"
                }
                label={ORDER_STATUS[row.a_o_status] || row.a_o_status}
                sx={{ height: 20 }}
              />
            ),
          },
          ...(tab === "reports"
            ? []
            : [
                {
                  key: "actions",
                  label: "",
                  align: "right",
                  render: (row) => (
                    <Box
                      sx={{
                        display: "flex",
                        gap: 0.25,
                        justifyContent: "flex-end",
                      }}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {" "}
                      {tab !== "receive" && tab !== "cancel" ? (
                        <IconButton
                          size="small"
                          title="Edit"
                          onClick={() => onOpenOrder(row.a_o_po_no)}
                        >
                          {" "}
                          <CloseOutlinedIcon fontSize="small" />{" "}
                        </IconButton>
                      ) : null}
                      {tab === "cancel" &&
                      !["C", "X"].includes(
                        String(row.a_o_status || "").trim(),
                      ) ? (
                        <IconButton
                          size="small"
                          color="error"
                          title="Cancel order"
                          onClick={() => updateOrder(row, "C", "Cancel")}
                        >
                          {" "}
                          <CloseOutlinedIcon fontSize="small" />{" "}
                        </IconButton>
                      ) : null}
                      {tab === "receive" &&
                      !["C", "X"].includes(
                        String(row.a_o_status || "").trim(),
                      ) ? (
                        <Button
                          size="small"
                          onClick={() => updateOrder(row, "X", "Close")}
                        >
                          {" "}
                          Receive{" "}
                        </Button>
                      ) : null}
                    </Box>
                  ),
                },
              ]),
        ]}
        empty={
          tab === "cancel"
            ? "No cancellable orders."
            : tab === "receive"
              ? "No open orders awaiting receipt."
              : "No purchase orders found."
        }
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
    </Box>
  );
}

function VendorPanel({ onChanged }) {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [editing, setEditing] = useState(null);

  const [form, setForm] = useState({
    code: "",
    name: "",
    city: "",
    state: "",
    country: "",
    pin: "",
    contactPerson: "",
    email: "",
    phone: "",
    fax: "",
    status: "A",
    remark: "",
  });

  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);

    try {
      const data = await api.vendors({ q: applied, page, size: 100 });
      setRows(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, page]);
  const open = (row) => {
    setEditing(row || {});
    setForm(
      row
        ? {
            code: row.a_s_cd || "",
            name: row.a_s_name || "",
            city: row.a_s_city || "",
            state: row.a_s_state || "",
            country: row.a_s_country || "",
            pin: row.a_s_pin || "",
            contactPerson: row.a_s_cont_per || "",
            email: row.a_s_email || "",
            phone: row.a_s_phone || "",
            fax: row.a_s_fax || "",
            status: row.a_s_status || "A",
            remark: row.a_s_remark || "",
          }
        : {
            code: "",
            name: "",
            city: "",
            state: "",
            country: "",
            pin: "",
            contactPerson: "",
            email: "",
            phone: "",
            fax: "",
            status: "A",
            remark: "",
          },
    );
  };

  const save = async () => {
    setError("");

    if (!form.code.trim() || !form.name.trim()) {
      setError("Please enter the vendor code and name.");

      return;
    }
    setBusy(true);

    try {
      if (editing?.a_s_cd) await api.updateVendor(editing.a_s_cd, form);
      else await api.createVendor(form);
      setMessage(`Vendor ${form.code} saved.`);
      setEditing(null);

      await load();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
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
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Vendor code, name or city"
          sx={{ flex: "1 1 300px", maxWidth: 460 }}
        />{" "}
        <Button type="submit" variant="contained">
          Search
        </Button>{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={() => open(null)}
        >
          New Vendor
        </Button>{" "}
        <Typography className="result-count">{total} vendor(s)</Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="a_s_cd"
        onRowClick={open}
        columns={[
          { key: "a_s_cd", label: "Code", width: 90 },
          {
            key: "a_s_name",
            label: "Vendor Name",
            maxWidth: 300,
            render: (row) => dash(row.a_s_name),
          },
          { key: "a_s_city", label: "City" },
          { key: "a_s_state", label: "State" },
          { key: "a_s_cont_per", label: "Contact" },
          { key: "a_s_phone", label: "Phone" },
          { key: "a_s_email", label: "Email", maxWidth: 220 },
          { key: "a_s_status", label: "Status" },
        ]}
        empty="No vendors found."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <EditorDialog
        open={Boolean(editing)}
        title={editing?.a_s_cd ? `Vendor ${editing.a_s_cd}` : "New Vendor"}
        onClose={() => setEditing(null)}
        onSave={save}
        busy={busy}
        error={error}
        maxWidth="md"
      >
        {" "}
        <FieldGrid columns={3}>
          {" "}
          <TextField
            size="small"
            label="Vendor Code *"
            value={form.code}
            onChange={(event) => setForm({ ...form, code: event.target.value })}
            disabled={Boolean(editing?.a_s_cd)}
          />{" "}
          <TextField
            size="small"
            label="Vendor Name *"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />{" "}
          <TextField
            size="small"
            label="Contact Person"
            value={form.contactPerson}
            onChange={(event) =>
              setForm({ ...form, contactPerson: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Address 1"
            value={form.address1 || ""}
            onChange={(event) =>
              setForm({ ...form, address1: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Address 2"
            value={form.address2 || ""}
            onChange={(event) =>
              setForm({ ...form, address2: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="City"
            value={form.city}
            onChange={(event) => setForm({ ...form, city: event.target.value })}
          />{" "}
          <TextField
            size="small"
            label="State"
            value={form.state}
            onChange={(event) =>
              setForm({ ...form, state: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Country"
            value={form.country}
            onChange={(event) =>
              setForm({ ...form, country: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="PIN"
            value={form.pin}
            onChange={(event) => setForm({ ...form, pin: event.target.value })}
          />{" "}
          <TextField
            size="small"
            label="Phone"
            value={form.phone}
            onChange={(event) =>
              setForm({ ...form, phone: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Email"
            value={form.email}
            onChange={(event) =>
              setForm({ ...form, email: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Fax"
            value={form.fax}
            onChange={(event) => setForm({ ...form, fax: event.target.value })}
          />{" "}
          <TextField
            size="small"
            label="Status"
            value={form.status}
            onChange={(event) =>
              setForm({ ...form, status: event.target.value })
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

function BudgetPanel({ onChanged }) {
  const [rows, setRows] = useState([]);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [editing, setEditing] = useState(null);

  const [form, setForm] = useState({
    budgetHead: "",
    year1: new Date().getFullYear(),
    year2: new Date().getFullYear() + 1,
    openingBalance: "",
    allotted: "",
    expended: "",
    effectiveDate: "",
    remarks: "",
  });

  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);

    try {
      const data = await api.budgets();
      setRows(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const open = (row) => {
    setEditing(row || {});
    setForm(
      row
        ? {
            budgetHead: row.budget_head || "",
            year1: row.a_b_year1 || "",
            year2: row.a_b_year2 || "",
            openingBalance: row.a_b_op_bal ?? "",
            allotted: row.a_b_amt ?? "",
            expended: row.a_b_exp_amt ?? "",
            effectiveDate: String(row.a_b_effective_date || "").slice(0, 10),
            remarks: row.a_b_remarks || "",
          }
        : {
            budgetHead: "",
            year1: new Date().getFullYear(),
            year2: new Date().getFullYear() + 1,
            openingBalance: "",
            allotted: "",
            expended: "",
            effectiveDate: "",
            remarks: "",
          },
    );
  };

  const save = async () => {
    setError("");

    if (!form.budgetHead.trim()) {
      setError("Please enter the budget head.");

      return;
    }
    setBusy(true);

    try {
      if (editing?.a_b_budget_code)
        await api.updateBudget(editing.a_b_budget_code, form);
      else await api.createBudget(form);
      setMessage("Budget saved.");
      setEditing(null);

      await load();
      onChanged?.();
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
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={() => open(null)}
        >
          New Budget
        </Button>{" "}
        <Typography className="result-count">
          {rows.length} budget head(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="a_b_budget_code"
        onRowClick={open}
        columns={[
          { key: "a_b_budget_code", label: "Code", width: 80 },
          { key: "budget_head", label: "Budget Head", maxWidth: 300 },
          {
            key: "a_b_year1",
            label: "Financial Year",
            render: (row) => `${row.a_b_year1 || ""}-${row.a_b_year2 || ""}`,
          },
          {
            key: "a_b_op_bal",
            label: "Opening",
            align: "right",
            render: (row) => formatMoney(row.a_b_op_bal),
          },
          {
            key: "a_b_amt",
            label: "Allotted",
            align: "right",
            render: (row) => formatMoney(row.a_b_amt),
          },
          {
            key: "a_b_exp_amt",
            label: "Expended",
            align: "right",
            render: (row) => formatMoney(row.a_b_exp_amt),
          },
          {
            key: "balance",
            label: "Balance",
            align: "right",
            render: (row) =>
              formatMoney(
                Number(row.a_b_amt || 0) - Number(row.a_b_exp_amt || 0),
              ),
          },
        ]}
        empty="No budget heads found."
      />{" "}
      <EditorDialog
        open={Boolean(editing)}
        title={
          editing?.a_b_budget_code
            ? `Budget ${editing.a_b_budget_code}`
            : "New Budget Head"
        }
        onClose={() => setEditing(null)}
        onSave={save}
        busy={busy}
        error={error}
      >
        {" "}
        <FieldGrid columns={3}>
          {" "}
          <TextField
            size="small"
            label="Budget Head *"
            value={form.budgetHead}
            onChange={(event) =>
              setForm({ ...form, budgetHead: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Year From"
            value={form.year1}
            onChange={(event) =>
              setForm({ ...form, year1: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Year To"
            value={form.year2}
            onChange={(event) =>
              setForm({ ...form, year2: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Opening Balance"
            value={form.openingBalance}
            onChange={(event) =>
              setForm({ ...form, openingBalance: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Allotted Amount"
            value={form.allotted}
            onChange={(event) =>
              setForm({ ...form, allotted: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Expended Amount"
            value={form.expended}
            onChange={(event) =>
              setForm({ ...form, expended: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Effective Date"
            InputLabelProps={{ shrink: true }}
            value={form.effectiveDate}
            onChange={(event) =>
              setForm({ ...form, effectiveDate: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Remarks"
            value={form.remarks}
            onChange={(event) =>
              setForm({ ...form, remarks: event.target.value })
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

function AccessioningPanel({ tab, onChanged }) {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);

  const [form, setForm] = useState({
    recId: "",
    accNo: "",
    callNo: "",
    bookNo: "",
    price: "",
    dateAcquired: new Date().toISOString().slice(0, 10),
    supplier: "",
    invoiceNo: "",
    budget: "",
    department: "",
  });

  const [busy, setBusy] = useState(false);

  const [report, setReport] = useState(ACCESSION_REPORTS[0]);

  const load = async () => {
    setLoading(true);

    try {
      const data = await api.accessioning({ q: applied, page, size: 100 });
      setRows(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, page]);
  const save = async () => {
    setError("");

    if (!form.recId || !form.accNo.trim()) {
      setError("Please enter the record ID and accession number.");

      return;
    }
    setBusy(true);

    try {
      const data = await api.createAccession({
        ...form,
        recId: Number(form.recId),
        price: priceNumber(form.price),
      });
      setMessage(`Accession ${data.p852} created 
for record ${form.recId}.`);
      setDialogOpen(false);
      setForm({ ...form, recId: "", accNo: "", callNo: "" });

      await load();
      onChanged?.();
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
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Accession no or title"
          sx={{ flex: "1 1 280px", maxWidth: 460 }}
        />{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={() => {
            setPage(1);
            setApplied(query.trim());
          }}
        >
          Search
        </Button>{" "}
        {tab === "items" ? (
          <Button
            variant="contained"
            startIcon={<AddOutlinedIcon />}
            onClick={() => setDialogOpen(true)}
          >
            Accession of Items
          </Button>
        ) : null}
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
              {ACCESSION_REPORTS.map((name) => (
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
          {total} accession copy(ies)
        </Typography>{" "}
      </Box>{" "}
      {tab === "reports" ? (
        <Typography className="soul-panel-title">{report}</Typography>
      ) : null}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="acc_no"
        columns={[
          { key: "acc_no", label: "Accession No", width: 110 },
          {
            key: "title",
            label: "Title",
            render: (row) => dash(row.title),
            maxWidth: 330,
          },
          { key: "k852", label: "Call No" },
          { key: "Status", label: "Status" },
          {
            key: "Price",
            label: "Price",
            align: "right",
            render: (row) => formatMoney(row.Price),
          },
          {
            key: "DateofAcq",
            label: "Acquired",
            render: (row) => formatDate(row.DateofAcq),
          },
          { key: "Supplier", label: "Supplier", maxWidth: 170 },
          { key: "InvoiceNo", label: "Invoice" },
        ]}
        empty="No accession copies found."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <EditorDialog
        open={dialogOpen}
        title="Accession of Items"
        onClose={() => setDialogOpen(false)}
        onSave={save}
        busy={busy}
        error={error}
        maxWidth="md"
      >
        {" "}
        <FieldGrid columns={3}>
          {" "}
          <TextField
            size="small"
            label="Record ID *"
            value={form.recId}
            onChange={(event) =>
              setForm({ ...form, recId: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Accession No *"
            value={form.accNo}
            onChange={(event) =>
              setForm({ ...form, accNo: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Call No"
            value={form.callNo}
            onChange={(event) =>
              setForm({ ...form, callNo: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Book No"
            value={form.bookNo}
            onChange={(event) =>
              setForm({ ...form, bookNo: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Price"
            value={form.price}
            onChange={(event) =>
              setForm({ ...form, price: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Date Acquired"
            InputLabelProps={{ shrink: true }}
            value={form.dateAcquired}
            onChange={(event) =>
              setForm({ ...form, dateAcquired: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Supplier"
            value={form.supplier}
            onChange={(event) =>
              setForm({ ...form, supplier: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Invoice No"
            value={form.invoiceNo}
            onChange={(event) =>
              setForm({ ...form, invoiceNo: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Budget"
            value={form.budget}
            onChange={(event) =>
              setForm({ ...form, budget: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Department"
            value={form.department}
            onChange={(event) =>
              setForm({ ...form, department: event.target.value })
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

function PaymentPanel({ tab }) {
  const [report, setReport] = useState(PAYMENT_REPORTS[0]);

  const [data, setData] = useState({ items: [], payments: [] });

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [dialog, setDialog] = useState("");

  const [busy, setBusy] = useState(false);

  const [invoice, setInvoice] = useState({
    invoiceNo: "",
    refNo: "",
    invoiceDate: new Date().toISOString().slice(0, 10),
    poNo: "",
    netAmount: "",
    misc: "",
    payType: "",
    note: "",
    miscBudget: "",
  });

  const [payment, setPayment] = useState({
    refNo: "",
    amount: "",
    chequeNo: "",
    chequeDate: new Date().toISOString().slice(0, 10),
    bank: "",
    branch: "",
    payType: "Cheque",
    bankCharges: "",
  });

  const load = async () => {
    setLoading(true);

    try {
      setData(await api.acquisitionInvoices());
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
    setBusy(true);

    try {
      const result = await api.createAcquisitionInvoice(invoice);
      setMessage(result.message);
      setDialog("");

      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const savePayment = async () => {
    setError("");
    setBusy(true);

    try {
      const result = await api.createAcquisitionPayment(payment);
      setMessage(result.message);
      setDialog("");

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
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setDialog("invoice")}
        >
          {" "}
          New Invoice{" "}
        </Button>{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setDialog("payment")}
        >
          {" "}
          New Payment{" "}
        </Button>{" "}
        <Button variant="outlined" onClick={load} disabled={loading}>
          {" "}
          Refresh{" "}
        </Button>{" "}
        {tab === "reports" ? (
          <Button variant="outlined" onClick={() => window.print()}>
            {" "}
            Print{" "}
          </Button>
        ) : null}
      </Box>{" "}
      {tab === "refund" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Refund process lists invoice and payment records. Refund amounts and
          notes are recorded against the invoice reference.{" "}
        </Alert>
      ) : null}
      {tab === "forward" ? (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          {" "}
          Forwarding to account uses the invoice reference, forwarding number
          and forwarding date.{" "}
        </Alert>
      ) : null}
      {tab === "reports" ? (
        <>
          {" "}
          <Box className="soul-report-strip">
            {" "}
            {PAYMENT_REPORTS.map((name) => (
              <button
                type="button"
                key={name}
                className={`soul-report-button${report === name ? " is-active" : ""}`}
                onClick={() => setReport(name)}
              >
                {" "}
                {name}
              </button>
            ))}
          </Box>{" "}
          <Alert severity="info" sx={{ mb: 1.5 }}>
            {" "}
            {report}. Use Print to produce the register currently shown.{" "}
          </Alert>{" "}
        </>
      ) : null}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      {tab !== "pay" ? (
        <>
          {" "}
          <Typography className="soul-panel-title">Invoices</Typography>{" "}
          <SimpleTable
            loading={loading}
            rows={data.items || []}
            rowKey={(row) => `${row.Supplier}-${row.InvoiceNo}`}
            columns={[
              { key: "InvoiceNo", label: "Invoice No", width: 130 },
              {
                key: "InvoiceDate",
                label: "Invoice Date",
                render: (row) => formatDate(row.InvoiceDate),
              },
              { key: "Supplier", label: "Supplier", maxWidth: 280 },
              { key: "copies", label: "Copies", align: "right" },
              {
                key: "amount",
                label: "Amount",
                align: "right",
                render: (row) => formatMoney(row.amount),
              },
            ]}
            empty="No invoices recorded."
          />{" "}
        </>
      ) : null}
      <Typography className="soul-panel-title" sx={{ mt: 2 }}>
        {" "}
        Payments{" "}
      </Typography>{" "}
      <SimpleTable
        loading={loading}
        rows={data.payments || []}
        rowKey="a_p_pay_id"
        columns={[
          { key: "a_p_pay_id", label: "Payment ID", width: 100 },
          { key: "a_p_ref_no", label: "Reference" },
          { key: "a_p_cheque_no", label: "Cheque / Ref No" },
          {
            key: "a_p_cheque_dt",
            label: "Cheque Date",
            render: (row) => formatDate(row.a_p_cheque_dt),
          },
          { key: "a_p_bank", label: "Bank" },
          { key: "a_p_branch", label: "Branch" },
          { key: "a_p_pay_type", label: "Type" },
          {
            key: "a_p_amount",
            label: "Amount",
            align: "right",
            render: (row) => formatMoney(row.a_p_amount),
          },
        ]}
        empty="No payments recorded."
      />{" "}
      <EditorDialog
        open={dialog === "invoice"}
        title="Invoice Process"
        onClose={() => setDialog("")}
        onSave={saveInvoice}
        busy={busy}
        error={error}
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
            label="Reference No"
            value={invoice.refNo}
            onChange={(event) =>
              setInvoice({ ...invoice, refNo: event.target.value })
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
            label="PO No *"
            value={invoice.poNo}
            onChange={(event) =>
              setInvoice({ ...invoice, poNo: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Net Amount"
            value={invoice.netAmount}
            onChange={(event) =>
              setInvoice({ ...invoice, netAmount: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Misc. Charges"
            value={invoice.misc}
            onChange={(event) =>
              setInvoice({ ...invoice, misc: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Payment Type"
            value={invoice.payType}
            onChange={(event) =>
              setInvoice({ ...invoice, payType: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Misc. Budget"
            value={invoice.miscBudget}
            onChange={(event) =>
              setInvoice({ ...invoice, miscBudget: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Note"
            value={invoice.note}
            onChange={(event) =>
              setInvoice({ ...invoice, note: event.target.value })
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
      <EditorDialog
        open={dialog === "payment"}
        title="Payment Process"
        onClose={() => setDialog("")}
        onSave={savePayment}
        busy={busy}
        error={error}
      >
        {" "}
        <FieldGrid columns={3}>
          {" "}
          <TextField
            size="small"
            label="Reference No"
            value={payment.refNo}
            onChange={(event) =>
              setPayment({ ...payment, refNo: event.target.value })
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
            label="Cheque / Ref No *"
            value={payment.chequeNo}
            onChange={(event) =>
              setPayment({ ...payment, chequeNo: event.target.value })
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
            label="Payment Type"
            value={payment.payType}
            onChange={(event) =>
              setPayment({ ...payment, payType: event.target.value })
            }
          />{" "}
          <TextField
            size="small"
            label="Bank Charges"
            value={payment.bankCharges}
            onChange={(event) =>
              setPayment({ ...payment, bankCharges: event.target.value })
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

export default function Acquisition({ user, initialTab, onOpenForm }) {
  const [section, setSection] = useState("suggestions");

  const [subTab, setSubTab] = useState("request");

  const [stats, setStats] = useState(null);

  const [requestEditor, setRequestEditor] = useState({
    open: false,
    row: null,
    defaults: null,
  });

  const [orderEditor, setOrderEditor] = useState({ open: false, poNo: null });

  const [transactions, setTransactions] = useState([]);

  const [message, setMessage] = useState("");
  useEffect(() => {
    api
      .acquisitionStats()
      .then(setStats)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!initialTab) return;
    if (SUBTABS.suggestions.some((item) => item.value === initialTab)) {
      setSection("suggestions");
      setSubTab(initialTab);
    } else if (SUBTABS.orders.some((item) => item.value === initialTab)) {
      setSection("orders");
      setSubTab(initialTab);
    }
  }, [initialTab]);

  const addTransaction = (id, label) => {
    setTransactions((current) =>
      current.some((item) => item.id === id)
        ? current
        : [...current, { id, label }],
    );
  };

  const openRequest = (row, defaults = null) => {
    if (row) addTransaction(`request:${row.a_r_no}`, `Request ${row.a_r_no}`);
    setRequestEditor({ open: true, row, defaults });
  };

  const openOrder = (poNo, defaults = null) => {
    if (poNo) addTransaction(`order:${poNo}`, `Order ${poNo}`);
    setOrderEditor({ open: true, poNo, defaults });
  };

  const refresh = () => {
    api
      .acquisitionStats()
      .then(setStats)
      .catch(() => {});
  };

  const subtabs = SUBTABS[section] || [];

  const statsCards = stats
    ? [
        {
          label: "Total Requests",
          value: formatNumber(stats.requests),
          color: "var(--primary)",
        },
        {
          label: "Approved",
          value: formatNumber(stats.approved),
          color: "var(--success)",
        },
        {
          label: "Ordered",
          value: formatNumber(stats.ordered),
          color: "var(--accent)",
        },
        {
          label: "Received",
          value: formatNumber(stats.received),
          color: "var(--info)",
        },
        {
          label: "Vendors",
          value: formatNumber(stats.vendors),
          color: "var(--primary)",
        },
        {
          label: "Orders",
          value: formatNumber(stats.orders),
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
          setSubTab(SUBTABS[next][0].value);
        }}
        subTabs={subtabs}
        subTab={subTab}
        onSubTab={setSubTab}
        actions={
          <Button size="small" variant="outlined" onClick={refresh}>
            Refresh
          </Button>
        }
        transactions={transactions}
        onSelectTransaction={(id) => {
          const [kind, value] = id.split(":");

          if (kind === "request")
            api
              .acquisitionRequest(value)
              .then((row) => openRequest(row))
              .catch(() => {});

          if (kind === "order") openOrder(Number(value));
        }}
        onCloseTransaction={(id) =>
          setTransactions((current) => current.filter((item) => item.id !== id))
        }
        onCloseAllTransactions={() => setTransactions([])}
      >
        {" "}
        <SuccessAlert message={message} />{" "}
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
        {section === "suggestions" ? (
          <SuggestionPanel
            tab={subTab}
            user={user}
            onOpenRequest={openRequest}
            onChanged={refresh}
          />
        ) : null}
        {section === "orders" ? (
          <OrderPanel
            tab={subTab}
            onOpenOrder={openOrder}
            onChanged={refresh}
          />
        ) : null}
        {section === "accessioning" ? (
          <AccessioningPanel tab={subTab} onChanged={refresh} />
        ) : null}
        {section === "payment" ? <PaymentPanel tab={subTab} /> : null}
        {section === "forms" ? (
          <FormsPanel
            prefixes={["Acquisition", "Acquisition Master", "General Master"]}
            user={user}
            onOpenForm={onOpenForm}
          />
        ) : null}
      </SoulModule>{" "}
      <RequestEditor
        open={requestEditor.open}
        row={requestEditor.row}
        defaults={requestEditor.defaults}
        onClose={() =>
          setRequestEditor({ open: false, row: null, defaults: null })
        }
        onSaved={(text) => {
          setRequestEditor({ open: false, row: null, defaults: null });
          setMessage(text);
          refresh();
        }}
      />{" "}
      <OrderEditor
        open={orderEditor.open}
        poNo={orderEditor.poNo}
        onClose={() => setOrderEditor({ open: false, poNo: null })}
        onSaved={(text) => {
          setOrderEditor({ open: false, poNo: null });
          setMessage(text);
          refresh();
        }}
      />{" "}
    </Box>
  );
}
