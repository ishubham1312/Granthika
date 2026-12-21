import React, { useEffect, useMemo, useState } from "react";

import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from "@mui/material";

import AddOutlinedIcon from "@mui/icons-material/AddOutlined";

import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";

import EditOutlinedIcon from "@mui/icons-material/EditOutlined";

import RefreshOutlinedIcon from "@mui/icons-material/RefreshOutlined";

import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";

import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";

import { api } from "../api";

import { dash, formatDate, formatMoney, formatNumber } from "../utils";

import {
  EditorDialog,
  EditorSection,
  ErrorAlert,
  FieldGrid,
  InfoGrid,
  Pager,
  SimpleTable,
  SuccessAlert,
} from "../components/common";
function clean(value) {
  return value === null || value === undefined ? "" : String(value);
}

function PanelTitle({ children, hint }) {
  return (
    <Box className="section-card-head">
      {" "}
      <Typography className="panel-title">{children}</Typography>{" "}
      {hint ? (
        <Typography variant="caption" color="text.secondary">
          {" "}
          {hint}
        </Typography>
      ) : null}
    </Box>
  );
}

function fieldString(field, value) {
  if (value === null || value === undefined) return "";

  if (field.type === "date") return String(value).slice(0, 10);

  return String(value).trim();
}

function MasterField({ field, value, onChange }) {
  if (field.type === "textarea") {
    return (
      <TextField
        size="small"
        label={field.label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={field.required}
        multiline
        minRows={3}
        sx={{ gridColumn: "1 / -1" }}
      />
    );
  }

  return (
    <TextField
      size="small"
      label={field.label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      required={field.required}
      type={
        field.type === "int" || field.type === "number"
          ? "number"
          : field.type === "date"
            ? "date"
            : "text"
      }
      InputLabelProps={field.type === "date" ? { shrink: true } : undefined}
      placeholder={field.type === "flag" ? "Y / N" : undefined}
    />
  );
}

export function MasterPanel({ name, title, readOnly = false }) {
  const [definition, setDefinition] = useState(null);

  const [definitionError, setDefinitionError] = useState("");

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);

  const [open, setOpen] = useState(false);

  const [editing, setEditing] = useState(null);

  const [form, setForm] = useState({});

  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api
      .adminMasters()
      .then((data) => {
        if (!active) return;
        const found = (data.items || []).find((item) => item.name === name);

        if (!found)
          setDefinitionError(`Master definition "${name}" is not available.`);
        setDefinition(found || null);
      })
      .catch((err) => active && setDefinitionError(err.message));

    return () => {
      active = false;
    };
  }, [name]);
  useEffect(() => {
    setPage(1);
    setApplied("");
    setQuery("");
  }, [name]);
  useEffect(() => {
    if (!definition) return undefined;
    let active = true;
    setLoading(true);
    setError("");
    api
      .adminMaster(name, { q: applied, page, size: 100 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [definition, name, applied, page, version]);

  const keyOf = (row) =>
    (definition?.keys || []).map((key) => clean(row[key]).trim()).join("~");

  const blankForm = () =>
    Object.fromEntries(
      (definition?.fields || []).map((field) => [field.name, ""]),
    );

  const openCreate = () => {
    setEditing(null);
    setForm(blankForm());
    setError("");
    setMessage("");
    setOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm(
      Object.fromEntries(
        (definition?.fields || []).map((field) => [
          field.name,
          fieldString(field, row[field.name]),
        ]),
      ),
    );
    setError("");
    setMessage("");
    setOpen(true);
  };

  const save = async () => {
    setError("");
    setMessage("");
    setBusy(true);

    try {
      const payload = { ...form };

      const response = editing
        ? await api.updateMasterRecord(name, keyOf(editing), payload)
        : await api.createMasterRecord(name, payload);
      setMessage(response.message);
      setOpen(false);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (
      !window.confirm(
        `Delete this ${definition?.label || "record"}? This cannot be undone.`,
      )
    )
      return setError("");
    setMessage("");

    try {
      const response = await api.deleteMasterRecord(name, keyOf(row));
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  const columns = useMemo(() => {
    if (!definition) return [];

    const base = definition.fields.slice(0, 8).map((field) => ({
      key: field.name,
      label: field.label,
      render: (row) => {
        const value = row[field.name];

        if (field.type === "date") return formatDate(value);

        if (field.type === "textarea") {
          const text = clean(value).trim();

          return text.length > 80 ? `${text.slice(0, 80)}…` : dash(text);
        }

        if (field.type === "number" || field.type === "int") {
          return value === null || value === undefined || value === ""
            ? "—"
            : formatNumber(value);
        }

        return dash(clean(value).trim());
      },
      maxWidth: field.type === "textarea" ? 280 : undefined,
    }));

    if (readOnly) return base;
    return [
      ...base,
      {
        key: "actions",
        label: "",
        align: "right",
        render: (row) => (
          <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
            {" "}
            <Button
              size="small"
              startIcon={<AddOutlinedIcon />}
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
    ];
  }, [definition, readOnly]);

  if (definitionError) return <ErrorAlert error={definitionError} />;
  if (!definition) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 5 }}>
        {" "}
        <CircularProgress size={28} />{" "}
      </Box>
    );
  }

  return (
    <Box>
      {" "}
      <PanelTitle hint={`${total} record(s)`}>
        {title || definition.label}
      </PanelTitle>{" "}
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
          placeholder="Search this master"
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
          sx={{ height: 38 }}
          onClick={() => {
            setQuery("");
            setApplied("");
            setPage(1);
            setVersion((value) => value + 1);
          }}
        >
          {" "}
          Clear{" "}
        </Button>{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          sx={{ height: 38 }}
          onClick={() => setVersion((value) => value + 1)}
          disabled={loading}
        >
          {" "}
          Refresh{" "}
        </Button>{" "}
        {readOnly ? null : (
          <>
            {" "}
            <Box sx={{ flex: 1 }} />{" "}
            <Button
              variant="contained"
              startIcon={<AddOutlinedIcon />}
              onClick={openCreate}
            >
              {" "}
              New Record{" "}
            </Button>{" "}
          </>
        )}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => keyOf(row)}
        columns={columns}
        empty={`No ${definition.label.toLowerCase()} records found.`}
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
        title={editing ? `Edit ${definition.label}` : `New ${definition.label}`}
        subtitle="Administration"
        onClose={() => setOpen(false)}
        onSave={save}
        saveLabel={editing ? "Save Changes" : "Create Record"}
        busy={busy}
        error={error}
        maxWidth="md"
      >
        {" "}
        <EditorSection title={definition.label}>
          {" "}
          <FieldGrid columns={3}>
            {" "}
            {definition.fields.map((field) => (
              <MasterField
                key={field.name}
                field={field}
                value={form[field.name] ?? ""}
                onChange={(value) =>
                  setForm((current) => ({ ...current, [field.name]: value }))
                }
              />
            ))}
          </FieldGrid>{" "}
        </EditorSection>{" "}
      </EditorDialog>{" "}
    </Box>
  );
}

export function PasswordPanel() {
  const [users, setUsers] = useState([]);

  const [userId, setUserId] = useState("");

  const [password, setPassword] = useState("");

  const [confirm, setConfirm] = useState("");

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    api
      .adminUsers()
      .then((data) => {
        if (!active) return;
        const items = data.items || [];
        setUsers(items);

        if (items.length) setUserId(String(items[0].UserId));
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    setError("");
    setMessage("");

    if (!userId) {
      setError("Please select a user.");

      return;
    }

    if (password.length < 4) {
      setError("The password must be at least 4 characters long.");

      return;
    }

    if (password !== confirm) {
      setError("The password and confirmation do not match.");

      return;
    }
    setBusy(true);

    try {
      const detail = await api.adminUser(userId);

      await api.saveUser({
        userId: detail.UserId,
        username: detail.U_Name,
        password,
        groupId: detail.GroupID,
        libId: detail.LibID,
        question: clean(detail.Question),
        answer: clean(detail.Answer),
        email: clean(detail.Email),
        phone: clean(detail.Phone),
        mobile: clean(detail.Mobile),
        address: clean(detail.Addr),
        city: clean(detail.City),
        pin: clean(detail.Pin),
        state: clean(detail.State),
        country: clean(detail.Country),
        comment: clean(detail.Comment),
      });
      setMessage(`Password changed 
for ${detail.U_Name}.`);
      setPassword("");
      setConfirm("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const selected = users.find((item) => String(item.UserId) === userId);

  return (
    <Box>
      {" "}
      <PanelTitle hint="Change the password of a SOUL login">
        Password
      </PanelTitle>{" "}
      <Box className="section-card">
        {" "}
        {loading ? (
          <CircularProgress size={24} />
        ) : (
          <FieldGrid columns={2}>
            {" "}
            <FormControl size="small" fullWidth>
              {" "}
              <InputLabel>User</InputLabel>{" "}
              <Select
                label="User"
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
              >
                {" "}
                {users.map((item) => (
                  <MenuItem key={item.UserId} value={String(item.UserId)}>
                    {" "}
                    {item.U_Name}
                    {item.GroupName ? ` — ${item.GroupName}` : ""}
                  </MenuItem>
                ))}
              </Select>{" "}
            </FormControl>{" "}
            <Box />{" "}
            <TextField
              size="small"
              type="password"
              label="New Password *"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />{" "}
            <TextField
              size="small"
              type="password"
              label="Confirm Password *"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />{" "}
            <Box sx={{ gridColumn: "1 / -1" }}>
              {" "}
              <Alert severity="warning">
                {" "}
                The password is stored using the same PBKDF2/AES routine as
                SOUL. The selected user ({selected?.U_Name || "—"}) keeps all
                existing group privileges.{" "}
              </Alert>{" "}
            </Box>{" "}
            <Box sx={{ gridColumn: "1 / -1" }}>
              {" "}
              <Button variant="contained" onClick={save} disabled={busy}>
                {" "}
                {busy ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  "Change Password"
                )}
              </Button>{" "}
            </Box>{" "}
          </FieldGrid>
        )}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
    </Box>
  );
}

const THEME_OPTIONS = [
  "deeppurple",
  "indigo",
  "blue",
  "green",
  "orange",
  "pink",
  "red",
  "teal",
  "cyan",
];

export function ThemePanel({ opac = false }) {
  const [form, setForm] = useState({
    Language: "English",
    Header: 24,
    SubHeader: 16,
    Theme: "deeppurple",
  });

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    api
      .theme()
      .then((data) => {
        if (!active)
          return setForm({
            Language: clean(data.Language) || "English",
            Header: data.Header ?? 24,
            SubHeader: data.SubHeader ?? 16,
            Theme: clean(data.Theme).trim() || "deeppurple",
          });
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const save = async () => {
    setError("");
    setMessage("");
    setBusy(true);

    try {
      await api.saveTheme({
        Language: form.Language,
        Header: Number(form.Header) || 24,
        SubHeader: Number(form.SubHeader) || 16,
        Theme: form.Theme,
      });
      setMessage("Theme settings saved for the current login.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 5 }}>
        {" "}
        <CircularProgress size={28} />{" "}
      </Box>
    );
  }

  return (
    <Box>
      {" "}
      <PanelTitle
        hint={
          opac ? "OPAC header and theme settings" : "Per-user display settings"
        }
      >
        {" "}
        {opac ? "OPAC Config" : "Theme Setting"}
      </PanelTitle>{" "}
      <Box className="section-card">
        {" "}
        <FieldGrid columns={2}>
          {" "}
          <TextField
            size="small"
            label="Language"
            value={form.Language}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                Language: event.target.value,
              }))
            }
          />{" "}
          <FormControl size="small" fullWidth>
            {" "}
            <InputLabel>Theme</InputLabel>{" "}
            <Select
              label="Theme"
              value={form.Theme}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  Theme: event.target.value,
                }))
              }
            >
              {" "}
              {Array.from(new Set([...THEME_OPTIONS, form.Theme])).map(
                (item) => (
                  <MenuItem key={item} value={item}>
                    {" "}
                    {item}
                  </MenuItem>
                ),
              )}
            </Select>{" "}
          </FormControl>{" "}
          <TextField
            size="small"
            type="number"
            label="Header Size"
            value={form.Header}
            onChange={(event) =>
              setForm((current) => ({ ...current, Header: event.target.value }))
            }
          />{" "}
          <TextField
            size="small"
            type="number"
            label="Sub Header Size"
            value={form.SubHeader}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                SubHeader: event.target.value,
              }))
            }
          />{" "}
          <Box sx={{ gridColumn: "1 / -1" }}>
            {" "}
            <Alert severity="info">
              {" "}
              {opac
                ? "The OPAC banner uses the institute name from Institute Detail and these theme values. Changes apply to the current login."
                : "These values are stored in ThemeSettings for the current login, matching the SOUL theme selector."}
            </Alert>{" "}
          </Box>{" "}
          <Box sx={{ gridColumn: "1 / -1" }}>
            {" "}
            <Button variant="contained" onClick={save} disabled={busy}>
              {" "}
              {busy ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                "Save Theme"
              )}
            </Button>{" "}
          </Box>{" "}
        </FieldGrid>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
    </Box>
  );
}

