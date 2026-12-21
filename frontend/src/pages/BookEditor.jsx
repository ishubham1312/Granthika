import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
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
  MenuItem,
  Paper,
  Select,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";
import { api } from "../api";
import { CurrencyPriceInput, priceNumber } from "../components/currencySymbol";
import { ErrorAlert, SuccessAlert } from "../components/common";

/* ------------------------------------------------------------------ */
/* Data constants                                                      */
/* ------------------------------------------------------------------ */

const FALLBACK_MATERIALS = [
  { Code: "010", Description: "Textual Documents" },
  { Code: "020", Description: "Theses" },
];
const FALLBACK_STATUSES = [
  { bk_issue_stat: "AV", status_dscr: "Available" },
  { bk_issue_stat: "IS", status_dscr: "Issued" },
];
const FALLBACK_COLLECTIONS = [];
const FALLBACK_LANGUAGES = [{ Code: "eng", BibLanguage: "English" }];
const FALLBACK_COUNTRIES = [{ Code: "ii", Country: "India" }];

const ADDED_ENTRY_IND2 = [
  { value: " ", label: "Type of added entry/Thesaurus" },
  { value: "0", label: "LC subject headings" },
  { value: "2", label: "MeSH" },
  { value: "4", label: "Source not specified" },
  { value: "7", label: "Source specified in $2" },
];

const PERSON_IND1 = [
  { value: " ", label: "Type of personal name entry element" },
  { value: "0", label: "Forename" },
  { value: "1", label: "Surname" },
  { value: "3", label: "Family name" },
];
const CORPORATE_IND1 = [
  { value: " ", label: "Type of corporate name entry element" },
  { value: "0", label: "Inverted name" },
  { value: "1", label: "Jurisdiction name" },
  { value: "2", label: "Name in direct order" },
];
const MEETING_IND1 = [
  { value: " ", label: "Type of meeting name entry element" },
  { value: "0", label: "Inverted name" },
  { value: "1", label: "Jurisdiction name" },
  { value: "2", label: "Name in direct order" },
];
const UNIFORM_IND1 = [
  { value: " ", label: "Nonfiling characters" },
  { value: "0", label: "0 nonfiling characters" },
  { value: "1", label: "1 nonfiling character" },
  { value: "2", label: "2 nonfiling characters" },
  { value: "3", label: "3 nonfiling characters" },
  { value: "4", label: "4 nonfiling characters" },
  { value: "5", label: "5 nonfiling characters" },
  { value: "6", label: "6 nonfiling characters" },
  { value: "7", label: "7 nonfiling characters" },
  { value: "8", label: "8 nonfiling characters" },
  { value: "9", label: "9 nonfiling characters" },
];

const TITLE_IND1 = [
  { value: " ", label: "Title added entry" },
  { value: "0", label: "No added entry" },
  { value: "1", label: "Added entry" },
];

const VARYING_IND1 = [
  { value: " ", label: "Note, no added entry" },
  { value: "0", label: "Note, no added entry" },
  { value: "1", label: "Note, added entry" },
  { value: "2", label: "No note, no added entry" },
  { value: "3", label: "No note, added entry" },
];

const VARYING_IND2 = [
  { value: " ", label: "No information provided" },
  { value: "0", label: "Portion of title" },
  { value: "1", label: "Parallel title" },
  { value: "2", label: "Distinctive title" },
  { value: "3", label: "Other title" },
  { value: "4", label: "Cover title" },
  { value: "5", label: "Added title page title" },
  { value: "6", label: "Caption title" },
  { value: "7", label: "Running title" },
  { value: "8", label: "Spine title" },
];
const NONFILING_IND2 = [
  { value: " ", label: "Nonfiling characters" },
  ...Array.from({ length: 10 }, (_, i) => ({
    value: String(i),
    label: String(i),
  })),
];

const SHELVING_SCHEME = [
  { value: " ", label: "No information provided" },
  { value: "0", label: "Library of Congress" },
  { value: "1", label: "Dewey Decimal" },
  { value: "2", label: "National Library of Medicine" },
  { value: "3", label: "Superintendent of Documents" },
  { value: "4", label: "Shelving control number" },
  { value: "5", label: "Title" },
  { value: "6", label: "Shelving control number (local)" },
  { value: "7", label: "Source specified in $2" },
  { value: "8", label: "Other scheme" },
];
const SHELVING_ORDER = [
  { value: " ", label: "No information provided" },
  { value: "0", label: "Not enumeration" },
  { value: "1", label: "Primary enumeration" },
  { value: "2", label: "Alternative enumeration" },
];

const LEADER_FIELDS = [
  {
    pos: 5,
    label: "Record Status [05]",
    key: "recordStatus",
    options: [
      { value: "a", label: "increase in encoding level" },
      { value: "c", label: "corrected or revised" },
      { value: "d", label: "deleted" },
      { value: "n", label: "new" },
      { value: "p", label: "increase in encoding level from prepublication" },
    ],
  },
  {
    pos: 6,
    label: "Type of Record [06]",
    key: "recordType",
    options: [
      { value: "a", label: "language material" },
      { value: "c", label: "notated music" },
      { value: "d", label: "manuscript notated music" },
      { value: "e", label: "cartographic material" },
      { value: "f", label: "manuscript cartographic material" },
      { value: "g", label: "projected medium" },
      { value: "i", label: "nonmusical sound recording" },
      { value: "j", label: "musical sound recording" },
      { value: "k", label: "two-dimensional nonprojectable graphic" },
      { value: "m", label: "computer file" },
      { value: "o", label: "kit" },
      { value: "p", label: "mixed materials" },
      { value: "r", label: "three-dimensional artifact" },
      { value: "t", label: "manuscript language material" },
    ],
  },
  {
    pos: 7,
    label: "Bibliographic Level [07]",
    key: "bibLevel",
    options: [
      { value: "a", label: "monographic component part" },
      { value: "b", label: "serial component part" },
      { value: "c", label: "collection" },
      { value: "d", label: "subunit" },
      { value: "i", label: "integrating resource" },
      { value: "m", label: "monograph/item" },
      { value: "s", label: "serial" },
    ],
  },
  {
    pos: 8,
    label: "Type of Control [08]",
    key: "control",
    options: [
      { value: " ", label: "no specified type" },
      { value: "a", label: "archival" },
    ],
  },
  {
    pos: 9,
    label: "Char. Coding Scheme [09]",
    key: "charCoding",
    options: [
      { value: " ", label: "MARC-8" },
      { value: "a", label: "UCS/Unicode" },
    ],
  },
  {
    pos: 17,
    label: "Encoding Level [17]",
    key: "encoding",
    options: [
      { value: " ", label: "full level" },
      { value: "1", label: "full level, material not examined" },
      { value: "2", label: "less-than-full level, material not examined" },
      { value: "3", label: "abbreviated level" },
      { value: "4", label: "core level" },
      { value: "5", label: "partial (preliminary) level" },
      { value: "7", label: "minimal level" },
      { value: "8", label: "prepublication level" },
      { value: "u", label: "unknown" },
      { value: "z", label: "not applicable" },
    ],
  },
  {
    pos: 18,
    label: "Descriptive Cataloguing form [18]",
    key: "descForm",
    options: [
      { value: " ", label: "non-ISBD" },
      { value: "a", label: "AACR-2" },
      { value: "i", label: "ISBD" },
      { value: "u", label: "unknown" },
    ],
  },
  {
    pos: 19,
    label: "Multipart resource record level [19]",
    key: "multipart",
    options: [
      { value: " ", label: "Related record not required" },
      { value: "a", label: "Set" },
      { value: "b", label: "Part with independent title" },
      { value: "c", label: "Part with dependent title" },
    ],
  },
];

const TYPE_OF_DATE = [
  { value: " ", label: "No dates given" },
  { value: "b", label: "No date given" },
  { value: "c", label: "Serial item currently published" },
  { value: "d", label: "Detailed date" },
  { value: "e", label: "Exact date unknown" },
  { value: "i", label: "Inclusive dates" },
  { value: "k", label: "Range of years" },
  { value: "m", label: "Multiple dates" },
  { value: "n", label: "Unknown" },
  { value: "p", label: "Distribution date differs" },
  { value: "q", label: "Questionable date" },
  { value: "r", label: "Reprint/reissue date" },
  { value: "s", label: "Single known date" },
  { value: "t", label: "Publication and copyright date" },
];
const ILLUSTRATIONS = [
  { value: " ", label: "None" },
  { value: "a", label: "Illustrations" },
  { value: "b", label: "Maps" },
  { value: "c", label: "Portraits" },
  { value: "d", label: "Charts" },
  { value: "e", label: "Plans" },
  { value: "f", label: "Plates" },
  { value: "g", label: "Music" },
  { value: "h", label: "Facsimiles" },
  { value: "i", label: "Coats of arms" },
  { value: "j", label: "Genealogical tables" },
  { value: "k", label: "Forms" },
  { value: "l", label: "Samples" },
  { value: "m", label: "Phonodiscs" },
  { value: "n", label: "Transparencies" },
  { value: "o", label: "Photographs" },
  { value: "p", label: "Drawings" },
];
const TARGET_AUDIENCE = [
  { value: " ", label: "Unknown" },
  { value: "a", label: "Preschool" },
  { value: "b", label: "Primary" },
  { value: "c", label: "Pre-adolescent" },
  { value: "d", label: "Adolescent" },
  { value: "e", label: "Adult" },
  { value: "f", label: "Specialized" },
  { value: "g", label: "General" },
  { value: "j", label: "Juvenile" },
];
const FORM_OF_ITEM = [
  { value: " ", label: "None" },
  { value: "a", label: "Microfilm" },
  { value: "b", label: "Microfiche" },
  { value: "c", label: "Microopaque" },
  { value: "d", label: "Large print" },
  { value: "f", label: "Braille" },
  { value: "o", label: "Online" },
  { value: "q", label: "Direct electronic" },
  { value: "r", label: "Regular print reproduction" },
  { value: "s", label: "Electronic" },
];
const NATURE_OF_CONTENTS = [
  { value: " ", label: "No specified nature" },
  { value: "a", label: "Abstracts" },
  { value: "b", label: "Bibliographies" },
  { value: "c", label: "Catalogs" },
  { value: "d", label: "Dictionaries" },
  { value: "e", label: "Encyclopedias" },
  { value: "f", label: "Handbooks" },
  { value: "g", label: "Legal articles" },
  { value: "i", label: "Indexes" },
  { value: "j", label: "Patent document" },
  { value: "k", label: "Discographies" },
  { value: "l", label: "Legislation" },
  { value: "m", label: "Theses" },
  { value: "n", label: "Surveys" },
  { value: "o", label: "Reviews" },
  { value: "p", label: "Programmed texts" },
  { value: "q", label: "Filmographies" },
  { value: "r", label: "Directories" },
  { value: "s", label: "Statistics" },
  { value: "t", label: "Annual reports" },
  { value: "u", label: "Standards" },
  { value: "v", label: "Legal cases" },
  { value: "w", label: "Law reports" },
  { value: "y", label: "Yearbooks" },
  { value: "z", label: "Treaties" },
];
const GOV_PUBLICATION = [
  { value: " ", label: "Not government publication" },
  { value: "a", label: "Autonomous or semi-autonomous" },
  { value: "c", label: "Multilocal" },
  { value: "f", label: "Federal/national" },
  { value: "g", label: "In transit" },
  { value: "i", label: "International intergovernmental" },
  { value: "l", label: "Local" },
  { value: "m", label: "Multistate" },
  { value: "o", label: "Government" },
  { value: "s", label: "State/provincial" },
  { value: "u", label: "Unknown" },
  { value: "z", label: "Other" },
];
const CONFERENCE_PUBLICATION = [
  { value: "0", label: "Not conference publication" },
  { value: "1", label: "Conference publication" },
];
const YES_NO = [
  { value: "0", label: "No" },
  { value: "1", label: "Yes" },
];
const LITERARY_FORM = [
  { value: "0", label: "Not fiction" },
  { value: "1", label: "Fiction" },
  { value: "d", label: "Dramas" },
  { value: "e", label: "Essays" },
  { value: "f", label: "Novels" },
  { value: "h", label: "Humor" },
  { value: "i", label: "Letters" },
  { value: "j", label: "Short stories" },
  { value: "m", label: "Mixed forms" },
  { value: "p", label: "Poetry" },
  { value: "s", label: "Speeches" },
  { value: "u", label: "Unknown" },
];
const BIOGRAPHY = [
  { value: " ", label: "No biographical information" },
  { value: "a", label: "Autobiography" },
  { value: "b", label: "Individual biography" },
  { value: "c", label: "Collective biography" },
  { value: "d", label: "Contains biographical information" },
];
const MODIFIED_RECORD = [
  { value: " ", label: "Not modified" },
  { value: "d", label: "Dashed-on information" },
  { value: "o", label: "Completely deleted" },
  { value: "r", label: "Romanized" },
  { value: "s", label: "Shortened" },
  { value: "x", label: "Missing characters" },
];
const CATALOGING_SOURCE = [
  { value: " ", label: "Library of Congress" },
  { value: "a", label: "National Agricultural Library" },
  { value: "b", label: "National Library of Medicine" },
  { value: "c", label: "Cooperative cataloging program" },
  { value: "d", label: "Other source" },
  { value: "n", label: "Report to NUC" },
  { value: "u", label: "Unknown" },
];

/* ------------------------------------------------------------------ */
/* General helpers                                                     */
/* ------------------------------------------------------------------ */

let UID = 0;
function uid(prefix = "e") {
  UID += 1;

  return `${prefix}${UID}`;
}

function clean(value) {
  return value === null || value === undefined ? "" : String(value);
}

function pad(value, length) {
  const text = clean(value);

  return (text + " ".repeat(length)).slice(0, length);
}

function setChars(value, start, length, replacement) {
  const raw = pad(value, Math.max(40, start + length));

  const next = pad(replacement, length);

  return raw.slice(0, start) + next + raw.slice(start + length);
}

function chars(value, start, length) {
  return pad(value, Math.max(40, start + length)).slice(start, start + length);
}

function nextTagSrNo(entries) {
  return (
    entries.reduce(
      (max, entry) => Math.max(max, Number(entry.tagSrNo) || 0),
      0,
    ) + 1
  );
}

