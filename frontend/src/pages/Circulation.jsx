import React, { useEffect, useMemo, useState } from "react";

import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";

import AddOutlinedIcon from "@mui/icons-material/AddOutlined";

import CheckOutlinedIcon from "@mui/icons-material/CheckOutlined";

import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";

import EditOutlinedIcon from "@mui/icons-material/EditOutlined";

import MailOutlineIcon from "@mui/icons-material/MailOutline";

import RefreshOutlinedIcon from "@mui/icons-material/RefreshOutlined";

import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";

import { api } from "../api";

import { SOUL_MENU, moduleSections } from "../data/soulMenu";

import {
  dash,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
} from "../utils";

import {
  EditorDialog,
  EditorSection,
  ErrorAlert,
  FieldGrid,
  FormsPanel,
  InfoGrid,
  ModuleTabs,
  Pager,
  SimpleTable,
  SoulModule,
  StatCard,
  SuccessAlert,
} from "../components/common";

import { MemberEditor, MemberSearch, memberToForm } from "./Members";
function PanelTitle({ children }) {
  return <Typography className="circ-panel-title"> {children}</Typography>;
}

function itemTitle(item) {
  return item?.title || "Untitled record";
}

function todayString() {
  const now = new Date();

  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
    .toISOString()
    .slice(0, 10);
}

function oneYearFromToday() {
  const next = new Date();
  next.setFullYear(next.getFullYear() + 1);

  return next.toISOString().slice(0, 10);
}

function dateOnly(value) {
  if (!value) return "";

  return String(value).slice(0, 10);
}

function addMonthsToDate(value, months) {
  const base = value ? new Date(`${value}T00:00:00`) : new Date();

  const today = new Date();

  const start = base < today ? today : base;
  const next = new Date(
    start.getFullYear(),
    start.getMonth() + months,
    start.getDate(),
  );

  return next.toISOString().slice(0, 10);
}

function clean(value) {
  return value === null || value === undefined ? "" : String(value);
}

const ILL_STATUS = {
  P: { label: "Pending", color: "warning" },
  S: { label: "Sent", color: "info" },
  A: { label: "Arrived", color: "secondary" },
  I: { label: "Issued", color: "primary" },
  R: { label: "Returned", color: "success" },
};

const MAINTENANCE_LABELS = {
  LO: "Lost",
  BI: "Binding",
  DA: "Damaged",
  MI: "Missing",
  WI: "Withdrawn",
  AV: "Available",
};

function MemberSummary({ member }) {
  if (!member) return null;
  return (
    <>
      {" "}
      <InfoGrid
        columns={2}
        items={[
          { label: "Member Name", value: member.name },
          { label: "Member Code", value: member.mem_cd },
          { label: "Category", value: member.ctgry_desc },
          {
            label: "Status",
            value: member.mem_status === "A" ? "Active" : "Suspended",
          },
          { label: "Member ID", value: member.mem_id },
          { label: "Valid Upto", value: formatDate(member.mem_effctupto) },
          { label: "Items Issued", value: member.issuedCount },
          { label: "Due Amount", value: `₹ ${formatMoney(member.dueAmount)}` },
        ]}
      />{" "}
      <Divider sx={{ my: 1.5 }} />{" "}
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        {" "}
        Category Privileges{" "}
      </Typography>{" "}
      <SimpleTable
        dense
        maxHeight={150}
        columns={[
          { key: "media", label: "Material" },
          { key: "currentIssued", label: "Issued", align: "right" },
          { key: "max_allowed", label: "Max", align: "right" },
          { key: "iss_period", label: "Days", align: "right" },
          {
            key: "fine_charges",
            label: "Fine",
            align: "right",
            render: (row) => formatMoney(row.fine_charges),
          },
        ]}
        rows={member.privileges || []}
        empty="No privileges defined."
      />{" "}
    </>
  );
}

function ItemSummary({ item }) {
  if (!item) return null;
  return (
    <InfoGrid
      columns={2}
      items={[
        { label: "Title", value: itemTitle(item), span: "1 / -1" },
        { label: "Author", value: item.author, span: "1 / -1" },
        { label: "Accession No", value: item.p852 },
        { label: "Status", value: item.status_dscr || item.Status },
        { label: "Material", value: item.media || item.Material },
        { label: "Record ID", value: item.RecID },
        { label: "Call No", value: item.k852 },
        { label: "Collection", value: item.b852 },
        { label: "Copies of Title", value: item.copyCount },
        { label: "Issue Restricted", value: item.IssueRestricted },
      ]}
    />
  );
}

function IssueTab() {
  const [memberCode, setMemberCode] = useState("");

  const [member, setMember] = useState(null);

  const [memberLoading, setMemberLoading] = useState(false);

  const [memberError, setMemberError] = useState("");

  const [accNo, setAccNo] = useState("");

  const [item, setItem] = useState(null);

  const [itemLoading, setItemLoading] = useState(false);

  const [itemError, setItemError] = useState("");

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const loadMember = async (code = memberCode) => {
    const value = String(code || "").trim();
    setMemberError("");
    setMessage("");

    if (!value) {
      setMemberError("Please enter member code.");

      return;
    }
    setMemberLoading(true);

    try {
      const data = await api.circMember(value);
      setMember(data);
      setMemberCode(data.mem_cd);
    } catch (err) {
      setMember(null);
      setMemberError(err.message);
    } finally {
      setMemberLoading(false);
    }
  };

  const loadItem = async () => {
    const value = accNo.trim();
    setItemError("");
    setMessage("");

    if (!value) {
      setItemError("Please enter accession number.");

      return;
    }
    setItemLoading(true);

    try {
      const data = await api.item(value);
      setItem(data);
    } catch (err) {
      setItem(null);
      setItemError(err.message);
    } finally {
      setItemLoading(false);
    }
  };

  const issue = async () => {
    setError("");
    setMessage("");

    if (!member) {
      setError("Please load a valid member first.");

      return;
    }

    if (!item) {
      setError("Please load a valid item first.");

      return;
    }
    setBusy(true);

    try {
      const result = await api.issue(member.mem_cd, item.p852);

      const successText = `${result.message} Due date: ${formatDate(result.dueDate)}`;
      setItem(null);
      setAccNo("");

      await loadMember(member.mem_cd);
      setMessage(successText);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const canIssue = Boolean(
    member && item && ["AV", "AR"].includes(String(item.Status || "")),
  );

  return (
    <Box>
      {" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <Box className="circ-grid">
        {" "}
        <Box className="section-card">
          {" "}
          <PanelTitle>Member Details</PanelTitle>{" "}
          <Box className="toolbar-row" sx={{ mb: 1.5 }}>
            {" "}
            <TextField
              size="small"
              label="Member Code"
              value={memberCode}
              onChange={(event) => setMemberCode(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  loadMember();
                }
              }}
              sx={{ flex: 1 }}
            />{" "}
            <Button
              variant="outlined"
              onClick={() => loadMember()}
              disabled={memberLoading}
            >
              {" "}
              {memberLoading ? <CircularProgress size={18} /> : "Load"}
            </Button>{" "}
          </Box>{" "}
          <ErrorAlert error={memberError} />{" "}
          {member ? (
            <MemberSummary member={member} />
          ) : (
            <Typography variant="body2" color="text.secondary">
              {" "}
              Enter a member code or member ID and press Load.{" "}
            </Typography>
          )}
        </Box>{" "}
        <Box className="section-card">
          {" "}
          <PanelTitle>Item Details</PanelTitle>{" "}
          <Box className="toolbar-row" sx={{ mb: 1.5 }}>
            {" "}
            <TextField
              size="small"
              label="Accession Number"
              value={accNo}
              onChange={(event) => setAccNo(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  loadItem();
                }
              }}
              sx={{ flex: 1 }}
            />{" "}
            <Button
              variant="outlined"
              onClick={loadItem}
              disabled={itemLoading}
            >
              {" "}
              {itemLoading ? <CircularProgress size={18} /> : "Load"}
            </Button>{" "}
          </Box>{" "}
          <ErrorAlert error={itemError} />{" "}
          {item ? (
            <>
              {" "}
              <ItemSummary item={item} />{" "}
              {item.issue ? (
                <Alert severity="warning" sx={{ mt: 1.5 }}>
                  {" "}
                  This item is currently issued to {item.issue.mem_cd}. It must
                  be received before it can be issued again.{" "}
                </Alert>
              ) : null}
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {" "}
              Enter an accession number and press Load.{" "}
            </Typography>
          )}
        </Box>{" "}
      </Box>{" "}
      <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 1 }}>
        {" "}
        <Button
          variant="contained"
          size="large"
          disabled={!canIssue || busy}
          onClick={issue}
          sx={{ minWidth: 180, height: 42 }}
        >
          {" "}
          {busy ? <CircularProgress size={20} color="inherit" /> : "Issue Item"}
        </Button>{" "}
      </Box>{" "}
    </Box>
  );
}

