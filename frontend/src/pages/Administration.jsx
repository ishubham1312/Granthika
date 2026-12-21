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
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";

import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";

import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";

import AddOutlinedIcon from "@mui/icons-material/AddOutlined";

import EditOutlinedIcon from "@mui/icons-material/EditOutlined";

import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";

import RefreshOutlinedIcon from "@mui/icons-material/RefreshOutlined";

import { api } from "../api";

import { SOUL_MENU, findItem, moduleSections } from "../data/soulMenu";

import { ReportsPicker } from "../components/soulFields";

import { dash } from "../utils";

import {
  ErrorAlert,
  FormsPanel,
  ModuleTabs,
  SimpleTable,
  SoulModule,
  SuccessAlert,
} from "../components/common";

import {
  BackupPanel,
  BindingTypePanel,
  CatalogAdminPanel,
  EimasPanel,
  GenerateIndexPanel,
  IllMembershipReport,
  ImagePanel,
  ImportMembersPanel,
  InstituteCategoryReport,
  LabelSettingsPanel,
  LetterNumberPanel,
  MasterPanel,
  PasswordPanel,
  ResetPanel,
  SerialReportPanel,
  ThemePanel,
  UpdatePanel,
} from "./AdminPanels";

import { ILLLibrariesPanel, ILLRestrictionsPanel } from "./Circulation";

function IllMembershipPanel() {
  const [tab, setTab] = useState("libraries");

  return (
    <Box>
      {" "}
      <Box className="section-card" sx={{ py: 0.5 }}>
        {" "}
        <Tabs
          value={tab}
          onChange={(_event, next) => setTab(next)}
          variant="fullWidth"
          sx={{ minHeight: 38 }}
        >
          {" "}
          <Tab value="libraries" label="Member Libraries" sx={{ minHeight: 38 }} />{" "}
          <Tab
            value="restrictions"
            label="Restrictions"
            sx={{ minHeight: 38 }}
          />{" "}
        </Tabs>{" "}
      </Box>{" "}
      <Box sx={{ mt: 2 }}>
        {" "}
        {tab === "libraries" ? <ILLLibrariesPanel /> : <ILLRestrictionsPanel />}{" "}
      </Box>{" "}
    </Box>
  );
}
const EMPTY_USER = {
  UserId: null,
  U_Name: "",
  password: "",
  GroupID: "",
  LibID: "",
  Email: "",
  Phone: "",
  Mobile: "",
  Addr: "",
  City: "",
  Pin: "",
  State: "",
  Country: "",
  Comment: "",
  Question: "",
  Answer: "",
};

function privilegeParts(name) {
  const parts = String(name || "")
    .split(">")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length <= 1)
    return { group: parts[0] || "Other", label: parts[0] || "Other" };

  return { group: parts[0], label: parts.slice(1).join(" > ") };
}

function loadErrorMessage(error) {
  if (!error) return "";

  return String(error.message || error);
}