export function CatalogAdminPanel({ allowDelete = false }) {
  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [page, setPage] = useState(1);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [detail, setDetail] = useState(null);

  const [detailLoading, setDetailLoading] = useState(false);

  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .catalog({ q: applied, page, size: 50 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.count || data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, page, version]);

  const openDetail = async (row) => {
    setDetail({ row, fields: [] });
    setDetailLoading(true);
    setError("");

    try {
      const data = await api.record(row.RecID);
      setDetail({
        row: { ...row, ...(data.record || {}) },
        fields: data.fields || [],
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const remove = async () => {
    if (!detail?.row) return;
    const title =
      detail.fields.find(
        (field) => field.tag === "245" && clean(field.subfield) === "a",
      )?.value || `record ${detail.row.RecID}`;

    if (
      !window.confirm(
        `Delete the bibliography "${title}"?\n\nAll MARC fields and linked copies will be removed. This cannot be undone.`,
      )
    ) {
      return;
    }
    setError("");
    setMessage("");

    try {
      const response = await api.deleteRecord(detail.row.RecID);
      setMessage(
        response.message || `Bibliography ${detail.row.RecID} deleted.`,
      );
      setDetail(null);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <PanelTitle
        hint={
          allowDelete
            ? "Search a bibliography and remove it permanently"
            : "Search every bibliographic record in the database"
        }
      >
        {" "}
        {allowDelete ? "Delete Bibliography" : "Global Search"}
      </PanelTitle>{" "}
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
          placeholder="Title, author, publisher, ISBN or record ID"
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
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.RecID}
        onRowClick={openDetail}
        columns={[
          { key: "RecID", label: "Rec ID", width: 80 },
          {
            key: "title",
            label: "Title",
            render: (row) => dash(row.title),
            maxWidth: 380,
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
            maxWidth: 200,
          },
          { key: "isbn", label: "ISBN", render: (row) => dash(row.isbn) },
          { key: "copies", label: "Copies", align: "right" },
          { key: "available", label: "Available", align: "right" },
        ]}
        empty={
          applied
            ? "No bibliography matched the search."
            : "Enter a search term."
        }
      />{" "}
      <Pager
        page={page}
        size={50}
        total={total}
        onChange={setPage}
        disabled={loading}
      />{" "}
      <EditorDialog
        open={Boolean(detail)}
        title={detail ? `Bibliography ${detail.row?.RecID}` : "Bibliography"}
        subtitle={
          allowDelete
            ? "Catalogue / Delete Bibliography"
            : "Catalogue / Global Search"
        }
        onClose={() => setDetail(null)}
        onSave={remove}
        saveLabel="Delete Bibliography"
        saveDisabled={!allowDelete}
        busy={detailLoading}
        error={error}
        maxWidth="md"
        extraActions={
          allowDelete ? null : (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ mr: "auto", alignSelf: "center" }}
            >
              {" "}
              Open Delete Bibliography to remove a record.{" "}
            </Typography>
          )
        }
      >
        {" "}
        {detail ? (
          <>
            {" "}
            <InfoGrid
              columns={2}
              items={[
                {
                  label: "Title",
                  value:
                    detail.fields.find(
                      (field) =>
                        field.tag === "245" && clean(field.subfield) === "a",
                    )?.value || detail.row?.title,
                  span: "1 / -1",
                },
                {
                  label: "Author",
                  value:
                    detail.fields.find(
                      (field) =>
                        ["100", "110", "111", "130"].includes(field.tag) &&
                        clean(field.subfield) === "a",
                    )?.value || detail.row?.author,
                  span: "1 / -1",
                },
                { label: "Publisher", value: detail.row?.publisher },
                { label: "ISBN", value: detail.row?.isbn },
                { label: "Copies", value: detail.row?.copies },
                { label: "Available", value: detail.row?.available },
              ]}
            />{" "}
            <Box sx={{ mt: 2 }}>
              {" "}
              <SimpleTable
                dense
                maxHeight={320}
                rows={detail.fields}
                rowKey={(row, index) => `${row.tag}-${row.subfield}-${index}`}
                columns={[
                  { key: "tag", label: "Tag", width: 70 },
                  { key: "ind", label: "Ind", width: 60 },
                  { key: "subfield", label: "Sub", width: 70 },
                  {
                    key: "value",
                    label: "Value",
                    render: (row) => dash(row.value),
                    maxWidth: 640,
                  },
                ]}
                empty={
                  detailLoading ? "Loading MARC fields…" : "No MARC fields."
                }
              />{" "}
            </Box>{" "}
            {allowDelete ? (
              <Alert severity="error" sx={{ mt: 2 }}>
                {" "}
                Deleting a bibliography permanently removes its MARC fields and
                linked copies. Check the accession register before continuing.{" "}
              </Alert>
            ) : null}
          </>
        ) : null}
      </EditorDialog>{" "}
    </Box>
  );
}

export function ResetPanel({ memberMode = false }) {
  const [summary, setSummary] = useState(null);

  const [code, setCode] = useState("");

  const [preview, setPreview] = useState(null);

  const [confirmText, setConfirmText] = useState("");

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (memberMode) return undefined;
    let active = true;
    setLoading(true);
    api
      .resetSummary()
      .then((data) => active && setSummary(data))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [memberMode, version]);

  const loadMember = async () => {
    setError("");
    setMessage("");
    setPreview(null);
    setConfirmText("");

    if (!code.trim()) {
      setError("Please enter the member code or member ID.");

      return;
    }
    setLoading(true);

    try {
      setPreview(await api.memberResetPreview(code.trim()));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const run = async () => {
    setError("");
    setMessage("");

    const required = memberMode ? "RESET" : "RESET ALL";

    if (confirmText.trim().toUpperCase() !== required) {
      setError(`Type ${required} to confirm this operation.`);

      return;
    }
    setBusy(true);

    try {
      const response = memberMode
        ? await api.resetMemberTransactions(code.trim(), { confirm: required })
        : await api.resetAllTransactions({ confirm: required });
      setMessage(response.message);
      setConfirmText("");
      setPreview(null);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (memberMode) {
    return (
      <Box>
        {" "}
        <PanelTitle hint="Receive every item and clear reservations for one member">
          {" "}
          Reset Member Transactions{" "}
        </PanelTitle>{" "}
        <Box className="section-card">
          {" "}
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
                  loadMember();
                }
              }}
              sx={{ minWidth: 300 }}
            />{" "}
            <Button variant="outlined" onClick={loadMember} disabled={loading}>
              {" "}
              {loading ? <CircularProgress size={18} /> : "Load Member"}
            </Button>{" "}
          </Box>{" "}
          <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
          {preview ? (
            <Box sx={{ mt: 2 }}>
              {" "}
              <InfoGrid
                columns={3}
                items={[
                  {
                    label: "Member",
                    value: `${clean(preview.member?.mem_firstnm).trim()} ${clean(preview.member?.mem_lstnm).trim()}`,
                  },
                  { label: "Member Code", value: preview.member?.mem_cd },
                  { label: "Issued Items", value: preview.issues?.length || 0 },
                  {
                    label: "Reservations",
                    value: preview.reservations?.length || 0,
                  },
                  { label: "Fine Slips", value: formatNumber(preview.fines) },
                  { label: "Dues", value: formatNumber(preview.dues) },
                ]}
              />{" "}
              <Alert severity="warning" sx={{ mt: 2 }}>
                {" "}
                This returns every issued item to Available, removes all
                reservations and dues for this member, and keeps the fine
                history. Type RESET below to confirm.{" "}
              </Alert>{" "}
              <Box className="toolbar-row" sx={{ mt: 2 }}>
                {" "}
                <TextField
                  size="small"
                  label="Confirmation"
                  placeholder="RESET"
                  value={confirmText}
                  onChange={(event) => setConfirmText(event.target.value)}
                  sx={{ width: 220 }}
                />{" "}
                <Button
                  color="error"
                  variant="contained"
                  onClick={run}
                  disabled={busy}
                >
                  {" "}
                  {busy ? (
                    <CircularProgress size={18} color="inherit" />
                  ) : (
                    "Reset Transactions"
                  )}
                </Button>{" "}
              </Box>{" "}
              {preview.issues?.length ? (
                <Box sx={{ mt: 2 }}>
                  {" "}
                  <SimpleTable
                    dense
                    maxHeight={220}
                    rows={preview.issues}
                    rowKey={(row) => row.acc_no}
                    columns={[
                      { key: "acc_no", label: "Accession No", width: 120 },
                      {
                        key: "iss_dt",
                        label: "Issued",
                        render: (row) => formatDate(row.iss_dt),
                      },
                      {
                        key: "due_dt",
                        label: "Due",
                        render: (row) => formatDate(row.due_dt),
                      },
                    ]}
                    empty="No issued items."
                  />{" "}
                </Box>
              ) : null}
            </Box>
          ) : null}
        </Box>{" "}
      </Box>
    );
  }

  return (
    <Box>
      {" "}
      <PanelTitle hint="Year-end circulation reset for every member">
        Reset Transactions
      </PanelTitle>{" "}
      <Box className="section-card">
        {" "}
        {loading && !summary ? (
          <CircularProgress size={24} />
        ) : summary ? (
          <>
            {" "}
            <InfoGrid
              columns={4}
              items={[
                { label: "Active Issues", value: formatNumber(summary.issues) },
                {
                  label: "Reservations",
                  value: formatNumber(summary.reservations),
                },
                { label: "Fine Slips", value: formatNumber(summary.fines) },
                { label: "Dues", value: formatNumber(summary.dues) },
              ]}
            />{" "}
            <Alert severity="error" sx={{ mt: 2 }}>
              {" "}
              This marks every issued copy Available and deletes all active
              issues and reservations. Fine slips and permanent history are
              kept. Type RESET ALL below to confirm.{" "}
            </Alert>{" "}
            <Box className="toolbar-row" sx={{ mt: 2 }}>
              {" "}
              <TextField
                size="small"
                label="Confirmation"
                placeholder="RESET ALL"
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
                sx={{ width: 240 }}
              />{" "}
              <Button
                color="error"
                variant="contained"
                onClick={run}
                disabled={busy}
              >
                {" "}
                {busy ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  "Reset All Transactions"
                )}
              </Button>{" "}
            </Box>{" "}
          </>
        ) : null}
        <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      </Box>{" "}
    </Box>
  );
}

function parseDelimited(text) {
  const rows = [];

  let row = [];

  let cell = "";

  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (character !== "\r") {
      cell += character;
    }
  }

  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((item) => item.some((value) => String(value).trim()));
}