function ReturnTab() {
  const [accNo, setAccNo] = useState("");

  const [item, setItem] = useState(null);

  const [member, setMember] = useState(null);

  const [fine, setFine] = useState(null);

  const [fineAmount, setFineAmount] = useState("0");

  const [payNow, setPayNow] = useState(true);

  const [remarks, setRemarks] = useState("");

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [slip, setSlip] = useState(null);

  const load = async () => {
    const value = accNo.trim();
    setError("");
    setSuccess("");
    setSlip(null);
    setItem(null);
    setMember(null);
    setFine(null);

    if (!value) {
      setError("Please enter accession number.");

      return;
    }
    setLoading(true);

    try {
      const data = await api.item(value);
      setItem(data);

      if (!data.issue) {
        setError("This item is not issued.");

        return;
      }

      const [memberData, fineData] = await Promise.all([
        api.circMember(data.issue.mem_cd).catch(() => null),
        api.fine(value).catch(() => null),
      ]);
      setMember(memberData);
      setFine(fineData);
      setFineAmount(String(fineData?.amount ?? 0));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const receive = async () => {
    if (!item) return setError("");
    setSuccess("");
    setBusy(true);

    try {
      const response = await api.returnItem({
        acc_no: item.p852,
        pay_now: payNow,
        fine_amount: Number(fineAmount || 0),
        remarks,
      });
      setSlip({
        ...response,
        item,
        member,
        returnedAt: new Date().toISOString(),
        fineDays: response.fineDays,
      });
      setSuccess(response.message);
      setItem(null);
      setMember(null);
      setFine(null);
      setAccNo("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {" "}
      <ErrorAlert error={error} /> <SuccessAlert message={success} />{" "}
      <Box className="section-card">
        {" "}
        <PanelTitle>Receive Item</PanelTitle>{" "}
        <Box className="toolbar-row">
          {" "}
          <TextField
            size="small"
            label="Accession Number"
            value={accNo}
            onChange={(event) => setAccNo(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                load();
              }
            }}
            sx={{ minWidth: 280 }}
          />{" "}
          <Button variant="outlined" onClick={load} disabled={loading}>
            {" "}
            {loading ? <CircularProgress size={18} /> : "Load Item"}
          </Button>{" "}
        </Box>{" "}
        {item ? (
          <>
            {" "}
            <ItemSummary item={item} /> <Divider sx={{ my: 1.5 }} />{" "}
            <InfoGrid
              columns={2}
              items={[
                {
                  label: "Issued To",
                  value: member?.name || item.issue?.mem_cd,
                },
                { label: "Member Code", value: item.issue?.mem_cd },
                { label: "Issue Date", value: formatDate(item.issue?.iss_dt) },
                { label: "Due Date", value: formatDate(item.issue?.due_dt) },
                { label: "Overdue Days", value: fine?.days ?? "—" },
                {
                  label: "Fine Payable",
                  value: `₹ ${formatMoney(fine?.amount ?? 0)}`,
                },
              ]}
            />{" "}
            <Box className="toolbar-row" sx={{ mt: 2 }}>
              {" "}
              <FormControlLabel
                control={
                  <Checkbox
                    checked={payNow}
                    onChange={(event) => setPayNow(event.target.checked)}
                  />
                }
                label="Receive fine amount now"
              />{" "}
              <TextField
                size="small"
                type="number"
                label="Fine Amount"
                value={fineAmount}
                onChange={(event) => setFineAmount(event.target.value)}
                disabled={!payNow}
                sx={{ width: 160 }}
                inputProps={{ min: 0, step: "0.01" }}
              />{" "}
              <TextField
                size="small"
                label="Remarks"
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                sx={{ minWidth: 220, flex: 1 }}
              />{" "}
              <Button
                variant="contained"
                size="large"
                onClick={receive}
                disabled={busy}
                sx={{ height: 42 }}
              >
                {" "}
                {busy ? (
                  <CircularProgress size={20} color="inherit" />
                ) : (
                  "Receive Item"
                )}
              </Button>{" "}
            </Box>{" "}
          </>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {" "}
            Enter an issued accession number and press Load Item.{" "}
          </Typography>
        )}
      </Box>{" "}
      {slip ? (
        <Box className="section-card" sx={{ maxWidth: 520 }}>
          {" "}
          <Typography className="print-slip-title">
            Granthika · Item Receipt
          </Typography>{" "}
          <div className="print-slip">
            {" "}
            <div>Slip No. : {slip.slipNo}</div>{" "}
            <div>Accession : {slip.item?.p852}</div>{" "}
            <div>Title : {itemTitle(slip.item)}</div>{" "}
            <div>Member : {slip.member?.name || slip.member?.mem_cd || ""}</div>{" "}
            <div>Member Code : {slip.member?.mem_cd || ""}</div>{" "}
            <div>Issue Date : {formatDate(slip.item?.issue?.iss_dt)}</div>{" "}
            <div>Due Date : {formatDate(slip.item?.issue?.due_dt)}</div>{" "}
            <div>Returned On : {formatDateTime(slip.returnedAt)}</div>{" "}
            <div>Overdue Days : {slip.fineDays ?? 0}</div>{" "}
            <div>Fine Amount : ₹ {formatMoney(slip.fineAmount ?? 0)}</div>{" "}
            <div>Paid : {slip.paid ? "Yes" : "No"}</div>{" "}
            <div className="print-slip-footer">Thank you</div>{" "}
          </div>{" "}
          <Button
            sx={{ mt: 1 }}
            variant="outlined"
            onClick={() => window.print()}
          >
            {" "}
            Print{" "}
          </Button>{" "}
        </Box>
      ) : null}
    </Box>
  );
}

function RenewTab() {
  const [accNo, setAccNo] = useState("");

  const [item, setItem] = useState(null);

  const [member, setMember] = useState(null);

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const load = async () => {
    const value = accNo.trim();
    setError("");
    setMessage("");
    setItem(null);
    setMember(null);

    if (!value) {
      setError("Please enter accession number.");

      return;
    }
    setLoading(true);

    try {
      const data = await api.item(value);
      setItem(data);

      if (!data.issue) {
        setError("This item is not issued.");

        return;
      }

      const memberData = await api
        .circMember(data.issue.mem_cd)
        .catch(() => null);
      setMember(memberData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const renew = async () => {
    if (!item) return setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await api.renew(item.p852);

      await load();
      setMessage(
        `${result.message} New due date: ${formatDate(result.dueDate)}`,
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <Box className="section-card">
        {" "}
        <PanelTitle>Renew Issued Item</PanelTitle>{" "}
        <Box className="toolbar-row">
          {" "}
          <TextField
            size="small"
            label="Accession Number"
            value={accNo}
            onChange={(event) => setAccNo(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                load();
              }
            }}
            sx={{ minWidth: 280 }}
          />{" "}
          <Button variant="outlined" onClick={load} disabled={loading}>
            {" "}
            {loading ? <CircularProgress size={18} /> : "Load Item"}
          </Button>{" "}
        </Box>{" "}
        {item ? (
          <>
            {" "}
            <ItemSummary item={item} /> <Divider sx={{ my: 1.5 }} />{" "}
            <InfoGrid
              columns={2}
              items={[
                {
                  label: "Issued To",
                  value: member?.name || item.issue?.mem_cd,
                },
                { label: "Member Code", value: item.issue?.mem_cd },
                { label: "Issue Date", value: formatDate(item.issue?.iss_dt) },
                {
                  label: "Current Due Date",
                  value: formatDate(item.issue?.due_dt),
                },
              ]}
            />{" "}
            <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 2 }}>
              {" "}
              <Button
                variant="contained"
                size="large"
                onClick={renew}
                disabled={busy || !item.issue}
              >
                {" "}
                {busy ? (
                  <CircularProgress size={20} color="inherit" />
                ) : (
                  "Renew Item"
                )}
              </Button>{" "}
            </Box>{" "}
          </>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {" "}
            Enter an issued accession number and press Load Item.{" "}
          </Typography>
        )}
      </Box>{" "}
    </Box>
  );
}

function IssuedTab() {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .issued({ q: applied, page, size: 50 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applied, page]);

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Accession no, member code, name or title"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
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
          sx={{ height: 38 }}
          onClick={() => {
            setQuery("");
            setApplied("");
            setPage(1);
          }}
        >
          {" "}
          Clear{" "}
        </Button>{" "}
        <Typography className="result-count">
          {total} item(s) issued
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => `${row.acc_no}-${row.mem_cd}`}
        columns={[
          { key: "acc_no", label: "Accession No", width: 110 },
          {
            key: "title",
            label: "Title",
            render: (row) => itemTitle(row),
            maxWidth: 320,
          },
          {
            key: "member",
            label: "Member",
            render: (row) => dash(row.member),
            maxWidth: 220,
          },
          { key: "mem_cd", label: "Member Code" },
          { key: "ctgry_desc", label: "Category", maxWidth: 150 },
          {
            key: "iss_dt",
            label: "Issue Date",
            render: (row) => formatDateTime(row.iss_dt),
          },
          {
            key: "due_dt",
            label: "Due Date",
            render: (row) => formatDate(row.due_dt),
          },
          { key: "user_cd", label: "Issued By" },
        ]}
        empty={
          applied
            ? "No issued items matched the search."
            : "No items are currently issued."
        }
      />{" "}
      <Pager
        page={page}
        size={50}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
    </Box>
  );
}

function OverdueTab() {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .overdue({ q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applied, page]);

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Accession no, member code, name"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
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
        <Typography className="result-count">
          {total} overdue item(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => `${row.acc_no}-${row.mem_cd}`}
        columns={[
          { key: "acc_no", label: "Accession No", width: 110 },
          {
            key: "title",
            label: "Title",
            render: (row) => itemTitle(row),
            maxWidth: 320,
          },
          {
            key: "member",
            label: "Member",
            render: (row) => dash(row.member),
            maxWidth: 220,
          },
          { key: "mem_cd", label: "Member Code" },
          { key: "ctgry_desc", label: "Category", maxWidth: 150 },
          {
            key: "due_dt",
            label: "Due Date",
            render: (row) => formatDate(row.due_dt),
          },
          {
            key: "overdue_days",
            label: "Overdue Days",
            align: "right",
            render: (row) => (
              <Chip
                size="small"
                color="error"
                variant="outlined"
                label={formatNumber(row.overdue_days)}
                sx={{ height: 20 }}
              />
            ),
          },
          { key: "mem_email", label: "Email", maxWidth: 220 },
        ]}
        empty="No overdue items."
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

function NewMemberPanel() {
  const [open, setOpen] = useState(false);

  const [message, setMessage] = useState("");

  return (
    <Box>
      {" "}
      <SuccessAlert message={message} />{" "}
      <Box className="section-card">
        {" "}
        <PanelTitle>New Member</PanelTitle>{" "}
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {" "}
          Register a borrower, assign the category and affiliation, and set the
          membership validity period. The member code is generated automatically
          when left blank.{" "}
        </Typography>{" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setOpen(true)}
        >
          {" "}
          New Member{" "}
        </Button>{" "}
      </Box>{" "}
      <MemberEditor
        open={open}
        onClose={() => setOpen(false)}
        onSaved={(_data, msg) => {
          setMessage(msg);
          setOpen(false);
        }}
      />{" "}
    </Box>
  );
}

function CopyMemberPanel() {
  const [code, setCode] = useState("");

  const [source, setSource] = useState(null);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [open, setOpen] = useState(false);

  const load = async () => {
    const value = code.trim();
    setError("");
    setMessage("");
    setSource(null);

    if (!value) {
      setError("Please enter the member code or member ID to copy.");

      return;
    }
    setLoading(true);

    try {
      setSource(await api.member(value));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const initialForm = source
    ? {
        ...memberToForm(source),
        memCd: "",
        memberId: "",
        tag: "",
        entryDate: todayString(),
        effectiveFrom: todayString(),
        validUpto: oneYearFromToday(),
        fineAmount: "0",
      }
    : undefined;
  return (
    <Box>
      {" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <Box className="section-card">
        {" "}
        <PanelTitle>Copy Member</PanelTitle>{" "}
        <Box className="toolbar-row">
          {" "}
          <TextField
            size="small"
            label="Source Member Code / ID"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                load();
              }
            }}
            sx={{ minWidth: 280 }}
          />{" "}
          <Button variant="outlined" onClick={load} disabled={loading}>
            {" "}
            {loading ? <CircularProgress size={18} /> : "Load Member"}
          </Button>{" "}
          {source ? (
            <Button
              variant="contained"
              startIcon={<AddOutlinedIcon />}
              onClick={() => setOpen(true)}
            >
              {" "}
              Copy Member{" "}
            </Button>
          ) : null}
        </Box>{" "}
        {source ? (
          <Box sx={{ mt: 2 }}>
            {" "}
            <InfoGrid
              columns={3}
              items={[
                { label: "Name", value: source.name },
                { label: "Member Code", value: source.mem_cd },
                { label: "Category", value: source.ctgry_desc },
                { label: "Department", value: source.mem_dept },
                {
                  label: "Valid Upto",
                  value: formatDate(source.mem_effctupto),
                },
                {
                  label: "Status",
                  value: source.mem_status === "A" ? "Active" : "Suspended",
                },
              ]}
            />{" "}
            <Alert severity="info" sx={{ mt: 2 }}>
              {" "}
              The existing details are copied into a new membership form. Clear
              the member code, review the fields, and save to create the new
              member.{" "}
            </Alert>{" "}
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {" "}
            Load an existing member first.{" "}
          </Typography>
        )}
      </Box>{" "}
      <MemberEditor
        open={open}
        initialForm={initialForm}
        onClose={() => setOpen(false)}
        onSaved={(_data, msg) => {
          setMessage(msg);
          setOpen(false);
        }}
      />{" "}
    </Box>
  );
}

function DeleteMemberPanel() {
  const [code, setCode] = useState("");

  const [member, setMember] = useState(null);

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const load = async () => {
    const value = code.trim();
    setError("");
    setMessage("");
    setMember(null);

    if (!value) {
      setError("Please enter the member code or member ID.");

      return;
    }
    setLoading(true);

    try {
      setMember(await api.member(value));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const remove = async () => {
    if (!member) return;
    if (
      !window.confirm(
        `Delete member ${member.mem_cd} (${member.name})? This cannot be undone.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");

    try {
      const response = await api.deleteMember(member.mem_cd);
      setMessage(response.message);
      setMember(null);
      setCode("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <Box className="section-card">
        {" "}
        <PanelTitle>Delete Member (Single)</PanelTitle>{" "}
        <Box className="toolbar-row">
          {" "}
          <TextField
            size="small"
            label="Member Code / ID"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                load();
              }
            }}
            sx={{ minWidth: 280 }}
          />{" "}
          <Button variant="outlined" onClick={load} disabled={loading}>
            {" "}
            {loading ? <CircularProgress size={18} /> : "Load Member"}
          </Button>{" "}
          {member ? (
            <Button
              color="error"
              startIcon={<DeleteOutlinedIcon />}
              onClick={remove}
              disabled={busy}
            >
              {" "}
              Delete Member{" "}
            </Button>
          ) : null}
        </Box>{" "}
        {member ? (
          <Box sx={{ mt: 2 }}>
            {" "}
            <InfoGrid
              columns={3}
              items={[
                { label: "Name", value: member.name },
                { label: "Member Code", value: member.mem_cd },
                { label: "Member ID", value: member.mem_id },
                { label: "Category", value: member.ctgry_desc },
                {
                  label: "Valid Upto",
                  value: formatDate(member.mem_effctupto),
                },
                { label: "Items Issued", value: member.issuedCount },
              ]}
            />{" "}
            <Alert severity="warning" sx={{ mt: 2 }}>
              {" "}
              A member with issued items or reservations cannot be deleted.
              Receive the items first.{" "}
            </Alert>{" "}
          </Box>
        ) : null}
      </Box>{" "}
    </Box>
  );
}

function RenewMemberPanel() {
  const [code, setCode] = useState("");

  const [member, setMember] = useState(null);

  const [months, setMonths] = useState("12");

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const load = async () => {
    const value = code.trim();
    setError("");
    setMessage("");
    setMember(null);

    if (!value) {
      setError("Please enter the member code or member ID.");

      return;
    }
    setLoading(true);

    try {
      setMember(await api.member(value));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const newDate = member
    ? addMonthsToDate(dateOnly(member.mem_effctupto), Number(months))
    : "";

  const renew = async () => {
    if (!member) return setBusy(true);
    setError("");
    setMessage("");

    try {
      const updated = await api.updateMember(member.mem_cd, {
        validUpto: newDate,
      });
      setMember(updated);
      setMessage(`Membership 
for ${member.mem_cd} renewed up to ${formatDate(newDate)}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <Box className="section-card">
        {" "}
        <PanelTitle>Renew Membership (Single)</PanelTitle>{" "}
        <Box className="toolbar-row">
          {" "}
          <TextField
            size="small"
            label="Member Code / ID"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                load();
              }
            }}
            sx={{ minWidth: 280 }}
          />{" "}
          <Button variant="outlined" onClick={load} disabled={loading}>
            {" "}
            {loading ? <CircularProgress size={18} /> : "Load Member"}
          </Button>{" "}
        </Box>{" "}
        {member ? (
          <>
            {" "}
            <Box sx={{ mt: 2 }}>
              {" "}
              <InfoGrid
                columns={3}
                items={[
                  { label: "Name", value: member.name },
                  { label: "Member Code", value: member.mem_cd },
                  { label: "Category", value: member.ctgry_desc },
                  {
                    label: "Current Valid Upto",
                    value: formatDate(member.mem_effctupto),
                  },
                  { label: "Renewal Period", value: `${months} month(s)` },
                  { label: "New Valid Upto", value: formatDate(newDate) },
                ]}
              />{" "}
            </Box>{" "}
            <Box className="toolbar-row" sx={{ mt: 2 }}>
              {" "}
              <FormControl size="small" sx={{ width: 180 }}>
                {" "}
                <InputLabel>Renewal Period</InputLabel>{" "}
                <Select
                  label="Renewal Period"
                  value={months}
                  onChange={(event) => setMonths(event.target.value)}
                >
                  {" "}
                  <MenuItem value="1">1 Month</MenuItem>{" "}
                  <MenuItem value="3">3 Months</MenuItem>{" "}
                  <MenuItem value="6">6 Months</MenuItem>{" "}
                  <MenuItem value="12">1 Year</MenuItem>{" "}
                  <MenuItem value="24">2 Years</MenuItem>{" "}
                </Select>{" "}
              </FormControl>{" "}
              <Button variant="contained" onClick={renew} disabled={busy}>
                {" "}
                {busy ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  "Renew Membership"
                )}
              </Button>{" "}
            </Box>{" "}
          </>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {" "}
            Load a member to view and extend the membership validity.{" "}
          </Typography>
        )}
      </Box>{" "}
    </Box>
  );
}

function TransactionMenuPanel() {
  const [inner, setInner] = useState("issue");

  return (
    <Box>
      {" "}
      <Box className="section-card" sx={{ py: 0.5 }}>
        {" "}
        <Tabs
          value={inner}
          onChange={(_event, next) => setInner(next)}
          variant="fullWidth"
          sx={{ minHeight: 38 }}
        >
          {" "}
          <Tab value="issue" label="Issue Item" sx={{ minHeight: 38 }} />{" "}
          <Tab value="return" label="Receive Item" sx={{ minHeight: 38 }} />{" "}
          <Tab value="renew" label="Renew Item" sx={{ minHeight: 38 }} />{" "}
        </Tabs>{" "}
      </Box>{" "}
      <Box sx={{ mt: 2 }}>
        {" "}
        {inner === "issue" ? <IssueTab /> : null}
        {inner === "return" ? <ReturnTab /> : null}
        {inner === "renew" ? <RenewTab /> : null}
      </Box>{" "}
    </Box>
  );
}

function TitleSearchPanel() {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .catalog({ q: applied, page, size: 50 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.count || 0);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applied, page]);

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Title, author, publisher or ISBN"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 560 }}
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
          sx={{ height: 38 }}
          onClick={() => {
            setQuery("");
            setApplied("");
            setPage(1);
          }}
        >
          {" "}
          Clear{" "}
        </Button>{" "}
        <Typography className="result-count">{total} title(s)</Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.RecID}
        columns={[
          { key: "RecID", label: "Rec ID", width: 80 },
          {
            key: "title",
            label: "Title",
            render: (row) => itemTitle(row),
            maxWidth: 360,
          },
          {
            key: "author",
            label: "Author",
            render: (row) => dash(row.author),
            maxWidth: 240,
          },
          {
            key: "publisher",
            label: "Publisher",
            render: (row) => dash(row.publisher),
            maxWidth: 220,
          },
          { key: "isbn", label: "ISBN", render: (row) => dash(row.isbn) },
          { key: "copies", label: "Copies", align: "right" },
          {
            key: "available",
            label: "Available",
            align: "right",
            render: (row) => (
              <Chip
                size="small"
                variant="outlined"
                color={Number(row.available) > 0 ? "success" : "default"}
                label={formatNumber(row.available)}
                sx={{ height: 20 }}
              />
            ),
          },
        ]}
        empty={
          applied
            ? "No titles matched the search."
            : "Enter a title or author to search."
        }
      />{" "}
      <Pager
        page={page}
        size={50}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
    </Box>
  );
}

function ReminderPanel() {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .overdue({ q: applied, page, size: 200 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applied, page]);

  const copyEmails = async () => {
    const emails = Array.from(
      new Set(
        rows.map((row) => String(row.mem_email || "").trim()).filter(Boolean),
      ),
    );

    if (!emails.length) {
      setMessage(
        "No member email addresses are available for these overdue items.",
      );

      return;
    }

    try {
      await navigator.clipboard.writeText(emails.join("; "));
      setMessage(`${emails.length} email address(es) copied to the clipboard.`);
    } catch {
      setMessage(emails.join("; "));
    }
  };

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Accession no, member code or name"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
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
          startIcon={<MailOutlineIcon />}
          sx={{ height: 38 }}
          onClick={copyEmails}
        >
          {" "}
          Copy Emails{" "}
        </Button>{" "}
        <Typography className="result-count">
          {total} overdue item(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => `${row.acc_no}-${row.mem_cd}`}
        columns={[
          { key: "acc_no", label: "Accession No", width: 110 },
          {
            key: "title",
            label: "Title",
            render: (row) => itemTitle(row),
            maxWidth: 300,
          },
          {
            key: "member",
            label: "Member",
            render: (row) => dash(row.member),
            maxWidth: 200,
          },
          { key: "mem_cd", label: "Member Code" },
          {
            key: "due_dt",
            label: "Due Date",
            render: (row) => formatDate(row.due_dt),
          },
          {
            key: "overdue_days",
            label: "Overdue Days",
            align: "right",
            render: (row) => (
              <Chip
                size="small"
                color="error"
                variant="outlined"
                label={formatNumber(row.overdue_days)}
                sx={{ height: 20 }}
              />
            ),
          },
          {
            key: "mem_email",
            label: "Email",
            render: (row) => dash(row.mem_email),
            maxWidth: 220,
          },
          {
            key: "action",
            label: "",
            align: "right",
            render: (row) =>
              row.mem_email ? (
                <Button
                  size="small"
                  component="a"
                  href={`mailto:${row.mem_email}?subject=${encodeURIComponent(`Overdue book reminder: ${row.acc_no}`)}`}
                >
                  {" "}
                  Email{" "}
                </Button>
              ) : null,
          },
        ]}
        empty="No overdue items."
      />{" "}
      <Pager
        page={page}
        size={200}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
    </Box>
  );
}

