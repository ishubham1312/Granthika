import React, { useMemo, useState } from "react";

import { Box, Chip, Divider, Typography } from "@mui/material";

import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

import { soulForm } from "../data/soulForms";

import { dash } from "../utils";
const KIND_COLOR = {
  button: "var(--error)",
  label: "var(--primary)",
  text: "var(--info)",
  grid: "var(--success)",
  check: "var(--warning)",
  combo: "var(--accent)",
  radio: "var(--accent)",
  date: "var(--accent)",
  group: "var(--text-3)",
  tab: "var(--text-3)",
  field: "var(--text-3)",
}; /** * Lists a SOUL window's fields and buttons exactly as the installed client names them. * `form` is a key from data/soulForms.js (


for example acq_orders_neworder). */

export function SoulFormFields({ form }) {
  const definition = useMemo(() => soulForm(form), [form]);

  if (!definition) return null;
  const buttons = definition.buttons || [];

  const fields = definition.fields || [];

  return (
    <Box className="soul-form-fields">
      {" "}
      <Box className="soul-form-fields-head">
        {" "}
        <Typography className="soul-form-fields-title">
          {" "}
          SOUL Fields ({fields.length}){" "}
          {buttons.length > 0 ? `· Buttons (${buttons.length})` : ""}
        </Typography>{" "}
        <Chip
          size="small"
          variant="outlined"
          label={form}
          sx={{ fontFamily: "monospace", fontSize: 11 }}
        />{" "}
      </Box>{" "}
      <Divider />{" "}
      {buttons.length > 0 && (
        <Box
          sx={{
            p: 1.5,
            bgcolor: "var(--surface-2)",
            borderBottom: "1px solid var(--border)",
          }}
        >
          {" "}
          <Typography
            variant="caption"
            sx={{
              fontWeight: 600,
              color: "text.secondary",
              display: "block",
              mb: 0.75,
            }}
          >
            {" "}
            SOUL Action Buttons:{" "}
          </Typography>{" "}
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
            {" "}
            {buttons.map((btn, idx) => (
              <Chip
                key={`${btn}-${idx}`}
                label={btn}
                size="small"
                variant="filled"
                sx={{
                  bgcolor: "var(--error-soft)",
                  color: "var(--error)",
                  fontWeight: 600,
                  fontSize: 12,
                  border:
                    "1px solid color-mix(in srgb,  var(--error) 35%, transparent)",
                }}
              />
            ))}
          </Box>{" "}
        </Box>
      )}
      <Box className="soul-form-fields-grid">
        {" "}
        {fields.map(([label, kind], index) => (
          <Box className="soul-field-row" key={`${label}-${kind}-${index}`}>
            {" "}
            <span className="soul-field-label">{label}</span>{" "}
            <span
              className="soul-field-kind"
              style={{ color: KIND_COLOR[kind] || "var(--text-3)" }}
            >
              {" "}
              {kind}
            </span>{" "}
          </Box>
        ))}
      </Box>{" "}
    </Box>
  );
} /** Placeholder page 
for a SOUL option that has no clone implementation yet. */

export function SoulFormPage({ title, path, form, description }) {
  const definition = form ? soulForm(form) : null;
  return (
    <Box className="placeholder-page">
      {" "}
      <Box className="placeholder-head">
        {" "}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {" "}
          <Typography className="placeholder-title">
            {title || definition?.title || "SOUL Form"}
          </Typography>{" "}
          <Typography className="placeholder-path">{dash(path)}</Typography>{" "}
        </Box>{" "}
        <Chip size="small" variant="outlined" label="Granthika" />{" "}
      </Box>{" "}
      <Divider />{" "}
      <Box className="placeholder-body">
        {" "}
        <Box className="placeholder-icon">
          {" "}
          <InfoOutlinedIcon sx={{ fontSize: 34 }} />{" "}
        </Box>{" "}
        <Typography className="placeholder-heading">
          {definition?.title || "Form workspace"}
        </Typography>{" "}
        <Typography className="placeholder-text">
          {" "}
          {description ||
            `This Granthika form (${path || title}) is part of the installed application. The window and its fields are listed below exactly as Granthika defines them.`}
        </Typography>{" "}
      </Box>{" "}
      {definition ? (
        <Box sx={{ px: 2, pb: 2 }}>
          {" "}
          <SoulFormFields form={form} />{" "}
        </Box>
      ) : null}
    </Box>
  );
} /** * The report choices a SOUL "Reports" menu opens, with an optional working panel * 
for reports the clone already implements. */

export function ReportsPicker({ reports = [], pathPrefix, render }) {
  const [value, setValue] = useState(reports[0]?.value || "");

  const active = reports.find((item) => item.value === value) || reports[0];

  const rendered = active && render ? render(active.value) : null;
  if (!reports.length) return null;
  return (
    <Box>
      {" "}
      <Box className="soul-report-strip">
        {" "}
        {reports.map((item) => (
          <button
            type="button"
            key={item.value}
            className={`soul-report-button${active?.value === item.value ? " is-active" : ""}`}
            onClick={() => setValue(item.value)}
          >
            {" "}
            {item.label}
          </button>
        ))}
      </Box>{" "}
      {rendered || (
        <SoulFormPage
          title={active?.label}
          path={`${pathPrefix || ""} -> ${active?.label}`}
          form={active?.form}
        />
      )}
    </Box>
  );
}