function UsersTab({ currentUser }) {
  const [rows, setRows] = useState([]);

  const [groups, setGroups] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);

  const [editing, setEditing] = useState(null);

  const [deleting, setDeleting] = useState(null);

  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");

    const [usersResult, groupsResult] = await Promise.allSettled([
      api.adminUsers(),
      api.adminGroups(),
    ]);

    if (usersResult.status === "fulfilled")
      setRows(usersResult.value.items || []);
    else setError(loadErrorMessage(usersResult.reason));

    if (groupsResult.status === "fulfilled")
      setGroups(groupsResult.value.items || []);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const openAdd = () => {
    setMessage("");
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (row) => {
    setMessage("");
    setEditing(row);
    setDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleting) return setBusy(true);
    setError("");

    try {
      const data = await api.deleteUser(deleting.UserId);
      setMessage(data.message || "User deleted successfully.");
      setDeleting(null);

      await load();
    } catch (err) {
      setError(err.message);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {" "}
      <Box className="toolbar-row">
        {" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={openAdd}
        >
          {" "}
          Add User{" "}
        </Button>{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={load}
          disabled={loading}
        >
          {" "}
          Refresh{" "}
        </Button>{" "}
        <Typography className="result-count">
          {rows.length} user(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} onRetry={load} />{" "}
      <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="UserId"
        onRowClick={openEdit}
        columns={[
          { key: "U_Name", label: "User Name", width: 160 },
          {
            key: "GroupName",
            label: "Group",
            render: (row) => dash(row.GroupName),
          },
          {
            key: "LibID",
            label: "Library ID",
            render: (row) => dash(row.LibID),
          },
          {
            key: "Email",
            label: "Email",
            maxWidth: 220,
            render: (row) => dash(row.Email),
          },
          { key: "Phone", label: "Phone", render: (row) => dash(row.Phone) },
          { key: "Mobile", label: "Mobile", render: (row) => dash(row.Mobile) },
          { key: "City", label: "City", render: (row) => dash(row.City) },
          {
            key: "actions",
            label: "",
            align: "right",
            render: (row) => (
              <Box
                sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}
                onClick={(event) => event.stopPropagation()}
              >
                {" "}
                <IconButton
                  size="small"
                  onClick={() => openEdit(row)}
                  title="Edit user"
                >
                  {" "}
                  <EditOutlinedIcon fontSize="small" />{" "}
                </IconButton>{" "}
                <IconButton
                  size="small"
                  color="error"
                  title="Delete user"
                  onClick={() => {
                    if (
                      String(row.U_Name || "").toLowerCase() ===
                      String(currentUser?.U_Name || "").toLowerCase()
                    ) {
                      setError(
                        "You cannot delete the user you are logged in as.",
                      );

                      return;
                    }
                    setDeleting(row);
                  }}
                >
                  {" "}
                  <DeleteOutlinedIcon fontSize="small" />{" "}
                </IconButton>{" "}
              </Box>
            ),
          },
        ]}
        empty="No users found."
      />{" "}
      <UserDialog
        open={dialogOpen}
        userId={editing?.UserId || null}
        groups={groups}
        onClose={() => setDialogOpen(false)}
        onSaved={async (text) => {
          setDialogOpen(false);
          setMessage(text);

          await load();
        }}
      />{" "}
      <Dialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        maxWidth="xs"
        fullWidth
      >
        {" "}
        <DialogTitle>Delete User</DialogTitle>{" "}
        <DialogContent dividers>
          {" "}
          <Typography variant="body2">
            {" "}
            Do you want to delete the user <b>{deleting?.U_Name}</b>?{" "}
          </Typography>{" "}
        </DialogContent>{" "}
        <DialogActions>
          {" "}
          <Button onClick={() => setDeleting(null)} disabled={busy}>
            {" "}
            Cancel{" "}
          </Button>{" "}
          <Button
            color="error"
            variant="contained"
            onClick={confirmDelete}
            disabled={busy}
          >
            {" "}
            {busy ? <CircularProgress size={18} color="inherit" /> : "Delete"}
          </Button>{" "}
        </DialogActions>{" "}
      </Dialog>{" "}
    </Box>
  );
}

function UserDialog({ open, userId, groups, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY_USER);

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return setError("");
    setBusy(false);

    if (!userId) {
      setForm({ ...EMPTY_USER });

      return;
    }

    let active = true;
    setLoading(true);
    api
      .adminUser(userId)
      .then((row) => {
        if (!active)
          return setForm({
            UserId: row.UserId,
            U_Name: row.U_Name || "",
            password: "",
            GroupID: row.GroupID ?? "",
            LibID: row.LibID || "",
            Email: row.Email || "",
            Phone: row.Phone || "",
            Mobile: row.Mobile || "",
            Addr: row.Addr || "",
            City: row.City || "",
            Pin: row.Pin || "",
            State: row.State || "",
            Country: row.Country || "",
            Comment: row.Comment || "",
            Question: row.Question || "",
            Answer: row.Answer || "",
          });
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
  }, [open, userId]);

  const set = (field) => (event) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const save = async () => {
    setError("");

    if (!form.U_Name.trim()) {
      setError("Please enter user name.");

      return;
    }

    if (!userId && !form.password.trim()) {
      setError(
        "Please enter the password, blank password will not be accepted.",
      );

      return;
    }
    setBusy(true);

    try {
      const data = await api.saveUser({
        userId: userId || null,
        username: form.U_Name.trim(),
        password: form.password,
        groupId: form.GroupID === "" ? null : Number(form.GroupID),
        libId: form.LibID,
        question: form.Question,
        answer: form.Answer,
        email: form.Email,
        phone: form.Phone,
        mobile: form.Mobile,
        address: form.Addr,
        city: form.City,
        pin: form.Pin,
        state: form.State,
        country: form.Country,
        comment: form.Comment,
      });
      onSaved(data.message || "User saved successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      maxWidth="md"
      fullWidth
    >
      {" "}
      <DialogTitle
        sx={{ display: "flex", alignItems: "center", color: "text.primary" }}
      >
        {" "}
        <Box sx={{ flex: 1 }}>{userId ? "Edit User" : "Add User"}</Box>{" "}
        <IconButton size="small" onClick={onClose} disabled={busy}>
          {" "}
          <CloseOutlinedIcon />{" "}
        </IconButton>{" "}
      </DialogTitle>{" "}
      <DialogContent dividers>
        {" "}
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", p: 5 }}>
            {" "}
            <CircularProgress size={28} />{" "}
          </Box>
        ) : (
          <>
            {" "}
            <ErrorAlert error={error} />{" "}
            <Box className="forms-grid">
              {" "}
              <TextField
                size="small"
                label="User Name"
                value={form.U_Name}
                onChange={set("U_Name")}
                required
              />{" "}
              <TextField
                size="small"
                type="password"
                label={
                  userId ? "New Password (leave blank to keep)" : "Password"
                }
                value={form.password}
                onChange={set("password")}
                required={!userId}
              />{" "}
              <FormControl size="small" fullWidth>
                {" "}
                <InputLabel>Group</InputLabel>{" "}
                <Select
                  label="Group"
                  value={form.GroupID}
                  onChange={set("GroupID")}
                >
                  {" "}
                  <MenuItem value="">No group</MenuItem>{" "}
                  {groups.map((group) => (
                    <MenuItem key={group.GroupId} value={group.GroupId}>
                      {" "}
                      {group.GroupName}
                    </MenuItem>
                  ))}
                </Select>{" "}
              </FormControl>{" "}
              <TextField
                size="small"
                label="Library ID"
                value={form.LibID}
                onChange={set("LibID")}
              />{" "}
              <TextField
                size="small"
                label="Email"
                value={form.Email}
                onChange={set("Email")}
              />{" "}
              <TextField
                size="small"
                label="Phone"
                value={form.Phone}
                onChange={set("Phone")}
              />{" "}
              <TextField
                size="small"
                label="Mobile"
                value={form.Mobile}
                onChange={set("Mobile")}
              />{" "}
              <TextField
                size="small"
                label="City"
                value={form.City}
                onChange={set("City")}
              />{" "}
              <TextField
                size="small"
                label="PIN"
                value={form.Pin}
                onChange={set("Pin")}
              />{" "}
              <TextField
                size="small"
                label="State"
                value={form.State}
                onChange={set("State")}
              />{" "}
              <TextField
                size="small"
                label="Country"
                value={form.Country}
                onChange={set("Country")}
              />{" "}
              <TextField
                size="small"
                label="Address"
                value={form.Addr}
                onChange={set("Addr")}
              />{" "}
              <TextField
                size="small"
                label="Security Question"
                value={form.Question}
                onChange={set("Question")}
              />{" "}
              <TextField
                size="small"
                label="Security Answer"
                value={form.Answer}
                onChange={set("Answer")}
              />{" "}
              <TextField
                size="small"
                label="Comment"
                value={form.Comment}
                onChange={set("Comment")}
                sx={{ gridColumn: "1 / -1" }}
              />{" "}
            </Box>{" "}
          </>
        )}
      </DialogContent>{" "}
      <DialogActions>
        {" "}
        <Button onClick={onClose} disabled={busy}>
          {" "}
          Cancel{" "}
        </Button>{" "}
        <Button variant="contained" onClick={save} disabled={busy || loading}>
          {" "}
          {busy ? <CircularProgress size={18} color="inherit" /> : "Save"}
        </Button>{" "}
      </DialogActions>{" "}
    </Dialog>
  );
}

function GroupsTab() {
  const [rows, setRows] = useState([]);

  const [privileges, setPrivileges] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);

  const [editing, setEditing] = useState(null);

  const [deleting, setDeleting] = useState(null);

  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");

    const [groupResult, privilegeResult] = await Promise.allSettled([
      api.adminGroups(),
      api.privileges(),
    ]);

    if (groupResult.status === "fulfilled")
      setRows(groupResult.value.items || []);
    else setError(loadErrorMessage(groupResult.reason));

    if (privilegeResult.status === "fulfilled")
      setPrivileges(privilegeResult.value.items || []);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const confirmDelete = async () => {
    if (!deleting) return setBusy(true);
    setError("");

    try {
      const data = await api.deleteGroup(deleting.GroupId);
      setMessage(data.message || "Group deleted successfully.");
      setDeleting(null);

      await load();
    } catch (err) {
      setError(err.message);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {" "}
      <Box className="toolbar-row">
        {" "}
        <Button
          variant="contained"
          startIcon={<AddOutlinedIcon />}
          onClick={() => {
            setEditing(null);
            setMessage("");
            setDialogOpen(true);
          }}
        >
          {" "}
          Add Group{" "}
        </Button>{" "}
        <Button
          variant="outlined"
          startIcon={<AddOutlinedIcon />}
          onClick={load}
          disabled={loading}
        >
          {" "}
          Refresh{" "}
        </Button>{" "}
        <Typography className="result-count">
          {rows.length} group(s)
        </Typography>{" "}
      </Box>{" "}
      <ErrorAlert error={error} onRetry={load} />{" "}
      <SuccessAlert message={message} />{" "}
      <SimpleTable
        loading={loading}
        rows={rows}
        rowKey="GroupId"
        onRowClick={(row) => {
          setEditing(row);
          setMessage("");
          setDialogOpen(true);
        }}
        columns={[
          { key: "GroupId", label: "Group ID", width: 90 },
          { key: "GroupName", label: "Group Name", width: 240 },
          { key: "users", label: "Users", align: "right", width: 80 },
          {
            key: "Privileges",
            label: "Privileges",
            render: (row) => (
              <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                {" "}
                {(row.Privileges || []).length ? (
                  <>
                    {" "}
                    <Chip
                      size="small"
                      sx={{ height: 20 }}
                      label={`${row.Privileges.length} assigned`}
                    />{" "}
                    {row.Privileges.length <= 4
                      ? row.Privileges.map((item) => (
                          <Chip
                            key={item}
                            size="small"
                            variant="outlined"
                            sx={{ height: 20 }}
                            label={item}
                          />
                        ))
                      : null}
                  </>
                ) : (
                  "—"
                )}
              </Box>
            ),
          },
          {
            key: "actions",
            label: "",
            align: "right",
            render: (row) => (
              <Box
                sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}
                onClick={(event) => event.stopPropagation()}
              >
                {" "}
                <IconButton
                  size="small"
                  onClick={() => {
                    setEditing(row);
                    setMessage("");
                    setDialogOpen(true);
                  }}
                >
                  {" "}
                  <EditOutlinedIcon fontSize="small" />{" "}
                </IconButton>{" "}
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => setDeleting(row)}
                >
                  {" "}
                  <DeleteOutlinedIcon fontSize="small" />{" "}
                </IconButton>{" "}
              </Box>
            ),
          },
        ]}
        empty="No groups found."
      />{" "}
      <GroupDialog
        open={dialogOpen}
        group={editing}
        privileges={privileges}
        onClose={() => setDialogOpen(false)}
        onSaved={async (text) => {
          setDialogOpen(false);
          setMessage(text);

          await load();
        }}
      />{" "}
      <Dialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        maxWidth="xs"
        fullWidth
      >
        {" "}
        <DialogTitle>Delete Group</DialogTitle>{" "}
        <DialogContent dividers>
          {" "}
          <Typography variant="body2">
            {" "}
            Do you want to delete the group <b>{deleting?.GroupName}</b>?{" "}
          </Typography>{" "}
        </DialogContent>{" "}
        <DialogActions>
          {" "}
          <Button onClick={() => setDeleting(null)} disabled={busy}>
            {" "}
            Cancel{" "}
          </Button>{" "}
          <Button
            color="error"
            variant="contained"
            onClick={confirmDelete}
            disabled={busy}
          >
            {" "}
            {busy ? <CircularProgress size={18} color="inherit" /> : "Delete"}
          </Button>{" "}
        </DialogActions>{" "}
      </Dialog>{" "}
    </Box>
  );
}