function makeEntry(tag, ind = "  ", tagSrNo = 0) {
  return { uid: uid("tag"), tag, ind, tagSrNo: tagSrNo || 0, subs: [] };
}

function entriesFromFields(rows) {
  const groups = new Map();

  (rows || []).forEach((row, index) => {
    const tag = clean(row.Tag ?? row.tag);

    if (!tag) return;
    const tagSrNo = Number(row.TagSrNo ?? row.tagSrNo ?? 0);

    const key = `${tag}::${tagSrNo}`;

    let entry = groups.get(key);

    if (!entry) {
      entry = {
        uid: uid("tag"),
        tag,
        ind: clean(row.Ind ?? row.ind),
        tagSrNo,
        subs: [],
      };

      groups.set(key, entry);
    }

    entry.subs.push({
      uid: uid("sub"),
      code: clean(row.SbFld ?? row.subfield),
      srNo: Number(row.SbFldSrNo ?? row.sbFldSrNo ?? 0) || index + 1,
      value: clean(row.FValue ?? row.value),
    });
  });

  return [...groups.values()].sort(
    (a, b) => a.tagSrNo - b.tagSrNo || a.tag.localeCompare(b.tag),
  );
}

function entriesOf(entries, tags) {
  const wanted = Array.isArray(tags) ? tags : [tags];

  return entries
    .filter((entry) => wanted.includes(entry.tag))

    .sort((a, b) => a.tagSrNo - b.tagSrNo || a.tag.localeCompare(b.tag));
}

function firstEntry(entries, tag) {
  return entriesOf(entries, tag)[0] || null;
}

function cloneEntries(entries) {
  return entries.map((entry) => ({
    ...entry,
    subs: entry.subs.map((sub) => ({ ...sub })),
  }));
}

function setRawValue(entries, tag, value) {
  const list = cloneEntries(entries);

  let entry = list.find((item) => item.tag === tag);

  if (!entry) {
    entry = makeEntry(tag, "", nextTagSrNo(list));

    entry.subs.push({ uid: uid("sub"), code: "", srNo: 1, value: "" });

    list.push(entry);
  }

  if (!entry.subs.length) {
    entry.subs.push({ uid: uid("sub"), code: "", srNo: 1, value: "" });
  }

  entry.subs[0].value = value;
  entry.subs[0].code = "";

  return list;
}

function getRawValue(entries, tag) {
  const entry = firstEntry(entries, tag);

  if (!entry) return "";

  const sub = entry.subs.find((item) => !item.code) || entry.subs[0];

  return clean(sub?.value);
}

function setSubValue(entries, tag, code, occurrence, value) {
  const list = cloneEntries(entries);

  let matches = list.filter((entry) => entry.tag === tag);

  let entry = matches[occurrence];

  if (!entry) {
    entry = makeEntry(tag, "  ", nextTagSrNo(list));

    list.push(entry);

    matches = list.filter((item) => item.tag === tag);
  }

  let sub = entry.subs.find((item) => clean(item.code) === clean(code));

  if (!sub) {
    sub = { uid: uid("sub"), code, srNo: 0, value: "" };

    entry.subs.push(sub);
  }

  sub.value = value;
  return list;
}

function addSubValue(entries, tag, code, occurrence) {
  return setSubValue(entries, tag, code, occurrence, "");
}

function removeSubValue(entries, tag, code, occurrence) {
  const list = cloneEntries(entries);

  const entry = list.filter((item) => item.tag === tag)[occurrence];

  if (!entry) return list;
  const indexes = [];

  entry.subs.forEach((sub, index) => {
    if (clean(sub.code) === clean(code)) indexes.push(index);
  });

  if (!indexes.length) return list;
  if (indexes.length === 1) {
    entry.subs[indexes[0]].value = "";

    return list;
  }

  entry.subs.splice(indexes[indexes.length - 1], 1);

  return list;
}

function setSubAt(entries, tag, code, occurrence, subIndex, value) {
  const list = cloneEntries(entries);

  const matches = list.filter((item) => item.tag === tag);

  let entry = matches[occurrence];

  if (!entry) {
    // The first typed value for a field that has no MARC entry yet creates one,
    // so plain typing always lands in the input instead of being dropped.
    entry = makeEntry(tag, "  ", nextTagSrNo(list));

    list.push(entry);

    matches.push(entry);
  }

  const subs = entry.subs.filter((sub) => clean(sub.code) === clean(code));

  let sub = subs[subIndex];

  if (!sub) {
    sub = { uid: uid("sub"), code, srNo: 0, value: "" };

    entry.subs.push(sub);
  }

  sub.value = value;
  return list;
}

function removeSubAt(entries, tag, code, occurrence, subIndex) {
  const list = cloneEntries(entries);

  const entry = list.filter((item) => item.tag === tag)[occurrence];

  if (!entry) return list;
  let seen = -1;

  entry.subs = entry.subs.filter((sub) => {
    if (clean(sub.code) !== clean(code)) return true;
    seen += 1;

    if (seen !== subIndex) return true;
    return false;
  });

  if (!entry.subs.some((sub) => clean(sub.code) === clean(code))) {
    entry.subs.push({ uid: uid("sub"), code, srNo: 0, value: "" });
  }

  return list;
}

function setEntryInd(entries, tag, occurrence, ind) {
  return entries.map((entry) => {
    if (entry.tag !== tag) return entry;
    const matches = entriesOf(entries, tag);

    if (matches[occurrence]?.uid !== entry.uid) return entry;
    return { ...entry, ind, subs: entry.subs.map((sub) => ({ ...sub })) };
  });
}

function addEntry(entries, tag, ind = "  ") {
  const list = cloneEntries(entries);

  list.push(makeEntry(tag, ind, nextTagSrNo(list)));

  return list;
}

function removeEntry(entries, tag, occurrence) {
  const matches = entriesOf(entries, tag);

  const target = matches[occurrence];

  if (!target) return entries;
  return entries.filter((entry) => entry.uid !== target.uid);
}

function changeEntryTag(entries, tag, occurrence, nextTag) {
  const matches = entriesOf(entries, tag);

  const target = matches[occurrence];

  if (!target) return entries;
  return entries.map((entry) =>
    entry.uid === target.uid ? { ...entry, tag: nextTag } : entry,
  );
}

function subValues(entry, code) {
  if (!entry) return [""];

  const values = entry.subs
    .filter((sub) => clean(sub.code) === clean(code))

    .map((sub) => clean(sub.value));

  return values.length ? values : [""];
}

function subValue(entry, code) {
  return subValues(entry, code)[0];
}

function flattenEntries(entries) {
  const rows = [];

  entries.forEach((entry) => {
    if (!entry.tag) return;
    const subs = entry.subs.length ? entry.subs : [{ code: "", value: "" }];

    subs.forEach((sub, index) => {
      rows.push({
        tag: entry.tag,
        tagSrNo: entry.tagSrNo || 0,
        ind: entry.ind || "",
        subfield: clean(sub.code),
        sbFldSrNo: sub.srNo || index + 1,
        value: clean(sub.value),
      });
    });
  });

  return rows;
}

function withCurrent(options, value, label) {
  const text = clean(value);

  if (!text) return options;
  if (options.some((item) => clean(item.value) === text)) return options;
  return [...options, { value: text, label: label || text }];
}

function readLocal(key) {
  try {
    const raw = window.localStorage.getItem(key);

    const parsed = raw ? JSON.parse(raw) : [];

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* local template storage is optional */
  }
}

/* ------------------------------------------------------------------ */
/* Small SOUL-style controls                                           */
/* ------------------------------------------------------------------ */

function BookSelect({
  value,
  onChange,
  options,
  placeholder = "",
  width,
  disabled,
  ariaLabel,
}) {
  const current = clean(value);

  const hasOption = options.some((item) => clean(item.value) === current);

  // Build the menu items only while the menu is open.  Master lists such as
  // suppliers (1,200+) and departments (400+) are large, and rendering them
  // for every closed select made loading a multi-copy record slow.
  const [open, setOpen] = useState(false);

  return (
    <FormControl
      variant="standard"
      size="small"
      disabled={disabled}
      className="book-select"
      sx={{ width: width || "100%", minWidth: width || 0 }}
    >
      <Select
        value={hasOption ? current : ""}
        onChange={(event) => onChange(event.target.value)}
        displayEmpty
        disableUnderline
        open={open}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        aria-label={ariaLabel || placeholder || "Select"}
        renderValue={(selected) => {
          const found = options.find(
            (item) => clean(item.value) === clean(selected),
          );

          if (found) return found.label;
          return placeholder;
        }}
        MenuProps={{ PaperProps: { sx: { maxHeight: 340 } } }}
        sx={{
          fontSize: "12.5px",
          height: 26,
          "& .MuiSelect-select": { py: "3px", pr: "22px" },
        }}
      >
        {open
          ? options.map((item) => (
              <MenuItem
                key={`${clean(item.value)}-${item.label}`}
                value={item.value}
                sx={{ fontSize: "12.5px" }}
              >
                {item.label}
              </MenuItem>
            ))
          : null}
      </Select>
    </FormControl>
  );
}

function CopyInput({ value, onChange, type = "text", disabled, placeholder }) {
  return (
    <input
      className="book-native-input"
      type={type}
      value={value ?? ""}
      onChange={onChange}
      disabled={disabled}
      placeholder={placeholder}
    />
  );
}

function CopySelect({
  value,
  onChange,
  options,
  placeholder = "",
  disabled,
  ariaLabel,
}) {
  const current = clean(value);

  const [ready, setReady] = useState(false);

  const items = options;
  const currentItem = items.find((item) => clean(item.value) === current);

  return (
    <select
      className="book-native-select"
      value={current}
      onChange={onChange}
      disabled={disabled}
      aria-label={ariaLabel || placeholder || "Select"}
      onMouseDown={() => setReady(true)}
      onFocus={() => setReady(true)}
    >
      <option value="">{placeholder}</option>
      {ready ? (
        items.map((item) => (
          <option key={`${clean(item.value)}-${item.label}`} value={item.value}>
            {item.label}
          </option>
        ))
      ) : currentItem && current ? (
        <option value={currentItem.value}>{currentItem.label}</option>
      ) : null}
    </select>
  );
}

function BookInput({
  value,
  onChange,
  type = "text",
  readOnly,
  placeholder,
  disabled,
  onKeyDown,
  multiline,
  rows,
  boxed,
}) {
  return (
    <TextField
      variant="standard"
      size="small"
      fullWidth
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      disabled={disabled}
      onKeyDown={onKeyDown}
      multiline={multiline}
      rows={rows}
      InputProps={{ readOnly, autoComplete: "off", spellCheck: false }}
      className={`book-input${boxed ? " is-boxed" : ""}`}
    />
  );
}

function RoundButton({ kind = "add", onClick, disabled, title }) {
  return (
    <button
      type="button"
      className={`book-round book-round-${kind}`}
      onClick={onClick}
      disabled={disabled}
      title={title || (kind === "add" ? "Add" : "Remove")}
      aria-label={title || (kind === "add" ? "Add" : "Remove")}
    >
      {kind === "add" ? "+" : "−"}
    </button>
  );
}