function addDaysToToday(days) {
  const next = new Date();
  next.setDate(next.getDate() + days);

  return next.toISOString().slice(0, 10);
}

function BookBankPanel() {
  const [tab, setTab] = useState("active");

  const [stats, setStats] = useState(null);

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [open, setOpen] = useState(false);

  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    memCd: "",
    accNo: "",
    dueDate: addDaysToToday(15),
  });
  useEffect(() => {
    let active = true;
    api
      .bookbankStats()
      .then((data) => active && setStats(data))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [version]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const request = tab === "active" ? api.bookbank : api.bookbankReturns;
    request({ q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [tab, applied, page, version]);

  const issue = async () => {
    setError("");
    setMessage("");

    if (!form.memCd.trim() || !form.accNo.trim()) {
      setError("Please enter the member code and accession number.");

      return;
    }
    setBusy(true);

    try {
      const response = await api.issueBookbank(form);
      setMessage(response.message);
      setOpen(false);
      setForm({ memCd: "", accNo: "", dueDate: addDaysToToday(15) });
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const returnItem = async (row) => {
    if (
      !window.confirm(
        `Receive book bank item ${row.acc_no} from ${row.mem_cd}?`,
      )
    )
      return setError("");
    setMessage("");

    try {
      const response = await api.returnBookbank({ accNo: row.acc_no });
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box className="toolbar-row" sx={{ mb: 1 }}>
        {" "}
        <Tabs
          value={tab}
          onChange={(_event, next) => {
            setTab(next);
            setPage(1);
          }}
          sx={{ minHeight: 36 }}
        >
          {" "}
          <Tab
            value="active"
            label="Issued Items"
            sx={{ minHeight: 36 }}
          />{" "}
          <Tab value="returns" label="Return Register" sx={{ minHeight: 36 }} />{" "}
        </Tabs>{" "}
        <Box sx={{ flex: 1 }} />{" "}
        {stats ? (
          <>
            {" "}
            <Chip size="small" label={`On loan: ${stats.active}`} />{" "}
            <Chip
              size="small"
              variant="outlined"
              label={`Returned: ${stats.returned}`}
            />{" "}
            <Chip
              size="small"
              variant="outlined"
              label={`Members: ${stats.members}`}
            />{" "}
          </>
        ) : null}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setOpen(true)}
        >
          {" "}
          Issue from Book Bank{" "}
        </Button>{" "}
      </Box>{" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Member code, name or accession number"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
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
        <Typography className="result-count">{total} record(s)</Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      {tab === "active" ? (
        <SimpleTable
          loading={loading}
          rows={rows}
          rowKey={(row) => row.acc_no}
          columns={[
            { key: "acc_no", label: "Accession No", width: 110 },
            {
              key: "title",
              label: "Title",
              render: (row) => itemTitle(row),
              maxWidth: 300,
            },
            {
              key: "member",
              label: "Member",
              render: (row) => dash(row.member),
              maxWidth: 200,
            },
            { key: "mem_cd", label: "Member Code" },
            {
              key: "issue_dt",
              label: "Issue Date",
              render: (row) => formatDate(row.issue_dt),
            },
            {
              key: "due_dt",
              label: "Due Date",
              render: (row) => formatDate(row.due_dt),
            },
            {
              key: "accprice",
              label: "Price",
              align: "right",
              render: (row) => formatMoney(row.accprice),
            },
            { key: "user_cd", label: "Issued By" },
            {
              key: "action",
              label: "",
              align: "right",
              render: (row) => (
                <Button size="small" onClick={() => returnItem(row)}>
                  {" "}
                  Receive{" "}
                </Button>
              ),
            },
          ]}
          empty="No book bank items are currently issued."
        />
      ) : (
        <SimpleTable
          loading={loading}
          rows={rows}
          rowKey={(row) => `${row.acc_no}-${row.return_date}`}
          columns={[
            { key: "acc_no", label: "Accession No", width: 110 },
            {
              key: "member",
              label: "Member",
              render: (row) => dash(row.member),
              maxWidth: 220,
            },
            { key: "mem_cd", label: "Member Code" },
            {
              key: "issue_date",
              label: "Issue Date",
              render: (row) => formatDate(row.issue_date),
            },
            {
              key: "return_date",
              label: "Return Date",
              render: (row) => formatDate(row.return_date),
            },
            { key: "user_id", label: "Received By" },
          ]}
          empty="No book bank returns recorded."
        />
      )}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <EditorDialog
        open={open}
        title="Book Bank Issue"
        subtitle="Circulation / Book Bank"
        onClose={() => setOpen(false)}
        onSave={issue}
        saveLabel="Issue Item"
        busy={busy}
        error={error}
        maxWidth="sm"
      >
        {" "}
        <FieldGrid columns={1}>
          {" "}
          <TextField
            size="small"
            label="Member Code / ID *"
            value={form.memCd}
            onChange={(event) =>
              setForm((current) => ({ ...current, memCd: event.target.value }))
            }
          />{" "}
          <TextField
            size="small"
            label="Accession Number *"
            value={form.accNo}
            onChange={(event) =>
              setForm((current) => ({ ...current, accNo: event.target.value }))
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Due Date"
            InputLabelProps={{ shrink: true }}
            value={form.dueDate}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                dueDate: event.target.value,
              }))
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

function GroupsPanel() {
  const [groups, setGroups] = useState([]);

  const [selected, setSelected] = useState("");

  const [members, setMembers] = useState([]);

  const [issues, setIssues] = useState([]);

  const [memberCode, setMemberCode] = useState("");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    api
      .circGroups()
      .then((data) => {
        if (!active) return;
        const items = data.items || [];
        setGroups(items);
        setSelected(
          (current) => current || (items[0] ? String(items[0].GroupId) : ""),
        );
      })
      .catch((err) => active && setError(err.message));

    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!selected) return undefined;
    let active = true;
    setLoading(true);
    Promise.all([api.circGroupMembers(selected), api.circGroupIssues(selected)])
      .then(([memberData, issueData]) => {
        if (!active) return setMembers(memberData.items || []);
        setIssues(issueData.items || []);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [selected, version]);

  const group = groups.find((item) => String(item.GroupId) === selected);

  const addMember = async () => {
    if (!selected || !memberCode.trim()) {
      setError("Please select a group and enter a member code.");

      return;
    }
    setError("");
    setMessage("");

    try {
      const response = await api.addCircGroupMember(selected, {
        memCd: memberCode.trim(),
      });
      setMessage(response.message);
      setMemberCode("");
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  const removeMember = async (member) => {
    if (
      !window.confirm(
        `Remove member ${member.mem_cd} from this circulation group?`,
      )
    )
      return setError("");
    setMessage("");

    try {
      const response = await api.removeCircGroupMember(selected, member.mem_cd);
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box className="toolbar-row">
        {" "}
        <FormControl size="small" sx={{ minWidth: 300 }}>
          {" "}
          <InputLabel>Circulation Group</InputLabel>{" "}
          <Select
            label="Circulation Group"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
          >
            {" "}
            {groups.map((item) => (
              <MenuItem key={item.GroupId} value={String(item.GroupId)}>
                {" "}
                {item.GroupId} —{" "}
                {clean(item.GroupName).trim() || "Unnamed group"}
              </MenuItem>
            ))}
          </Select>{" "}
        </FormControl>{" "}
        {group ? (
          <Chip size="small" label={`${members.length} member(s)`} />
        ) : null}
        <Box sx={{ flex: 1 }} />{" "}
        <TextField
          size="small"
          label="Member Code / ID"
          value={memberCode}
          onChange={(event) => setMemberCode(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addMember();
            }
          }}
          sx={{ width: 220 }}
        />{" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={addMember}
        >
          {" "}
          Add Member{" "}
        </Button>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <Box className="section-card" sx={{ mt: 1 }}>
        {" "}
        <PanelTitle>Group Members</PanelTitle>{" "}
        <SimpleTable
          loading={loading}
          rows={members}
          rowKey={(row) => row.mem_cd}
          columns={[
            { key: "mem_cd", label: "Member Code" },
            {
              key: "member",
              label: "Member",
              render: (row) => dash(row.member),
              maxWidth: 260,
            },
            { key: "ctgry_desc", label: "Category", maxWidth: 180 },
            {
              key: "mem_status",
              label: "Status",
              render: (row) =>
                row.mem_status === "A" ? "Active" : dash(row.mem_status),
            },
            {
              key: "action",
              label: "",
              align: "right",
              render: (row) => (
                <Button
                  size="small"
                  color="error"
                  onClick={() => removeMember(row)}
                >
                  {" "}
                  Remove{" "}
                </Button>
              ),
            },
          ]}
          empty="No members in this circulation group."
        />{" "}
      </Box>{" "}
      <Box className="section-card">
        {" "}
        <PanelTitle>Group Issues</PanelTitle>{" "}
        <SimpleTable
          loading={loading}
          rows={issues}
          rowKey={(row) => `${row.acc_no}-${row.iss_dt}`}
          columns={[
            { key: "acc_no", label: "Accession No", width: 120 },
            {
              key: "title",
              label: "Title",
              render: (row) => itemTitle(row),
              maxWidth: 320,
            },
            {
              key: "iss_dt",
              label: "Issue Date",
              render: (row) => formatDate(row.iss_dt),
            },
            {
              key: "due_dt",
              label: "Due Date",
              render: (row) => formatDate(row.due_dt),
            },
          ]}
          empty="No group issues recorded."
        />{" "}
      </Box>{" "}
    </Box>
  );
}

function StockPanel() {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [open, setOpen] = useState(false);

  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    accNo: "",
    foundLocation: "",
    status: "Available",
    found: "Y",
  });
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .stockVerification({ q: applied })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, version]);

  const record = async () => {
    setError("");
    setMessage("");

    if (!form.accNo.trim()) {
      setError("Please enter the accession number.");

      return;
    }
    setBusy(true);

    try {
      const response = await api.recordStockVerification(form);
      setMessage(response.message);
      setOpen(false);
      setForm({
        accNo: "",
        foundLocation: "",
        status: "Available",
        found: "Y",
      });
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (
      !window.confirm(`Delete the stock verification record 
for ${row.acc_no}?`)
    )
      return setError("");

    try {
      const response = await api.deleteStockVerification(row.acc_no);
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Accession number"
          sx={{ minWidth: 280 }}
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
        <Box sx={{ flex: 1 }} />{" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setOpen(true)}
        >
          {" "}
          Verify Item{" "}
        </Button>{" "}
        <Typography className="result-count">{total} record(s)</Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.acc_no}
        columns={[
          { key: "acc_no", label: "Accession No", width: 120 },
          {
            key: "title",
            label: "Title",
            render: (row) => itemTitle(row),
            maxWidth: 320,
          },
          {
            key: "Status",
            label: "Status",
            render: (row) => dash(clean(row.Status).trim()),
          },
          {
            key: "Found_location",
            label: "Found Location",
            render: (row) => dash(row.Found_location),
          },
          {
            key: "Original_location",
            label: "Original Location",
            render: (row) => dash(row.Original_location),
          },
          {
            key: "Found",
            label: "Found",
            render: (row) => (row.Found === "Y" ? "Yes" : "No"),
          },
          {
            key: "Found_dt",
            label: "Verified On",
            render: (row) => formatDate(row.Found_dt),
          },
          {
            key: "action",
            label: "",
            align: "right",
            render: (row) => (
              <Button size="small" color="error" onClick={() => remove(row)}>
                {" "}
                Delete{" "}
              </Button>
            ),
          },
        ]}
        empty="No stock verification records."
      />{" "}
      <EditorDialog
        open={open}
        title="Stock Verification"
        subtitle="Circulation / Stock Verification"
        onClose={() => setOpen(false)}
        onSave={record}
        saveLabel="Save Verification"
        busy={busy}
        error={error}
        maxWidth="sm"
      >
        {" "}
        <FieldGrid columns={1}>
          {" "}
          <TextField
            size="small"
            label="Accession Number *"
            value={form.accNo}
            onChange={(event) =>
              setForm((current) => ({ ...current, accNo: event.target.value }))
            }
          />{" "}
          <TextField
            size="small"
            label="Found Location"
            value={form.foundLocation}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                foundLocation: event.target.value,
              }))
            }
          />{" "}
          <TextField
            size="small"
            label="Status"
            value={form.status}
            onChange={(event) =>
              setForm((current) => ({ ...current, status: event.target.value }))
            }
          />{" "}
          <FormControl size="small" fullWidth>
            {" "}
            <InputLabel>Found</InputLabel>{" "}
            <Select
              label="Found"
              value={form.found}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  found: event.target.value,
                }))
              }
            >
              {" "}
              <MenuItem value="Y">Yes</MenuItem>{" "}
              <MenuItem value="N">No</MenuItem>{" "}
            </Select>{" "}
          </FormControl>{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

function MemberLogPanel() {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .memberLog({ q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, page]);

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Member code, name or location"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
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
        <Typography className="result-count">{total} login(s)</Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.LogID}
        columns={[
          { key: "LogID", label: "Log ID", width: 80 },
          { key: "mem_cd", label: "Member Code" },
          {
            key: "member",
            label: "Member",
            render: (row) => dash(row.member),
            maxWidth: 240,
          },
          {
            key: "Login_time",
            label: "Login Time",
            render: (row) => formatDateTime(row.Login_time),
          },
          {
            key: "Logout_time",
            label: "Logout Time",
            render: (row) => formatDateTime(row.Logout_time),
          },
          {
            key: "Location",
            label: "Location",
            render: (row) => dash(row.Location),
          },
        ]}
        empty="No member login records."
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

function TransfersPanel() {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [open, setOpen] = useState(false);

  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({ accNo: "", sourceLib: "", destLib: "" });
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .bookTransfers({ q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, page, version]);

  const create = async () => {
    setError("");
    setMessage("");

    if (!form.accNo.trim() || !form.sourceLib.trim() || !form.destLib.trim()) {
      setError("Please enter the accession number and both libraries.");

      return;
    }
    setBusy(true);

    try {
      const response = await api.createBookTransfer(form);
      setMessage(response.message);
      setOpen(false);
      setForm({ accNo: "", sourceLib: "", destLib: "" });
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const receive = async (row) => {
    if (!window.confirm(`Mark the transfer of ${row.acc_no} as returned?`))
      return setError("");
    setMessage("");

    try {
      const response = await api.returnBookTransfer({
        accNo: row.acc_no,
        sourceLib: row.source_lib,
        destLib: row.dest_lib,
      });
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Accession number or library"
          sx={{ minWidth: 280 }}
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
        <Box sx={{ flex: 1 }} />{" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setOpen(true)}
        >
          {" "}
          New Transfer{" "}
        </Button>{" "}
        <Typography className="result-count">
          {total} transfer(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => `${row.acc_no}-${row.transfer_Dt}`}
        columns={[
          { key: "acc_no", label: "Accession No", width: 110 },
          {
            key: "title",
            label: "Title",
            render: (row) => itemTitle(row),
            maxWidth: 300,
          },
          { key: "source_lib", label: "Source Library" },
          { key: "dest_lib", label: "Destination Library" },
          {
            key: "transfer_Dt",
            label: "Transfer Date",
            render: (row) => formatDate(row.transfer_Dt),
          },
          {
            key: "Status",
            label: "Status",
            render: (row) => (
              <Chip
                size="small"
                variant="outlined"
                color={clean(row.Status).trim() === "R" ? "success" : "warning"}
                label={
                  clean(row.Status).trim() === "R" ? "Returned" : "In Transit"
                }
                sx={{ height: 20 }}
              />
            ),
          },
          {
            key: "return_dt",
            label: "Return Date",
            render: (row) => formatDate(row.return_dt),
          },
          {
            key: "action",
            label: "",
            align: "right",
            render: (row) =>
              clean(row.Status).trim() === "T" ? (
                <Button size="small" onClick={() => receive(row)}>
                  {" "}
                  Receive{" "}
                </Button>
              ) : null,
          },
        ]}
        empty="No book transfers recorded."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <EditorDialog
        open={open}
        title="Book Transfer"
        subtitle="Circulation / Book Transfer"
        onClose={() => setOpen(false)}
        onSave={create}
        saveLabel="Transfer Item"
        busy={busy}
        error={error}
        maxWidth="sm"
      >
        {" "}
        <FieldGrid columns={1}>
          {" "}
          <TextField
            size="small"
            label="Accession Number *"
            value={form.accNo}
            onChange={(event) =>
              setForm((current) => ({ ...current, accNo: event.target.value }))
            }
          />{" "}
          <TextField
            size="small"
            label="Source Library *"
            value={form.sourceLib}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                sourceLib: event.target.value,
              }))
            }
          />{" "}
          <TextField
            size="small"
            label="Destination Library *"
            value={form.destLib}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                destLib: event.target.value,
              }))
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