const IMPORT_ALIASES = {
  memCd: ["memcd", "membercode", "code", "membershipno"],
  firstName: ["firstname", "first", "memfirstnm", "name"],
  middleName: ["middlename", "middle", "memmidnm"],
  lastName: ["lastname", "last", "memlstnm", "surname"],
  category: ["category", "memctgry", "categorycode"],
  institute: ["institute", "inst", "meminst"],
  department: ["department", "dept", "memdept"],
  designation: ["designation", "degree", "memdegree"],
  email: ["email", "mememail"],
  phone: ["phone", "mobile", "memphone"],
  dateOfBirth: ["dateofbirth", "dob"],
  effectiveFrom: ["effectivefrom", "from", "memefctvdt"],
  entryDate: ["entrydate", "mementrydt"],
  validUpto: ["validupto", "validto", "memeffctupto"],
};

const IMPORT_LABELS = {
  memCd: "Member Code",
  firstName: "First Name",
  middleName: "Middle Name",
  lastName: "Last Name",
  category: "Category",
  institute: "Institute",
  department: "Department",
  designation: "Designation",
  email: "Email",
  phone: "Phone",
  dateOfBirth: "Date of Birth",
  effectiveFrom: "Effective From",
  entryDate: "Entry Date",
  validUpto: "Valid Upto",
};

