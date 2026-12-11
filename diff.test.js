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
