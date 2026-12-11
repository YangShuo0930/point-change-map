"use strict";

function indexPoints(collection, field) {
  if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features)) {
    throw new Error("Expected a GeoJSON FeatureCollection.");
  }
  const points = new Map();
  for (const [index, feature] of collection.features.entries()) {
    const coords = feature?.geometry?.coordinates;
    if (feature?.type !== "Feature" || feature.geometry?.type !== "Point" ||
        !Array.isArray(coords) || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1]) ||
        Math.abs(coords[0]) > 180 || Math.abs(coords[1]) > 90) {
      throw new Error("Invalid longitude/latitude at row " + (index + 1));
    }
    const properties = feature.properties ?? {};
    const raw = field && Object.hasOwn(properties, field) ? properties[field] : field ? undefined : feature.id;
    if (!["number", "string"].includes(typeof raw) || !String(raw).trim()) {
      throw new Error("Missing ID at row " + (index + 1));
    }
    const id = String(raw);
    if (points.has(id)) throw new Error("Duplicate ID “" + id + "” at row " + (index + 1));
    points.set(id, { coords: coords.slice(0, 2), properties });
  }
  return points;
}

function metres(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b[1] - a[1]) * rad / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((b[0] - a[0]) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}

function equalValue(a, b) {
  if (a === b) return true;
  if (a == null || b == null || typeof a !== "object" || typeof b !== "object" ||
      Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b, key) && equalValue(a[key], b[key]));
}

function compare(oldData, newData, field = "", threshold = 0, compareProperties = false) {
  const options = compareProperties && typeof compareProperties === "object" ? compareProperties : null;
  const comparePositions = options?.comparePositions ?? true;
  const compareAttributes = options ? options.compareAttributes ?? false : Boolean(compareProperties);
  const fields = options?.fields;
  if (fields != null && (!Array.isArray(fields) || fields.some(name => typeof name !== "string"))) {
    throw new Error("Expected a list of attribute field names.");
  }
  const selectedFields = fields == null ? null : new Set(fields);
  if (comparePositions && (!Number.isFinite(threshold) || threshold < 0)) {
    throw new Error("Enter a non-negative distance.");
  }
  const earlier = indexPoints(oldData, field);
  const later = indexPoints(newData, field);
  return Array.from(new Set([...earlier.keys(), ...later.keys()]), id => {
    const before = earlier.get(id);
    const after = later.get(id);
    const distance = comparePositions && before && after ? metres(before.coords, after.coords) : null;
    const edits = [];
    if (before && after && compareAttributes) {
      const a = before.properties;
      const b = after.properties;
      const names = selectedFields ?? new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const name of names) {
        if (field && name === field) continue;
        const previous = Object.hasOwn(a, name) ? a[name] : undefined;
        const current = Object.hasOwn(b, name) ? b[name] : undefined;
        if (!equalValue(previous, current)) edits.push({ name, previous, current });
      }
    }
    let status = "Unchanged";
    if (!before) status = "Added";
    else if (!after) status = "Removed";
    else if (distance !== null && distance > threshold) status = "Moved";
    else if (edits.length) status = "Edited";
    return { id, status, before: before?.coords, after: after?.coords, distance,
      edits, properties: after?.properties ?? before?.properties };
  });
}

function csvCell(value) {
  let text = String(value ?? "");
  // Imported data may be opened in a spreadsheet. Keep formulas inert.
  if (/^\s*[=+\-@]|^[\t\r\n]/u.test(text) && typeof value !== "number") text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function changesCsv(rows) {
  const columns = ["id", "change", "distance_m", "before_longitude", "before_latitude",
    "after_longitude", "after_latitude", "attribute_changes"];
  return [columns, ...rows.map(row => [
    row.id, row.status, row.distance === null ? null : Number(row.distance.toFixed(3)),
    row.before?.[0], row.before?.[1], row.after?.[0], row.after?.[1], JSON.stringify(row.edits)
  ])].map(cells => cells.map(csvCell).join(",")).join("\r\n");
}

function changesGeoJSON(rows) {
  return {
    type: "FeatureCollection",
    features: rows.map(row => ({
      type: "Feature",
      id: row.id,
      properties: {
        status: row.status, distance_m: row.distance, attribute_changes: row.edits,
        before_lon: row.before?.[0] ?? null, before_lat: row.before?.[1] ?? null,
        record: row.properties
      },
      // Keep a homogeneous Point layer for GIS import. The CSV retains both coordinates.
      geometry: { type: "Point", coordinates: row.after ?? row.before }
    }))
  };
}

if (typeof module !== "undefined") module.exports = { compare, metres, changesCsv, changesGeoJSON };