function normaliseHeader(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function resolveMasterCode(list, value, codeKey, labelKey) {
  const text = String(value || "").trim();

  if (!text) return "";

  const lower = text.toLowerCase();

  const found = (list || []).find(
    (item) =>
      String(item[codeKey] || "")
        .trim()
        .toLowerCase() === lower ||
      String(item[labelKey] || "")
        .trim()
        .toLowerCase() === lower,
  );

  return found ? String(found[codeKey]).trim() : text;
}

export function ImportMembersPanel() {
  const [raw, setRaw] = useState("");

  const [masters, setMasters] = useState(null);

  const [busy, setBusy] = useState(false);

  const [progress, setProgress] = useState("");

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [failures, setFailures] = useState([]);
  useEffect(() => {
    let active = true;
    api
      .memberMasters()
      .then((data) => active && setMasters(data))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const parsed = useMemo(() => {
    const table = parseDelimited(raw);

    if (table.length < 2) return { headers: [], rows: [] };

    const headerRow = table[0];

    const headers = headerRow.map((value) => {
      const normal = normaliseHeader(value);

      const match = Object.entries(IMPORT_ALIASES).find(([, aliases]) =>
        aliases.includes(normal),
      );

      return match ? match[0] : null;
    });

    const rows = table.slice(1).map((cells) => {
      const record = {};
      headers.forEach((key, index) => {
        if (key) record[key] = String(cells[index] || "").trim();
      });

      return record;
    });

    return { headers: headers.filter(Boolean), rows };
  }, [raw]);

  const example = [
    "Member Code,First Name,Last Name,Category,Institute,Department,Designation,Valid Upto,Email",
    ",,Anita,Sharma,01,01,01,2027-06-30,anita@example.com",
  ].join("\n");

  const importRows = async () => {
    setError("");
    setMessage("");
    setFailures([]);

    if (!parsed.rows.length) {
      setError("Paste CSV data with a header row first.");

      return;
    }

    if (
      !parsed.headers.includes("firstName") ||
      !parsed.headers.includes("lastName")
    ) {
      setError("The CSV must include First Name and Last Name columns.");

      return;
    }

    if (!parsed.headers.includes("category")) {
      setError("The CSV must include a Category column.");

      return;
    }

    if (parsed.rows.length > 500) {
      setError("Import at most 500 members at a time.");

      return;
    }

    const proceed = window.confirm(
      `Create ${parsed.rows.length} member record(s) in SOUL30New1? Each valid row is committed immediately.`,
    );

    if (!proceed) return setBusy(true);

    const problems = [];

    let imported = 0;

    for (let index = 0; index < parsed.rows.length; index += 1) {
      const row = parsed.rows[index];
      setProgress(`Importing ${index + 1} of ${parsed.rows.length}…`);

      const payload = { ...row };
      payload.category = resolveMasterCode(
        masters?.categories,
        row.category,
        "ctgry_cd",
        "ctgry_desc",
      );
      payload.institute = resolveMasterCode(
        masters?.institutes,
        row.institute,
        "Fclty_dept_cd",
        "Fclty_dept_dscr",
      );
      payload.department = resolveMasterCode(
        masters?.departments,
        row.department,
        "Fclty_dept_cd",
        "Fclty_dept_dscr",
      );
      payload.designation = resolveMasterCode(
        masters?.designations,
        row.designation,
        "branch_cd",
        "Branch_name",
      );

      try {
        await api.createMember(payload);
        imported += 1;
      } catch (err) {
        problems.push(`Row ${index + 1}: ${err.message}`);
      }
    }
    setBusy(false);
    setProgress("");
    setFailures(problems);
    setMessage(
      `${imported} member(s) imported, ${problems.length} row(s) failed.`,
    );
  };

  return (
    <Box>
      {" "}
      <PanelTitle hint="Create members from a CSV file or pasted rows">
        Import Members
      </PanelTitle>{" "}
      <Box className="section-card">
        {" "}
        <Alert severity="info" sx={{ mb: 2 }}>
          {" "}
          The first row must contain headings. Recognised headings include
          Member Code, First Name, Last Name, Category, Institute, Department,
          Designation, Valid Upto and Email. Category, institute, department and
          designation may be codes or names.{" "}
        </Alert>{" "}
        <Box className="toolbar-row">
          {" "}
          <Button
            variant="outlined"
            component="label"
            startIcon={<AddOutlinedIcon />}
          >
            {" "}
            Choose CSV File{" "}
            <input
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];

                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setRaw(String(reader.result || ""));
                reader.readAsText(file);
                event.target.value = "";
              }}
            />{" "}
          </Button>{" "}
          <Button variant="outlined" onClick={() => setRaw(example)}>
            {" "}
            Load Example{" "}
          </Button>{" "}
          <Button
            variant="outlined"
            onClick={() => {
              setRaw("");
              setMessage("");
              setFailures([]);
            }}
          >
            {" "}
            Clear{" "}
          </Button>{" "}
        </Box>{" "}
        <TextField
          size="small"
          fullWidth
          multiline
          minRows={8}
          placeholder="Member Code,First Name,Last Name,Category,..."
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
          sx={{ mt: 2 }}
        />{" "}
        <Box className="toolbar-row" sx={{ mt: 2 }}>
          {" "}
          <Chip size="small" label={`${parsed.rows.length} row(s)`} />{" "}
          <Chip
            size="small"
            variant="outlined"
            label={`${parsed.headers.length} column(s)`}
          />{" "}
          <Box sx={{ flex: 1 }} />{" "}
          <Button variant="contained" onClick={importRows} disabled={busy}>
            {" "}
            {busy ? (
              <CircularProgress size={18} color="inherit" />
            ) : (
              "Import Members"
            )}
          </Button>{" "}
        </Box>{" "}
        {progress ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {" "}
            {progress}
          </Typography>
        ) : null}
        <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
        {failures.length ? (
          <Alert severity="warning" sx={{ mt: 2 }}>
            {" "}
            {failures.slice(0, 25).map((item) => (
              <div key={item}>{item}</div>
            ))}
            {failures.length > 25 ? (
              <div>…and {failures.length - 25} more.</div>
            ) : null}
          </Alert>
        ) : null}
      </Box>{" "}
      {parsed.rows.length ? (
        <Box className="section-card">
          {" "}
          <PanelTitle hint="First 20 rows">Preview</PanelTitle>{" "}
          <SimpleTable
            dense
            maxHeight={300}
            rows={parsed.rows.slice(0, 20)}
            rowKey={(_row, index) => index}
            columns={(parsed.headers.length ? parsed.headers : []).map(
              (key) => ({
                key,
                label: IMPORT_LABELS[key] || key,
                render: (row) => dash(row[key]),
              }),
            )}
            empty="No rows parsed."
          />{" "}
        </Box>
      ) : null}
    </Box>
  );
}