function ILLRequestDialog({
  open,
  row,
  materials,
  libraries,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState({
    memberCode: "",
    media: "010",
    title: "",
    author1: "",
    author2: "",
    publisher: "",
    pubYear: "",
    requestDate: todayString(),
    library: "",
    reminderDate: "",
    status: "P",
    arrivalDate: "",
    issueDate: "",
    returnDate: "",
    sendDate: "",
  });

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return setError("");

    if (row) {
      setForm({
        memberCode: clean(row.mem_cd),
        media: clean(row.media).trim() || "010",
        title: clean(row.title),
        author1: clean(row.auth1),
        author2: clean(row.auth2),
        publisher: clean(row.publisher),
        pubYear: clean(row.pub_year),
        requestDate: dateOnly(row.rqst_dt),
        library: clean(row.lib_cd).trim(),
        reminderDate: dateOnly(row.reminder_dt),
        status: clean(row.rqst_status).trim() || "P",
        arrivalDate: dateOnly(row.arrival_dt),
        issueDate: dateOnly(row.issue_dt),
        returnDate: dateOnly(row.recieve_dt),
        sendDate: dateOnly(row.send_dt),
      });
    } else {
      setForm({
        memberCode: "",
        media: "010",
        title: "",
        author1: "",
        author2: "",
        publisher: "",
        pubYear: "",
        requestDate: todayString(),
        library: "",
        reminderDate: "",
        status: "P",
        arrivalDate: "",
        issueDate: "",
        returnDate: "",
        sendDate: "",
      });
    }
  }, [open, row]);

  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = async () => {
    setError("");

    if (!form.memberCode.trim()) {
      setError("Please enter the requesting member code.");

      return;
    }

    if (!form.title.trim()) {
      setError("Please enter the item title.");

      return;
    }
    setBusy(true);

    try {
      if (row) {
        await api.updateIllRequest(row.request_id, form);
        onSaved?.(`ILL request ${row.request_id} updated.`);
      } else {
        const created = await api.createIllRequest(form);
        onSaved?.(`ILL request ${created.request_id} created.`);
      }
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
      title={row ? `ILL Request ${row.request_id}` : "New ILL Request"}
      subtitle="Circulation / Inter Library Loan"
      onClose={onClose}
      onSave={save}
      saveLabel={row ? "Save Changes" : "Create Request"}
      busy={busy}
      error={error}
      maxWidth="md"
    >
      {" "}
      <EditorSection title="Requesting Member and Item">
        {" "}
        <FieldGrid columns={3}>
          {" "}
          <TextField
            size="small"
            label="Member Code / ID *"
            value={form.memberCode}
            onChange={set("memberCode")}
          />{" "}
          <FormControl size="small" fullWidth>
            {" "}
            <InputLabel>Material</InputLabel>{" "}
            <Select label="Material" value={form.media} onChange={set("media")}>
              {" "}
              {materials.map((item) => (
                <MenuItem key={item.Code} value={String(item.Code).trim()}>
                  {" "}
                  {String(item.Code).trim()} — {item.Description}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>{" "}
          <TextField
            size="small"
            label="Request Status"
            value={form.status}
            onChange={set("status")}
            select
          >
            {" "}
            {Object.entries(ILL_STATUS).map(([code, meta]) => (
              <MenuItem key={code} value={code}>
                {" "}
                {meta.label}
              </MenuItem>
            ))}
          </TextField>{" "}
          <TextField
            size="small"
            label="Title *"
            value={form.title}
            onChange={set("title")}
            sx={{ gridColumn: "1 / -1" }}
          />{" "}
          <TextField
            size="small"
            label="Author 1"
            value={form.author1}
            onChange={set("author1")}
          />{" "}
          <TextField
            size="small"
            label="Author 2"
            value={form.author2}
            onChange={set("author2")}
          />{" "}
          <TextField
            size="small"
            label="Publisher"
            value={form.publisher}
            onChange={set("publisher")}
          />{" "}
          <TextField
            size="small"
            label="Year of Publication"
            value={form.pubYear}
            onChange={set("pubYear")}
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Request Date"
            InputLabelProps={{ shrink: true }}
            value={form.requestDate}
            onChange={set("requestDate")}
          />{" "}
          <FormControl size="small" fullWidth>
            {" "}
            <InputLabel>Partner Library</InputLabel>{" "}
            <Select
              label="Partner Library"
              value={form.library}
              onChange={set("library")}
            >
              {" "}
              <MenuItem value="">Not selected</MenuItem>{" "}
              {libraries.map((item) => (
                <MenuItem
                  key={clean(item.lib_cd).trim()}
                  value={clean(item.lib_cd).trim()}
                >
                  {" "}
                  {clean(item.lib_cd).trim()} — {clean(item.lib_nm).trim()}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>{" "}
        </FieldGrid>{" "}
      </EditorSection>{" "}
      <EditorSection title="Processing Dates">
        {" "}
        <FieldGrid columns={3}>
          {" "}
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
            label="Arrival Date"
            InputLabelProps={{ shrink: true }}
            value={form.arrivalDate}
            onChange={set("arrivalDate")}
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Issue Date"
            InputLabelProps={{ shrink: true }}
            value={form.issueDate}
            onChange={set("issueDate")}
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Return Date"
            InputLabelProps={{ shrink: true }}
            value={form.returnDate}
            onChange={set("returnDate")}
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Reminder Date"
            InputLabelProps={{ shrink: true }}
            value={form.reminderDate}
            onChange={set("reminderDate")}
          />{" "}
        </FieldGrid>{" "}
      </EditorSection>{" "}
    </EditorDialog>
  );
}

function ILLBorrowPanel() {
  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [stats, setStats] = useState(null);

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [status, setStatus] = useState("");

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [materials, setMaterials] = useState([]);

  const [libraries, setLibraries] = useState([]);

  const [dialogOpen, setDialogOpen] = useState(false);

  const [editing, setEditing] = useState(null);
  useEffect(() => {
    let active = true;
    Promise.all([api.catalogMasters(), api.illLibraries({})])
      .then(([masterData, libraryData]) => {
        if (!active) return setMaterials(masterData.materials || []);
        setLibraries(libraryData.items || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    api
      .illStats()
      .then((data) => active && setStats(data))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [version]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .illRequests({ q: applied, status, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, status, page, version]);

  const nextStatus = { P: "S", S: "A", A: "I", I: "R" };

  const advance = async (row) => {
    const next = nextStatus[clean(row.rqst_status).trim()];

    if (!next) return setError("");
    setMessage("");

    try {
      await api.updateIllRequest(row.request_id, { status: next });
      setMessage(
        `ILL request ${row.request_id} marked ${ILL_STATUS[next].label}.`,
      );
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete ILL request ${row.request_id}?`))
      return setError("");
    setMessage("");

    try {
      const response = await api.deleteIllRequest(row.request_id);
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box className="toolbar-row">
        {" "}
        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              setPage(1);
              setApplied(query.trim());
            }
          }}
          placeholder="Request no, member, title, author or library"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
          InputProps={{
            startAdornment: (
              <AddOutlinedIcon
                fontSize="small"
                sx={{ mr: 1, color: "text.disabled" }}
              />
            ),
          }}
        />{" "}
        <Button
          variant="contained"
          sx={{ height: 38 }}
          onClick={() => {
            setPage(1);
            setApplied(query.trim());
          }}
        >
          {" "}
          Search{" "}
        </Button>{" "}
        <FormControl size="small" sx={{ width: 170 }}>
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
            {Object.entries(ILL_STATUS).map(([code, meta]) => (
              <MenuItem key={code} value={code}>
                {" "}
                {meta.label}
              </MenuItem>
            ))}
          </Select>{" "}
        </FormControl>{" "}
        <Box sx={{ flex: 1 }} />{" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          {" "}
          New Request{" "}
        </Button>{" "}
      </Box>{" "}
      {stats ? (
        <Box className="toolbar-row" sx={{ mb: 1 }}>
          {" "}
          <Chip size="small" label={`Total: ${stats.total}`} />{" "}
          <Chip
            size="small"
            variant="outlined"
            color="warning"
            label={`Pending: ${stats.pending}`}
          />{" "}
          <Chip
            size="small"
            variant="outlined"
            color="info"
            label={`Sent: ${stats.sent}`}
          />{" "}
          <Chip
            size="small"
            variant="outlined"
            color="secondary"
            label={`Arrived: ${stats.arrived}`}
          />{" "}
          <Chip
            size="small"
            variant="outlined"
            color="primary"
            label={`Issued: ${stats.issued}`}
          />{" "}
          <Chip
            size="small"
            variant="outlined"
            color="success"
            label={`Returned: ${stats.returned}`}
          />{" "}
          <Typography className="result-count">{total} request(s)</Typography>{" "}
        </Box>
      ) : null}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.request_id}
        columns={[
          { key: "request_id", label: "Req No", width: 80 },
          { key: "title", label: "Title", maxWidth: 280 },
          { key: "mem_cd", label: "Member" },
          {
            key: "member",
            label: "Member Name",
            render: (row) => dash(clean(row.member).trim()),
            maxWidth: 180,
          },
          {
            key: "library",
            label: "Library",
            render: (row) => dash(clean(row.library).trim()),
            maxWidth: 200,
          },
          {
            key: "rqst_dt",
            label: "Requested",
            render: (row) => formatDate(row.rqst_dt),
          },
          {
            key: "rqst_status",
            label: "Status",
            render: (row) => {
              const meta = ILL_STATUS[clean(row.rqst_status).trim()] || {
                label: dash(row.rqst_status),
                color: "default",
              };

              return (
                <Chip
                  size="small"
                  color={meta.color}
                  label={meta.label}
                  sx={{ height: 20 }}
                />
              );
            },
          },
          {
            key: "action",
            label: "",
            align: "right",
            render: (row) => (
              <Box
                sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}
              >
                {" "}
                <Button
                  size="small"
                  onClick={() => {
                    setEditing(row);
                    setDialogOpen(true);
                  }}
                >
                  {" "}
                  Edit{" "}
                </Button>{" "}
                {nextStatus[clean(row.rqst_status).trim()] ? (
                  <Button size="small" onClick={() => advance(row)}>
                    {" "}
                    {
                      ILL_STATUS[nextStatus[clean(row.rqst_status).trim()]]
                        .label
                    }
                  </Button>
                ) : null}
                <Button size="small" color="error" onClick={() => remove(row)}>
                  {" "}
                  Delete{" "}
                </Button>{" "}
              </Box>
            ),
          },
        ]}
        empty="No ILL borrow requests."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <ILLRequestDialog
        open={dialogOpen}
        row={editing}
        materials={materials}
        libraries={libraries}
        onClose={() => setDialogOpen(false)}
        onSaved={(msg) => {
          setMessage(msg);
          setVersion((value) => value + 1);
        }}
      />{" "}
    </Box>
  );
}

function ILLLendPanel() {
  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [stats, setStats] = useState(null);

  const [libraries, setLibraries] = useState([]);

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [open, setOpen] = useState(false);

  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    library: "",
    accNo: "",
    requestDate: todayString(),
    reference: "",
    sendDate: todayString(),
  });
  useEffect(() => {
    let active = true;
    api
      .illLibraries({})
      .then((data) => active && setLibraries(data.items || []))
      .catch(() => {});
    api
      .illStats()
      .then((data) => active && setStats(data))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [version]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .illLending({ q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, page, version]);

  const send = async () => {
    setError("");
    setMessage("");

    if (!form.library || !form.accNo.trim()) {
      setError(
        "Please select the partner library and enter the accession number.",
      );

      return;
    }
    setBusy(true);

    try {
      const response = await api.createIllLending(form);
      setMessage(response.message);
      setOpen(false);
      setForm({
        library: "",
        accNo: "",
        requestDate: todayString(),
        reference: "",
        sendDate: todayString(),
      });
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const receive = async (row) => {
    if (
      !window.confirm(
        `Receive ILL loan ${row.acc_no} back from ${row.library}?`,
      )
    )
      return setError("");
    setMessage("");

    try {
      const response = await api.receiveIllLending(row.acc_no, {
        receivedDate: todayString(),
      });
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (row) => {
    if (
      !window.confirm(`Delete the ILL loan record 
for ${row.acc_no}?`)
    )
      return setError("");
    setMessage("");

    try {
      const response = await api.deleteIllLending(row.acc_no);
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Accession number, library or reference"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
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
        <Box sx={{ flex: 1 }} />{" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setOpen(true)}
        >
          {" "}
          Lend Item{" "}
        </Button>{" "}
        <Typography className="result-count">{total} loan(s)</Typography>{" "}
      </Box>{" "}
      {stats ? (
        <Box className="toolbar-row" sx={{ mb: 1 }}>
          {" "}
          <Chip
            size="small"
            label={`Partner libraries: ${stats.libraries}`}
          />{" "}
          <Chip
            size="small"
            variant="outlined"
            color="primary"
            label={`On ILL loan: ${stats.lending}`}
          />{" "}
        </Box>
      ) : null}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.acc_no}
        columns={[
          { key: "acc_no", label: "Accession No", width: 120 },
          {
            key: "title",
            label: "Title",
            render: (row) => itemTitle(row),
            maxWidth: 300,
          },
          {
            key: "library",
            label: "Partner Library",
            render: (row) => dash(clean(row.library).trim()),
            maxWidth: 220,
          },
          { key: "lib_cd", label: "Library Code" },
          {
            key: "rqst_dt",
            label: "Request Date",
            render: (row) => formatDate(row.rqst_dt),
          },
          {
            key: "send_dt",
            label: "Sent On",
            render: (row) => formatDate(row.send_dt),
          },
          {
            key: "rqst_ref",
            label: "Reference",
            render: (row) => dash(row.rqst_ref),
          },
          {
            key: "lend_book_status",
            label: "Status",
            render: (row) => (
              <Chip
                size="small"
                color={
                  clean(row.lend_book_status).trim() === "R"
                    ? "success"
                    : "primary"
                }
                label={
                  clean(row.lend_book_status).trim() === "R"
                    ? "Returned"
                    : "On Loan"
                }
                sx={{ height: 20 }}
              />
            ),
          },
          {
            key: "action",
            label: "",
            align: "right",
            render: (row) => (
              <Box
                sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}
              >
                {" "}
                <Button size="small" onClick={() => receive(row)}>
                  {" "}
                  Receive{" "}
                </Button>{" "}
                <Button size="small" color="error" onClick={() => remove(row)}>
                  {" "}
                  Delete{" "}
                </Button>{" "}
              </Box>
            ),
          },
        ]}
        empty="No ILL lending records."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <EditorDialog
        open={open}
        title="Lend Book to Partner Library"
        subtitle="ILL / Lend Book"
        onClose={() => setOpen(false)}
        onSave={send}
        saveLabel="Send Item"
        busy={busy}
        error={error}
        maxWidth="sm"
      >
        {" "}
        <FieldGrid columns={1}>
          {" "}
          <FormControl size="small" fullWidth>
            {" "}
            <InputLabel>Partner Library *</InputLabel>{" "}
            <Select
              label="Partner Library *"
              value={form.library}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  library: event.target.value,
                }))
              }
            >
              {" "}
              {libraries.map((item) => (
                <MenuItem
                  key={clean(item.lib_cd).trim()}
                  value={clean(item.lib_cd).trim()}
                >
                  {" "}
                  {clean(item.lib_cd).trim()} — {clean(item.lib_nm).trim()}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>{" "}
          <TextField
            size="small"
            label="Accession Number *"
            value={form.accNo}
            onChange={(event) =>
              setForm((current) => ({ ...current, accNo: event.target.value }))
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Request Date"
            InputLabelProps={{ shrink: true }}
            value={form.requestDate}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                requestDate: event.target.value,
              }))
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Send Date"
            InputLabelProps={{ shrink: true }}
            value={form.sendDate}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                sendDate: event.target.value,
              }))
            }
          />{" "}
          <TextField
            size="small"
            label="Reference / Request No"
            value={form.reference}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                reference: event.target.value,
              }))
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

export function ILLLibrariesPanel() {
  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [open, setOpen] = useState(false);

  const [editing, setEditing] = useState(null);

  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    libCd: "",
    libraryName: "",
    address1: "",
    address2: "",
    city: "",
    pin: "",
    phone: "",
    fax: "",
    email: "",
    librarian: "",
    contactPerson: "",
    effectiveFrom: todayString(),
    effectiveTo: oneYearFromToday(),
    agreementNo: "",
    remarks: "",
    institutionTag: "DL",
  });
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .illLibraries({ q: applied })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, version]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      libCd: "",
      libraryName: "",
      address1: "",
      address2: "",
      city: "",
      pin: "",
      phone: "",
      fax: "",
      email: "",
      librarian: "",
      contactPerson: "",
      effectiveFrom: todayString(),
      effectiveTo: oneYearFromToday(),
      agreementNo: "",
      remarks: "",
      institutionTag: "DL",
    });
    setOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      libCd: clean(row.lib_cd).trim(),
      libraryName: clean(row.lib_nm).trim(),
      address1: clean(row.lib_add1),
      address2: clean(row.lib_add2),
      city: clean(row.lib_city),
      pin: clean(row.lib_pin),
      phone: clean(row.lib_phone),
      fax: clean(row.lib_fax),
      email: clean(row.lib_email),
      librarian: clean(row.librarian_nm),
      contactPerson: clean(row.lib_cnt_prsn),
      effectiveFrom: dateOnly(row.efct_dt_frm),
      effectiveTo: dateOnly(row.efct_dt_to),
      agreementNo: clean(row.agrmnt_ltr_no),
      remarks: clean(row.remarks),
      institutionTag: clean(row.inst_dept_tag).trim() || "DL",
    });
    setOpen(true);
  };

  const save = async () => {
    setError("");
    setMessage("");

    if (!form.libCd.trim() || !form.libraryName.trim()) {
      setError("Please enter the partner library code and name.");

      return;
    }
    setBusy(true);

    try {
      if (editing) {
        const response = await api.updateIllLibrary(
          clean(editing.lib_cd).trim(),
          form,
        );
        setMessage(response.message);
      } else {
        const response = await api.createIllLibrary(form);
        setMessage(response.message);
      }
      setOpen(false);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete partner library ${clean(row.lib_nm).trim()}?`))
      return setError("");
    setMessage("");

    try {
      const response = await api.deleteIllLibrary(clean(row.lib_cd).trim());
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Library code, name, city or email"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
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
        <Box sx={{ flex: 1 }} />{" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={openCreate}
        >
          {" "}
          New Library{" "}
        </Button>{" "}
        <Typography className="result-count">
          {total} library(ies)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => clean(row.lib_cd).trim()}
        columns={[
          {
            key: "lib_cd",
            label: "Code",
            width: 90,
            render: (row) => clean(row.lib_cd).trim(),
          },
          {
            key: "lib_nm",
            label: "Library Name",
            render: (row) => clean(row.lib_nm).trim(),
            maxWidth: 300,
          },
          {
            key: "lib_city",
            label: "City",
            render: (row) => dash(clean(row.lib_city).trim()),
          },
          {
            key: "lib_phone",
            label: "Phone",
            render: (row) => dash(clean(row.lib_phone).trim()),
          },
          {
            key: "lib_email",
            label: "Email",
            render: (row) => dash(clean(row.lib_email).trim()),
            maxWidth: 220,
          },
          {
            key: "librarian_nm",
            label: "Librarian",
            render: (row) => dash(clean(row.librarian_nm).trim()),
          },
          {
            key: "action",
            label: "",
            align: "right",
            render: (row) => (
              <Box
                sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}
              >
                {" "}
                <Button
                  size="small"
                  startIcon={<EditOutlinedIcon />}
                  onClick={() => openEdit(row)}
                >
                  {" "}
                  Edit{" "}
                </Button>{" "}
                <Button size="small" color="error" onClick={() => remove(row)}>
                  {" "}
                  Delete{" "}
                </Button>{" "}
              </Box>
            ),
          },
        ]}
        empty="No partner libraries."
      />{" "}
      <EditorDialog
        open={open}
        title={
          editing
            ? `Partner Library ${clean(editing.lib_cd).trim()}`
            : "New Partner Library"
        }
        subtitle="ILL / Partner Libraries"
        onClose={() => setOpen(false)}
        onSave={save}
        saveLabel={editing ? "Save Changes" : "Create Library"}
        busy={busy}
        error={error}
        maxWidth="md"
      >
        {" "}
        <EditorSection title="Library Details">
          {" "}
          <FieldGrid columns={3}>
            {" "}
            <TextField
              size="small"
              label="Library Code *"
              value={form.libCd}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  libCd: event.target.value,
                }))
              }
              disabled={Boolean(editing)}
            />{" "}
            <TextField
              size="small"
              label="Library Name *"
              value={form.libraryName}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  libraryName: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              label="Institution Tag"
              value={form.institutionTag}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  institutionTag: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              label="Address Line 1"
              value={form.address1}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  address1: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              label="Address Line 2"
              value={form.address2}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  address2: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              label="City"
              value={form.city}
              onChange={(event) =>
                setForm((current) => ({ ...current, city: event.target.value }))
              }
            />{" "}
            <TextField
              size="small"
              label="PIN"
              value={form.pin}
              onChange={(event) =>
                setForm((current) => ({ ...current, pin: event.target.value }))
              }
            />{" "}
            <TextField
              size="small"
              label="Phone"
              value={form.phone}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  phone: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              label="Fax"
              value={form.fax}
              onChange={(event) =>
                setForm((current) => ({ ...current, fax: event.target.value }))
              }
            />{" "}
            <TextField
              size="small"
              label="Email"
              value={form.email}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  email: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              label="Librarian"
              value={form.librarian}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  librarian: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              label="Contact Person"
              value={form.contactPerson}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  contactPerson: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              type="date"
              label="Effective From"
              InputLabelProps={{ shrink: true }}
              value={form.effectiveFrom}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  effectiveFrom: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              type="date"
              label="Effective To"
              InputLabelProps={{ shrink: true }}
              value={form.effectiveTo}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  effectiveTo: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              label="Agreement Letter No"
              value={form.agreementNo}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  agreementNo: event.target.value,
                }))
              }
            />{" "}
            <TextField
              size="small"
              label="Remarks"
              value={form.remarks}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  remarks: event.target.value,
                }))
              }
              sx={{ gridColumn: "1 / -1" }}
            />{" "}
          </FieldGrid>{" "}
        </EditorSection>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