function RepeatField({
  label,
  values,
  onChange,
  onAdd,
  onRemove,
  width,
  rounds = true,
  readOnly,
  type,
  boxed,
}) {
  const items = values && values.length ? values : [""];

  return (
    <div
      className="book-field"
      style={width ? { flexBasis: width } : undefined}
    >
      {label ? <span className="book-field-label">{label}</span> : null}

      <div className="book-field-body">
        {items.map((value, index) => (
          <div className="book-input-line" key={index}>
            <BookInput
              value={value}
              onChange={(event) => onChange(index, event.target.value)}
              readOnly={readOnly}
              type={type}
              boxed={boxed}
            />
            {rounds && index === items.length - 1 ? (
              <span className="book-rounds">
                <RoundButton kind="add" onClick={onAdd} />
                <RoundButton kind="minus" onClick={() => onRemove(index)} />
              </span>
            ) : null}

            {rounds && index < items.length - 1 ? (
              <span className="book-rounds">
                <RoundButton kind="minus" onClick={() => onRemove(index)} />
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function InlineField({
  label,
  values,
  onChange,
  onAdd,
  onRemove,
  boxed,
  rounds = true,
  spacer = true,
}) {
  const items = values && values.length ? values : [""];

  return (
    <>
      <span className="book-inline-label">{label}</span>
      <div className="book-inline-cell">
        {items.map((value, index) => (
          <div className="book-input-line" key={index}>
            <BookInput
              value={value}
              onChange={(event) => onChange(index, event.target.value)}
              boxed={boxed}
            />
            {rounds && items.length > 1 && index < items.length - 1 ? (
              <RoundButton kind="minus" onClick={() => onRemove(index)} />
            ) : null}
          </div>
        ))}
      </div>
      {spacer ? (
        <span className="book-inline-rounds">
          {rounds ? (
            <>
              <RoundButton kind="add" onClick={onAdd} />
              <RoundButton
                kind="minus"
                onClick={() => onRemove(items.length - 1)}
              />
            </>
          ) : null}
        </span>
      ) : null}
    </>
  );
}

function SectionHead({ children, split }) {
  return (
    <div className={`book-section-head${split ? " split" : ""}`}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Leader dialog                                                       */
/* ------------------------------------------------------------------ */

function SaveAsDialog({ open, title, value, onClose, onSave }) {
  const [name, setName] = useState("");

  useEffect(() => {
    if (open) setName("");
  }, [open]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontSize: 15, fontWeight: 700 }}>{title}</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          size="small"
          label="Template name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          sx={{ mt: 1 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!name.trim()}
          onClick={() => {
            onSave(name.trim(), value);

            onClose();
          }}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Edit / Search record dialog                                         */
/* ------------------------------------------------------------------ */

function EditRecordDialog({
  open,
  onClose,
  onSelect,
  currentRecId,
  currentLookup,
}) {
  const [method, setMethod] = useState("search");

  const [searchField, setSearchField] = useState("title");

  const [searchTerm, setSearchTerm] = useState("");

  const [directId, setDirectId] = useState("");

  const [results, setResults] = useState([]);

  const [loading, setLoading] = useState(false);

  const [searched, setSearched] = useState(false);

  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setDirectId(currentLookup || (currentRecId ? String(currentRecId) : ""));

      setError("");
    }
  }, [open, currentLookup, currentRecId]);

  const handleSearch = async (e) => {
    e?.preventDefault?.();

    const term = searchTerm.trim();

    if (!term) return;
    setLoading(true);

    setError("");

    try {
      const data = await api.catalog({
        q: term,
        field: searchField,
        limit: 50,
      });

      setResults(data.items || []);

      setSearched(true);
    } catch (err) {
      setError(err.message || "Failed to search records");
    } finally {
      setLoading(false);
    }
  };

  const handleDirectLoad = (e) => {
    e?.preventDefault?.();

    const id = directId.trim();

    if (!id) {
      setError("Please enter a Record ID or Accession Number");

      return;
    }

    onSelect(id);

    onClose();
  };

  const handlePickRecord = (recId) => {
    onSelect(recId);

    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: "16px",
          overflow: "hidden",
          boxShadow: "0 20px 60px rgba(0, 0, 0, 0.2)",
        },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: 3,
          py: 2,
          borderBottom: "1px solid var(--border)",
          bgcolor: "var(--surface-2)",
        }}
      >
        <Box>
          <Typography
            variant="h6"
            sx={{ fontWeight: 700, fontSize: "16px", color: "var(--text)" }}
          >
            Edit Bibliographic Record
          </Typography>
          <Typography variant="caption" sx={{ color: "var(--text-2)" }}>
            Choose an option to locate and load a record for editing
          </Typography>
        </Box>
        <IconButton
          size="small"
          onClick={onClose}
          sx={{ color: "var(--text-3)" }}
        >
          <CloseOutlinedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Box
        sx={{
          borderBottom: "1px solid var(--border)",
          px: 3,
          pt: 1,
          bgcolor: "var(--surface)",
        }}
      >
        <Tabs
          value={method}
          onChange={(_e, v) => {
            setMethod(v);

            setError("");
          }}
          sx={{ minHeight: 40 }}
        >
          <Tab
            value="search"
            label="Search Catalog (Title / Author / ISBN / Publisher)"
            sx={{ textTransform: "none", fontWeight: 600, fontSize: "13px" }}
          />
          <Tab
            value="direct"
            label="Direct Record ID or Accession No"
            sx={{ textTransform: "none", fontWeight: 600, fontSize: "13px" }}
          />
        </Tabs>
      </Box>

      <DialogContent sx={{ p: 3, bgcolor: "var(--surface)" }}>
        {error ? (
          <Alert severity="error" sx={{ mb: 2, borderRadius: "8px" }}>
            {error}
          </Alert>
        ) : null}

        {method === "search" ? (
          <Box>
            <Box
              component="form"
              onSubmit={handleSearch}
              sx={{ display: "flex", gap: 1.5, mb: 2.5, alignItems: "center" }}
            >
              <Select
                size="small"
                value={searchField}
                onChange={(e) => setSearchField(e.target.value)}
                sx={{
                  minWidth: 150,
                  height: 38,
                  borderRadius: "8px",
                  bgcolor: "var(--surface)",
                }}
              >
                <MenuItem value="title">Title</MenuItem>
                <MenuItem value="author">Author</MenuItem>
                <MenuItem value="accession">Accession No</MenuItem>
                <MenuItem value="isbn">ISBN / ISSN</MenuItem>
                <MenuItem value="publisher">Publisher</MenuItem>
                <MenuItem value="subject">Subject</MenuItem>
              </Select>

              <TextField
                size="small"
                fullWidth
                placeholder={`Search by ${searchField}...`}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                autoFocus
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchOutlinedIcon
                        fontSize="small"
                        sx={{ color: "text.secondary" }}
                      />
                    </InputAdornment>
                  ),
                }}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    height: 38,
                    borderRadius: "8px",
                  },
                }}
              />

              <Button
                type="submit"
                variant="contained"
                disabled={loading || !searchTerm.trim()}
                sx={{
                  minWidth: 100,
                  height: 38,
                  borderRadius: "8px",
                  fontWeight: 600,
                  textTransform: "none",
                }}
              >
                {loading ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  "Search"
                )}
              </Button>
            </Box>

            <TableContainer
              component={Paper}
              variant="outlined"
              sx={{
                maxHeight: 340,
                borderRadius: "10px",
                border: "1px solid var(--border)",
              }}
            >
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow
                    sx={{
                      "& th": {
                        bgcolor: "var(--surface-2)",
                        fontWeight: 700,
                        fontSize: "12px",
                      },
                    }}
                  >
                    <TableCell sx={{ width: 80 }}>Rec ID</TableCell>
                    <TableCell>Title</TableCell>
                    <TableCell>Author</TableCell>
                    <TableCell>Publisher / Year</TableCell>
                    <TableCell align="right" sx={{ width: 100 }}>
                      Action
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ py: 4 }}>
                        <CircularProgress size={24} />
                        <Typography
                          variant="body2"
                          sx={{ mt: 1, color: "text.secondary" }}
                        >
                          Searching records...
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : results.length > 0 ? (
                    results.map((row) => {
                      const id = row.recId || row.RecID || row.acc_no;
                      return (
                        <TableRow
                          key={id}
                          hover
                          sx={{ cursor: "pointer" }}
                          onDoubleClick={() => handlePickRecord(id)}
                        >
                          <TableCell
                            sx={{ fontWeight: 600, color: "var(--primary)" }}
                          >
                            {id}
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>
                            {row.title || "Untitled"}
                          </TableCell>
                          <TableCell>{row.author || "—"}</TableCell>
                          <TableCell>
                            {[row.publisher, row.year]
                              .filter(Boolean)
                              .join(", ") || "—"}
                          </TableCell>
                          <TableCell align="right">
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => handlePickRecord(id)}
                              sx={{
                                minWidth: 70,
                                height: 28,
                                fontSize: "12px",
                                borderRadius: "6px",
                                textTransform: "none",
                                fontWeight: 600,
                              }}
                            >
                              Edit
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        align="center"
                        sx={{ py: 4, color: "text.secondary" }}
                      >
                        {searched
                          ? "No matching records found. Try another search keyword."
                          : "Enter keywords and click Search to find records to edit."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        ) : (
          <Box component="form" onSubmit={handleDirectLoad} sx={{ py: 1 }}>
            <Typography
              variant="body2"
              sx={{ mb: 1, color: "var(--text)", fontWeight: 600 }}
            >
              Enter Record ID or Accession Number:
            </Typography>
            <Box sx={{ display: "flex", gap: 1.5, mb: 3 }}>
              <TextField
                size="small"
                fullWidth
                placeholder="e.g. 36016 or accession number"
                value={directId}
                onChange={(e) => setDirectId(e.target.value)}
                autoFocus
                sx={{
                  "& .MuiOutlinedInput-root": {
                    height: 40,
                    borderRadius: "8px",
                  },
                }}
              />
              <Button
                type="submit"
                variant="contained"
                disabled={!directId.trim()}
                sx={{
                  minWidth: 120,
                  height: 40,
                  borderRadius: "8px",
                  fontWeight: 600,
                  textTransform: "none",
                }}
              >
                Load & Edit
              </Button>
            </Box>

            {currentRecId ? (
              <Box
                sx={{
                  p: 2,
                  borderRadius: "10px",
                  bgcolor: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Box>
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: 600, color: "var(--text)" }}
                  >
                    Currently loaded: Record #{currentRecId}
                  </Typography>
                  <Typography variant="caption" sx={{ color: "var(--text-2)" }}>
                    Click to reload or resume editing this record
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => handlePickRecord(currentRecId)}
                  sx={{
                    borderRadius: "6px",
                    textTransform: "none",
                    fontWeight: 600,
                  }}
                >
                  Edit Current
                </Button>
              </Box>
            ) : null}
          </Box>
        )}
      </DialogContent>

      <DialogActions
        sx={{
          px: 3,
          py: 1.5,
          borderTop: "1px solid var(--border)",
          bgcolor: "var(--surface-2)",
        }}
      >
        <Button
          onClick={onClose}
          sx={{
            borderRadius: "8px",
            textTransform: "none",
            color: "var(--text-2)",
          }}
        >
          Cancel
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function LeaderDialog({
  open,
  onClose,
  value,
  templates,
  onApply,
  onSaveLocal,
  onDeleteLocal,
}) {
  const [raw, setRaw] = useState("");

  const [selectedName, setSelectedName] = useState("");

  const [saveAsOpen, setSaveAsOpen] = useState(false);

  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) return;
    setRaw(pad(value, 24));

    setNote("");

    const match = templates.find((item) => clean(item.TValue) === clean(value));

    setSelectedName(match ? match.TName : "");
  }, [open, value, templates]);

  const currentTemplate = templates.find((item) => item.TName === selectedName);

  const localSelected = Boolean(currentTemplate?.local);

  const updatePosition = (pos, next) => {
    setRaw((current) => setChars(current, pos, 1, clean(next).slice(0, 1)));
  };

  const selectTemplate = (name) => {
    setSelectedName(name);

    const template = templates.find((item) => item.TName === name);

    if (template) setRaw(pad(template.TValue, 24));
  };

  const apply = () => {
    onApply(pad(raw, 24));

    onClose();
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="sm"
        fullWidth
        PaperProps={{ className: "book-dialog" }}
      >
        <DialogTitle className="book-dialog-title">
          <span>Leader</span>
          <IconButton size="small" onClick={onClose} aria-label="Close">
            <CloseOutlinedIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent className="book-dialog-body">
          <div className="book-dialog-template">
            <BookSelect
              value={selectedName}
              onChange={selectTemplate}
              placeholder="Leader Template"
              options={templates.map((item) => ({
                value: item.TName,
                label: item.TName,
              }))}
              width="100%"
              ariaLabel="Leader template"
            />
            <BookInput
              value={raw}
              onChange={(event) => setRaw(event.target.value)}
            />
          </div>

          <SectionHead>Template Details</SectionHead>
          <div className="book-dialog-rows">
            {LEADER_FIELDS.map((field) => {
              const code = chars(raw, field.pos, 1);

              const options = withCurrent(field.options, code);

              return (
                <div className="book-dialog-row" key={field.key}>
                  <span className="book-dialog-label">{field.label}</span>
                  <BookSelect
                    value={code}
                    onChange={(next) => updatePosition(field.pos, next)}
                    options={options}
                    width={235}
                    ariaLabel={field.label}
                  />
                  <BookInput
                    value={code.trim()}
                    onChange={(event) =>
                      updatePosition(field.pos, event.target.value)
                    }
                  />
                </div>
              );
            })}
          </div>
          {note ? <div className="book-dialog-note">{note}</div> : null}
        </DialogContent>
        <DialogActions className="book-dialog-actions">
          <Button
            variant="contained"
            className="book-dialog-button"
            onClick={apply}
          >
            Save
          </Button>
          <Button
            variant="contained"
            className="book-dialog-button"
            onClick={() => setSaveAsOpen(true)}
          >
            Save As
          </Button>
          <Button
            variant="contained"
            className="book-dialog-button"
            title={
              localSelected
                ? "Delete local template"
                : "Database templates are read-only"
            }
            onClick={() => {
              if (!localSelected) {
                setNote(
                  "This template is stored in the read-only SOUL database and cannot be deleted here.",
                );

                return;
              }

              onDeleteLocal(selectedName);

              const remaining = templates.filter(
                (item) => item.TName !== selectedName,
              );

              if (remaining[0]) {
                setSelectedName(remaining[0].TName);

                setRaw(pad(remaining[0].TValue, 24));
              }
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
      <SaveAsDialog
        open={saveAsOpen}
        title="Save Leader Template As"
        value={pad(raw, 24)}
        onClose={() => setSaveAsOpen(false)}
        onSave={(name, next) => {
          onSaveLocal(name, next);

          setSelectedName(name);
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Fixed field dialog                                                  */
/* ------------------------------------------------------------------ */

const FIXED_ROWS = [
  { start: 0, length: 6, label: "Date Entered [00-05]" },
  {
    start: 6,
    length: 1,
    label: "Type of date/Pub. status [06]",
    options: TYPE_OF_DATE,
  },
  { start: 7, length: 4, label: "Date 1 [07-10]" },
  { start: 11, length: 4, label: "Date 2 [11-14]" },
  { start: 15, length: 3, label: "Place of publication [15-17]" },
  {
    start: 18,
    length: 4,
    label: "Illustrations [18-21]",
    options: ILLUSTRATIONS,
    multi: true,
  },
  {
    start: 22,
    length: 1,
    label: "Target audience [22]",
    options: TARGET_AUDIENCE,
  },
  { start: 23, length: 1, label: "Form of item [23]", options: FORM_OF_ITEM },
  {
    start: 24,
    length: 4,
    label: "Nature of contents [24-27]",
    options: NATURE_OF_CONTENTS,
    multi: true,
  },
  {
    start: 28,
    length: 1,
    label: "Government publication [28]",
    options: GOV_PUBLICATION,
  },
  {
    start: 29,
    length: 1,
    label: "Conference publication [29]",
    options: CONFERENCE_PUBLICATION,
  },
  { start: 30, length: 1, label: "Festschrift [30]", options: YES_NO },
  { start: 31, length: 1, label: "Index [31]", options: YES_NO },
  { start: 32, length: 1, label: "Undefined [32]" },
  { start: 33, length: 1, label: "Literary form [33]", options: LITERARY_FORM },
  { start: 34, length: 1, label: "Biography [34]", options: BIOGRAPHY },
  { start: 35, length: 3, label: "Language [35-37]" },
  {
    start: 38,
    length: 1,
    label: "Modified record [38]",
    options: MODIFIED_RECORD,
  },
  {
    start: 39,
    length: 1,
    label: "Cataloging source [39]",
    options: CATALOGING_SOURCE,
  },
];

function FixedFieldDialog({
  open,
  onClose,
  value,
  templates,
  onApply,
  onSaveLocal,
  onDeleteLocal,
}) {
  const [raw, setRaw] = useState("");

  const [selectedName, setSelectedName] = useState("");

  const [saveAsOpen, setSaveAsOpen] = useState(false);

  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) return;
    setRaw(pad(value, 40));

    setNote("");

    const match = templates.find(
      (item) => clean(item.TValue).trimEnd() === clean(value).trimEnd(),
    );

    setSelectedName(match ? match.TName : "");
  }, [open, value, templates]);

  const currentTemplate = templates.find((item) => item.TName === selectedName);

  const localSelected = Boolean(currentTemplate?.local);

  const selectTemplate = (name) => {
    setSelectedName(name);

    const template = templates.find((item) => item.TName === name);

    if (template) setRaw(pad(template.TValue, 40));
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="sm"
        fullWidth
        PaperProps={{ className: "book-dialog" }}
      >
        <DialogTitle className="book-dialog-title">
          <span>Fixed Field</span>
          <IconButton size="small" onClick={onClose} aria-label="Close">
            <CloseOutlinedIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent className="book-dialog-body">
          <div className="book-dialog-template">
            <BookSelect
              value={selectedName}
              onChange={selectTemplate}
              placeholder="Fixed Field Template"
              options={templates.map((item) => ({
                value: item.TName,
                label: item.TName,
              }))}
              width="100%"
              ariaLabel="Fixed field template"
            />
            <BookInput
              value={raw}
              onChange={(event) => setRaw(event.target.value)}
            />
          </div>

          <SectionHead>Template Details</SectionHead>
          <div className="book-dialog-rows">
            {FIXED_ROWS.map((row) => (
              <div className="book-dialog-row" key={row.label}>
                <span className="book-dialog-label">{row.label}</span>
                {row.multi ? (
                  <div className="book-multi-codes">
                    {Array.from({ length: row.length }, (_, index) => {
                      const code = chars(raw, row.start + index, 1);

                      return (
                        <BookSelect
                          key={index}
                          value={code}
                          onChange={(next) =>
                            setRaw((current) =>
                              setChars(current, row.start + index, 1, next),
                            )
                          }
                          options={withCurrent(row.options, code)}
                          width={88}
                          ariaLabel={`${row.label} ${index + 1}`}
                        />
                      );
                    })}
                  </div>
                ) : row.options ? (
                  <BookSelect
                    value={chars(raw, row.start, 1)}
                    onChange={(next) =>
                      setRaw((current) => setChars(current, row.start, 1, next))
                    }
                    options={withCurrent(row.options, chars(raw, row.start, 1))}
                    width={235}
                    ariaLabel={row.label}
                  />
                ) : (
                  <BookInput
                    value={chars(raw, row.start, row.length).trimEnd()}
                    onChange={(event) =>
                      setRaw((current) =>
                        setChars(
                          current,
                          row.start,
                          row.length,
                          event.target.value,
                        ),
                      )
                    }
                  />
                )}

                {!row.multi ? (
                  <BookInput
                    value={chars(raw, row.start, row.length).trim()}
                    onChange={(event) =>
                      setRaw((current) =>
                        setChars(
                          current,
                          row.start,
                          row.length,
                          event.target.value,
                        ),
                      )
                    }
                  />
                ) : (
                  <span className="book-fixed-hint">
                    {chars(raw, row.start, row.length)}
                  </span>
                )}
              </div>
            ))}
          </div>
          {note ? <div className="book-dialog-note">{note}</div> : null}
        </DialogContent>
        <DialogActions className="book-dialog-actions">
          <Button
            variant="contained"
            className="book-dialog-button"
            onClick={() => {
              onApply(pad(raw, 40));

              onClose();
            }}
          >
            Save
          </Button>
          <Button
            variant="contained"
            className="book-dialog-button"
            onClick={() => setSaveAsOpen(true)}
          >
            Save As
          </Button>
          <Button
            variant="contained"
            className="book-dialog-button"
            title={
              localSelected
                ? "Delete local template"
                : "Database templates are read-only"
            }
            onClick={() => {
              if (!localSelected) {
                setNote(
                  "This template is stored in the read-only SOUL database and cannot be deleted here.",
                );

                return;
              }

              onDeleteLocal(selectedName);

              const remaining = templates.filter(
                (item) => item.TName !== selectedName,
              );

              if (remaining[0]) {
                setSelectedName(remaining[0].TName);

                setRaw(pad(remaining[0].TValue, 40));
              }
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
      <SaveAsDialog
        open={saveAsOpen}
        title="Save Fixed Field Template As"
        value={pad(raw, 40)}
        onClose={() => setSaveAsOpen(false)}
        onSave={(name, next) => {
          onSaveLocal(name, next);

          setSelectedName(name);
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Contributor / optional-entry configurations                         */
/* ------------------------------------------------------------------ */

const CONTRIBUTOR_TABS = [
  {
    key: "personal",
    label: "Personal Name(100)",
    tag: "100",
    addedTag: "700",
    ind1: PERSON_IND1,
  },
  {
    key: "corporate",
    label: "Corporate Name(110)",
    tag: "110",
    addedTag: "710",
    ind1: CORPORATE_IND1,
  },
  {
    key: "meeting",
    label: "Meeting Name(111)",
    tag: "111",
    addedTag: "711",
    ind1: MEETING_IND1,
  },
  {
    key: "uniform",
    label: "Uniform Name(130)",
    tag: "130",
    addedTag: "730",
    ind1: UNIFORM_IND1,
  },
];

function ContributorFields({ tab, entry, occurrence, entries, setEntries }) {
  const tag = entry?.tag || tab.tag;
  const ind = entry?.ind || "  ";

  const ind1 = ind[0] || " ";

  const ind2 = ind[1] || " ";

  const added = tag === tab.addedTag;
  const commit = (next) => setEntries(next);

  const setCode = (code, value) =>
    commit(setSubValue(entries, tag, code, occurrence, value));

  const setIndicator = (position, value) => {
    const current = pad(ind, 2);

    const next =
      position === 1
        ? value + current.slice(1, 2)
        : current.slice(0, 1) + value;
    commit(setEntryInd(entries, tag, occurrence, next));
  };

  return (
    <div className="book-contributor">
      {tab.key === "personal" ? (
        <div className="book-personal-grid">
          <span className="book-inline-label book-area-personal-name-label">
            Personal name(100/700)
          </span>
          <div className="book-grid-cell book-area-personal-ind1">
            <BookSelect
              value={ind1}
              onChange={(value) => setIndicator(1, value)}
              options={tab.ind1}
              placeholder="Type of personal name entry element"
              width="100%"
              ariaLabel="Type of personal name entry element"
            />
          </div>
          <div className="book-grid-cell book-area-personal-ind2">
            <BookSelect
              value={ind2}
              onChange={(value) => setIndicator(2, value)}
              options={ADDED_ENTRY_IND2}
              placeholder="Type of added entry/Thesaurus"
              width="100%"
              ariaLabel="Type of added entry"
            />
          </div>
          <FormControlLabel
            className="book-added-entry book-area-personal-added"
            control={
              <Checkbox
                size="small"
                checked={added}
                onChange={(event) =>
                  commit(
                    changeEntryTag(
                      entries,
                      tag,
                      occurrence,
                      event.target.checked ? tab.addedTag : tab.tag,
                    ),
                  )
                }
              />
            }
            label={<span className="book-small">Added Entry</span>}
          />

          <span className="book-inline-label book-area-personal-label-a">
            Personal name $a
          </span>
          <div className="book-grid-cell book-area-personal-a">
            <RepeatField
              label=""
              values={subValues(entry, "a")}
              onChange={(index, value) =>
                commit(setSubAt(entries, tag, "a", occurrence, index, value))
              }
              onAdd={() => commit(addSubValue(entries, tag, "a", occurrence))}
              onRemove={(index) =>
                commit(removeSubAt(entries, tag, "a", occurrence, index))
              }
              rounds={false}
            />
          </div>

          <span className="book-inline-label book-area-personal-label-d">
            Dates associated with a name $d
          </span>
          <div className="book-grid-cell book-area-personal-d">
            <RepeatField
              label=""
              values={subValues(entry, "d")}
              onChange={(index, value) =>
                commit(setSubAt(entries, tag, "d", occurrence, index, value))
              }
              onAdd={() => commit(addSubValue(entries, tag, "d", occurrence))}
              onRemove={(index) =>
                commit(removeSubAt(entries, tag, "d", occurrence, index))
              }
              rounds={false}
            />
          </div>

          <span className="book-inline-label book-area-personal-label-e">
            Relator term $e
          </span>
          <div className="book-grid-cell book-area-personal-e">
            <RepeatField
              label=""
              values={subValues(entry, "e")}
              onChange={(index, value) =>
                commit(setSubAt(entries, tag, "e", occurrence, index, value))
              }
              onAdd={() => commit(addSubValue(entries, tag, "e", occurrence))}
              onRemove={(index) =>
                commit(removeSubAt(entries, tag, "e", occurrence, index))
              }
              boxed
            />
          </div>

          <span className="book-inline-label book-area-personal-label-q">
            Fuller form of name $q
          </span>
          <div className="book-grid-cell book-area-personal-q">
            <RepeatField
              label=""
              values={subValues(entry, "q")}
              onChange={(index, value) =>
                commit(setSubAt(entries, tag, "q", occurrence, index, value))
              }
              onAdd={() => commit(addSubValue(entries, tag, "q", occurrence))}
              onRemove={(index) =>
                commit(removeSubAt(entries, tag, "q", occurrence, index))
              }
              rounds={false}
            />
          </div>

          <span className="book-rounds book-contributor-actions">
            <RoundButton
              kind="add"
              onClick={() => commit(addEntry(entries, tab.tag))}
              title="Add contributor"
            />
            <RoundButton
              kind="minus"
              onClick={() => commit(removeEntry(entries, tag, occurrence))}
              title="Remove contributor"
            />
          </span>
        </div>
      ) : (
        <>
          <div className="book-contributor-top">
            <div className="book-field">
              <span className="book-field-label">
                {tab.key === "corporate"
                  ? "Corporate name(110/710)"
                  : tab.key === "meeting"
                    ? "Meeting name(111/711)"
                    : "Uniform title(130/730)"}
              </span>
              <BookSelect
                value={ind1}
                onChange={(value) => setIndicator(1, value)}
                options={tab.ind1}
                placeholder="Type of entry element"
                width={200}
                ariaLabel="Type of entry element"
              />
            </div>
            <div className="book-field">
              <span className="book-field-label">
                Type of added entry/Thesaurus
              </span>
              <BookSelect
                value={ind2}
                onChange={(value) => setIndicator(2, value)}
                options={ADDED_ENTRY_IND2}
                placeholder="Type of added entry/Thesaurus"
                width={200}
                ariaLabel="Type of added entry"
              />
            </div>
            <FormControlLabel
              className="book-added-entry"
              control={
                <Checkbox
                  size="small"
                  checked={added}
                  onChange={(event) =>
                    commit(
                      changeEntryTag(
                        entries,
                        tag,
                        occurrence,
                        event.target.checked ? tab.addedTag : tab.tag,
                      ),
                    )
                  }
                />
              }
              label={<span className="book-small">Added Entry</span>}
            />
            <span className="book-rounds book-rounds-top">
              <RoundButton
                kind="add"
                onClick={() => commit(addEntry(entries, tab.tag))}
                title="Add contributor"
              />
              <RoundButton
                kind="minus"
                onClick={() => commit(removeEntry(entries, tag, occurrence))}
                title="Remove contributor"
              />
            </span>
          </div>

          {tab.key === "corporate" ? (
            <>
              <div className="book-grid-2">
                <RepeatField
                  label="Corporate name $a"
                  values={subValues(entry, "a")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "a", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "a", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "a", occurrence, index))
                  }
                />
                <RepeatField
                  label="Subordinate unit $b"
                  values={subValues(entry, "b")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "b", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "b", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "b", occurrence, index))
                  }
                  rounds={false}
                />
              </div>
              <div className="book-grid-2">
                <RepeatField
                  label="Relator term $e"
                  values={subValues(entry, "e")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "e", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "e", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "e", occurrence, index))
                  }
                />
                <RepeatField
                  label="Number of part $n"
                  values={subValues(entry, "n")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "n", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "n", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "n", occurrence, index))
                  }
                  rounds={false}
                />
              </div>
            </>
          ) : null}

          {tab.key === "meeting" ? (
            <>
              <div className="book-grid-2">
                <RepeatField
                  label="Meeting name $a"
                  values={subValues(entry, "a")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "a", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "a", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "a", occurrence, index))
                  }
                />
                <RepeatField
                  label="Subordinate unit $e"
                  values={subValues(entry, "e")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "e", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "e", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "e", occurrence, index))
                  }
                  rounds={false}
                />
              </div>
              <div className="book-grid-2">
                <RepeatField
                  label="Meeting location $c"
                  values={subValues(entry, "c")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "c", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "c", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "c", occurrence, index))
                  }
                  rounds={false}
                />
                <RepeatField
                  label="Date of meeting $d"
                  values={subValues(entry, "d")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "d", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "d", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "d", occurrence, index))
                  }
                  rounds={false}
                />
              </div>
              <div className="book-grid-2">
                <RepeatField
                  label="Title of work $t"
                  values={subValues(entry, "t")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "t", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "t", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "t", occurrence, index))
                  }
                  rounds={false}
                />
                <RepeatField
                  label="Date of work $f"
                  values={subValues(entry, "f")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "f", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "f", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "f", occurrence, index))
                  }
                  rounds={false}
                />
              </div>
            </>
          ) : null}

          {tab.key === "uniform" ? (
            <>
              <div className="book-grid-2">
                <RepeatField
                  label="Uniform name $a"
                  values={subValues(entry, "a")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "a", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "a", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "a", occurrence, index))
                  }
                />
                <RepeatField
                  label="Number of part $n"
                  values={subValues(entry, "n")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "n", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "n", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "n", occurrence, index))
                  }
                  rounds={false}
                />
              </div>
              <div className="book-grid-2">
                <RepeatField
                  label="Medium $h"
                  values={subValues(entry, "h")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "h", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "h", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "h", occurrence, index))
                  }
                  rounds={false}
                />
                <RepeatField
                  label="Date of work $f"
                  values={subValues(entry, "f")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "f", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "f", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "f", occurrence, index))
                  }
                  rounds={false}
                />
              </div>
              <div className="book-grid-2">
                <RepeatField
                  label="Form subheading $k"
                  values={subValues(entry, "k")}
                  onChange={(index, value) =>
                    commit(
                      setSubAt(entries, tag, "k", occurrence, index, value),
                    )
                  }
                  onAdd={() =>
                    commit(addSubValue(entries, tag, "k", occurrence))
                  }
                  onRemove={(index) =>
                    commit(removeSubAt(entries, tag, "k", occurrence, index))
                  }
                />
              </div>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