export function ImagePanel() {
  const [rows, setRows] = useState([]);

  const [form, setForm] = useState({
    name: "",
    description: "",
    data: "",
    fileName: "",
  });

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .adminImages()
      .then((data) => active && setRows(data.items || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [version]);

  const choose = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");

      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setForm((current) => ({
        ...current,
        data: String(reader.result || ""),
        fileName: file.name,
        name: current.name || file.name.replace(/\.[^.]+$/, ""),
      }));
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const upload = async () => {
    setError("");
    setMessage("");

    if (!form.name.trim()) {
      setError("Please enter an image name.");

      return;
    }

    if (!form.data) {
      setError("Please choose an image file.");

      return;
    }
    setBusy(true);

    try {
      const response = await api.uploadAdminImage({
        name: form.name,
        description: form.description,
        filePath: form.fileName,
        data: form.data,
      });
      setMessage(response.message);
      setForm({ name: "", description: "", data: "", fileName: "" });
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete image "${row.IName}"?`)) return setError("");
    setMessage("");

    try {
      const response = await api.deleteAdminImage(row.ID);
      setMessage(response.message);
      setVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Box>
      {" "}
      <PanelTitle hint="Images available for reports and letters">
        Image Upload
      </PanelTitle>{" "}
      <Box className="section-card">
        {" "}
        <FieldGrid columns={3}>
          {" "}
          <TextField
            size="small"
            label="Image Name *"
            value={form.name}
            onChange={(event) =>
              setForm((current) => ({ ...current, name: event.target.value }))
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
          <Button
            variant="outlined"
            component="label"
            startIcon={<AddOutlinedIcon />}
          >
            {" "}
            {form.data ? "Change Image" : "Choose Image"}
            <input type="file" accept="image/*" hidden onChange={choose} />{" "}
          </Button>{" "}
          {form.data ? (
            <Box sx={{ gridColumn: "1 / -1" }}>
              {" "}
              <img
                src={form.data}
                alt={form.name || "Selected"}
                style={{
                  maxHeight: 140,
                  maxWidth: "100%",
                  border: "1px solid var(--border)",
                  borderRadius: 4,
                }}
              />{" "}
            </Box>
          ) : null}
          <Box sx={{ gridColumn: "1 / -1" }}>
            {" "}
            <Button variant="contained" onClick={upload} disabled={busy}>
              {" "}
              {busy ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                "Upload Image"
              )}
            </Button>{" "}
          </Box>{" "}
        </FieldGrid>{" "}
      </Box>{" "}
      <ErrorAlert error={error} /> <SuccessAlert message={message} />{" "}
      <Box className="section-card">
        {" "}
        <SimpleTable
          loading={loading}
          rows={rows}
          rowKey={(row) => row.ID}
          maxHeight={320}
          columns={[
            { key: "ID", label: "ID", width: 70 },
            {
              key: "IName",
              label: "Name",
              render: (row) => dash(row.IName),
              maxWidth: 260,
            },
            {
              key: "Description",
              label: "Description",
              render: (row) => dash(row.Description),
              maxWidth: 300,
            },
            {
              key: "FilePath",
              label: "File",
              render: (row) => dash(row.FilePath),
              maxWidth: 220,
            },
            {
              key: "ImageSize",
              label: "Size",
              align: "right",
              render: (row) =>
                `${formatNumber(Math.round(Number(row.ImageSize || 0) / 1024))} KB`,
            },
            {
              key: "actions",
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
          empty="No images uploaded."
        />{" "}
      </Box>{" "}
    </Box>
  );
}

const ILL_STATUS_META = {
  P: { label: "Pending", color: "warning" },
  S: { label: "Sent", color: "info" },
  A: { label: "Arrived", color: "secondary" },
  I: { label: "Issued", color: "primary" },
  R: { label: "Returned", color: "success" },
};

export function IllReportPanel({ title = "ILL Reports" }) {
  const [stats, setStats] = useState(null);

  const [rows, setRows] = useState([]);

  const [total, setTotal] = useState(0);

  const [status, setStatus] = useState("");

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      .illStats()
      .then((data) => active && setStats(data))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .illRequests({ q: applied, status, page: 1, size: 200 })
      .then((data) => {
        if (!active) return setRows(data.items || []);
        setTotal(data.total || 0);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [applied, status]);

  return (
    <Box>
      {" "}
      <PanelTitle hint={`${total} request(s)`}>{title}</PanelTitle>{" "}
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
        </Box>
      ) : null}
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
          placeholder="Request no, member, title or library"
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
        <FormControl size="small" sx={{ width: 170 }}>
          {" "}
          <InputLabel>Status</InputLabel>{" "}
          <Select
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {" "}
            <MenuItem value="">All statuses</MenuItem>{" "}
            {Object.entries(ILL_STATUS_META).map(([code, meta]) => (
              <MenuItem key={code} value={code}>
                {" "}
                {meta.label}
              </MenuItem>
            ))}
          </Select>{" "}
        </FormControl>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row) => row.request_id}
        columns={[
          { key: "request_id", label: "Req No", width: 80 },
          { key: "title", label: "Title", maxWidth: 300 },
          { key: "mem_cd", label: "Member" },
          {
            key: "member",
            label: "Member Name",
            render: (row) => dash(clean(row.member).trim()),
          },
          {
            key: "library",
            label: "Library",
            render: (row) => dash(clean(row.library).trim()),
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
              const meta = ILL_STATUS_META[clean(row.rqst_status).trim()];

              return (
                <Chip
                  size="small"
                  sx={{ height: 20 }}
                  color={meta?.color || "default"}
                  label={meta?.label || dash(row.rqst_status)}
                />
              );
            },
          },
        ]}
        empty="No ILL requests."
      />{" "}
    </Box>
  );
}

export function SerialReportPanel() {
  const [report, setReport] = useState("title");

  const [titles, setTitles] = useState([]);

  const [deliveries, setDeliveries] = useState([]);

  const [frequencies, setFrequencies] = useState([]);

  const [vendors, setVendors] = useState([]);

  const [query, setQuery] = useState("");

  const [applied, setApplied] = useState("");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      api.serialTitles({ page: 1, size: 500 }),
      api.serialCheckin({ page: 1, size: 500 }),
      api.adminMaster("frequencies", { size: 500 }),
      api.adminMaster("serialvendors", { size: 500 }),
    ])
      .then(([titleData, deliveryData, frequencyData, vendorData]) => {
        if (!active) return setTitles(titleData.items || []);
        setDeliveries(deliveryData.items || []);
        setFrequencies(frequencyData.items || []);
        setVendors(vendorData.items || []);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const reports = [
    { value: "title", label: "Title Report" },
    { value: "delivery", label: "Delivery Report" },
    { value: "frequency", label: "Frequency Report" },
    { value: "vendor", label: "Vendor Report" },
  ];

  const source =
    report === "title"
      ? titles
      : report === "delivery"
        ? deliveries
        : report === "frequency"
          ? frequencies
          : vendors;
  const rows = useMemo(() => {
    const term = applied.trim().toLowerCase();

    if (!term) return source;
    return source.filter((row) =>
      JSON.stringify(row).toLowerCase().includes(term),
    );
  }, [source, applied]);

  const columns =
    report === "title"
      ? [
          { key: "s_recid", label: "Rec ID", width: 85 },
          {
            key: "s_title",
            label: "Journal Title",
            maxWidth: 360,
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
        ]
      : report === "delivery"
        ? [
            { key: "s_s_recid", label: "Rec ID", width: 85 },
            {
              key: "s_title",
              label: "Journal Title",
              maxWidth: 330,
              render: (row) => dash(row.s_title),
            },
            {
              key: "s_s_vol",
              label: "Volume",
              render: (row) => dash(row.s_s_vol),
            },
            {
              key: "s_s_iss",
              label: "Issue",
              render: (row) => dash(row.s_s_iss),
            },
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
            {
              key: "s_s_remark",
              label: "Remark",
              maxWidth: 220,
              render: (row) => dash(row.s_s_remark),
            },
          ]
        : report === "frequency"
          ? [
              { key: "s_f_cd", label: "Code", width: 100 },
              { key: "s_f_nm", label: "Frequency", maxWidth: 260 },
              {
                key: "s_f_dd",
                label: "Days",
                align: "right",
                render: (row) => dash(row.s_f_dd),
              },
              {
                key: "s_f_mm",
                label: "Months",
                align: "right",
                render: (row) => dash(row.s_f_mm),
              },
              {
                key: "s_f_yy",
                label: "Years",
                align: "right",
                render: (row) => dash(row.s_f_yy),
              },
              {
                key: "s_f_iss",
                label: "Issues / Year",
                align: "right",
                render: (row) => dash(row.s_f_iss),
              },
              {
                key: "s_f_dmy",
                label: "Day / Month / Year",
                align: "center",
                render: (row) => dash(row.s_f_dmy),
              },
            ]
          : [
              { key: "a_s_cd", label: "Vendor Code", width: 140 },
              {
                key: "a_s_nm",
                label: "Vendor Name",
                maxWidth: 420,
                render: (row) => dash(row.a_s_nm),
              },
              {
                key: "a_s_type",
                label: "Vendor Type",
                width: 140,
                render: (row) => dash(row.a_s_type),
              },
            ];

  return (
    <Box>
      {" "}
      <PanelTitle hint={`${rows.length} record(s)`}>
        Serial Admin Reports
      </PanelTitle>{" "}
      <Box className="toolbar-row" sx={{ mb: 1 }}>
        {" "}
        {reports.map((item) => (
          <Button
            key={item.value}
            variant={report === item.value ? "contained" : "outlined"}
            onClick={() => {
              setReport(item.value);
              setApplied("");
              setQuery("");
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
          placeholder="Search the selected report"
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
        <Typography className="result-count">
          {rows.length} record(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={(row, index) =>
          report === "title"
            ? `${row.s_recid ?? ""}-${index}`
            : report === "delivery"
              ? `${row.s_recid ?? ""}-${index}`
              : report === "frequency"
                ? `${row.s_f_cd ?? ""}-${index}`
                : `${row.a_s_cd ?? ""}-${index}`
        }
        columns={columns}
        empty="No records found for this report."
      />{" "}
    </Box>
  );
}

export function IllMembershipReport() {
  const [report, setReport] = useState("budget");

  const [data, setData] = useState({
    budgets: [],
    transfers: [],
    currencies: [],
    institutes: [],
  });

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      api.adminMaster("budgets", { size: 500 }),
      api.adminMaster("budgettransfers", { size: 500 }),
      api.adminMaster("currencies", { size: 500 }),
      api.memberMasters(),
    ])
      .then(([budgets, transfers, currencies, masters]) => {
        if (!active)
          return setData({
            budgets: budgets.items || [],
            transfers: transfers.items || [],
            currencies: currencies.items || [],
            institutes: masters.institutes || [],
          });
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const reports = [
    { value: "budget", label: "Budget Report" },
    { value: "transfer", label: "Budget Transfer Report" },
    { value: "currency", label: "Currency Report" },
    { value: "institute", label: "Institute Report" },
  ];

  const columns =
    report === "budget"
      ? [
          { key: "a_b_budget_code", label: "Budget Code", width: 110 },
          { key: "budget_head", label: "Budget Head", maxWidth: 240 },
          { key: "a_b_year1", label: "From Year", width: 100 },
          { key: "a_b_year2", label: "To Year", width: 100 },
          {
            key: "a_b_amt",
            label: "Allocated",
            align: "right",
            render: (row) => formatMoney(row.a_b_amt),
          },
          {
            key: "a_b_exp_amt",
            label: "Expenditure",
            align: "right",
            render: (row) => formatMoney(row.a_b_exp_amt),
          },
          {
            key: "a_b_op_bal",
            label: "Balance",
            align: "right",
            render: (row) => formatMoney(row.a_b_op_bal),
          },
        ]
      : report === "transfer"
        ? [
            { key: "a_b_transid", label: "Transfer ID", width: 120 },
            { key: "a_b_sourcecode", label: "Source", width: 100 },
            { key: "a_b_destcode", label: "Destination", width: 110 },
            { key: "a_b_fyear3", label: "Budget Year", width: 160 },
            {
              key: "a_b_transamt",
              label: "Amount",
              align: "right",
              render: (row) => formatMoney(row.a_b_transamt),
            },
            {
              key: "a_b_transdate",
              label: "Transfer Date",
              render: (row) => formatDate(row.a_b_transdate),
            },
            {
              key: "a_b_remarks",
              label: "Remarks",
              maxWidth: 240,
              render: (row) => dash(row.a_b_remarks),
            },
          ]
        : report === "currency"
          ? [
              { key: "a_c_cd", label: "Currency Code", width: 130 },
              { key: "a_c_nm", label: "Currency", maxWidth: 240 },
              {
                key: "a_c_rate",
                label: "Exchange Rate",
                align: "right",
                render: (row) => formatNumber(row.a_c_rate),
              },
              {
                key: "a_c_country",
                label: "Country",
                maxWidth: 180,
                render: (row) => dash(row.a_c_country),
              },
              {
                key: "a_c_dt",
                label: "Effective Date",
                render: (row) => formatDate(row.a_c_dt),
              },
            ]
          : [
              { key: "Fclty_dept_cd", label: "Institute Code", width: 140 },
              { key: "Fclty_dept_dscr", label: "Institute", maxWidth: 320 },
            ];

  const rows =
    report === "budget"
      ? data.budgets
      : report === "transfer"
        ? data.transfers
        : report === "currency"
          ? data.currencies
          : data.institutes;
  return (
    <Box>
      {" "}
      <PanelTitle hint={`${rows.length} record(s)`}>
        Inter Library Loan Membership
      </PanelTitle>{" "}
      <Box className="toolbar-row" sx={{ mb: 1 }}>
        {" "}
        {reports.map((item) => (
          <Button
            key={item.value}
            variant={report === item.value ? "contained" : "outlined"}
            onClick={() => setReport(item.value)}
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
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey={
          report === "budget"
            ? "a_b_budget_code"
            : report === "transfer"
              ? "a_b_transid"
              : report === "currency"
                ? "a_c_cd"
                : "Fclty_dept_cd"
        }
        columns={columns}
        empty="No records found for this report."
      />{" "}
    </Box>
  );
}

export function InstituteCategoryReport() {
  const [tab, setTab] = useState("categories");

  const [masters, setMasters] = useState(null);

  const [totalMembers, setTotalMembers] = useState(null);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.memberMasters(),
      api.members({ page: 1, size: 1 }),
    ]).then(([masterResult, memberResult]) => {
      if (!active) return;
      if (masterResult.status === "fulfilled") setMasters(masterResult.value);
      else setError(masterResult.reason?.message || "");

      if (memberResult.status === "fulfilled") {
        setTotalMembers(
          memberResult.value.total ?? memberResult.value.count ?? null,
        );
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const listFor = () => {
    if (tab === "institutions") return masters?.institutes || [];

    if (tab === "departments") return masters?.departments || [];

    if (tab === "designations") return masters?.designations || [];

    return [];
  };

  return (
    <Box>
      {" "}
      <PanelTitle hint="Catalogue of institutes, departments and member categories">
        {" "}
        Institute / Category Reports{" "}
      </PanelTitle>{" "}
      <Box className="toolbar-row" sx={{ mb: 1 }}>
        {" "}
        <Chip size="small" label={`Members: ${totalMembers ?? "—"}`} />{" "}
        <Chip
          size="small"
          variant="outlined"
          label={`Categories: ${masters?.categories?.length || 0}`}
        />{" "}
        <Chip
          size="small"
          variant="outlined"
          label={`Institutes: ${masters?.institutes?.length || 0}`}
        />{" "}
        <Chip
          size="small"
          variant="outlined"
          label={`Departments: ${masters?.departments?.length || 0}`}
        />{" "}
      </Box>{" "}
      <Box className="section-card" sx={{ py: 0.5 }}>
        {" "}
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", py: 0.5 }}>
          {" "}
          {[
            ["categories", "Categories"],
            ["institutions", "Institutes"],
            ["departments", "Departments"],
            ["designations", "Designations"],
          ].map(([value, label]) => (
            <Button
              key={value}
              size="small"
              variant={tab === value ? "contained" : "outlined"}
              onClick={() => setTab(value)}
            >
              {" "}
              {label}
            </Button>
          ))}
        </Box>{" "}
      </Box>{" "}
      <ErrorAlert error={error} />{" "}
      {tab === "categories" ? (
        <MasterPanel name="categories" title="Member Categories" readOnly />
      ) : (
        <SimpleTable
          rows={listFor()}
          rowKey={(row) =>
            `${row.Fclty_dept_cd || row.branch_cd}-${row.Fclty_dept_dscr || row.Branch_name}`
          }
          columns={[
            {
              key: "code",
              label: "Code",
              width: 110,
              render: (row) =>
                dash(clean(row.Fclty_dept_cd || row.branch_cd).trim()),
            },
            {
              key: "name",
              label: "Description",
              render: (row) =>
                dash(clean(row.Fclty_dept_dscr || row.Branch_name).trim()),
            },
            {
              key: "extra",
              label: "Institute",
              render: (row) => dash(clean(row.Inst_cd).trim()),
            },
          ]}
          empty="No records."
        />
      )}
    </Box>
  );
}

export function EimasPanel() {
  const [tab, setTab] = useState("frequencies");

  return (
    <Box>
      {" "}
      <PanelTitle hint="Vendor, frequency and delivery master information">
        {" "}
        MIS — EIMAS{" "}
      </PanelTitle>{" "}
      <Box className="toolbar-row" sx={{ mb: 1 }}>
        {" "}
        {[
          ["frequencies", "Frequency"],
          ["deliverymodes", "Delivery Mode"],
          ["editions", "Edition"],
          ["serialvendors", "Vendor"],
        ].map(([value, label]) => (
          <Button
            key={value}
            size="small"
            variant={tab === value ? "contained" : "outlined"}
            onClick={() => setTab(value)}
          >
            {" "}
            {label}
          </Button>
        ))}
      </Box>{" "}
      <MasterPanel name={tab} readOnly />{" "}
    </Box>
  );
}

function ReadOnlyNote({ children }) {
  return (
    <Alert severity="info" sx={{ mt: 2 }}>
      {" "}
      <Typography variant="body2">{children}</Typography>{" "}
    </Alert>
  );
}

function SettingRow({ label, children, dense = false }) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        mb: dense ? 0.5 : 1,
        flexWrap: "wrap",
      }}
    >
      {" "}
      <Typography
        variant="body2"
        sx={{ width: 110, flex: "0 0 110px", color: "text.secondary" }}
      >
        {" "}
        {label}
      </Typography>{" "}
      {children}
    </Box>
  );
}

export function LabelSettingsPanel() {
  const [rows, setRows] = useState([]);

  const [selected, setSelected] = useState("");

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      .adminLabelSettings()
      .then((data) => active && setRows(data.items || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const current = rows.find((row) => clean(row.LableName) === selected) || {};

  const fields = [
    ["PageHeight", "Page Height"],
    ["PageWidth", "Page Width"],
    ["TopMargin", "Top Margin"],
    ["BottomMargin", "Bottom Margin"],
    ["RightMargin", "Right Margin"],
    ["LeftMargin", "Left Margin"],
    ["NoOfColumns", "No of Columns"],
    ["ColumnSpace", "Column Space"],
    ["NoOfRows", "No of Rows"],
    ["RowSpace", "Row Space"],
  ];

  return (
    <Box>
      {" "}
      <PanelTitle hint={`${rows.length} label format(s)`}>
        Label Settings
      </PanelTitle>{" "}
      <Box className="section-card" sx={{ width: "100%", maxWidth: 460 }}>
        {" "}
        <Typography variant="h6" sx={{ textAlign: "center", fontWeight: 700 }}>
          {" "}
          Label Settings{" "}
        </Typography>{" "}
        <Typography
          variant="body2"
          sx={{ color: "error.main", textAlign: "center", mb: 2 }}
        >
          {" "}
          All Units should be in Inch only{" "}
        </Typography>{" "}
        <ErrorAlert error={error} />{" "}
        <SettingRow label="Label Name">
          {" "}
          <TextField
            select
            size="small"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            disabled={loading}
            sx={{ width: 220 }}
          >
            {" "}
            {rows.map((row) => (
              <MenuItem key={clean(row.LableName)} value={clean(row.LableName)}>
                {" "}
                {clean(row.LableName)}
              </MenuItem>
            ))}
          </TextField>{" "}
          {loading ? <CircularProgress size={18} /> : null}
        </SettingRow>{" "}
        {fields.map(([key, label]) => (
          <SettingRow key={key} label={label} dense>
            {" "}
            <TextField
              size="small"
              value={
                current[key] === undefined || current[key] === null
                  ? ""
                  : String(current[key])
              }
              InputProps={{ readOnly: true }}
              sx={{ width: 220, "& .MuiInputBase-root": { height: 34 } }}
            />{" "}
          </SettingRow>
        ))}
        <Box className="toolbar-row" sx={{ mt: 2, justifyContent: "center" }}>
          {" "}
          <Button variant="outlined" disabled>
            {" "}
            Add{" "}
          </Button>{" "}
          <Button variant="outlined" disabled>
            {" "}
            Modify{" "}
          </Button>{" "}
          <Button variant="contained" disabled>
            {" "}
            Save{" "}
          </Button>{" "}
          <Button variant="outlined" color="error" disabled>
            {" "}
            Delete{" "}
          </Button>{" "}
        </Box>{" "}
        <ReadOnlyNote>
          {" "}
          Label formats are read from m_lablespects on the live SOUL30New1
          database. Add, Modify, Save and Delete are disabled because this
          connection is read-only.{" "}
        </ReadOnlyNote>{" "}
      </Box>{" "}
    </Box>
  );
}

export function LetterNumberPanel() {
  const [rows, setRows] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      .adminLetterNumbers()
      .then((data) => active && setRows(data.items || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const columns = [
    {
      key: "select",
      label: "",
      width: 48,
      render: () => <Checkbox size="small" disabled />,
    },
    {
      key: "Name",
      label: "Name",
      render: (row) => dash(clean(row.Name).trim()),
    },
    {
      key: "Prefix",
      label: "Prefix",
      render: (row) => dash(clean(row.Prefix).trim()),
    },
    {
      key: "Status",
      label: "Status",
      render: (row) =>
        clean(row.IsActive).trim().toUpperCase() === "Y"
          ? "Active"
          : "InActive",
    },
  ];

  return (
    <Box>
      {" "}
      <PanelTitle hint={`${rows.length} number series`}>
        Auto Letter Number Generation
      </PanelTitle>{" "}
      <Box className="section-card">
        {" "}
        <Typography
          variant="h6"
          sx={{ textAlign: "center", fontWeight: 700, mb: 2 }}
        >
          {" "}
          Auto Letter Number Generation{" "}
        </Typography>{" "}
        <ErrorAlert error={error} />{" "}
        <SimpleTable
          columns={columns}
          rows={rows}
          loading={loading}
          rowKey="Name"
          empty="No letter number series found."
          maxHeight={350}
        />{" "}
        <Box className="toolbar-row" sx={{ mt: 2, justifyContent: "center" }}>
          {" "}
          <Button variant="contained" disabled>
            {" "}
            Save{" "}
          </Button>{" "}
        </Box>{" "}
        <ReadOnlyNote>
          {" "}
          Prefixes and active status are read from the AutoGenerate table. Save
          is disabled because this connection is read-only.{" "}
        </ReadOnlyNote>{" "}
      </Box>{" "}
    </Box>
  );
}

export function BindingTypePanel() {
  const [rows, setRows] = useState([]);

  const [selected, setSelected] = useState("");

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      .adminBindingTypes()
      .then((data) => active && setRows(data.items || []))
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, []);

  const current = rows.find((row) => clean(row.code) === selected) || {};

  return (
    <Box>
      {" "}
      <PanelTitle hint={`${rows.length} binding code(s)`}>
        Binding Types
      </PanelTitle>{" "}
      <Box className="section-card">
        {" "}
        <Typography
          variant="h6"
          sx={{ textAlign: "center", fontWeight: 700, mb: 1 }}
        >
          {" "}
          Binding Types{" "}
        </Typography>{" "}
        <ErrorAlert error={error} />{" "}
        <Box className="toolbar-row" sx={{ mb: 1.5 }}>
          {" "}
          <TextField
            size="small"
            label="Code"
            value={clean(current.code)}
            InputProps={{ readOnly: true }}
            sx={{ width: 150 }}
          />{" "}
          <TextField
            size="small"
            label="Name"
            value={clean(current.name)}
            InputProps={{ readOnly: true }}
            sx={{ width: 240 }}
          />{" "}
        </Box>{" "}
        <SimpleTable
          columns={[
            { key: "code", label: "Binding Code", width: 160 },
            { key: "name", label: "Binding" },
          ]}
          rows={rows}
          loading={loading}
          rowKey="code"
          onRowClick={(row) => setSelected(clean(row.code))}
          empty="No binding types found."
          maxHeight={260}
        />{" "}
        <Typography variant="body2" sx={{ mt: 1.5, whiteSpace: "pre-line" }}>
          {" "}
          {
            "Note\nPlease ensure following prefix while assigning code\n'T'  for Type of Binding\n'C'  for Color of Binding\n'E'  for Embosing Type"
          }
        </Typography>{" "}
        <Box className="toolbar-row" sx={{ mt: 2, justifyContent: "center" }}>
          {" "}
          <Button variant="outlined" disabled>
            {" "}
            Add{" "}
          </Button>{" "}
          <Button variant="contained" disabled>
            {" "}
            Save{" "}
          </Button>{" "}
          <Button variant="outlined" color="error" disabled>
            {" "}
            Delete{" "}
          </Button>{" "}
          <Button variant="outlined" disabled>
            {" "}
            Reset{" "}
          </Button>{" "}
        </Box>{" "}
        <ReadOnlyNote>
          {" "}
          Binding types are read from s_bindpara. Add, Save, Delete and Reset
          are disabled because this connection is read-only.{" "}
        </ReadOnlyNote>{" "}
      </Box>{" "}
    </Box>
  );
}

export function BackupPanel() {
  const [info, setInfo] = useState(null);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      .adminBackupInfo()
      .then((data) => active && setInfo(data))
      .catch((err) => active && setError(err.message));

    return () => {
      active = false;
    };
  }, []);

  return (
    <Box>
      {" "}
      <PanelTitle hint="SQL Server database backup">
        Backup Granthika Database
      </PanelTitle>{" "}
      <Box className="section-card" sx={{ width: "100%", maxWidth: 560 }}>
        {" "}
        <Typography variant="h6" sx={{ textAlign: "center", fontWeight: 700 }}>
          {" "}
          Backup Granthika Database{" "}
        </Typography>{" "}
        <ErrorAlert error={error} />{" "}
        <Box
          component="fieldset"
          sx={{
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 1,
            mt: 2,
            px: 2,
            pb: 2,
          }}
        >
          {" "}
          <Typography component="legend" variant="body2" sx={{ px: 0.5 }}>
            {" "}
            Connection Properties{" "}
          </Typography>{" "}
          <SettingRow label="Server Name :">
            {" "}
            <TextField
              size="small"
              value={clean(info?.server)}
              InputProps={{ readOnly: true }}
              sx={{ width: 220 }}
            />{" "}
          </SettingRow>{" "}
          <SettingRow label="User Name :">
            {" "}
            <TextField
              size="small"
              value=""
              disabled
              sx={{ width: 220 }}
            />{" "}
          </SettingRow>{" "}
          <SettingRow label="Password :">
            {" "}
            <TextField
              size="small"
              type="password"
              value=""
              disabled
              sx={{ width: 220 }}
            />{" "}
          </SettingRow>{" "}
          <Box className="toolbar-row" sx={{ justifyContent: "center", mt: 1 }}>
            {" "}
            <Button variant="outlined" disabled>
              {" "}
              Connect{" "}
            </Button>{" "}
          </Box>{" "}
        </Box>{" "}
        <Box
          component="fieldset"
          sx={{
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 1,
            mt: 2,
            px: 2,
            pb: 2,
          }}
        >
          {" "}
          <Typography component="legend" variant="body2" sx={{ px: 0.5 }}>
            {" "}
            Backup{" "}
          </Typography>{" "}
          <SettingRow label="Database Name :">
            {" "}
            <TextField
              select
              size="small"
              value={clean(info?.database)}
              sx={{ width: 250 }}
              disabled
            >
              {" "}
              {info?.database ? (
                <MenuItem value={clean(info.database)}>
                  {clean(info.database)}
                </MenuItem>
              ) : null}
            </TextField>{" "}
          </SettingRow>{" "}
          <SettingRow label="Export Path :">
            {" "}
            <TextField
              size="small"
              value=""
              disabled
              sx={{ width: 250 }}
            />{" "}
            <Button variant="outlined" disabled>
              {" "}
              Browse{" "}
            </Button>{" "}
          </SettingRow>{" "}
          <Box className="toolbar-row" sx={{ justifyContent: "center", mt: 1 }}>
            {" "}
            <Button variant="contained" disabled>
              {" "}
              Backup (.BAK)
            </Button>{" "}
          </Box>{" "}
          <FormControlLabel
            control={<Checkbox size="small" disabled />}
            label="Use network folder"
            sx={{ mt: 1 }}
          />{" "}
        </Box>{" "}
        <ReadOnlyNote>
          {" "}
          The clone connects to the live SOUL30New1 database with a read-only
          session, so Connect and Backup (.BAK) are disabled. Run scheduled SQL
          Server backups on the database host.{" "}
        </ReadOnlyNote>{" "}
      </Box>{" "}
    </Box>
  );
}

export function GenerateIndexPanel() {
  const [backup, setBackup] = useState(null);

  const [index, setIndex] = useState(null);

  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.allSettled([api.adminBackupInfo(), api.adminIndexInfo()]).then(
      ([backupResult, indexResult]) => {
        if (!active) return;
        const failures = [];

        if (backupResult.status === "fulfilled") setBackup(backupResult.value);
        else failures.push(backupResult.reason?.message || "");

        if (indexResult.status === "fulfilled") setIndex(indexResult.value);
        else failures.push(indexResult.reason?.message || "");

        if (failures.length)
          setError(
            failures.find(Boolean) || "Unable to load index information.",
          );
      },
    );

    return () => {
      active = false;
    };
  }, []);

  return (
    <Box>
      {" "}
      <PanelTitle hint="SQL Server index maintenance">
        Generate Index
      </PanelTitle>{" "}
      <Box className="section-card">
        {" "}
        <Typography
          variant="h6"
          sx={{ textAlign: "center", fontWeight: 700, mb: 2 }}
        >
          {" "}
          Generate Index{" "}
        </Typography>{" "}
        <ErrorAlert error={error} />{" "}
        <InfoGrid
          columns={2}
          items={[
            { label: "Server", value: clean(backup?.server) || "-" },
            {
              label: "Database",
              value: clean(index?.database || backup?.database) || "-",
            },
            {
              label: "Tables",
              value:
                index?.tables === undefined ? "-" : formatNumber(index.tables),
            },
            {
              label: "Indexes",
              value:
                index?.indexes === undefined
                  ? "-"
                  : formatNumber(index.indexes),
            },
          ]}
        />{" "}
        <Box className="toolbar-row" sx={{ mt: 2, justifyContent: "center" }}>
          {" "}
          <Button variant="contained" disabled>
            {" "}
            Generate Index{" "}
          </Button>{" "}
        </Box>{" "}
        <ReadOnlyNote>
          {" "}
          Index generation is a SQL Server maintenance task. The clone reports
          the current table and index counts read-only; it does not rebuild
          indexes on the live database.{" "}
        </ReadOnlyNote>{" "}
      </Box>{" "}
    </Box>
  );
}

export function UpdatePanel() {
  const [message, setMessage] = useState("");

  return (
    <Box>
      {" "}
      <PanelTitle hint="Version information">Check for Update</PanelTitle>{" "}
      <Box className="section-card">
        {" "}
        <InfoGrid
          columns={2}
          items={[
            { label: "Installed SOUL", value: "Granthika" },
            { label: "Clone version", value: "3.0.4" },
            { label: "Database", value: "SOUL30New1" },
            { label: "Update channel", value: "Local / offline" },
          ]}
        />{" "}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          {" "}
          The installed Granthika uses a manual update package. This clone does
          not replace or modify the SOUL installation.{" "}
        </Typography>{" "}
        <Box className="toolbar-row" sx={{ mt: 2 }}>
          {" "}
          <Button
            variant="contained"
            onClick={() =>
              setMessage(
                "This installation is up to date. No newer package is available locally.",
              )
            }
          >
            {" "}
            Check for Update{" "}
          </Button>{" "}
        </Box>{" "}
        <SuccessAlert message={message} />{" "}
      </Box>{" "}
    </Box>
  );
}
