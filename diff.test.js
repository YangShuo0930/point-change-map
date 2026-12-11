const {test}=require("node:test");
const assert=require("node:assert/strict");
const {compare}=require("./diff");
const pack=(...items)=>({type:"FeatureCollection",features:items.map(([id,x])=>({type:"Feature",properties:{key:id},geometry:{type:"Point",coordinates:[x,0]}}))});
test("matches stable property IDs and applies threshold",()=>{
 const rows=compare(pack(["a",0],["b",1],["c",2]),pack(["a",0.00001],["b",1.01],["d",3]),"key",20);
 assert.deepEqual(rows.map(r=>r.status),["Unchanged","Moved","Removed","Added"]);
 assert.ok(Math.abs(rows[1].distance-1112)<1);
});
test("rejects duplicate IDs, missing IDs and invalid coordinates",()=>{
 for(const input of [pack(["a",0],["a",1]),pack([undefined,0]),pack(["a",190])])assert.throws(()=>compare(input,pack(),"key"));
});
test("supports empty collections and feature-level IDs",()=>{
 assert.deepEqual(compare(pack(),pack()),[]);
 const input=pack(["x",0]);input.features[0].id=0;
 assert.equal(compare(input,input)[0].status,"Unchanged");
});

test("reports sheet edits independently from movement, preserving missing values",()=>{
 const earlier=pack(["a",103],["b",104],["c",105]);
 const later=pack(["a",103],["b",104.01],["c",105]);
 earlier.features[0].properties={key:"a", open:null, name:"Old"};
 later.features[0].properties={key:"a", name:"New"};
 earlier.features[1].properties.open=true;
 later.features[1].properties.open=false;
 earlier.features[2].properties.info={a:1,b:[2,3]};
 later.features[2].properties.info={b:[2,3],a:1};
 const rows=compare(earlier,later,"key",20,true);
 assert.deepEqual(rows.map(r=>r.status),["Edited","Moved","Unchanged"]);
 assert.deepEqual(rows[0].edits,[{name:"open",previous:null,current:undefined},{name:"name",previous:"Old",current:"New"}]);
 assert.equal(rows[1].edits.length,1);
});
test("exports a single GIS point layer and neutralizes CSV formula IDs",()=>{
 const {changesGeoJSON,changesCsv}=require("./diff");
 const rows=compare(pack(["=1+1",-10]),pack(["new",44]),"key");
 assert.match(changesCsv(rows), /"'=1\+1","Removed"/);
 assert.match(changesCsv(rows), /"-10"/);
 assert.deepEqual(changesGeoJSON(rows).features.map(f=>f.geometry.coordinates),[[-10,0],[44,0]]);
});

test("checks only the requested attribute names, including missing vs null", () => {
  const before = pack(["a", 0]);
  const after = pack(["a", 0]);
  Object.assign(before.features[0].properties, { name: "Clinic", status: null, updated: "Mon" });
  Object.assign(after.features[0].properties, { name: "Health centre", updated: "Tue" });
  const options = { comparePositions: true, compareAttributes: true, fields: ["status", "key", "STATUS"] };
  const [result] = compare(before, after, "key", 0, options);
  assert.equal(result.status, "Edited");
  assert.deepEqual(result.edits, [{ name: "status", previous: null, current: undefined }]);

  const [withoutFields] = compare(before, after, "key", 0, { ...options, fields: [] });
  assert.equal(withoutFields.status, "Unchanged");
  assert.deepEqual(withoutFields.edits, []);
});

test("attributes-only mode ignores movement and preserves added and removed IDs", () => {
  const before = pack(["moved", 0], ["edited", 0], ["removed", 0]);
  const after = pack(["moved", 1], ["edited", 1], ["added", 0]);
  before.features[1].properties.name = "Old clinic";
  after.features[1].properties.name = "New clinic";
  const options = { comparePositions: false, compareAttributes: true, fields: null };
  const rows = compare(before, after, "key", NaN, options);
  assert.deepEqual(rows.map(row => row.status), ["Unchanged", "Edited", "Removed", "Added"]);
  assert.ok(rows.every(row => row.distance === null));
  assert.deepEqual(rows[1].edits, [{ name: "name", previous: "Old clinic", current: "New clinic" }]);
  assert.deepEqual(rows[0].before, [0, 0]);
  assert.deepEqual(rows[0].after, [1, 0]);
});