function GroupDialog({ open, group, privileges, onClose, onSaved }) {
  const [name, setName] = useState("");

  const [selected, setSelected] = useState([]);

  const [search, setSearch] = useState("");

  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return setError("");
    setBusy(false);
    setSearch("");
    setName(group?.GroupName || "");
    setSelected((group?.Privileges || []).map(String));
  }, [open, group]);

  const grouped = useMemo(() => {
    const term = search.trim().toLowerCase();

    const map = new Map();
    privileges.forEach((item) => {
      const id = String(item.PrivilegeId);

      const name = String(item.PrivilegeName || "");

      if (term && !name.toLowerCase().includes(term)) return;
      const parts = privilegeParts(name);

      if (!map.has(parts.group)) map.set(parts.group, []);
      map.get(parts.group).push({ id, label: parts.label, name });
    });

    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [privileges, search]);

  const toggle = (id) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  };

  const toggleGroup = (items) => {
    const ids = items.map((item) => item.id);

    const allSelected = ids.every((id) => selected.includes(id));
    setSelected((current) =>
      allSelected
        ? current.filter((item) => !ids.includes(item))
        : [...new Set([...current, ...ids])],
    );
  };

  const save = async () => {
    setError("");

    if (!name.trim()) {
      setError("Please enter group name.");

      return;
    }
    setBusy(true);

    try {
      const data = await api.saveGroup({
        groupId: group?.GroupId || null,
        groupName: name.trim(),
        privileges: selected,
      });
      onSaved(data.message || "Group saved successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      maxWidth="lg"
      fullWidth
    >
      {" "}
      <DialogTitle
        sx={{ display: "flex", alignItems: "center", color: "text.primary" }}
      >
        {" "}
        <Box sx={{ flex: 1 }}>{group ? "Edit Group" : "Add Group"}</Box>{" "}
        <Chip size="small" label={`${selected.length} privileges`} />{" "}
        <IconButton
          size="small"
          onClick={onClose}
          disabled={busy}
          sx={{ ml: 1 }}
        >
          {" "}
          <CloseOutlinedIcon />{" "}
        </IconButton>{" "}
      </DialogTitle>{" "}
      <DialogContent dividers>
        {" "}
        <ErrorAlert error={error} />{" "}
        <Box className="toolbar-row">
          {" "}
          <TextField
            size="small"
            label="Group Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            sx={{ minWidth: 280 }}
            required
          />{" "}
          <TextField
            size="small"
            placeholder="Filter privileges"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ minWidth: 260, ml: "auto" }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  {" "}
                  <CloseOutlinedIcon fontSize="small" />{" "}
                </InputAdornment>
              ),
            }}
          />{" "}
        </Box>{" "}
        <Box className="privilege-list">
          {" "}
          {grouped.map(([section, items]) => {
            const allSelected = items.every((item) =>
              selected.includes(item.id),
            );

            return (
              <Box className="privilege-section" key={section}>
                {" "}
                <Box className="privilege-section-head">
                  {" "}
                  <Typography className="privilege-section-title">
                    {section}
                  </Typography>{" "}
                  <Button size="small" onClick={() => toggleGroup(items)}>
                    {" "}
                    {allSelected ? "Clear" : "Select all"}
                  </Button>{" "}
                </Box>{" "}
                <Box className="privilege-items">
                  {" "}
                  {items.map((item) => (
                    <FormControlLabel
                      key={item.id}
                      className="privilege-item"
                      control={
                        <Checkbox
                          size="small"
                          checked={selected.includes(item.id)}
                          onChange={() => toggle(item.id)}
                        />
                      }
                      label={
                        <span>
                          {" "}
                          {item.label}
                          <span className="privilege-code">
                            {" "}
                            ({item.id})
                          </span>{" "}
                        </span>
                      }
                    />
                  ))}
                </Box>{" "}
              </Box>
            );
          })}
          {grouped.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
              {" "}
              No privileges matched the filter.{" "}
            </Typography>
          ) : null}
        </Box>{" "}
      </DialogContent>{" "}
      <DialogActions>
        {" "}
        <Button onClick={onClose} disabled={busy}>
          {" "}
          Cancel{" "}
        </Button>{" "}
        <Button variant="contained" onClick={save} disabled={busy}>
          {" "}
          {busy ? <CircularProgress size={18} color="inherit" /> : "Save"}
        </Button>{" "}
      </DialogActions>{" "}
    </Dialog>
  );
}

