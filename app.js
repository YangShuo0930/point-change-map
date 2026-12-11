"use strict";

const byId = id => document.getElementById(id);
const colors = { Added: "#007b64", Removed: "#bd504e", Moved: "#956007", Edited: "#6652a7", Unchanged: "#72827c" };
const allStatuses = Object.keys(colors);
const files = { early: { request: 0 }, late: { request: 0 } };
const pageSize = 25;
let rows = [];
let visible = [];
let filter = "All";
let selected = null;
let page = 0;
let stale = false;
let compareLocations = true;
let availableFields = [];
let fieldSelection = null;
const map = new ChangeMap(byId("map"), showSelection);

function saveFile(name, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function cell(row, value) {
  const td = row.insertCell();
  td.textContent = value;
  return td;
}

function distanceText(distance) {
  return distance === null ? "—" : distance.toLocaleString("en", { maximumFractionDigits: 1 }) + " m";
}

function rowStatus(td, status) {
  const token = document.createElement("span");
  token.className = "status";
  token.style.setProperty("--status", colors[status]);
  token.textContent = status;
  td.append(token);
}

function recordName(row) {
  const name = row.properties?.name ?? row.properties?.station_name;
  return typeof name === "string" && name.trim() && name !== row.id ? name : "";
}

function renderTable() {
  const table = byId("table");
  table.replaceChildren();
  const lower = page * pageSize;
  const upper = Math.min(lower + pageSize, visible.length);
  for (const row of visible.slice(lower, upper)) {
    const tr = table.insertRow();
    tr.classList.toggle("selected", row.id === selected);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "record-id";
    const name = recordName(row);
    button.textContent = name ? row.id + " · " + name : row.id;
    button.setAttribute("aria-pressed", row.id === selected);
    button.onclick = () => showSelection(row.id, true);
    tr.insertCell().append(button);
    rowStatus(tr.insertCell(), row.status);
    if (compareLocations) cell(tr, distanceText(row.distance));
    cell(tr, row.edits.length || "—");
  }
  if (!visible.length) {
    const empty = cell(table.insertRow(), "No records match these filters.");
    empty.colSpan = compareLocations ? 4 : 3;
  }
  byId("showing").textContent = visible.length ? (lower + 1) + "–" + upper + " of " + visible.length.toLocaleString("en") : "0 matching records";
  byId("pager").hidden = visible.length <= pageSize;
  byId("prev").disabled = page === 0;
  byId("next").disabled = upper === visible.length;
  byId("page-label").textContent = "Page " + (page + 1) + " of " + Math.max(1, Math.ceil(visible.length / pageSize));
}

function fieldValue(value) {
  return value === undefined ? "(missing)" : JSON.stringify(value);
}

function showSelection(id, focus = false) {
  const index = visible.findIndex(item => item.id === id);
  const row = visible[index];
  selected = row?.id ?? null;
  map.setSelected(selected);
  byId("inspection").hidden = !row;
  if (row) {
    page = Math.floor(index / pageSize);
    byId("inspection-title").textContent = row.id + " · " + row.status;
    const pointText = p => p ? p.map(number => number.toFixed(5)).join(", ") : "—";
    byId("coordinates").textContent = compareLocations
      ? pointText(row.before) + " → " + pointText(row.after) + " (longitude, latitude)"
      : "Map reference " + pointText(row.after ?? row.before) + " (longitude, latitude)";
    byId("edits").replaceChildren();
    for (const edit of row.edits) {
      const tr = byId("edits").insertRow();
      cell(tr, edit.name);
      cell(tr, fieldValue(edit.previous));
      cell(tr, fieldValue(edit.current));
    }
    if (!row.edits.length) cell(byId("edits").insertRow(), "No field edits to show.").colSpan = 3;
  }
  renderTable();
  if (focus && row) {
    byId("inspection-title").tabIndex = -1;
    byId("inspection-title").focus();
  }
}

function applyFilters(fit = false) {
  const query = byId("search").value.trim().toLowerCase();
  visible = rows.filter(row => (filter === "All" || row.status === filter) && (row.id.toLowerCase().includes(query) || recordName(row).toLowerCase().includes(query)));
  for (const button of byId("totals").children) {
    button.setAttribute("aria-pressed", button.dataset.filter === filter);
  }
  page = 0;
  map.setRows(visible, fit);
  showSelection(null);
}

function updateExports() {
  const canExport = !stale && rows.some(row => row.status !== "Unchanged");
  byId("export-csv").disabled = !canExport;
  byId("export-geojson").disabled = !canExport;
}

function present(result, source, options) {
  rows = result;
  filter = "All";
  stale = false;
  compareLocations = options.comparePositions;
  byId("source").textContent = source;
  const statusText = byId("comparison-mode").selectedOptions[0].textContent;
  const fields = options.fields;
  let fieldText = "";
  if (options.compareAttributes) {
    if (fields === null) fieldText = " · All attribute fields";
    else {
      fieldText = " · " + fields.slice(0, 3).map(field => field || "(unnamed field)").join(", ");
      if (fields.length > 3) fieldText += " +" + (fields.length - 3) + " more";
    }
  }
  byId("criteria").textContent = statusText + fieldText +
    (compareLocations ? " · " + byId("threshold").value + " m tolerance" : "");
  byId("distance-header").hidden = !compareLocations;
  byId("plot-note").textContent = compareLocations
    ? "Amber lines connect earlier and later coordinates."
    : "The map shows record locations for reference.";
  byId("search").value = "";
  const counts = Object.fromEntries(allStatuses.map(status => [status, 0]));
  for (const row of rows) counts[row.status]++;
  const controls = byId("totals");
  controls.replaceChildren();
  controls.dataset.positions = compareLocations;
  const statuses = compareLocations ? allStatuses : allStatuses.filter(status => status !== "Moved");
  for (const status of ["All", ...statuses]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "stat";
    button.dataset.filter = status;
    if (colors[status]) button.style.setProperty("--status", colors[status]);
    const number = document.createElement("strong");
    number.textContent = (counts[status] ?? rows.length).toLocaleString("en");
    button.append(status, number);
    button.onclick = () => { filter = status; applyFilters(); };
    controls.append(button);
  }
  updateExports();
  applyFilters(true);
}

function markPending(message = "") {
  stale = true;
  updateExports();
  byId("feedback").textContent = message;
  byId("run").disabled = !files.early.dataset || !files.late.dataset;
}

function comparisonSettingsChanged() {
  markPending("Compare again to apply the new settings.");
}

function mappingFor(slot) {
  return {
    idField: byId(slot + "-id")?.value,
    longitudeField: byId(slot + "-longitude")?.value,
    latitudeField: byId(slot + "-latitude")?.value
  };
}

function updateFieldSelection() {
  const count = fieldSelection === null ? availableFields.length : fieldSelection.size;
  byId("field-count").textContent = count + " of " + availableFields.length;
  byId("all-fields").disabled = !availableFields.length || fieldSelection === null;
  byId("clear-fields").disabled = count === 0;
  for (const input of byId("field-list").querySelectorAll("input")) {
    input.checked = fieldSelection === null || fieldSelection.has(input.value);
  }
}

function renderFieldPicker() {
  const list = byId("field-list");
  list.replaceChildren();
  if (!files.early.dataset || !files.late.dataset) {
    availableFields = [];
    byId("attribute-picker").hidden = true;
    updateFieldSelection();
    return;
  }
  const names = new Set();
  for (const slot of ["early", "late"]) {
    const columns = new Set(Object.values(mappingFor(slot)).filter(Boolean));
    for (const name of files[slot].dataset.fields) {
      if (!columns.has(name)) names.add(name);
    }
  }
  availableFields = [...names].sort((a, b) => a.localeCompare(b, "en"));
  if (fieldSelection !== null) {
    fieldSelection = new Set(availableFields.filter(name => fieldSelection.has(name)));
  }
  for (const name of availableFields) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = name;
    input.onchange = () => {
      fieldSelection ??= new Set(availableFields);
      if (input.checked) fieldSelection.add(name);
      else fieldSelection.delete(name);
      if (fieldSelection.size === availableFields.length) fieldSelection = null;
      updateFieldSelection();
      comparisonSettingsChanged();
    };
    label.append(input, name || "(unnamed field)");
    list.append(label);
  }
  if (!availableFields.length) list.textContent = "These files have no attribute fields to compare.";
  byId("attribute-picker").hidden = byId("comparison-mode").value === "positions";
  updateFieldSelection();
}

