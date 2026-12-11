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
