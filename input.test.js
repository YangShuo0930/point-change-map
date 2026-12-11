"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readDataset, normalize } = require("./input");

const mapping = { idField: "id", longitudeField: "x", latitudeField: "y" };

test("reads quoted CSV fields, CRLF, BOM and a multiline attribute", () => {
  const dataset = readDataset('\uFEFFid,x,y,label,note\r\n"001",103.8,1.3,"Park, North","Quoted ""name""\r\nSecond line"\r\n', "coordinates.CSV");
  assert.deepEqual(dataset.fields, ["id", "x", "y", "label", "note"]);
  assert.equal(dataset.kind, "csv");
  assert.equal(dataset.count, 1);
  assert.deepEqual(normalize(dataset, mapping).features, [{
    type: "Feature",
    id: "001",
    properties: { label: "Park, North", note: 'Quoted "name"\r\nSecond line' },
    geometry: { type: "Point", coordinates: [103.8, 1.3] }
  }]);
});

test("rejects malformed CSV and invalid column choices", () => {
  assert.throws(() => readDataset("id,x, id\n1,2,3", "x.csv"), /unique/);
  assert.throws(() => readDataset("id,x,y,\n1,2,3,4", "x.csv"), /non-blank/);
  assert.throws(() => readDataset("id,x,y\n1,2\n", "x.csv"), /record 2/);
  assert.throws(() => readDataset('id,x,y\n1,2,"3\n', "x.csv"), /Unclosed/);
  assert.throws(() => readDataset('id,x,y\n1,2,"3"x', "x.csv"), /Invalid CSV quotes/);
  assert.throws(() => normalize(readDataset("id,x,y", "x.csv"), { ...mapping, latitudeField: "x" }), /different CSV columns/);
});

test("rejects duplicate IDs and non-decimal or out-of-bounds coordinates", () => {
  const readRows = rows => readDataset("id,x,y\n" + rows, "example.csv");
  assert.throws(() => normalize(readRows("009,103,1\n009,104,1"), mapping), /Duplicate ID 009.*2.*3/);
  for (const row of ["a,,1", "a,0x11,1", "a,181,1", "a,103,91", "a,1e1000,1"]) {
    assert.throws(() => normalize(readRows(row), mapping), /needs WGS84/);
  }
  assert.throws(() => normalize(readRows(",103,1"), mapping), /non-blank/);
  assert.equal(normalize(readRows("01,1.038e2,1\n1,104,1"), mapping).features.length, 2);
});

test("normalizes native GeoJSON IDs or explicit ID fields and keeps the other attributes", () => {
  const geometry = { type: "Point", coordinates: [103.8, 1.3, 10] };
  const original = {
    type: "Feature", id: 0, properties: { uid: "p1", empty: null, tags: ["library"] }, geometry
  };
  const dataset = readDataset(JSON.stringify({ type: "FeatureCollection", features: [original] }), "before.geojson");
  assert.deepEqual(dataset.fields, ["uid", "empty", "tags"]);
  assert.equal(normalize(dataset).features[0].id, "0");
  assert.deepEqual(normalize(dataset, { idField: "uid" }).features[0], {
    ...original, id: "p1", properties: { empty: null, tags: ["library"] }
  });
  assert.throws(() => normalize(dataset, { idField: "absent" }), /GeoJSON feature 1/);
});

test("rejects non-point input and accepts empty datasets", () => {
  const rows = features => readDataset(JSON.stringify({ type: "FeatureCollection", features }), "x.json");
  assert.throws(() => rows([{ type: "Feature", geometry: null }]), /Point geometry/);
  assert.throws(() => readDataset("{}"), /FeatureCollection/);
  assert.deepEqual(normalize(rows([])).features, []);
  assert.deepEqual(normalize(readDataset("id,x,y", "x.csv"), mapping).features, []);
});