function updateModeControls() {
  const mode = byId("comparison-mode").value;
  byId("threshold-setting").hidden = mode === "attributes";
  byId("threshold").disabled = mode === "attributes";
  byId("attribute-picker").hidden = mode === "positions" || !files.early.dataset || !files.late.dataset;
}

function renderMapping(slot, data) {
  const mount = byId(slot + "-mapping");
  mount.replaceChildren();
  mount.hidden = !data;
  if (!data) return;
  const csv = data.kind === "csv";
  function addSelect(key, label, placeholder, candidates) {
    const wrapper = document.createElement("label");
    const select = document.createElement("select");
    select.id = slot + "-" + key;
    select.required = csv;
    select.add(new Option(placeholder, ""));
    for (const field of data.fields) select.add(new Option(field, field));
    select.value = data.fields.find(field => candidates.includes(field.toLowerCase())) ?? "";
    select.onchange = () => {
      renderFieldPicker();
      comparisonSettingsChanged();
    };
    wrapper.append(label, select);
    mount.append(wrapper);
  }
  addSelect("id", "ID field", csv ? "Choose unique ID" : "Use GeoJSON feature.id",
    csv ? ["facility_id", "station_code", "id", "objectid", "site_id", "asset_id"] : []);
  if (csv) {
    addSelect("longitude", "Longitude column", "Choose longitude", ["longitude", "lon", "lng", "x"]);
    addSelect("latitude", "Latitude column", "Choose latitude", ["latitude", "lat", "y"]);
  }
}