const SUBJECT_TABS = [
  {
    key: "600",
    label: "Personal Name(600)",
    tag: "600",
    ind1: PERSON_IND1,
    fields: [
      { code: "a", label: "Personal name $a" },
      { code: "d", label: "Dates associated $d" },
      { code: "e", label: "Relator term $e" },
      { code: "q", label: "Fuller form $q" },
    ],
  },
  {
    key: "653",
    label: "Uncontrolled Term(653)",
    tag: "653",
    ind1: [{ value: " ", label: "No information provided" }],
    fields: [{ code: "a", label: "Uncontrolled term $a" }],
  },
  {
    key: "610",
    label: "Corporate Name(610)",
    tag: "610",
    ind1: CORPORATE_IND1,
    fields: [
      { code: "a", label: "Corporate name $a" },
      { code: "b", label: "Subordinate unit $b" },
      { code: "e", label: "Relator term $e" },
    ],
  },
  {
    key: "611",
    label: "Meeting Name(611)",
    tag: "611",
    ind1: MEETING_IND1,
    fields: [
      { code: "a", label: "Meeting name $a" },
      { code: "e", label: "Subordinate unit $e" },
      { code: "c", label: "Meeting location $c" },
      { code: "d", label: "Date of meeting $d" },
    ],
  },
  {
    key: "630",
    label: "Uniform Title(630)",
    tag: "630",
    ind1: UNIFORM_IND1,
    fields: [
      { code: "a", label: "Uniform title $a" },
      { code: "h", label: "Medium $h" },
      { code: "f", label: "Date of work $f" },
    ],
  },
  {
    key: "648",
    label: "Chronological Term(648)",
    tag: "648",
    ind1: [{ value: " ", label: "No information provided" }],
    fields: [{ code: "a", label: "Chronological term $a" }],
  },
  {
    key: "650",
    label: "Topical Term(650)",
    tag: "650",
    ind1: [{ value: " ", label: "No information provided" }],
    fields: [{ code: "a", label: "Topical term $a" }],
  },
  {
    key: "651",
    label: "Geographic Name(651)",
    tag: "651",
    ind1: [{ value: " ", label: "No information provided" }],
    fields: [{ code: "a", label: "Geographic name $a" }],
  },
  {
    key: "654",
    label: "Faceted Topical Term(654)",
    tag: "654",
    ind1: [{ value: " ", label: "No information provided" }],
    fields: [{ code: "a", label: "Faceted topical term $a" }],
  },
];