const LIBRARY_FIELDS = [
  ["Lib_Nm", "Library Name"],
  ["Uni_Nm", "University / Institute"],
  ["Librarian_nm", "Librarian Name"],
  ["LibraryID", "Library ID"],
  ["Addr1", "Address Line 1"],
  ["Addr2", "Address Line 2"],
  ["City", "City"],
  ["PIN", "PIN"],
  ["Phone", "Phone"],
  ["fax", "Fax"],
  ["email", "Email"],
];
const TECHNICAL_FIELDS = [
  ["Technical_Person_Name", "Name"],
  ["Technical_Person_Division", "Division"],
  ["Technical_Person_ContactNo", "Contact No"],
  ["Technical_Person_Email", "Email"],
];
const LIBRARY_PERSON_FIELDS = [
  ["Library_Person_Name", "Name"],
  ["Library_Person_Division", "Division"],
  ["Library_Person_ContactNo", "Contact No"],
  ["Library_Person_Email", "Email"],
];
function emptyLibrary() {
  const values = {};
  [...LIBRARY_FIELDS, ...TECHNICAL_FIELDS, ...LIBRARY_PERSON_FIELDS].forEach(
    ([field]) => {
      values[field] = "";
    },
  );

  return values;
}

function LibraryTab({ user, onLibraryChange }) {
  const [form, setForm] = useState(emptyLibrary);

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const canEdit = (user?.Privileges || []).includes("999");

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const row = await api.libraryInfo();

      const next = emptyLibrary();
      [
        ...LIBRARY_FIELDS,
        ...TECHNICAL_FIELDS,
        ...LIBRARY_PERSON_FIELDS,
      ].forEach(([field]) => {
        next[field] = row?.[field] ?? "";
      });
      setForm(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const set = (field) => (event) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const save = async () => {
    setError("");
    setMessage("");

    if (!form.Lib_Nm.trim()) {
      setError("Please enter library name.");

      return;
    }
    setBusy(true);

    try {
      const data = await api.saveLibrary(form);

      const publicLibrary = await api.library();
      onLibraryChange?.(publicLibrary);
      setMessage(data.message || "Library information saved successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 6 }}>
        {" "}
        <CircularProgress size={30} />{" "}
      </Box>
    );
  }

  return (
    <Box>
      {" "}
      <ErrorAlert error={error} onRetry={load} />{" "}
      <SuccessAlert message={message} />{" "}
      {!canEdit ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          {" "}
          Only a SuperUser can modify library information. The current values
          are shown below.{" "}
        </Alert>
      ) : null}
      <Box className="section-card">
        {" "}
        <Typography className="section-title">
          Library Information
        </Typography>{" "}
        <Box className="forms-grid">
          {" "}
          {LIBRARY_FIELDS.map(([field, label]) => (
            <TextField
              key={field}
              size="small"
              label={label}
              value={form[field]}
              onChange={set(field)}
              disabled={!canEdit || busy}
            />
          ))}
        </Box>{" "}
      </Box>{" "}
      <Box className="section-card">
        {" "}
        <Typography className="section-title">
          For Technical Support
        </Typography>{" "}
        <Box className="forms-grid">
          {" "}
          {TECHNICAL_FIELDS.map(([field, label]) => (
            <TextField
              key={field}
              size="small"
              label={label}
              value={form[field]}
              onChange={set(field)}
              disabled={!canEdit || busy}
            />
          ))}
        </Box>{" "}
      </Box>{" "}
      <Box className="section-card">
        {" "}
        <Typography className="section-title">
          For Library Support
        </Typography>{" "}
        <Box className="forms-grid">
          {" "}
          {LIBRARY_PERSON_FIELDS.map(([field, label]) => (
            <TextField
              key={field}
              size="small"
              label={label}
              value={form[field]}
              onChange={set(field)}
              disabled={!canEdit || busy}
            />
          ))}
        </Box>{" "}
      </Box>{" "}
      <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
        {" "}
        <Button variant="outlined" onClick={load} disabled={busy || loading}>
          {" "}
          Reload{" "}
        </Button>{" "}
        <Button variant="contained" onClick={save} disabled={!canEdit || busy}>
          {" "}
          {busy ? (
            <CircularProgress size={18} color="inherit" />
          ) : (
            "Save Library Information"
          )}
        </Button>{" "}
      </Box>{" "}
    </Box>
  );
} // Menu options follow the installed Granthika client exactly (see data/soulMenu.js).
const ADMIN_SECTION_ORDER = [
  "user",
  "general",
  "system",
  "acquisition",
  "catalogue",
  "circulation",
  "serials",
];
const ADMIN_SECTIONS = moduleSections("administration").sort(
  (a, b) =>
    ADMIN_SECTION_ORDER.indexOf(a.value) -
    ADMIN_SECTION_ORDER.indexOf(b.value),
);

const ADMIN_TABS = Object.fromEntries(
  SOUL_MENU.administration.map((section) => [
    section.value,
    section.items.map(({ value, label }) => ({ value, label })),
  ]),
);

const CIRC_ADMIN_REPORTS =
  findItem("administration", "circulation", "reports")?.reports || [];
const SERIAL_ADMIN_REPORTS =
  findItem("administration", "serials", "reports")?.reports || [];
const ILL_ADMIN_REPORTS =
  findItem("administration", "general", "reports")?.reports || [];
function adminDestination(tab) {
  const routes = {
    users: ["user", "user"],
    groups: ["user", "group"],
    library: ["general", "institute"],
    forms: ["user", "user"],
  };

  return routes[tab] || null;
}

const ADMIN_SECTION_PRIVS = {
  user: ["900", "901"],
  system: ["910", "911", "912", "913", "914", "915", "916"],
  acquisition: ["920"],
  catalogue: ["930", "931", "932", "933", "934", "935", "936"],
  circulation: ["940", "941", "942", "943", "991"],
  serials: ["950", "951", "952", "953", "954", "992"],
  general: [
    "960",
    "961",
    "962",
    "963",
    "964",
    "965",
    "966",
    "967",
    "968",
    "993",
  ],
  update: [],
};

function allowedAdminSections(user) {
  const privs = (user?.Privileges || []).map(String);

  if (privs.includes("999")) return ADMIN_SECTIONS;
  const set = new Set(privs);

  return ADMIN_SECTIONS.filter((sec) =>
    (ADMIN_SECTION_PRIVS[sec.value] || []).some((code) => set.has(code)),
  );
}

export default function Administration({
  user,
  initialTab,
  onOpenForm,
  onLibraryChange,
}) {
  const visibleSections = allowedAdminSections(user);

  const initial = adminDestination(initialTab);

  const fallbackSection = visibleSections[0]?.value || "user";

  const initSection =
    initial && visibleSections.some((s) => s.value === initial[0])
      ? initial[0]
      : fallbackSection;
  const initSubTab =
    initial && initial[0] === initSection
      ? initial[1]
      : ADMIN_TABS[initSection][0].value;
  const [section, setSection] = useState(initSection);

  const [subTab, setSubTab] = useState(initSubTab);

  useEffect(() => {
    const destination = adminDestination(initialTab);

    if (
      destination &&
      visibleSections.some((s) => s.value === destination[0])
    ) {
      setSection(destination[0]);

      setSubTab(destination[1]);
    }
  }, [initialTab]);

  const switchSection = (next) => {
    if (!visibleSections.some((s) => s.value === next)) return;
    setSection(next);

    setSubTab(ADMIN_TABS[next][0].value);
  };

  return (
    <SoulModule
      sections={visibleSections}
      section={section}
      onSection={switchSection}
      subTabs={ADMIN_TABS[section]}
      subTab={subTab}
      onSubTab={setSubTab}
      actions={
        <Typography variant="caption" color="text.secondary">
          {" "}
          Administration{" "}
        </Typography>
      }
    >
      {" "}
      {section === "user" ? (
        <>
          {" "}
          {subTab === "user" ? <UsersTab currentUser={user} /> : null}
          {subTab === "group" ? <GroupsTab /> : null}
          {subTab === "password" ? <PasswordPanel /> : null}
          {subTab === "opac" ? <ThemePanel opac /> : null}
          {subTab === "update" ? <UpdatePanel /> : null}
        </>
      ) : null}
      {section === "system" ? (
        <>
          {" "}
          {subTab === "milibrary" ? (
            <LibraryTab user={user} onLibraryChange={onLibraryChange} />
          ) : null}
          {subTab === "theme" ? <ThemePanel /> : null}
          {subTab === "collections" ? <MasterPanel name="collections" /> : null}
          {subTab === "label" ? <LabelSettingsPanel /> : null}
          {subTab === "letterlayout" ? (
            <MasterPanel name="letterformats" />
          ) : null}
          {subTab === "letternumber" ? <LetterNumberPanel /> : null}
          {subTab === "email" ? <MasterPanel name="emailtemplates" /> : null}
          {subTab === "image" ? <ImagePanel /> : null}
          {subTab === "createindex" ? <GenerateIndexPanel /> : null}
          {subTab === "databasebackup" ? <BackupPanel /> : null}
        </>
      ) : null}
      {section === "acquisition" ? (
        <>
          {" "}
          {subTab === "vendors" ? <MasterPanel name="vendors" /> : null}
          {subTab === "vendorreport" ? (
            <MasterPanel name="vendors" readOnly title="Vendor Report" />
          ) : null}
        </>
      ) : null}
      {section === "catalogue" ? (
        <>
          {" "}
          {subTab === "leader" ? <MasterPanel name="leader" /> : null}
          {subTab === "fixedfield" ? (
            <MasterPanel name="leader" title="Fixed Field" />
          ) : null}
          {subTab === "classifications" ? (
            <MasterPanel name="classifications" />
          ) : null}
          {subTab === "dataentry" ? (
            <MasterPanel name="dataentrytemplates" />
          ) : null}
          {subTab === "reporttemplate" ? (
            <MasterPanel name="reporttemplates" />
          ) : null}
          {subTab === "deletebib" ? <CatalogAdminPanel allowDelete /> : null}
          {subTab === "globalsearch" ? <CatalogAdminPanel /> : null}
        </>
      ) : null}
      {section === "circulation" ? (
        <>
          {" "}
          {subTab === "calendar" ? (
            <MasterPanel name="weekoff" title="Calendar" />
          ) : null}
          {subTab === "categories" ? <MasterPanel name="categories" /> : null}
          {subTab === "membertypes" ? <MasterPanel name="membertypes" /> : null}
          {subTab === "card" ? <MasterPanel name="cardtemplates" /> : null}
          {subTab === "importmembers" ? <ImportMembersPanel /> : null}
          {subTab === "resettransactions" ? <ResetPanel /> : null}
          {subTab === "resetmember" ? <ResetPanel memberMode /> : null}
          {subTab === "reports" ? (
            <ReportsPicker
              reports={CIRC_ADMIN_REPORTS}
              pathPrefix="Administration -> Circulation Master -> Reports"
              render={() => <InstituteCategoryReport />}
            />
          ) : null}
        </>
      ) : null}
      {section === "serials" ? (
        <>
          {" "}
          {subTab === "frequencies" ? <MasterPanel name="frequencies" /> : null}
          {subTab === "deliverymodes" ? (
            <MasterPanel name="deliverymodes" />
          ) : null}
          {subTab === "editions" ? <MasterPanel name="editions" /> : null}
          {subTab === "bindingtype" ? <BindingTypePanel /> : null}
          {subTab === "serialvendors" ? (
            <MasterPanel name="serialvendors" />
          ) : null}
          {subTab === "reports" ? (
            <ReportsPicker
              reports={SERIAL_ADMIN_REPORTS}
              pathPrefix="Administration -> Serials Master -> Reports"
              render={() => <SerialReportPanel />}
            />
          ) : null}
        </>
      ) : null}
      {section === "general" ? (
        <>
          {" "}
          {subTab === "institute" ? (
            <LibraryTab user={user} onLibraryChange={onLibraryChange} />
          ) : null}
          {subTab === "currencies" ? <MasterPanel name="currencies" /> : null}
          {subTab === "countries" ? <MasterPanel name="countries" /> : null}
          {subTab === "languages" ? <MasterPanel name="languages" /> : null}
          {subTab === "materials" ? <MasterPanel name="materials" /> : null}
          {subTab === "subjects" ? <MasterPanel name="subjects" /> : null}
          {subTab === "budgets" ? <MasterPanel name="budgets" /> : null}
          {subTab === "budgetprocess" ? (
            <MasterPanel name="budgets" readOnly title="Budget Process" />
          ) : null}
          {subTab === "budgettransfers" ? (
            <MasterPanel name="budgettransfers" />
          ) : null}
          {subTab === "ill" ? <IllMembershipPanel /> : null}
          {subTab === "reports" ? (
            <ReportsPicker
              reports={ILL_ADMIN_REPORTS}
              pathPrefix="Administration -> General Master -> Reports"
              render={(report) => {
                const selected = ILL_ADMIN_REPORTS.find(
                  (item) => item.value === report,
                );
                if (report === "budgettransfer")
                  return (
                    <MasterPanel
                      name="budgettransfers"
                      readOnly
                      title="Budget Transfer Report"
                    />
                  );
                if (report === "budgetreport")
                  return (
                    <MasterPanel
                      name="budgets"
                      readOnly
                      title="Budget Report"
                    />
                  );
                if (report === "currencyreport")
                  return (
                    <MasterPanel
                      name="currencies"
                      readOnly
                      title="Currency Report"
                    />
                  );
                return <InstituteCategoryReport />;
              }}
            />
          ) : null}
        </>
      ) : null}
    </SoulModule>
  );
}