async function loadFile(slot, file) {
  const entry = files[slot];
  const request = ++entry.request;
  entry.dataset = null;
  fieldSelection = null;
  renderMapping(slot, null);
  renderFieldPicker();
  byId(slot + "-filename").textContent = file?.name ?? "CSV or GeoJSON";
  markPending(file ? "Reading " + file.name + "…" : "");
  if (!file) return;
  try {
    if (file.size > 25 * 1024 * 1024) throw new Error("File exceeds 25 MB.");
    const data = FacilityInput.readDataset(await file.text(), file.name);
    if (entry.request !== request) return;
    entry.dataset = data;
    entry.name = file.name;
    byId(slot + "-filename").textContent = file.name + " · " + data.count.toLocaleString("en") + " points";
    renderMapping(slot, data);
    renderFieldPicker();
    markPending(files.early.dataset && files.late.dataset ? "Files ready. Compare to review their changes." : "Choose the other inventory.");
  } catch (error) {
    if (entry.request === request) markPending(file.name + " · " + error.message);
  }
}

function mapped(slot) {
  const file = files[slot];
  try {
    return FacilityInput.normalize(file.dataset, mappingFor(slot));
  } catch (error) {
    throw new Error(file.name + " · " + error.message);
  }
}

const samples = {
  facilities: { label: "Fictional Singapore facilities", pair: [DEMO_EARLIER, DEMO_LATER] },
  transit: { label: "Singapore Downtown Line · 2025 vs 2026 source records", pair: [TRANSIT_EARLIER, TRANSIT_LATER] }
};
let activeSample = null;