const NOTE_TABS = [
  {
    key: "500",
    label: "General(500)",
    tag: "500",
    code: "a",
    fieldLabel: "General note $a",
  },
  {
    key: "505",
    label: "Formatted Contents(505)",
    tag: "505",
    code: "a",
    fieldLabel: "Formatted contents note $a",
  },
  {
    key: "504",
    label: "Bibliographic(504)",
    tag: "504",
    code: "a",
    fieldLabel: "Bibliography note $a",
  },
  {
    key: "501",
    label: "With(501)",
    tag: "501",
    code: "a",
    fieldLabel: "With note $a",
  },
  {
    key: "510",
    label: "Citation/Ref.(510)",
    tag: "510",
    code: "a",
    fieldLabel: "Citation/reference note $a",
  },
  {
    key: "546",
    label: "Language(546)",
    tag: "546",
    code: "a",
    fieldLabel: "Language note $a",
  },
  {
    key: "525",
    label: "Supplement(525)",
    tag: "525",
    code: "a",
    fieldLabel: "Supplement note $a",
  },
];

/* ------------------------------------------------------------------ */
/* Main book editor                                                    */
/* ------------------------------------------------------------------ */

function blankCopy(material) {
  return {
    uid: uid("copy"),
    accNo: "",
    copyNo: "",
    ind1: " ",
    ind2: " ",
    collection: "",
    location: "",
    shelving: "",
    codedLocation: "",
    callNo: "",
    bookNo: "",
    status: "AV",
    material: material || "010",
    price: "",
    currency: "INR",
    dateAcquired: new Date().toISOString().slice(0, 10),
    supplier: "",
    invoiceNo: "",
    invoiceDate: "",
    budget: "",
    department: "",
    deptAccn: "",
    issueRestricted: "N",
    saved: false,
  };
}

function copyFromRow(row, index, defaultMaterial) {
  const ind = pad(clean(row.Ind), 2);

  return {
    uid: uid("copy"),
    accNo: clean(row.acc_no || row.p852),
    copyNo: clean(row.t852) || String(index + 1),
    ind1: ind[0] || " ",
    ind2: ind[1] || " ",
    collection: clean(row.b852),
    location: clean(row.a852),
    shelving: clean(row.c852),
    codedLocation: clean(row.f852),
    callNo: clean(row.k852),
    bookNo: clean(row.m852),
    status: clean(row.Status) || "AV",
    material: clean(row.Material) || defaultMaterial,
    price: clean(row.Price),
    currency: clean(row.Currency),
    dateAcquired: clean(row.DateofAcq).slice(0, 10),
    supplier: clean(row.Supplier),
    invoiceNo: clean(row.InvoiceNo),
    invoiceDate: clean(row.InvoiceDate).slice(0, 10),
    budget: clean(row.Budget),
    department: clean(row.Department),
    deptAccn: clean(row.DeptAccn),
    issueRestricted: clean(row.IssueRestricted) || "N",
    saved: true,
  };
}

function copyPayload(copy) {
  return {
    accNo: copy.accNo,
    ind1: copy.ind1,
    ind2: copy.ind2,
    copyNo: copy.copyNo,
    collection: copy.collection,
    location: copy.location,
    shelving: copy.shelving,
    codedLocation: copy.codedLocation,
    callNo: copy.callNo,
    bookNo: copy.bookNo,
    status: copy.status,
    material: copy.material,
    price: priceNumber(copy.price),
    currency: copy.currency,
    dateAcquired: copy.dateAcquired,
    supplier: copy.supplier,
    invoiceNo: copy.invoiceNo,
    invoiceDate: copy.invoiceDate,
    budget: copy.budget,
    department: copy.department,
    deptAccn: copy.deptAccn,
    issueRestricted: copy.issueRestricted,
  };
}

const BookCopyRow = React.memo(function BookCopyRow({
  copy,
  index,
  focused,
  canRemove,
  options,
  onUpdate,
  onChecked,
  onRemove,
  onCurrency,
}) {
  return (
    <div className={`book-copy${focused ? " is-focus" : ""}`}>
      <div className="book-copy-grid">
        <div className="book-loc-pair loc-copy">
          <span className="book-inline-label">Copy No $t</span>
          <div className="book-copy-no">{copy.copyNo || index + 1}</div>
        </div>
        <div className="book-loc-single loc-scheme">
          <CopySelect
            value={copy.ind1}
            onChange={onUpdate(index, "ind1")}
            options={SHELVING_SCHEME}
            placeholder="Shelving scheme"
            width="100%"
            ariaLabel="Shelving scheme"
          />
        </div>
        <div className="book-loc-single loc-order">
          <CopySelect
            value={copy.ind2}
            onChange={onUpdate(index, "ind2")}
            options={SHELVING_ORDER}
            placeholder="Shelving order"
            width="100%"
            ariaLabel="Shelving order"
          />
        </div>
        <span className="loc-minus">
          <RoundButton
            kind="minus"
            title="Remove this copy"
            disabled={!canRemove}
            onClick={() => onRemove(copy.uid)}
          />
        </span>

        <div className="book-loc-pair loc-acc">
          <span className="book-inline-label">Accession No $p</span>
          <CopyInput value={copy.accNo} onChange={onUpdate(index, "accNo")} />
        </div>
        <div className="book-loc-pair loc-coll">
          <span className="book-inline-label">Collect. Type $b</span>
          <CopySelect
            value={copy.collection}
            onChange={onUpdate(index, "collection")}
            options={withCurrent(options.collection, copy.collection)}
            placeholder=""
            width="100%"
          />
        </div>
        <div className="book-loc-pair loc-coded">
          <span className="book-inline-label">Coded Location $f</span>
          <CopySelect
            value={copy.codedLocation}
            onChange={onUpdate(index, "codedLocation")}
            options={withCurrent(options.codedLocation, copy.codedLocation)}
            placeholder=""
            width="100%"
          />
        </div>
        <div className="book-loc-pair loc-dept">
          <span className="book-inline-label">Department</span>
          <CopySelect
            value={copy.department}
            onChange={onUpdate(index, "department")}
            options={withCurrent(options.department, copy.department)}
            placeholder=""
            width="100%"
          />
        </div>
        <div className="book-loc-pair loc-supp">
          <span className="book-inline-label">Supplier</span>
          <CopySelect
            value={copy.supplier}
            onChange={onUpdate(index, "supplier")}
            options={withCurrent(options.supplier, copy.supplier)}
            placeholder=""
            width="100%"
          />
        </div>

        <div className="book-loc-pair loc-mat">
          <span className="book-inline-label">Material</span>
          <CopySelect
            value={copy.material}
            onChange={onUpdate(index, "material")}
            options={withCurrent(options.material, copy.material)}
            placeholder=""
            width="100%"
          />
        </div>
        <div className="book-loc-pair loc-class">
          <span className="book-inline-label">Class No. $k</span>
          <CopyInput value={copy.callNo} onChange={onUpdate(index, "callNo")} />
        </div>
        <div className="book-loc-pair loc-loc">
          <span className="book-inline-label">Location $a</span>
          <CopyInput
            value={copy.location}
            onChange={onUpdate(index, "location")}
          />
        </div>
        <div className="book-loc-pair loc-budget">
          <span className="book-inline-label">Budget</span>
          <CopySelect
            value={copy.budget}
            onChange={onUpdate(index, "budget")}
            options={withCurrent(options.budget, copy.budget)}
            placeholder=""
            width="100%"
          />
        </div>
        <div className="book-loc-pair loc-inv">
          <span className="book-inline-label">Invoice No.</span>
          <CopyInput
            value={copy.invoiceNo}
            onChange={onUpdate(index, "invoiceNo")}
          />
        </div>

        <div className="book-loc-pair loc-status">
          <span className="book-inline-label">Status</span>
          <CopySelect
            value={copy.status}
            onChange={onUpdate(index, "status")}
            options={withCurrent(options.status, copy.status)}
            placeholder=""
            width="100%"
          />
        </div>
        <div className="book-loc-pair loc-book">
          <span className="book-inline-label">Book No. $m</span>
          <CopyInput value={copy.bookNo} onChange={onUpdate(index, "bookNo")} />
        </div>
        <div className="book-loc-pair loc-shelf">
          <span className="book-inline-label">Shelving Location $c</span>
          <CopyInput
            value={copy.shelving}
            onChange={onUpdate(index, "shelving")}
          />
        </div>
        <div className="book-loc-pair loc-curr">
          <span className="book-inline-label">Currency</span>
          <CopySelect
            value={copy.currency}
            onChange={onUpdate(index, "currency")}
            options={withCurrent(options.currency, copy.currency)}
            placeholder=""
            width="100%"
          />
        </div>
        <div className="book-loc-pair loc-invdt">
          <span className="book-inline-label">Invoice Dt.</span>
          <CopyInput
            type="date"
            value={copy.invoiceDate}
            onChange={onUpdate(index, "invoiceDate")}
          />
        </div>

        <div className="book-loc-pair loc-issue">
          <span className="book-inline-label">Issue Restricted</span>
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <Checkbox
                size="small"
                checked={copy.issueRestricted === "Y"}
                onChange={(event) => onChecked(index, event.target.checked)}
              />
            }
            label=""
          />
        </div>
        <div className="book-loc-pair loc-price">
          <span className="book-inline-label">Price</span>
          <div className="book-price-cell">
            <CurrencyPriceInput
              value={copy.price}
              onChange={onUpdate(index, "price")}
              onCurrency={(entry) => onCurrency(index, entry)}
              hideLabel
            />
          </div>
        </div>
        <div className="book-loc-pair loc-acq">
          <span className="book-inline-label">Date of Acq</span>
          <CopyInput
            type="date"
            value={copy.dateAcquired}
            onChange={onUpdate(index, "dateAcquired")}
          />
        </div>
      </div>
    </div>
  );
});