export function ILLRestrictionsPanel() {
  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [libraries, setLibraries] = useState([]);

  const [materials, setMaterials] = useState([]);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [open, setOpen] = useState(false);

  const [editing, setEditing] = useState(null);

  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    libCd: "",
    media: "010",
    maxAllowed: "0",
    fine: "0",
    maxDays: "0",
  });
  useEffect(() => {
    let active = true;
    Promise.all([api.illLibraries({}), api.catalogMasters()])
      .then(([libraryData, masterData]) => {
        if (!active) return setLibraries(libraryData.items || []);
        setMaterials(masterData.materials || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .illRestrictions()
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [version]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      libCd: "",
      media: "010",
      maxAllowed: "0",
      fine: "0",
      maxDays: "0",
    });
    setOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      libCd: clean(row.lib_cd).trim(),
      media: clean(row.media_cd).trim(),
      maxAllowed: clean(row.mx_allowed),
      fine: clean(row.fine_chrg),
      maxDays: clean(row.mx_days),
    });
    setOpen(true);
  };

  const save = async () => {
    setError("");
    setMessage("");

    if (!form.libCd || !form.media) {
      setError("Please select the partner library and material.");

      return;
    }
    setBusy(true);

    try {
      if (editing) {
        const response = await api.updateIllRestriction(
          clean(editing.lib_cd).trim(),
          clean(editing.media_cd).trim(),
          form,
        );
        setMessage(response.message);
      } else {
        const response = await api.createIllRestriction(form);
        setMessage(response.message);
      }
      setOpen(false);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm("Delete this ILL lending restriction?"))
      return setError("");
    setMessage("");

    try {
      const response = await api.deleteIllRestriction(
        clean(row.lib_cd).trim(),
        clean(row.media_cd).trim(),
      );
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box className="toolbar-row">
        {" "}
        <Box sx={{ flex: 1 }} />{" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={openCreate}
        >
          {" "}
          New Restriction{" "}
        </Button>{" "}
        <Typography className="result-count">
          {total} restriction(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) =>
          `${clean(row.lib_cd).trim()}-${clean(row.media_cd).trim()}`
        }
        columns={[
          {
            key: "library",
            label: "Partner Library",
            render: (row) => dash(clean(row.library).trim()),
            maxWidth: 260,
          },
          {
            key: "lib_cd",
            label: "Library Code",
            render: (row) => clean(row.lib_cd).trim(),
          },
          { key: "media", label: "Material", render: (row) => dash(row.media) },
          { key: "mx_allowed", label: "Max Allowed", align: "right" },
          { key: "mx_days", label: "Max Days", align: "right" },
          {
            key: "fine_chrg",
            label: "Fine",
            align: "right",
            render: (row) => formatMoney(row.fine_chrg),
          },
          {
            key: "action",
            label: "",
            align: "right",
            render: (row) => (
              <Box
                sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}
              >
                {" "}
                <Button
                  size="small"
                  startIcon={<EditOutlinedIcon />}
                  onClick={() => openEdit(row)}
                >
                  {" "}
                  Edit{" "}
                </Button>{" "}
                <Button size="small" color="error" onClick={() => remove(row)}>
                  {" "}
                  Delete{" "}
                </Button>{" "}
              </Box>
            ),
          },
        ]}
        empty="No ILL lending restrictions."
      />{" "}
      <EditorDialog
        open={open}
        title={editing ? "Edit ILL Restriction" : "New ILL Restriction"}
        subtitle="ILL / Lending Restrictions"
        onClose={() => setOpen(false)}
        onSave={save}
        saveLabel={editing ? "Save Changes" : "Create Restriction"}
        busy={busy}
        error={error}
        maxWidth="sm"
      >
        {" "}
        <FieldGrid columns={1}>
          {" "}
          <FormControl size="small" fullWidth>
            {" "}
            <InputLabel>Partner Library *</InputLabel>{" "}
            <Select
              label="Partner Library *"
              value={form.libCd}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  libCd: event.target.value,
                }))
              }
              disabled={Boolean(editing)}
            >
              {" "}
              {libraries.map((item) => (
                <MenuItem
                  key={clean(item.lib_cd).trim()}
                  value={clean(item.lib_cd).trim()}
                >
                  {" "}
                  {clean(item.lib_cd).trim()} — {clean(item.lib_nm).trim()}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>{" "}
          <FormControl size="small" fullWidth>
            {" "}
            <InputLabel>Material *</InputLabel>{" "}
            <Select
              label="Material *"
              value={form.media}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  media: event.target.value,
                }))
              }
              disabled={Boolean(editing)}
            >
              {" "}
              {materials.map((item) => (
                <MenuItem key={item.Code} value={String(item.Code).trim()}>
                  {" "}
                  {String(item.Code).trim()} — {item.Description}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>{" "}
          <TextField
            size="small"
            type="number"
            label="Maximum Allowed"
            value={form.maxAllowed}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                maxAllowed: event.target.value,
              }))
            }
          />{" "}
          <TextField
            size="small"
            type="number"
            label="Maximum Days"
            value={form.maxDays}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                maxDays: event.target.value,
              }))
            }
          />{" "}
          <TextField
            size="small"
            type="number"
            label="Fine Charge"
            value={form.fine}
            onChange={(event) =>
              setForm((current) => ({ ...current, fine: event.target.value }))
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

function MaintenancePanel({ status }) {
  const [summary, setSummary] = useState([]);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [dialogOpen, setDialogOpen] = useState(false);

  const [busy, setBusy] = useState(false);

  const [dialog, setDialog] = useState({
    row: null,
    target: "AV",
    remark: "",
    memberCode: "",
  });
  useEffect(() => {
    let active = true;
    api
      .maintenanceSummary()
      .then((data) => active && setSummary(data.items || []))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [version]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .maintenanceItems({ status, q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [status, applied, page, version]);
  useEffect(() => {
    setPage(1);
    setApplied("");
    setQuery("");
  }, [status]);

  const openDialog = (row) => {
    const current = clean(row.status).trim();
    setDialog({
      row,
      target: current === "AV" ? "LO" : "AV",
      remark: "",
      memberCode: clean(row.issued_to),
    });
    setDialogOpen(true);
  };

  const save = async () => {
    if (!dialog.row) return setError("");
    setMessage("");
    setBusy(true);

    try {
      const response = await api.updateMaintenanceStatus({
        accNo: dialog.row.acc_no,
        status: dialog.target,
        remark: dialog.remark,
        memberCode: dialog.memberCode,
      });
      setMessage(response.message);
      setDialogOpen(false);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {" "}
      <Box className="toolbar-row" sx={{ mb: 1 }}>
        {" "}
        {summary.map((item) => (
          <Chip
            key={item.status}
            size="small"
            color={item.status === status ? "primary" : "default"}
            variant={item.status === status ? "filled" : "outlined"}
            label={`${item.label}: ${item.total}`}
          />
        ))}
      </Box>{" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Accession number, member name, call number"
          sx={{ minWidth: 320, flex: "1 1 320px", maxWidth: 520 }}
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
          startIcon={<RefreshOutlinedIcon />}
          sx={{ height: 38 }}
          onClick={() => setVersion((value) => value + 1)}
        >
          {" "}
          Refresh{" "}
        </Button>{" "}
        <Typography className="result-count">{total} item(s)</Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.acc_no}
        columns={[
          { key: "acc_no", label: "Accession No", width: 110 },
          {
            key: "title",
            label: "Title",
            render: (row) => itemTitle(row),
            maxWidth: 300,
          },
          {
            key: "author",
            label: "Author",
            render: (row) => dash(clean(row.author).trim()),
            maxWidth: 200,
          },
          {
            key: "status_dscr",
            label: "Status",
            render: (row) => dash(clean(row.status_dscr).trim()),
          },
          {
            key: "issued_to",
            label: "Issued To",
            render: (row) =>
              clean(row.issued_to).trim()
                ? `${clean(row.issued_to).trim()} — ${clean(row.issued_member).trim()}`
                : "—",
            maxWidth: 220,
          },
          {
            key: "date",
            label:
              status === "MI"
                ? "Missing Since"
                : status === "LO"
                  ? "Reported On"
                  : "Acquired On",
            render: (row) => {
              if (status === "MI") return formatDate(row.missing_date);

              if (status === "LO") return formatDate(row.rep_dt);

              return formatDate(row.DateofAcq);
            },
          },
          {
            key: "action",
            label: "",
            align: "right",
            render: (row) => (
              <Button size="small" onClick={() => openDialog(row)}>
                {" "}
                Change Status{" "}
              </Button>
            ),
          },
        ]}
        empty={`No ${MAINTENANCE_LABELS[status]?.toLowerCase() || ""} items.`}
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
        title={dialog.row ? `Item ${dialog.row.acc_no}` : "Change Item Status"}
        subtitle="Circulation / Maintenance"
        onClose={() => setDialogOpen(false)}
        onSave={save}
        saveLabel="Update Status"
        busy={busy}
        error={error}
        maxWidth="sm"
      >
        {" "}
        {dialog.row ? (
          <Box sx={{ mb: 2 }}>
            {" "}
            <InfoGrid
              columns={2}
              items={[
                {
                  label: "Title",
                  value: itemTitle(dialog.row),
                  span: "1 / -1",
                },
                { label: "Accession No", value: dialog.row.acc_no },
                {
                  label: "Current Status",
                  value:
                    clean(dialog.row.status_dscr).trim() || dialog.row.status,
                },
                {
                  label: "Issued To",
                  value: clean(dialog.row.issued_to).trim() || "—",
                },
                { label: "Record ID", value: dialog.row.RecID },
              ]}
            />{" "}
          </Box>
        ) : null}
        <FieldGrid columns={1}>
          {" "}
          <FormControl size="small" fullWidth>
            {" "}
            <InputLabel>New Status</InputLabel>{" "}
            <Select
              label="New Status"
              value={dialog.target}
              onChange={(event) =>
                setDialog((current) => ({
                  ...current,
                  target: event.target.value,
                }))
              }
            >
              {" "}
              {Object.entries(MAINTENANCE_LABELS).map(([code, label]) => (
                <MenuItem key={code} value={code}>
                  {" "}
                  {label}
                </MenuItem>
              ))}
            </Select>{" "}
          </FormControl>{" "}
          {dialog.target === "MI" ? (
            <TextField
              size="small"
              label="Reported By Member Code"
              value={dialog.memberCode}
              onChange={(event) =>
                setDialog((current) => ({
                  ...current,
                  memberCode: event.target.value,
                }))
              }
            />
          ) : null}
          <TextField
            size="small"
            label="Remark"
            value={dialog.remark}
            onChange={(event) =>
              setDialog((current) => ({
                ...current,
                remark: event.target.value,
              }))
            }
            multiline
            minRows={2}
          />{" "}
        </FieldGrid>{" "}
        {dialog.target === "LO" ? (
          <Alert severity="warning" sx={{ mt: 2 }}>
            {" "}
            Marking an issued item as lost removes the active issue and records
            a lost-book entry. Only issued or reserved items can be marked lost.{" "}
          </Alert>
        ) : null}
      </EditorDialog>{" "}
    </Box>
  );
}

function FineRegisterPanel() {
  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [fromDate, setFromDate] = useState("");

  const [toDate, setToDate] = useState("");

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [open, setOpen] = useState(false);

  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    memCd: "",
    description: "MANUAL FINE",
    slipDate: todayString(),
    accNo: "",
    issueDate: "",
    returnDate: "",
    amount: "0",
  });
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .fines({
        q: applied,
        from_date: fromDate,
        to_date: toDate,
        page,
        size: 100,
      })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, fromDate, toDate, page, version]);

  const create = async () => {
    setError("");
    setMessage("");

    if (!form.memCd.trim()) {
      setError("Please enter the member code.");

      return;
    }
    setBusy(true);

    try {
      const response = await api.createFine(form);
      setMessage(response.message);
      setOpen(false);
      setForm({
        memCd: "",
        description: "MANUAL FINE",
        slipDate: todayString(),
        accNo: "",
        issueDate: "",
        returnDate: "",
        amount: "0",
      });
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete fine slip ${row.slip_no}?`))
      return setError("");
    setMessage("");

    try {
      const response = await api.deleteFine(row.slip_no);
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <Box
        component="form"
        className="toolbar-row"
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
          placeholder="Slip no, member code, name or accession no"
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
        <TextField
          size="small"
          type="date"
          label="From"
          InputLabelProps={{ shrink: true }}
          value={fromDate}
          onChange={(event) => {
            setFromDate(event.target.value);
            setPage(1);
          }}
          sx={{ width: 170 }}
        />{" "}
        <TextField
          size="small"
          type="date"
          label="To"
          InputLabelProps={{ shrink: true }}
          value={toDate}
          onChange={(event) => {
            setToDate(event.target.value);
            setPage(1);
          }}
          sx={{ width: 170 }}
        />{" "}
        <Button type="submit" variant="contained" sx={{ height: 38 }}>
          {" "}
          Search{" "}
        </Button>{" "}
        <Box sx={{ flex: 1 }} />{" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => setOpen(true)}
        >
          {" "}
          New Fine{" "}
        </Button>{" "}
        <Typography className="result-count">
          {total} fine slip(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.slip_no}
        columns={[
          { key: "slip_no", label: "Slip No", width: 100 },
          {
            key: "slip_dt",
            label: "Slip Date",
            render: (row) => formatDate(row.slip_dt),
          },
          { key: "mem_cd", label: "Member Code" },
          {
            key: "member",
            label: "Member",
            render: (row) => dash(clean(row.member).trim()),
            maxWidth: 220,
          },
          {
            key: "accn_no",
            label: "Accession No",
            render: (row) => dash(row.accn_no),
          },
          {
            key: "fine_desc",
            label: "Description",
            render: (row) => dash(row.fine_desc),
            maxWidth: 220,
          },
          {
            key: "fine_amt",
            label: "Amount",
            align: "right",
            render: (row) => formatMoney(row.fine_amt),
          },
          {
            key: "user_cd",
            label: "Collected By",
            render: (row) => dash(clean(row.user_cd).trim()),
          },
          {
            key: "action",
            label: "",
            align: "right",
            render: (row) => (
              <Button size="small" color="error" onClick={() => remove(row)}>
                {" "}
                Delete{" "}
              </Button>
            ),
          },
        ]}
        empty="No fine slips matched."
      />{" "}
      <Pager
        page={page}
        size={100}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <EditorDialog
        open={open}
        title="New Fine Slip"
        subtitle="Circulation / Fine Register"
        onClose={() => setOpen(false)}
        onSave={create}
        saveLabel="Record Fine"
        busy={busy}
        error={error}
        maxWidth="sm"
      >
        {" "}
        <FieldGrid columns={2}>
          {" "}
          <TextField
            size="small"
            label="Member Code / ID *"
            value={form.memCd}
            onChange={(event) =>
              setForm((current) => ({ ...current, memCd: event.target.value }))
            }
          />{" "}
          <TextField
            size="small"
            label="Description"
            value={form.description}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Slip Date"
            InputLabelProps={{ shrink: true }}
            value={form.slipDate}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                slipDate: event.target.value,
              }))
            }
          />{" "}
          <TextField
            size="small"
            type="number"
            label="Amount"
            value={form.amount}
            onChange={(event) =>
              setForm((current) => ({ ...current, amount: event.target.value }))
            }
          />{" "}
          <TextField
            size="small"
            label="Accession No"
            value={form.accNo}
            onChange={(event) =>
              setForm((current) => ({ ...current, accNo: event.target.value }))
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Issue Date"
            InputLabelProps={{ shrink: true }}
            value={form.issueDate}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                issueDate: event.target.value,
              }))
            }
          />{" "}
          <TextField
            size="small"
            type="date"
            label="Return Date"
            InputLabelProps={{ shrink: true }}
            value={form.returnDate}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                returnDate: event.target.value,
              }))
            }
          />{" "}
        </FieldGrid>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

function GroupMembershipPanel({ mode }) {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [rows, setRows] = useState([]);

  const [selected, setSelected] = useState([]);

  const [validUpto, setValidUpto] = useState(oneYearFromToday());

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!applied.trim()) {
      setRows([]);
      setLoading(false);

      return undefined;
    }

    let active = true;
    setLoading(true);
    setError("");
    api
      .members({ q: applied, limit: 300 })
      .then((data) => active && setRows(data.items || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied]);
  useEffect(() => {
    setSelected([]);
    setMessage("");
    setError("");
  }, [mode]);

  const toggle = (row) => {
    const code = row.mem_cd;
    setSelected((current) =>
      current.includes(code)
        ? current.filter((item) => item !== code)
        : [...current, code],
    );
  };

  const run = async () => {
    if (!selected.length) {
      setError("Select at least one member.");

      return;
    }

    if (mode === "delete") {
      if (
        !window.confirm(
          `Delete ${selected.length} selected member(s)? This cannot be undone.`,
        )
      )
        return;
    } else if (
      !window.confirm(
        `Renew ${selected.length} selected member(s) up to ${validUpto}?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");

    const failures = [];

    for (const code of selected) {
      try {
        if (mode === "delete") {
          await api.deleteMember(code);
        } else {
          await api.updateMember(code, { validUpto });
        }
      } catch (err) {
        failures.push(`${code}: ${err.message}`);
      }
    }
    setBusy(false);
    setSelected([]);

    if (failures.length) {
      setError(
        `${failures.length} member(s) could not be updated. ${failures.slice(0, 3).join(" | ")}`,
      );
    } else {
      setMessage(
        mode === "delete"
          ? `${selected.length} member(s) deleted.`
          : `${selected.length} member(s) renewed up to ${formatDate(validUpto)}.`,
      );
    }
    api
      .members({ q: applied, limit: 300 })
      .then((data) => setRows(data.items || []))
      .catch(() => {});
  };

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
          placeholder="Member name, member code or member ID"
          sx={{ minWidth: 300, flex: "1 1 320px", maxWidth: 500 }}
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
        {mode === "renew" ? (
          <TextField
            size="small"
            type="date"
            label="Renew Up To"
            InputLabelProps={{ shrink: true }}
            value={validUpto}
            onChange={(event) => setValidUpto(event.target.value)}
            sx={{ width: 175 }}
          />
        ) : null}
        <Button
          variant="contained"
          color={mode === "delete" ? "error" : "primary"}
          startIcon={
            mode === "delete" ? <DeleteOutlinedIcon /> : <EditOutlinedIcon />
          }
          onClick={run}
          disabled={busy || !selected.length}
        >
          {" "}
          {mode === "delete" ? "Delete Selected" : "Renew Selected"}
        </Button>{" "}
        <Typography className="result-count">
          {" "}
          {selected.length} selected / {rows.length} member(s)
        </Typography>{" "}
      </Box>{" "}
      <Alert severity="info" sx={{ mb: 1.5 }}>
        {" "}
        {mode === "delete"
          ? "Choose members from the list, then delete the selected group. Members with active issues, fines or reservations may be refused by the database."
          : "Choose members from the list, set the new valid-upto date, then renew the selected group."}
      </Alert>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="mem_cd"
        onRowClick={toggle}
        columns={[
          {
            key: "selected",
            label: "",
            width: 48,
            render: (row) => (
              <Checkbox
                size="small"
                checked={selected.includes(row.mem_cd)}
                onChange={() => toggle(row)}
                onClick={(event) => event.stopPropagation()}
              />
            ),
          },
          {
            key: "MemberName",
            label: "Member",
            maxWidth: 290,
            render: (row) => dash(row.MemberName),
          },
          { key: "mem_cd", label: "Member Code", width: 140 },
          { key: "mem_id", label: "Member ID", width: 100 },
          {
            key: "Category",
            label: "Category",
            maxWidth: 160,
            render: (row) => dash(row.Category),
          },
          {
            key: "Institute",
            label: "Institute",
            maxWidth: 220,
            render: (row) => dash(row.Institute),
          },
          { key: "statusLabel", label: "Status", width: 100 },
        ]}
        empty="No members found."
      />{" "}
    </Box>
  );
}

const EMPTY_MEMBER_FILTERS = {
  category: "",
  institute: "",
  department: "",
  designation: "",
};

function MembershipReports() {
  const [report, setReport] = useState("listing");

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [filters, setFilters] = useState(EMPTY_MEMBER_FILTERS);

  const [appliedFilters, setAppliedFilters] = useState(EMPTY_MEMBER_FILTERS);

  const [masters, setMasters] = useState(null);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [hasMore, setHasMore] = useState(false);

  const [code, setCode] = useState("");

  const [member, setMember] = useState(null);

  const [dues, setDues] = useState(null);

  const [library, setLibrary] = useState(null);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    api
      .library()
      .then(setLibrary)
      .catch(() => {});
    api
      .memberMasters()
      .then(setMasters)
      .catch(() => {});
  }, []);

  const filterOptions = useMemo(() => {
    const unique = (values) =>
      [
        ...new Set(
          values.map((value) => String(value || "").trim()).filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b));

    return {
      category: unique(
        (masters?.categories || []).map((item) => item.ctgry_desc),
      ),
      institute: unique(
        (masters?.institutes || []).map((item) => item.Fclty_dept_dscr),
      ),
      department: unique(
        (masters?.departments || []).map((item) => item.Fclty_dept_dscr),
      ),
      designation: unique(
        (masters?.designations || []).map((item) => item.Branch_name),
      ),
    };
  }, [masters]);

  const hasFilters = Object.values(appliedFilters).some((value) => value);
  useEffect(() => {
    if (report !== "listing" && report !== "barcode") return undefined;
    if (!applied.trim() && !hasFilters) {
      setRows([]);
      setTotal(0);
      setHasMore(false);
      setLoading(false);

      return undefined;
    }

    let active = true;
    setLoading(true);
    setError("");
    api
      .members({
        q: applied,
        limit: 300,
        category: appliedFilters.category,
        institute: appliedFilters.institute,
        department: appliedFilters.department,
        designation: appliedFilters.designation,
      })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(Number(data.count || 0));
        setHasMore(Boolean(data.hasMore));
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [report, applied, appliedFilters, hasFilters]);

  const loadMember = async () => {
    const value = code.trim();

    if (!value) {
      setError("Enter a member code or member ID.");

      return;
    }
    setLoading(true);
    setError("");

    try {
      const [detail, balance] = await Promise.all([
        api.member(value),
        api.dues(value),
      ]);
      setMember(detail);
      setDues(balance);
    } catch (err) {
      setError(err.message);
      setMember(null);
      setDues(null);
    } finally {
      setLoading(false);
    }
  };

  const outstanding = useMemo(() => {
    if (!dues) return 0;

    const fines = (dues.fines || []).reduce(
      (sum, item) =>
        sum + Number(item.fine_amt || item.amount || item.fine_amount || 0),
      0,
    );

    return Number(dues.total || 0) + fines;
  }, [dues]);

  const reports = [
    { value: "listing", label: "Member Listing" },
    { value: "nodue", label: "No Due Certificate" },
    { value: "card", label: "Membership Card" },
    { value: "barcode", label: "Member Barcode Listing" },
  ];

  return (
    <Box>
      {" "}
      <Box className="soul-toolbar">
        {" "}
        {reports.map((item) => (
          <Button
            key={item.value}
            variant={report === item.value ? "contained" : "outlined"}
            onClick={() => {
              setReport(item.value);
              setError("");
            }}
          >
            {" "}
            {item.label}
          </Button>
        ))}
        <Button sx={{ ml: "auto" }} onClick={() => window.print()}>
          {" "}
          Print{" "}
        </Button>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      {report === "listing" || report === "barcode" ? (
        <>
          {" "}
          <Box
            component="form"
            className="soul-toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              setApplied(query.trim());
              setAppliedFilters(filters);
            }}
          >
            {" "}
            <TextField
              size="small"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Member name, member code or member ID"
              sx={{ minWidth: 300, flex: "1 1 320px", maxWidth: 500 }}
              InputProps={{ startIcon: <CloseOutlinedIcon fontSize="small" /> }}
            />{" "}
            <Button type="submit" variant="contained" sx={{ height: 38 }}>
              {" "}
              Search{" "}
            </Button>{" "}
            <Typography className="result-count">
              {" "}
              {hasMore
                ? `${rows.length} of ${formatNumber(total)} member(s)`
                : `${rows.length} member(s)`}
            </Typography>{" "}
          </Box>{" "}
          <Box className="soul-toolbar" sx={{ mt: -0.5 }}>
            {" "}
            {[
              { key: "category", label: "Category" },
              { key: "institute", label: "Institute" },
              { key: "department", label: "Department" },
              { key: "designation", label: "Designation" },
            ].map((item) => (
              <TextField
                key={item.key}
                select
                size="small"
                label={item.label}
                value={filters[item.key]}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    [item.key]: event.target.value,
                  }))
                }
                sx={{ minWidth: 190, flex: "1 1 190px", maxWidth: 260 }}
                SelectProps={{ displayEmpty: true }}
              >
                {" "}
                <MenuItem value="">
                  {" "}
                  <em>All</em>{" "}
                </MenuItem>{" "}
                {(filterOptions[item.key] || []).map((value) => (
                  <MenuItem key={value} value={value}>
                    {" "}
                    {value}
                  </MenuItem>
                ))}
              </TextField>
            ))}
            <Button
              variant="text"
              onClick={() => {
                setQuery("");
                setApplied("");
                setFilters(EMPTY_MEMBER_FILTERS);
                setAppliedFilters(EMPTY_MEMBER_FILTERS);
                setRows([]);
                setTotal(0);
                setHasMore(false);
                setError("");
              }}
            >
              {" "}
              Clear{" "}
            </Button>{" "}
          </Box>{" "}
          <SimpleTable
            loading={loading}
            rows={rows}
            rowKey="mem_cd"
            columns={[
              { key: "mem_cd", label: "Member Code", width: 145 },
              {
                key: "MemberName",
                label: "Member",
                maxWidth: 280,
                render: (row) => dash(row.MemberName),
              },
              { key: "mem_id", label: "Member ID", width: 100 },
              {
                key: "Category",
                label: "Category",
                maxWidth: 160,
                render: (row) => dash(row.Category),
              },
              {
                key: "Institute",
                label: "Institute",
                maxWidth: 220,
                render: (row) => dash(row.Institute),
              },
              {
                key: "Dept",
                label: "Department",
                maxWidth: 160,
                render: (row) => dash(row.Dept),
              },
              { key: "statusLabel", label: "Status", width: 100 },
              ...(report === "barcode"
                ? [
                    {
                      key: "barcode",
                      label: "Barcode",
                      render: (row) => (
                        <span
                          style={{
                            fontFamily: "Consolas, monospace",
                            letterSpacing: 2,
                          }}
                        >
                          {" "}
                          ||| {row.mem_cd} |||{" "}
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
            empty="No members found."
          />{" "}
        </>
      ) : (
        <>
          {" "}
          <Box
            component="form"
            className="soul-toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              loadMember();
            }}
          >
            {" "}
            <TextField
              size="small"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="Member code or member ID"
              sx={{ width: 280 }}
            />{" "}
            <Button
              type="submit"
              variant="contained"
              sx={{ height: 38 }}
              disabled={loading}
            >
              {" "}
              Display{" "}
            </Button>{" "}
          </Box>{" "}
          {member ? (
            report === "nodue" ? (
              <Box
                className="soul-report-sheet"
                sx={{
                  maxWidth: 760,
                  mx: "auto",
                  p: 4,
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                {" "}
                <Typography
                  variant="h6"
                  align="center"
                  sx={{ fontWeight: 700 }}
                >
                  {" "}
                  {library?.university || "Library"}
                </Typography>{" "}
                <Typography variant="subtitle1" align="center" sx={{ mb: 3 }}>
                  {" "}
                  {library?.name || "Granthika Library"}
                </Typography>{" "}
                <Typography
                  variant="h6"
                  align="center"
                  sx={{ fontWeight: 700, mb: 3 }}
                >
                  {" "}
                  NO DUE CERTIFICATE{" "}
                </Typography>{" "}
                <Typography variant="body1" sx={{ lineHeight: 2 }}>
                  {" "}
                  This is to certify that{" "}
                  <strong>
                    {member.name || `${member.mem_firstnm} ${member.mem_lstnm}`}
                  </strong>{" "}
                  (Member Code: <strong>{member.mem_cd}</strong>, Member ID:{" "}
                  <strong>{dash(member.mem_id)}</strong>) of{" "}
                  <strong>{dash(member.Fclty_dept_dscr)}</strong> has no
                  outstanding library dues.{" "}
                </Typography>{" "}
                {outstanding > 0 ? (
                  <Alert severity="warning" sx={{ mt: 2 }}>
                    {" "}
                    Outstanding dues of ₹ {formatMoney(outstanding)} are
                    recorded for this member.{" "}
                  </Alert>
                ) : (
                  <Alert severity="success" sx={{ mt: 2 }}>
                    {" "}
                    No dues are recorded for this member.{" "}
                  </Alert>
                )}
                <Typography variant="body2" sx={{ mt: 4 }}>
                  {" "}
                  Date: {formatDate(new Date().toISOString())}
                </Typography>{" "}
                <Typography variant="body2" align="right" sx={{ mt: 5 }}>
                  {" "}
                  Librarian / Authorised Signatory{" "}
                </Typography>{" "}
              </Box>
            ) : (
              <Box
                sx={{
                  maxWidth: 420,
                  mx: "auto",
                  border: "2px solid",
                  borderColor: "primary.main",
                  borderRadius: 2,
                  overflow: "hidden",
                  bgcolor: "background.paper",
                }}
              >
                {" "}
                <Box
                  sx={{
                    bgcolor: "primary.main",
                    color: "primary.contrastText",
                    px: 2,
                    py: 1.2,
                  }}
                >
                  {" "}
                  <Typography sx={{ fontWeight: 700 }}>
                    {library?.name || "Granthika Library"}
                  </Typography>{" "}
                  <Typography variant="caption">
                    {library?.university || ""}
                  </Typography>{" "}
                </Box>{" "}
                <Box sx={{ p: 2 }}>
                  {" "}
                  <Typography variant="overline" color="text.secondary">
                    {" "}
                    Membership Card{" "}
                  </Typography>{" "}
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    {" "}
                    {member.name || `${member.mem_firstnm} ${member.mem_lstnm}`}
                  </Typography>{" "}
                  <Divider sx={{ my: 1 }} />{" "}
                  <InfoGrid
                    columns={2}
                    items={[
                      { label: "Member Code", value: member.mem_cd },
                      { label: "Member ID", value: dash(member.mem_id) },
                      { label: "Category", value: dash(member.ctgry_desc) },
                      {
                        label: "Institute",
                        value: dash(member.Fclty_dept_dscr),
                      },
                      {
                        label: "Valid Upto",
                        value: formatDate(member.mem_effctupto),
                      },
                      {
                        label: "Status",
                        value: member.statusLabel || dash(member.mem_status),
                      },
                    ]}
                  />{" "}
                  <Typography
                    variant="caption"
                    sx={{
                      display: "block",
                      mt: 1.5,
                      fontFamily: "Consolas, monospace",
                      letterSpacing: 1,
                    }}
                  >
                    {" "}
                    {member.mem_cd}
                  </Typography>{" "}
                </Box>{" "}
              </Box>
            )
          ) : null}
        </>
      )}
    </Box>
  );
} // Menu options follow the installed Granthika client exactly (see data/soulMenu.js).
const TRANSACTION_REPORTS = [
  { value: "issued", label: "Issue History", panel: IssuedTab },
  { value: "overdue", label: "Overdue Item List", panel: OverdueTab },
  { value: "fine", label: "Fine Register", panel: FineRegisterPanel },
  { value: "memberlog", label: "Member Log Report", panel: MemberLogPanel },
  { value: "stock", label: "Stock Verification", panel: StockPanel },
];

function TransactionReports() {
  const [value, setValue] = useState(TRANSACTION_REPORTS[0].value);

  const active =
    TRANSACTION_REPORTS.find((item) => item.value === value) ||
    TRANSACTION_REPORTS[0];

  const ActivePanel = active.panel;

  return (
    <Box>
      {" "}
      <Box className="soul-report-strip">
        {" "}
        {TRANSACTION_REPORTS.map((item) => (
          <button
            type="button"
            key={item.value}
            className={`soul-report-button${active.value === item.value ? " is-active" : ""}`}
            onClick={() => setValue(item.value)}
          >
            {" "}
            {item.label}{" "}
          </button>
        ))}
      </Box>{" "}
      <Box sx={{ mt: 1.5 }}>
        {" "}
        <ActivePanel />{" "}
      </Box>
    </Box>
  );
}

function MaintenanceReportsPanel() {
  const [status, setStatus] = useState("");

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [summary, setSummary] = useState([]);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      .maintenanceSummary()
      .then((data) => active && setSummary(data.items || []))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .maintenanceItems({ status: status || undefined, size: 300 })
      .then((data) => {
        if (!active) return;
        setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [status]);

  const options = [
    { value: "", label: "All" },
    { value: "BI", label: "Binding" },
    { value: "DA", label: "Damaged" },
    { value: "LO", label: "Lost" },
    { value: "MI", label: "Missing" },
    { value: "WI", label: "Withdrawn" },
  ];

  return (
    <Box>
      {" "}
      <Box className="soul-toolbar">
        {" "}
        {options.map((item) => (
          <Button
            key={item.value || "all"}
            variant={status === item.value ? "contained" : "outlined"}
            onClick={() => setStatus(item.value)}
          >
            {" "}
            {item.label}{" "}
          </Button>
        ))}
        <Button
          sx={{ ml: "auto" }}
          variant="outlined"
          onClick={() => window.print()}
        >
          {" "}
          Print{" "}
        </Button>{" "}
        <Typography className="result-count">
          {formatNumber(total)} item(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      {summary.length ? (
        <Box className="stats-grid" sx={{ mb: 1.5 }}>
          {" "}
          {summary.map((item) => (
            <StatCard
              key={item.status}
              label={item.label}
              value={formatNumber(item.total)}
              color="var(--info)"
            />
          ))}
        </Box>
      ) : null}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.acc_no}
        columns={[
          { key: "acc_no", label: "Accession No", width: 110 },
          {
            key: "title",
            label: "Title",
            maxWidth: 300,
            render: (row) => itemTitle(row),
          },
          {
            key: "author",
            label: "Author",
            maxWidth: 200,
            render: (row) => dash(clean(row.author).trim()),
          },
          {
            key: "status_dscr",
            label: "Status",
            render: (row) => dash(clean(row.status_dscr).trim()),
          },
          {
            key: "issued_to",
            label: "Issued To",
            maxWidth: 220,
            render: (row) =>
              clean(row.issued_to).trim()
                ? `${clean(row.issued_to).trim()} — ${clean(row.issued_member).trim()}`
                : "—",
          },
          {
            key: "date",
            label: "Date",
            render: (row) =>
              formatDate(row.missing_date || row.rep_dt || row.DateofAcq),
          },
        ]}
        empty="No maintenance records found."
      />{" "}
    </Box>
  );
}

const CIRC_SECTIONS = (() => {
  const order = ["membership", "transactions", "ill", "maintenance"];
  return moduleSections("circulation").sort(
    (a, b) => order.indexOf(a.value) - order.indexOf(b.value),
  );
})();

const CIRC_SECTION_TABS = Object.fromEntries(
  SOUL_MENU.circulation.map((section) => [
    section.value,
    section.items.map(({ value, label }) => ({ value, label })),
  ]),
);

export default function Circulation({ user, initialTab, onOpenForm }) {
  const [section, setSection] = useState("transactions");

  const [subTab, setSubTab] = useState("menu");
  useEffect(() => {
    if (!initialTab) return;
    const routes = {
      issue: ["transactions", "menu"],
      return: ["transactions", "menu"],
      renew: ["membership", "renew"],
      issued: ["transactions", "issued"],
      overdue: ["transactions", "overdue"],
      members: ["membership", "search"],
      forms: ["transactions", "menu"],
    };

    const destination = routes[initialTab];

    if (destination) {
      setSection(destination[0]);
      setSubTab(destination[1]);
    }
  }, [initialTab]);

  const switchSection = (next) => {
    setSection(next);
    setSubTab(CIRC_SECTION_TABS[next][0].value);
  };

  return (
    <SoulModule
      sections={CIRC_SECTIONS}
      section={section}
      onSection={switchSection}
      subTabs={CIRC_SECTION_TABS[section]}
      subTab={subTab}
      onSubTab={setSubTab}
      actions={
        <Typography variant="caption" color="text.secondary">
          {" "}
          {section === "membership"
            ? "Circulation / Membership"
            : section === "transactions"
              ? "Circulation / Transactions"
              : section === "ill"
                ? "Circulation / Inter Library Loan"
                : "Circulation / Maintenance"}
        </Typography>
      }
    >
      {" "}
      {section === "membership" ? (
        <>
          {" "}
          {subTab === "new" ? <NewMemberPanel /> : null}
          {subTab === "renewmember" ? <RenewMemberPanel /> : null}
          {subTab === "search" ? <MemberSearch compact /> : null}
          {subTab === "copy" ? <CopyMemberPanel /> : null}
          {subTab === "delete" ? <DeleteMemberPanel /> : null}
          {subTab === "deleteall" ? <DeleteMemberPanel /> : null}
          {subTab === "delgroup" ? (
            <GroupMembershipPanel mode="delete" />
          ) : null}
          {subTab === "rengroup" ? <GroupMembershipPanel mode="renew" /> : null}
          {subTab === "renew" ? <RenewMemberPanel /> : null}
          {subTab === "reports" ? <MembershipReports /> : null}
        </>
      ) : null}
      {section === "transactions" ? (
        <>
          {" "}
          {subTab === "menu" ? <TransactionMenuPanel /> : null}
          {subTab === "groups" ? <GroupsPanel /> : null}
          {subTab === "title" ? <TitleSearchPanel /> : null}
          {subTab === "memberlogin" ? <MemberLogPanel /> : null}
          {subTab === "bookbank" ? <BookBankPanel /> : null}
          {subTab === "transfer" ? <TransfersPanel /> : null}
          {subTab === "stock" ? <StockPanel /> : null}
          {subTab === "overdue" ? <OverdueTab /> : null}
          {subTab === "reminder" ? <ReminderPanel /> : null}
          {subTab === "reports" ? <TransactionReports /> : null}
        </>
      ) : null}
      {section === "maintenance" ? (
        <>
          {" "}
          {subTab === "binding" ? <MaintenancePanel status="BI" /> : null}
          {subTab === "damage" ? <MaintenancePanel status="DA" /> : null}
          {subTab === "lost" ? <MaintenancePanel status="LO" /> : null}
          {subTab === "missing" ? <MaintenancePanel status="MI" /> : null}
          {subTab === "withdrawn" ? <MaintenancePanel status="WI" /> : null}
          {subTab === "reports" ? <MaintenanceReportsPanel /> : null}
        </>
      ) : null}
      {section === "ill" ? (
        <>
          {" "}
          {subTab === "borrow" ? <ILLBorrowPanel /> : null}
          {subTab === "lend" ? <ILLLendPanel /> : null}
        </>
      ) : null}
    </SoulModule>
  );
}