function loadDemo(key = "facilities") {
  activeSample = samples[key];
  for (const [index, slot] of ["early", "late"].entries()) {
    const content = activeSample.pair[index];
    files[slot].request++;
    files[slot].name = "sample-" + slot + ".csv";
    files[slot].dataset = FacilityInput.readDataset(content, files[slot].name);
    files[slot].sample = files[slot].dataset;
    byId(slot).value = "";
    byId(slot + "-filename").textContent = files[slot].name + " · " + files[slot].dataset.count + " points";
    renderMapping(slot, files[slot].dataset);
  }
  byId("threshold").value = 20;
  byId("comparison-mode").value = "both";
  byId("attribute-picker").open = false;
  fieldSelection = null;
  updateModeControls();
  renderFieldPicker();
  runComparison();
}

function runComparison() {
  try {
    const mode = byId("comparison-mode").value;
    const options = {
      comparePositions: mode !== "attributes",
      compareAttributes: mode !== "positions",
      fields: fieldSelection === null ? null : [...fieldSelection]
    };
    if (options.compareAttributes && options.fields?.length === 0 && availableFields.length) {
      throw new Error("Select at least one field to compare, or choose Locations only.");
    }
    const result = compare(mapped("early"), mapped("late"), "", byId("threshold").valueAsNumber, options);
    const demo = ["early", "late"].every(slot => files[slot].sample === files[slot].dataset);
    const names = files.early.name + " → " + files.late.name;
    present(result, demo ? activeSample.label : names, options);
    byId("case-note").hidden = !(demo && activeSample === samples.transit);
    byId("feedback").textContent = "";
    byId("run").disabled = false;
  } catch (error) {
    markPending(error.message);
  }
}

for (const slot of ["early", "late"]) {
  const input = byId(slot);
  const label = byId(slot + "-drop");
  input.onchange = () => loadFile(slot, input.files[0]);
  label.ondragover = event => { event.preventDefault(); label.classList.add("over"); };
  label.ondragleave = () => label.classList.remove("over");
  label.ondrop = event => {
    event.preventDefault();
    label.classList.remove("over");
    input.value = "";
    loadFile(slot, event.dataTransfer.files[0]);
  };
}
byId("comparison").onsubmit = event => { event.preventDefault(); runComparison(); };
byId("comparison-mode").onchange = () => {
  updateModeControls();
  comparisonSettingsChanged();
};
byId("threshold").oninput = comparisonSettingsChanged;
byId("all-fields").onclick = () => {
  fieldSelection = null;
  updateFieldSelection();
  comparisonSettingsChanged();
};
byId("clear-fields").onclick = () => {
  fieldSelection = new Set();
  updateFieldSelection();
  comparisonSettingsChanged();
};
byId("demo").onclick = () => loadDemo();
byId("transit").onclick = () => loadDemo("transit");
byId("sample-early").onclick = () => saveFile("sample-early.csv", activeSample.pair[0], "text/csv;charset=utf-8");
byId("sample-late").onclick = () => saveFile("sample-late.csv", activeSample.pair[1], "text/csv;charset=utf-8");
byId("search").oninput = () => applyFilters();
byId("prev").onclick = () => { page--; renderTable(); };
byId("next").onclick = () => { page++; renderTable(); };
byId("clear").onclick = () => { showSelection(null); byId("search").focus(); };
byId("fit").onclick = () => map.fit();
byId("zoom-in").onclick = () => map.zoom(1.5);
byId("zoom-out").onclick = () => map.zoom(1 / 1.5);
const changedRows = () => rows.filter(row => row.status !== "Unchanged");
byId("export-csv").onclick = () => saveFile("facility-changes.csv", "\uFEFF" + changesCsv(changedRows()), "text/csv;charset=utf-8");
byId("export-geojson").onclick = () => saveFile("facility-changes.geojson", JSON.stringify(changesGeoJSON(changedRows())), "application/geo+json");
loadDemo();
