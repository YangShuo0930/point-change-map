"use strict";

(function exposeInput() {
  const MAX_FEATURES = 100_000;
  const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

  function csvRecords(text) {
    const records = [];
    let row = [];
    let value = "";
    let state = "start";

    function finishField() {
      row.push(value);
      value = "";
      state = "start";
    }

    function finishRecord() {
      // Ignore visually blank lines. A quoted empty cell remains a record.
      if (state === "start" && row.length === 0) return;
      finishField();
      records.push(row);
      row = [];
      if (records.length > MAX_FEATURES + 1) {
        throw new Error("Each file can contain up to 100,000 points.");
      }
    }

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (state === "quoted") {
        if (ch === '"' && text[i + 1] === '"') {
          value += '"';
          i++;
        } else if (ch === '"') {
          state = "closed";
        } else {
          value += ch;
        }
      } else if (ch === ",") {
        finishField();
      } else if (ch === "\r" || ch === "\n") {
        finishRecord();
        if (ch === "\r" && text[i + 1] === "\n") i++;
      } else if (ch === '"' && state === "start") {
        state = "quoted";
      } else if (state === "closed" || ch === '"') {
        throw new Error("Invalid CSV quotes in record " + (records.length + 1) + ".");
      } else {
        value += ch;
        state = "unquoted";
      }
    }
    if (state === "quoted") {
      throw new Error("Unclosed CSV quote in record " + (records.length + 1) + ".");
    }
    finishRecord();
    return records;
  }

  function readCsv(text) {
    const [header, ...rows] = csvRecords(text);
    if (!header) throw new Error("CSV must have a header row.");
    const fields = header.map(name => name.trim());
    if (fields.some(name => !name) || new Set(fields).size !== fields.length) {
      throw new Error("CSV column names must be unique and non-blank.");
    }
    for (const [i, row] of rows.entries()) {
      if (row.length !== fields.length) {
        throw new Error("CSV record " + (i + 2) + " has " + row.length +
          " columns. Expected " + fields.length + ".");
      }
    }
    return { kind: "csv", fields, count: rows.length, rows };
  }

  function readGeojson(text) {
    let collection;
    try {
      collection = JSON.parse(text);
    } catch {
      throw new Error("Invalid GeoJSON. Check that the file contains valid JSON.");
    }
    if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
      throw new Error("Expected a GeoJSON FeatureCollection.");
    }
    const { features } = collection;
    if (features.length > MAX_FEATURES) throw new Error("Each file can contain up to 100,000 points.");
    const fields = new Set();
    for (const [i, feature] of features.entries()) {
      if (feature?.type !== "Feature" || feature.geometry?.type !== "Point") {
        throw new Error("GeoJSON feature " + (i + 1) + " must have a Point geometry.");
      }
      const properties = feature.properties;
      if (properties != null && (typeof properties !== "object" || Array.isArray(properties))) {
        throw new Error("GeoJSON feature " + (i + 1) + " has invalid properties.");
      }
      for (const name of Object.keys(properties ?? {})) fields.add(name);
    }
    return { kind: "geojson", fields: [...fields], count: features.length, features };
  }

  function readDataset(text, filename = "") {
    const content = text.replace(/^\uFEFF/, "");
    const looksLikeJson = /^[\s]*[\[{]/.test(content);
    if (/\.csv$/i.test(filename)) return readCsv(content);
    if (/\.(geojson|json)$/i.test(filename) || looksLikeJson) return readGeojson(content);
    return readCsv(content);
  }

  function coordinate(value) {
    const trimmed = value.trim();
    return DECIMAL.test(trimmed) ? Number(trimmed) : NaN;
  }

  function selectCsvColumns(fields, idField, longitudeField, latitudeField) {
    const selected = [idField, longitudeField, latitudeField];
    if (selected.some(name => !name || !fields.includes(name)) || new Set(selected).size !== 3) {
      throw new Error("Choose three different CSV columns for ID, longitude and latitude.");
    }
    return selected.map(name => fields.indexOf(name));
  }

  function normalize(dataset, { idField = "", longitudeField = "", latitudeField = "" } = {}) {
    const isCsv = dataset.kind === "csv";
    const columns = isCsv && selectCsvColumns(dataset.fields, idField, longitudeField, latitudeField);
    const idRows = new Map();
    const features = (isCsv ? dataset.rows : dataset.features).map((entry, i) => {
      const location = isCsv ? "CSV record " + (i + 2) : "GeoJSON feature " + (i + 1);
      const properties = entry.properties ?? {};
      const rawId = isCsv ? entry[columns[0]] :
        idField ? (Object.hasOwn(properties, idField) ? properties[idField] : undefined) : entry.id;
      if ((typeof rawId !== "string" && !Number.isFinite(rawId)) || !String(rawId).trim()) {
        throw new Error(location + " needs a non-blank text or numeric ID.");
      }
      const id = String(rawId);
      if (idRows.has(id)) throw new Error("Duplicate ID " + id + " in " + idRows.get(id) + " and " + location + ".");
      idRows.set(id, location);

      const coordinates = isCsv ? [coordinate(entry[columns[1]]), coordinate(entry[columns[2]])] :
        entry.geometry.coordinates;
      if (!Array.isArray(coordinates) || !Number.isFinite(coordinates[0]) || !Number.isFinite(coordinates[1]) ||
          Math.abs(coordinates[0]) > 180 || Math.abs(coordinates[1]) > 90) {
        throw new Error(location + " needs WGS84 longitude and latitude.");
      }
      const attrs = isCsv ?
        dataset.fields.flatMap((name, j) => columns.includes(j) ? [] : [[name, entry[j]]]) :
        Object.entries(properties).filter(([name]) => name !== idField || !idField);
      return { type: "Feature", id, properties: Object.fromEntries(attrs), geometry: { type: "Point", coordinates } };
    });
    return { type: "FeatureCollection", features };
  }

  const api = { readDataset, normalize };
  if (typeof module !== "undefined") module.exports = api;
  else globalThis.FacilityInput = api;
})();