export function BookEditor({
  defaultMaterial = "010",
  modeLabel = "Book",
  initialRecId = null,
  onSaved,
}) {
  const [recId, setRecId] = useState(null);

  const [mode, setMode] = useState("new");

  const [entries, setEntries] = useState([]);

  const [copies, setCopies] = useState([blankCopy(defaultMaterial)]);

  const [masters, setMasters] = useState({});

  const [loading, setLoading] = useState(false);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [lookup, setLookup] = useState("");

  const [focusAcc, setFocusAcc] = useState("");

  const [activeTab, setActiveTab] = useState("main");

  const [contributorTab, setContributorTab] = useState("personal");

  const [subjectTab, setSubjectTab] = useState("600");

  const [noteTab, setNoteTab] = useState("500");

  const [leaderOpen, setLeaderOpen] = useState(false);

  const [fixedOpen, setFixedOpen] = useState(false);

  const [editDialogOpen, setEditDialogOpen] = useState(false);

  const [multiSeries, setMultiSeries] = useState(false);

  const [rangeMode, setRangeMode] = useState(false);

  const [rangeFrom, setRangeFrom] = useState("");

  const [rangeTo, setRangeTo] = useState("");

  const [attachment, setAttachment] = useState("");

  const [localLeaders, setLocalLeaders] = useState(() =>
    readLocal("soul.book.leaderTemplates").map((item) => ({
      ...item,
      local: true,
    })),
  );

  const [localFixed, setLocalFixed] = useState(() =>
    readLocal("soul.book.fixedTemplates").map((item) => ({
      ...item,
      local: true,
    })),
  );

  const fileRef = useRef(null);

  const loadToken = useRef(0);

  const materialOptions = useMemo(() => {
    const rows = masters.materials?.length
      ? masters.materials
      : FALLBACK_MATERIALS;
    return rows.map((row) => ({
      value: clean(row.Code),
      label: clean(row.Description),
    }));
  }, [masters.materials]);

  const statusOptions = useMemo(() => {
    const rows = masters.statuses?.length
      ? masters.statuses
      : FALLBACK_STATUSES;
    return rows.map((row) => ({
      value: clean(row.bk_issue_stat),
      label: clean(row.status_dscr),
    }));
  }, [masters.statuses]);

  const collectionOptions = useMemo(() => {
    const rows = masters.collections?.length
      ? masters.collections
      : FALLBACK_COLLECTIONS;
    return rows.map((row) => ({
      value: clean(row.cid),
      label: clean(row.collection_type),
    }));
  }, [masters.collections]);

  const languageOptions = useMemo(() => {
    const rows = masters.languages?.length
      ? masters.languages
      : FALLBACK_LANGUAGES;
    return rows.map((row) => ({
      value: clean(row.BibLanguage),
      label: clean(row.BibLanguage),
    }));
  }, [masters.languages]);

  const countryOptions = useMemo(() => {
    const rows = masters.countries?.length
      ? masters.countries
      : FALLBACK_COUNTRIES;
    return rows.map((row) => ({
      value: clean(row.Country),
      label: clean(row.Country),
    }));
  }, [masters.countries]);

  const departmentOptions = useMemo(
    () =>
      (masters.departments || []).map((row) => ({
        value: clean(row.Fclty_dept_cd),
        label: clean(row.Fclty_dept_dscr),
      })),
    [masters.departments],
  );

  const supplierOptions = useMemo(
    () =>
      (masters.suppliers || []).map((row) => ({
        value: clean(row.a_s_cd),
        label: clean(row.a_s_name),
      })),
    [masters.suppliers],
  );

  const budgetOptions = useMemo(
    () =>
      (masters.budgets || []).map((row) => ({
        value: clean(row.budget_code),
        label: clean(row.short_desc),
      })),
    [masters.budgets],
  );

  const currencyOptions = useMemo(
    () =>
      (masters.currencies || []).map((row) => ({
        value: clean(row.a_c_cd),
        label: clean(row.a_c_nm),
      })),
    [masters.currencies],
  );

  const codedLocationOptions = useMemo(
    () =>
      (masters.codedLocations || []).map((row) => ({
        value: clean(row.lib_cd),
        label: clean(row.lib_nm),
      })),
    [masters.codedLocations],
  );

  const leaderOptions = useMemo(() => {
    const dbRows = (masters.leaders || []).map((row) => ({
      TName: clean(row.TName),
      TValue: clean(row.TValue),
      local: false,
    }));

    return [...dbRows, ...localLeaders];
  }, [masters.leaders, localLeaders]);

  const fixedOptions = useMemo(() => {
    const dbRows = (masters.fixedFields || [])

      .filter((row) => clean(row.TPOFMTRL) === "BK")

      .map((row) => ({
        TName: clean(row.TName),
        TValue: clean(row.TValue),
        material: clean(row.TPOFMTRL),
        local: false,
      }));

    return [...dbRows, ...localFixed.filter((row) => row.material === "BK")];
  }, [masters.fixedFields, localFixed]);

  const preferredLeader = useMemo(() => {
    if (modeLabel === "Thesis") {
      return (
        leaderOptions.find((item) => item.TName === "Theses")?.TValue ||
        leaderOptions[0]?.TValue ||
        ""
      );
    }

    return (
      leaderOptions.find((item) => item.TName === "Book")?.TValue ||
      leaderOptions[0]?.TValue ||
      ""
    );
  }, [leaderOptions, modeLabel]);

  const preferredFixed = useMemo(() => {
    const wanted = modeLabel === "Thesis" ? "Theses" : "Books";

    return (
      fixedOptions.find((item) => item.TName === wanted)?.TValue ||
      fixedOptions[0]?.TValue ||
      ""
    );
  }, [fixedOptions, modeLabel]);

  const leaderValue = getRawValue(entries, "000");

  const fixedValue = getRawValue(entries, "008");

  const load = async (reference) => {
    const raw = clean(reference).trim();

    if (!raw) return;
    const token = ++loadToken.current;
    setLoading(true);

    setError("");

    setSuccess("");

    try {
      // A single request resolves RecID or accession number and returns the
      // record with its copies, saving two round trips on a slow network.
      const data = await api.catalogLookup(raw);

      const resolvedId = raw;
      const accessionNo = data.accessionNo || "";

      if (token !== loadToken.current) return;
      const finalId = Number(data.recId ?? resolvedId);

      const copyRows = (data.copies || []).map((row, index) =>
        copyFromRow(row, index, defaultMaterial),
      );

      const loadedEntries = entriesFromFields(data.fields);

      setRecId(finalId);

      setMode("edit");

      setEntries(loadedEntries);

      setCopies(copyRows.length ? copyRows : [blankCopy(defaultMaterial)]);

      setLookup("");

      setActiveTab("main");

      setMultiSeries(
        Boolean(loadedEntries.find((entry) => entry.tag === "490")),
      );

      setFocusAcc(accessionNo);

      const attachmentEntry = firstEntry(loadedEntries, "856");

      setAttachment(subValue(attachmentEntry, "u"));

      if (accessionNo)
        setSuccess(`Loaded record ${finalId} from accession ${accessionNo}.`);
    } catch (err) {
      if (token !== loadToken.current) return;
      setError(err.message);
    } finally {
      if (token === loadToken.current) setLoading(false);
    }
  };

  const startNew = async () => {
    setLoading(true);

    setError("");

    setSuccess("");

    try {
      const data = await api.catalogNextId();

      setRecId(data.recId);

      setMode("new");

      setEntries([
        {
          uid: uid("tag"),
          tag: "000",
          ind: "",
          tagSrNo: 1,
          subs: [
            {
              uid: uid("sub"),
              code: "",
              srNo: 1,
              value: pad(preferredLeader, 24),
            },
          ],
        },
        {
          uid: uid("tag"),
          tag: "008",
          ind: "",
          tagSrNo: 2,
          subs: [
            {
              uid: uid("sub"),
              code: "",
              srNo: 1,
              value: pad(preferredFixed, 40),
            },
          ],
        },
      ]);

      setCopies([blankCopy(defaultMaterial)]);

      setActiveTab("main");

      setMultiSeries(false);

      setAttachment("");

      setLookup("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Close the record that was just saved: back to a clean, empty title form.
  const closeRecord = (message = "") => {
    loadToken.current += 1;

    setRecId(null);

    setMode("new");

    setEntries([]);

    setCopies([blankCopy(defaultMaterial)]);

    setActiveTab("main");

    setMultiSeries(false);

    setAttachment("");

    setLookup("");

    setFocusAcc("");

    setRangeMode(false);

    setRangeFrom("");

    setRangeTo("");

    setError("");

    setSuccess(message);
  };

  useEffect(() => {
    api
      .catalogMasters()

      .then((data) => setMasters(data || {}))

      .catch(() => setMasters({}));
  }, []);

  useEffect(() => {
    if (initialRecId) load(initialRecId);
    else startNew();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRecId, defaultMaterial]);

  useEffect(() => {
    if (!entries.length && (preferredLeader.trim() || preferredFixed.trim())) {
      setEntries((current) => {
        if (current.length) return current;
        const next = [...current];

        if (preferredLeader.trim()) {
          next.push({
            uid: uid("tag"),
            tag: "000",
            ind: "",
            tagSrNo: 1,
            subs: [
              {
                uid: uid("sub"),
                code: "",
                srNo: 1,
                value: pad(preferredLeader, 24),
              },
            ],
          });
        }

        if (preferredFixed) {
          next.push({
            uid: uid("tag"),
            tag: "008",
            ind: "",
            tagSrNo: 2,
            subs: [
              {
                uid: uid("sub"),
                code: "",
                srNo: 1,
                value: pad(preferredFixed, 40),
              },
            ],
          });
        }

        return next;
      });
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferredLeader, preferredFixed]);

  useEffect(() => {
    if (mode !== "new") return;
    setEntries((current) => {
      let next = current;
      if (!getRawValue(current, "000").trim() && preferredLeader.trim()) {
        next = setRawValue(next, "000", pad(preferredLeader, 24));
      }

      if (!getRawValue(current, "008").trim() && preferredFixed.trim()) {
        next = setRawValue(next, "008", pad(preferredFixed, 40));
      }

      return next;
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferredLeader, preferredFixed]);

  const navigate = async (direction) => {
    setError("");

    try {
      const data = await api.catalogNav({ rec_id: recId || 0, direction });

      if (!data.recId) {
        setError("No further record exists in that direction.");

        return;
      }

      await load(data.recId);
    } catch (err) {
      setError(err.message);
    }
  };

  const save = async () => {
    setError("");

    setSuccess("");

    const title = subValue(firstEntry(entries, "245"), "a");

    if (!title.trim()) {
      setError("Please enter the title in MARC 245 $a.");

      return;
    }

    const usableCopies = copies.filter((copy) => clean(copy.accNo).trim());

    setBusy(true);

    try {
      const payload = { fields: flattenEntries(entries) };

      if (usableCopies[0]) payload.copy = copyPayload(usableCopies[0]);

      let savedId = recId;
      if (mode === "new") {
        const data = await api.createRecord(payload);

        savedId = Number(data.recId ?? data.RecID);

        setRecId(savedId);

        setMode("edit");
      } else {
        await api.updateRecord(recId, payload);
      }

      for (let index = 1; index < usableCopies.length; index += 1) {
        await api.createAccession({
          recId: savedId,
          ...copyPayload(usableCopies[index]),
        });
      }

      closeRecord(
        `Record ${savedId} saved successfully. The record is closed.`,
      );

      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const setField = (tag, code) => (event) => {
    setEntries((current) =>
      setSubValue(current, tag, code, 0, event.target.value),
    );
  };

  const valuesFor = (tag, code) => subValues(firstEntry(entries, tag), code);

  const setValueAt = (tag, code) => (index, value) =>
    setEntries((current) => setSubAt(current, tag, code, 0, index, value));

  const addValue = (tag, code) => () =>
    setEntries((current) => addSubValue(current, tag, code, 0));

  const removeValue = (tag, code) => (index) =>
    setEntries((current) => removeSubAt(current, tag, code, 0, index));

  const contributorEntries = (tab) => {
    const list = entries.filter(
      (entry) => entry.tag === tab.tag || entry.tag === tab.addedTag,
    );

    return list.length ? list.sort((a, b) => a.tagSrNo - b.tagSrNo) : [null];
  };

  const subjectConfig =
    SUBJECT_TABS.find((item) => item.key === subjectTab) || SUBJECT_TABS[0];

  const noteConfig =
    NOTE_TABS.find((item) => item.key === noteTab) || NOTE_TABS[0];

  const renderSubjectPanel = () => {
    const list = entriesOf(entries, subjectConfig.tag);

    const rows = list.length ? list : [null];

    return rows.map((entry, occurrence) => (
      <div className="book-subject" key={entry?.uid || `subject-${occurrence}`}>
        <div className="book-subject-top">
          <div className="book-field">
            <span className="book-field-label">Type of entry element</span>
            <BookSelect
              value={(entry?.ind || " ")[0] || " "}
              onChange={(value) =>
                setEntries((current) =>
                  setEntryInd(
                    current,
                    subjectConfig.tag,
                    occurrence,
                    value + pad(entry?.ind || " ", 2).slice(1, 2),
                  ),
                )
              }
              options={subjectConfig.ind1}
              placeholder="Type of entry element"
              width={190}
            />
          </div>
          <span className="book-rounds book-rounds-top">
            <RoundButton
              kind="add"
              onClick={() =>
                setEntries((current) =>
                  addEntry(current, subjectConfig.tag, "  "),
                )
              }
            />
            <RoundButton
              kind="minus"
              onClick={() =>
                setEntries((current) =>
                  removeEntry(current, subjectConfig.tag, occurrence),
                )
              }
            />
          </span>
        </div>
        <div className="book-grid-2">
          {subjectConfig.fields.map((field) => (
            <RepeatField
              key={field.code}
              label={field.label}
              values={subValues(entry, field.code)}
              onChange={(index, value) =>
                setEntries((current) =>
                  setSubAt(
                    current,
                    subjectConfig.tag,
                    field.code,
                    occurrence,
                    index,
                    value,
                  ),
                )
              }
              onAdd={() =>
                setEntries((current) =>
                  addSubValue(
                    current,
                    subjectConfig.tag,
                    field.code,
                    occurrence,
                  ),
                )
              }
              onRemove={(index) =>
                setEntries((current) =>
                  removeSubAt(
                    current,
                    subjectConfig.tag,
                    field.code,
                    occurrence,
                    index,
                  ),
                )
              }
            />
          ))}
        </div>
      </div>
    ));
  };

  const renderNotePanel = () => {
    const list = entriesOf(entries, noteConfig.tag);

    const rows = list.length ? list : [null];

    return rows.map((entry, occurrence) => (
      <div className="book-subject" key={entry?.uid || `note-${occurrence}`}>
        <div className="book-subject-top">
          <RepeatField
            label={noteConfig.fieldLabel}
            values={subValues(entry, noteConfig.code)}
            onChange={(index, value) =>
              setEntries((current) =>
                setSubAt(
                  current,
                  noteConfig.tag,
                  noteConfig.code,
                  occurrence,
                  index,
                  value,
                ),
              )
            }
            onAdd={() =>
              setEntries((current) =>
                addSubValue(
                  current,
                  noteConfig.tag,
                  noteConfig.code,
                  occurrence,
                ),
              )
            }
            onRemove={(index) =>
              setEntries((current) =>
                removeSubAt(
                  current,
                  noteConfig.tag,
                  noteConfig.code,
                  occurrence,
                  index,
                ),
              )
            }
          />
          <span className="book-rounds book-rounds-top">
            <RoundButton
              kind="add"
              onClick={() =>
                setEntries((current) => addEntry(current, noteConfig.tag))
              }
            />
            <RoundButton
              kind="minus"
              onClick={() =>
                setEntries((current) =>
                  removeEntry(current, noteConfig.tag, occurrence),
                )
              }
            />
          </span>
        </div>
      </div>
    ));
  };

  const addRangeCopies = () => {
    const start = Number(rangeFrom);

    const end = Number(rangeTo);

    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
      setError("Please enter a valid accession range.");

      return;
    }

    if (end - start > 500) {
      setError("The accession range cannot exceed 500 copies.");

      return;
    }

    const template = copies[copies.length - 1] || blankCopy(defaultMaterial);

    const additions = [];

    for (let number = start; number <= end; number += 1) {
      additions.push({
        ...template,
        uid: uid("copy"),
        accNo: String(number),
        copyNo: "",
        saved: false,
      });
    }

    setCopies((current) => [...current, ...additions]);

    setRangeMode(false);

    setRangeFrom("");

    setRangeTo("");
  };

  const setCopyValue = useCallback((index, key, value) => {
    setCopies((current) =>
      current.map((copy, copyIndex) =>
        copyIndex === index ? { ...copy, [key]: value } : copy,
      ),
    );
  }, []);

  const updateCopy = useCallback(
    (index, key) => (event) => {
      const value = event && event.target ? event.target.value : event;
      setCopyValue(index, key, value);
    },
    [setCopyValue],
  );

  const setCopyChecked = useCallback(
    (index, checked) => {
      setCopyValue(index, "issueRestricted", checked ? "Y" : "N");
    },
    [setCopyValue],
  );

  const removeCopy = useCallback((uid) => {
    setCopies((current) =>
      current.length > 1 ? current.filter((item) => item.uid !== uid) : current,
    );
  }, []);

  // Picking a currency symbol also selects the matching currency master record,
  // so the symbol survives a save/reload of the accession copy.
  const applyCurrencySymbol = useCallback(
    (index, entry) => {
      if (!entry) return;
      const wanted = entry;
      setCopies((current) =>
        current.map((copy, copyIndex) => {
          if (copyIndex !== index) return copy;
          if (!wanted) return copy;
          const option =
            currencyOptions.find(
              (item) => clean(item.value).toUpperCase() === wanted.code,
            ) ||
            currencyOptions.find((item) =>
              clean(item.label)
                .toLowerCase()
                .includes(wanted.name.toLowerCase()),
            );

          return option ? { ...copy, currency: option.value } : copy;
        }),
      );
    },
    [currencyOptions],
  );

  const copyOptions = useMemo(
    () => ({
      material: materialOptions,
      status: statusOptions,
      collection: collectionOptions,
      codedLocation: codedLocationOptions,
      department: departmentOptions,
      supplier: supplierOptions,
      budget: budgetOptions,
      currency: currencyOptions,
    }),
    [
      materialOptions,
      statusOptions,
      collectionOptions,
      codedLocationOptions,
      departmentOptions,
      supplierOptions,
      budgetOptions,
      currencyOptions,
    ],
  );

  const lastAccNo =
    clean(masters.lastAccession) ||
    (copies.length ? copies[copies.length - 1].accNo : "");

  const topTabs = (
    <div className="book-top-tabs">
      <button
        type="button"
        className={`book-top-tab${activeTab === "main" ? " is-active" : ""}`}
        onClick={() => setActiveTab("main")}
      >
        Main Entry
      </button>
      <button
        type="button"
        className={`book-top-tab${activeTab === "optional" ? " is-active" : ""}`}
        onClick={() => setActiveTab("optional")}
      >
        Optional Entry
      </button>
    </div>
  );

  const leaderTemplateName =
    leaderOptions.find((item) => clean(item.TValue) === leaderValue.trimEnd())
      ?.TName ||
    leaderOptions.find((item) => clean(item.TValue) === leaderValue)?.TName ||
    "";

  const fixedTemplateName =
    fixedOptions.find((item) => clean(item.TValue) === fixedValue.trimEnd())
      ?.TName ||
    fixedOptions.find((item) => clean(item.TValue) === fixedValue)?.TName ||
    "";

  return (
    <Box className="book-page">
      <div className="book-page-title-row">
        <div className="book-page-title">
          Catalogue -&gt; Cataloguing Process -&gt; Data Operation -&gt;{" "}
          {modeLabel} Bibliographic Details (Predefined)
        </div>
        <div className="book-lookup">
          <TextField
            size="small"
            placeholder="Record ID / Acc. No"
            value={lookup}
            onChange={(event) => setLookup(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") load(lookup || recId);
            }}
            InputProps={{
              startAdornment: (
                <SearchOutlinedIcon
                  sx={{ fontSize: 16, mr: 0.5, color: "text.secondary" }}
                />
              ),
            }}
            sx={{ width: 180 }}
          />
          <Button
            size="small"
            variant="contained"
            onClick={() => load(lookup || recId)}
            disabled={loading}
            sx={{ minWidth: 64, height: 36, borderRadius: "8px" }}
          >
            Open
          </Button>
        </div>
      </div>

      {topTabs}

      <ErrorAlert error={error} />
      <SuccessAlert message={success} onClose={() => setSuccess("")} />

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", p: 6 }}>
          <CircularProgress size={28} />
        </Box>
      ) : (
        <div className="book-sheet">
          {activeTab === "main" ? (
            <>
              <div className="book-template-row">
                <span className="book-template-label">Leader</span>
                <BookSelect
                  value={leaderTemplateName}
                  onChange={(name) => {
                    const template = leaderOptions.find(
                      (item) => item.TName === name,
                    );

                    if (template)
                      setEntries((current) =>
                        setRawValue(current, "000", pad(template.TValue, 24)),
                      );
                  }}
                  options={leaderOptions.map((item) => ({
                    value: item.TName,
                    label: item.TName,
                  }))}
                  placeholder="Leader Template"
                  width="100%"
                />
                <BookInput
                  value={leaderValue.trimEnd()}
                  onChange={(event) =>
                    setEntries((current) =>
                      setRawValue(current, "000", event.target.value),
                    )
                  }
                  readOnly
                />
                <Button
                  variant="contained"
                  className="book-modify"
                  onClick={() => setLeaderOpen(true)}
                >
                  Modify
                </Button>

                <span className="book-template-label">Fixed Field (006/8)</span>
                <BookSelect
                  value={fixedTemplateName}
                  onChange={(name) => {
                    const template = fixedOptions.find(
                      (item) => item.TName === name,
                    );

                    if (template)
                      setEntries((current) =>
                        setRawValue(current, "008", pad(template.TValue, 40)),
                      );
                  }}
                  options={fixedOptions.map((item) => ({
                    value: item.TName,
                    label: item.TName,
                  }))}
                  placeholder="Fixed Field Template"
                  width="100%"
                />
                <BookInput
                  value={fixedValue.trim()}
                  onChange={(event) =>
                    setEntries((current) =>
                      setRawValue(current, "008", event.target.value),
                    )
                  }
                  readOnly
                />
                <Button
                  variant="contained"
                  className="book-modify"
                  onClick={() => setFixedOpen(true)}
                >
                  Modify
                </Button>
              </div>

              {/* Title / Edition */}

              <SectionHead split>
                <span>Title Statement (245)</span>
                <span>Edition Statement (250)</span>
              </SectionHead>
              <div className="book-statement">
                <div className="book-statement-main">
                  <div className="book-title-grid">
                    <div className="book-grid-cell book-area-ind1">
                      <BookSelect
                        value={
                          (firstEntry(entries, "245")?.ind || " ")[0] || " "
                        }
                        onChange={(value) => {
                          const current = pad(
                            firstEntry(entries, "245")?.ind || " ",
                            2,
                          );

                          setEntries((list) =>
                            setEntryInd(
                              list,
                              "245",
                              0,
                              value + current.slice(1, 2),
                            ),
                          );
                        }}
                        options={TITLE_IND1}
                        placeholder="Title added entry"
                        width="100%"
                        ariaLabel="Title added entry"
                      />
                    </div>
                    <div className="book-grid-cell book-area-ind2">
                      <BookSelect
                        value={
                          (firstEntry(entries, "245")?.ind || " ")[1] || " "
                        }
                        onChange={(value) => {
                          const current = pad(
                            firstEntry(entries, "245")?.ind || " ",
                            2,
                          );

                          setEntries((list) =>
                            setEntryInd(
                              list,
                              "245",
                              0,
                              current.slice(0, 1) + value,
                            ),
                          );
                        }}
                        options={NONFILING_IND2}
                        placeholder="Nonfiling characters"
                        width="100%"
                        ariaLabel="Nonfiling characters"
                      />
                    </div>

                    <span className="book-inline-label book-area-label-a">
                      Title $a
                    </span>
                    <div className="book-grid-cell book-area-input-a">
                      <RepeatField
                        label=""
                        values={valuesFor("245", "a")}
                        onChange={setValueAt("245", "a")}
                        onAdd={addValue("245", "a")}
                        onRemove={removeValue("245", "a")}
                        rounds={false}
                      />
                    </div>

                    <span className="book-inline-label book-area-label-n">
                      Number of part $n
                    </span>
                    <div className="book-grid-cell book-area-input-n">
                      <RepeatField
                        label=""
                        values={valuesFor("245", "n")}
                        onChange={setValueAt("245", "n")}
                        onAdd={addValue("245", "n")}
                        onRemove={removeValue("245", "n")}
                        rounds={false}
                        boxed
                      />
                    </div>
                    <span className="book-rounds book-area-rounds-n">
                      <RoundButton kind="add" onClick={addValue("245", "n")} />
                      <RoundButton
                        kind="minus"
                        onClick={() => removeValue("245", "n")(0)}
                      />
                    </span>

                    <span className="book-inline-label book-area-label-b">
                      Remainder of Title $b
                    </span>
                    <div className="book-grid-cell book-area-input-b">
                      <RepeatField
                        label=""
                        values={valuesFor("245", "b")}
                        onChange={setValueAt("245", "b")}
                        onAdd={addValue("245", "b")}
                        onRemove={removeValue("245", "b")}
                        rounds={false}
                      />
                    </div>

                    <span className="book-inline-label book-area-label-c">
                      Statement of responsibility $c
                    </span>
                    <div className="book-grid-cell book-area-input-c">
                      <RepeatField
                        label=""
                        values={valuesFor("245", "c")}
                        onChange={setValueAt("245", "c")}
                        onAdd={addValue("245", "c")}
                        onRemove={removeValue("245", "c")}
                        rounds={false}
                      />
                    </div>

                    <span className="book-inline-label book-area-label-p">
                      Name of part $p
                    </span>
                    <div className="book-grid-cell book-area-input-p">
                      <RepeatField
                        label=""
                        values={valuesFor("245", "p")}
                        onChange={setValueAt("245", "p")}
                        onAdd={addValue("245", "p")}
                        onRemove={removeValue("245", "p")}
                        rounds={false}
                        boxed
                      />
                    </div>
                    <span className="book-rounds book-area-rounds-p">
                      <RoundButton kind="add" onClick={addValue("245", "p")} />
                      <RoundButton
                        kind="minus"
                        onClick={() => removeValue("245", "p")(0)}
                      />
                    </span>
                  </div>
                </div>
                <div className="book-statement-edition">
                  <div className="book-edition-grid">
                    <span className="book-inline-label">Edition $a</span>
                    <RepeatField
                      label=""
                      values={valuesFor("250", "a")}
                      onChange={setValueAt("250", "a")}
                      onAdd={addValue("250", "a")}
                      onRemove={removeValue("250", "a")}
                      rounds={false}
                    />
                    <span className="book-inline-label">
                      Rem.of Edition Stt.$b
                    </span>
                    <RepeatField
                      label=""
                      values={valuesFor("250", "b")}
                      onChange={setValueAt("250", "b")}
                      onAdd={addValue("250", "b")}
                      onRemove={removeValue("250", "b")}
                      rounds={false}
                    />
                  </div>
                </div>
              </div>

              {/* Contributors */}

              <SectionHead>Contributors</SectionHead>
              <div className="book-contributors">
                <div className="book-inner-tabs">
                  {CONTRIBUTOR_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      className={`book-inner-tab${contributorTab === tab.key ? " is-active" : ""}`}
                      onClick={() => setContributorTab(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {(() => {
                  const tab =
                    CONTRIBUTOR_TABS.find(
                      (item) => item.key === contributorTab,
                    ) || CONTRIBUTOR_TABS[0];

                  return contributorEntries(tab).map((entry) => {
                    // Occurrence must be counted within the entry's own tag (for
                    // example 100 vs the added-entry tag 700), otherwise typed values
                    // land on the wrong field.
                    const occurrence = entry
                      ? entriesOf(entries, entry.tag).findIndex(
                          (item) => item.uid === entry.uid,
                        )
                      : 0;

                    return (
                      <ContributorFields
                        key={
                          entry?.uid || `contributor-${tab.key}-${occurrence}`
                        }
                        tab={tab}
                        entry={entry}
                        occurrence={occurrence}
                        entries={entries}
                        setEntries={setEntries}
                      />
                    );
                  });
                })()}
              </div>

              {/* Publisher */}

              <SectionHead>Publisher Information (260)</SectionHead>
              <div className="book-publisher">
                <div className="book-publisher-left">
                  <InlineField
                    label="Name $b"
                    values={valuesFor("260", "b")}
                    onChange={setValueAt("260", "b")}
                    onAdd={addValue("260", "b")}
                    onRemove={removeValue("260", "b")}
                    boxed
                  />
                  <InlineField
                    label="Place $a"
                    values={valuesFor("260", "a")}
                    onChange={setValueAt("260", "a")}
                    onAdd={addValue("260", "a")}
                    onRemove={removeValue("260", "a")}
                    boxed
                  />
                  <InlineField
                    label="Date $c"
                    values={valuesFor("260", "c")}
                    onChange={setValueAt("260", "c")}
                    onAdd={addValue("260", "c")}
                    onRemove={removeValue("260", "c")}
                    boxed
                  />
                  <span className="book-inline-label">Country</span>
                  <div className="book-inline-cell">
                    <BookSelect
                      value={subValue(firstEntry(entries, "044"), "a")}
                      onChange={(value) =>
                        setEntries((current) =>
                          setSubValue(current, "044", "a", 0, value),
                        )
                      }
                      options={withCurrent(
                        countryOptions,
                        subValue(firstEntry(entries, "044"), "a"),
                      )}
                      placeholder="Select country"
                      width="100%"
                    />
                  </div>
                  <span className="book-inline-rounds" />
                </div>
                <div className="book-publisher-right">
                  <span className="book-inline-label">Language</span>
                  <div className="book-inline-cell">
                    <BookSelect
                      value={subValue(firstEntry(entries, "041"), "a")}
                      onChange={(value) =>
                        setEntries((current) =>
                          setSubValue(current, "041", "a", 0, value),
                        )
                      }
                      options={withCurrent(
                        languageOptions,
                        subValue(firstEntry(entries, "041"), "a"),
                      )}
                      placeholder="Select language"
                      width="100%"
                    />
                  </div>
                  <span className="book-inline-rounds" />
                  <InlineField
                    label="Class No. $a"
                    values={valuesFor("082", "a")}
                    onChange={setValueAt("082", "a")}
                    onAdd={addValue("082", "a")}
                    onRemove={removeValue("082", "a")}
                    boxed
                  />
                  <InlineField
                    label="ISBN (020) $a"
                    values={valuesFor("020", "a")}
                    onChange={setValueAt("020", "a")}
                    onAdd={addValue("020", "a")}
                    onRemove={removeValue("020", "a")}
                    boxed
                  />
                </div>
              </div>

              {/* Physical */}

              <SectionHead>Physical Description (300)</SectionHead>
              <div className="book-physical">
                <InlineField
                  label="Pagination $a"
                  values={valuesFor("300", "a")}
                  onChange={setValueAt("300", "a")}
                  onAdd={addValue("300", "a")}
                  onRemove={removeValue("300", "a")}
                  boxed
                />
                <InlineField
                  label="Illustration $b"
                  values={valuesFor("300", "b")}
                  onChange={setValueAt("300", "b")}
                  onAdd={addValue("300", "b")}
                  onRemove={removeValue("300", "b")}
                  rounds={false}
                  spacer={false}
                />
                <InlineField
                  label="Dimension $c"
                  values={valuesFor("300", "c")}
                  onChange={setValueAt("300", "c")}
                  onAdd={addValue("300", "c")}
                  onRemove={removeValue("300", "c")}
                  boxed
                />
                <InlineField
                  label="Acc. Material $e"
                  values={valuesFor("300", "e")}
                  onChange={setValueAt("300", "e")}
                  onAdd={addValue("300", "e")}
                  onRemove={removeValue("300", "e")}
                  rounds={false}
                  spacer={false}
                />
                <span className="book-physical-actions">
                  <RoundButton
                    kind="add"
                    title="Add physical detail"
                    onClick={addValue("300", "a")}
                  />
                  <RoundButton
                    kind="minus"
                    title="Remove physical detail"
                    onClick={() => removeValue("300", "a")(0)}
                  />
                </span>
              </div>

              {/* Location */}

              <SectionHead>Location (852)</SectionHead>
              <div className="book-location">
                <div className="book-location-top">
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={rangeMode}
                        onChange={(event) => setRangeMode(event.target.checked)}
                      />
                    }
                    label={<span className="book-small">Range</span>}
                  />
                  {rangeMode ? (
                    <div className="book-range">
                      <BookInput
                        value={rangeFrom}
                        onChange={(event) => setRangeFrom(event.target.value)}
                        placeholder="From"
                      />
                      <span className="book-range-to">to</span>
                      <BookInput
                        value={rangeTo}
                        onChange={(event) => setRangeTo(event.target.value)}
                        placeholder="To"
                      />
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={addRangeCopies}
                      >
                        Add
                      </Button>
                    </div>
                  ) : null}

                  <span className="book-rounds book-rounds-top">
                    <RoundButton
                      kind="add"
                      title="Add copy"
                      onClick={() =>
                        setCopies((current) => [
                          ...current,
                          {
                            ...blankCopy(defaultMaterial),
                            currency:
                              current[current.length - 1]?.currency || "INR",
                            location:
                              current[current.length - 1]?.location || "",
                            callNo: current[current.length - 1]?.callNo || "",
                            material:
                              current[current.length - 1]?.material ||
                              defaultMaterial,
                          },
                        ])
                      }
                    />
                    <RoundButton
                      kind="minus"
                      title="Remove copy"
                      onClick={() =>
                        setCopies((current) =>
                          current.length > 1 ? current.slice(0, -1) : current,
                        )
                      }
                    />
                  </span>
                </div>

                {copies.map((copy, index) => (
                  <BookCopyRow
                    key={copy.uid}
                    copy={copy}
                    index={index}
                    focused={Boolean(focusAcc && copy.accNo === focusAcc)}
                    canRemove={copies.length > 1}
                    options={copyOptions}
                    onUpdate={updateCopy}
                    onChecked={setCopyChecked}
                    onRemove={removeCopy}
                    onCurrency={applyCurrencySymbol}
                  />
                ))}
              </div>

              {/* Multi series / attachment */}

              <SectionHead>{"\u00a0"}</SectionHead>
              <div className="book-file-select">
                <FormControlLabel
                  className="book-series-check"
                  control={
                    <Checkbox
                      size="small"
                      checked={multiSeries}
                      onChange={(event) => setMultiSeries(event.target.checked)}
                    />
                  }
                  label={<span className="book-small">Multi Series</span>}
                />
                {multiSeries ? (
                  <div className="book-series">
                    <div className="book-grid-2">
                      <RepeatField
                        label="Series Statement $a"
                        values={valuesFor("490", "a")}
                        onChange={setValueAt("490", "a")}
                        onAdd={addValue("490", "a")}
                        onRemove={removeValue("490", "a")}
                      />
                      <RepeatField
                        label="Vol. Seq. Designation $v"
                        values={valuesFor("490", "v")}
                        onChange={setValueAt("490", "v")}
                        onAdd={addValue("490", "v")}
                        onRemove={removeValue("490", "v")}
                        rounds={false}
                      />
                    </div>
                    <div className="book-grid-2">
                      <RepeatField
                        label="ISSN $x"
                        values={valuesFor("490", "x")}
                        onChange={setValueAt("490", "x")}
                        onAdd={addValue("490", "x")}
                        onRemove={removeValue("490", "x")}
                        rounds={false}
                      />
                    </div>
                  </div>
                ) : null}

                <div className="book-attachment">
                  <span className="book-attachment-label">Attachment</span>
                  <BookInput
                    value={attachment}
                    onChange={(event) => setAttachment(event.target.value)}
                  />
                  <input
                    ref={fileRef}
                    type="file"
                    style={{ display: "none" }}
                    onChange={(event) =>
                      setAttachment(event.target.files?.[0]?.name || "")
                    }
                  />
                  <span className="book-rounds">
                    <RoundButton
                      kind="add"
                      title="Select a file"
                      onClick={() => fileRef.current?.click()}
                    />
                    <RoundButton
                      kind="minus"
                      title="Clear attachment"
                      onClick={() => setAttachment("")}
                    />
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <SectionHead>Varying form of title (246)</SectionHead>
              <div className="book-optional-section">
                {(() => {
                  const list = entriesOf(entries, "246");

                  const rows = list.length ? list : [null];

                  return rows.map((entry, occurrence) => {
                    const ind = pad(entry?.ind || "  ", 2);

                    return (
                      <div
                        className="book-vary"
                        key={entry?.uid || `vary-${occurrence}`}
                      >
                        <div className="book-vary-row">
                          <div className="book-vary-ind">
                            <BookSelect
                              value={ind[0]}
                              onChange={(value) =>
                                setEntries((current) =>
                                  setEntryInd(
                                    current,
                                    "246",
                                    occurrence,
                                    (value || " ") + ind[1],
                                  ),
                                )
                              }
                              options={VARYING_IND1}
                              width="100%"
                              ariaLabel="Type of title added entry"
                            />
                            <BookInput value={ind[0]} readOnly />
                            <BookSelect
                              value={ind[1]}
                              onChange={(value) =>
                                setEntries((current) =>
                                  setEntryInd(
                                    current,
                                    "246",
                                    occurrence,
                                    ind[0] + (value || " "),
                                  ),
                                )
                              }
                              options={VARYING_IND2}
                              width="100%"
                              ariaLabel="Type of title"
                            />
                            <BookInput value={ind[1]} readOnly />
                          </div>
                          <span className="book-rounds book-vary-rounds">
                            <RoundButton
                              kind="add"
                              onClick={() =>
                                setEntries((current) =>
                                  addEntry(current, "246"),
                                )
                              }
                            />
                            <RoundButton
                              kind="minus"
                              onClick={() =>
                                setEntries((current) =>
                                  removeEntry(current, "246", occurrence),
                                )
                              }
                            />
                          </span>
                        </div>
                        <div className="book-vary-row">
                          <span className="book-inline-label book-vary-c1">
                            Display text $i
                          </span>
                          <div className="book-vary-span2">
                            <BookInput
                              value={subValue(entry, "i")}
                              onChange={(event) =>
                                setEntries((current) =>
                                  setSubValue(
                                    current,
                                    "246",
                                    "i",
                                    occurrence,
                                    event.target.value,
                                  ),
                                )
                              }
                            />
                          </div>
                        </div>
                        <div className="book-vary-row">
                          <span className="book-inline-label book-vary-c1">
                            Title $a
                          </span>
                          <BookInput
                            value={subValue(entry, "a")}
                            onChange={(event) =>
                              setEntries((current) =>
                                setSubValue(
                                  current,
                                  "246",
                                  "a",
                                  occurrence,
                                  event.target.value,
                                ),
                              )
                            }
                          />
                          <span className="book-inline-label book-vary-c4">
                            Remainder of title $b
                          </span>
                          <BookInput
                            value={subValue(entry, "b")}
                            onChange={(event) =>
                              setEntries((current) =>
                                setSubValue(
                                  current,
                                  "246",
                                  "b",
                                  occurrence,
                                  event.target.value,
                                ),
                              )
                            }
                          />
                        </div>
                        <div className="book-vary-row">
                          <span className="book-inline-label book-vary-c1">
                            Place $a
                          </span>
                          <BookInput
                            value={subValue(entry, "n")}
                            onChange={(event) =>
                              setEntries((current) =>
                                setSubValue(
                                  current,
                                  "246",
                                  "n",
                                  occurrence,
                                  event.target.value,
                                ),
                              )
                            }
                          />
                          <span className="book-inline-label book-vary-c4">
                            Name of part/sec of work $p
                          </span>
                          <BookInput
                            value={subValue(entry, "p")}
                            onChange={(event) =>
                              setEntries((current) =>
                                setSubValue(
                                  current,
                                  "246",
                                  "p",
                                  occurrence,
                                  event.target.value,
                                ),
                              )
                            }
                          />
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

              <SectionHead>Subject Added Entry (6XX)</SectionHead>
              <div className="book-optional-section">
                <div className="book-inner-tabs">
                  {SUBJECT_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      className={`book-inner-tab${subjectTab === tab.key ? " is-active" : ""}`}
                      onClick={() => setSubjectTab(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {renderSubjectPanel()}
              </div>

              <div className="book-optional-block">
                <span className="book-block-label">URL</span>
                <BookInput
                  value={subValue(firstEntry(entries, "856"), "u")}
                  onChange={setField("856", "u")}
                  placeholder="Uniform Resource Locator $u"
                />
              </div>

              <SectionHead>Note (5XX)</SectionHead>
              <div className="book-optional-section">
                <div className="book-inner-tabs">
                  {NOTE_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      className={`book-inner-tab${noteTab === tab.key ? " is-active" : ""}`}
                      onClick={() => setNoteTab(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {renderNotePanel()}
              </div>
            </>
          )}

          <div className="book-record-bar">
            <div className="book-record-meta">
              <div>
                <span>Record ID:</span>
                <strong>{recId ?? ""}</strong>
              </div>
              <div>
                <span>Last Acc. No.</span>
                <strong>{lastAccNo}</strong>
              </div>
            </div>
            <div className="book-record-actions">
              <button
                type="button"
                className="book-action"
                onClick={startNew}
                disabled={busy}
              >
                New
              </button>
              <button
                type="button"
                className="book-action"
                disabled={busy}
                onClick={() => setEditDialogOpen(true)}
              >
                Edit
              </button>
              <button
                type="button"
                className="book-action"
                onClick={save}
                disabled={busy}
              >
                {busy ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                className="book-action nav"
                onClick={() => navigate("first")}
                disabled={busy || mode === "new"}
              >
                First
              </button>
              <button
                type="button"
                className="book-action nav"
                onClick={() => navigate("prev")}
                disabled={busy || mode === "new"}
              >
                Previous
              </button>
              <button
                type="button"
                className="book-action nav"
                onClick={() => navigate("next")}
                disabled={busy || mode === "new"}
              >
                Next
              </button>
              <button
                type="button"
                className="book-action nav"
                onClick={() => navigate("last")}
                disabled={busy || mode === "new"}
              >
                Last
              </button>
            </div>
          </div>
        </div>
      )}

      <LeaderDialog
        open={leaderOpen}
        onClose={() => setLeaderOpen(false)}
        value={leaderValue}
        templates={leaderOptions}
        onApply={(value) =>
          setEntries((current) => setRawValue(current, "000", value))
        }
        onSaveLocal={(name, value) => {
          const next = [
            ...localLeaders.filter((item) => item.TName !== name),
            { TName: name, TValue: value, local: true },
          ];

          setLocalLeaders(next);

          writeLocal(
            "soul.book.leaderTemplates",
            next.map(({ TName, TValue }) => ({ TName, TValue })),
          );
        }}
        onDeleteLocal={(name) => {
          const next = localLeaders.filter((item) => item.TName !== name);

          setLocalLeaders(next);

          writeLocal(
            "soul.book.leaderTemplates",
            next.map(({ TName, TValue }) => ({ TName, TValue })),
          );
        }}
      />

      <FixedFieldDialog
        open={fixedOpen}
        onClose={() => setFixedOpen(false)}
        value={fixedValue}
        templates={fixedOptions}
        onApply={(value) =>
          setEntries((current) => setRawValue(current, "008", value))
        }
        onSaveLocal={(name, value) => {
          const next = [
            ...localFixed.filter((item) => item.TName !== name),
            { TName: name, TValue: value, material: "BK", local: true },
          ];

          setLocalFixed(next);

          writeLocal("soul.book.fixedTemplates", next);
        }}
        onDeleteLocal={(name) => {
          const next = localFixed.filter((item) => item.TName !== name);

          setLocalFixed(next);

          writeLocal("soul.book.fixedTemplates", next);
        }}
      />

      <EditRecordDialog
        open={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        onSelect={(ref) => {
          setLookup(String(ref));

          load(ref);
        }}
        currentRecId={recId}
        currentLookup={lookup}
      />
    </Box>
  );
}

export default BookEditor;
