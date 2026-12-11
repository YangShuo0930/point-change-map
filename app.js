"use strict";
const el=id=>document.getElementById(id);
const colors={Added:"#007352",Removed:"#a13d42",Moved:"#995500",Unchanged:"#5e6772"};
let rows=[];
let version=0;
function render(data,label){
  rows=data;
  el("source").textContent=label;
  el("summary").textContent=Object.keys(colors).map(k=>k+" "+rows.filter(r=>r.status===k).length).join("   ·   ");
  el("download").disabled=!rows.some(r=>r.status!=="Unchanged");
  const body=el("body"); body.replaceChildren();
  for(const r of rows.slice(0,1000)){
    const tr=body.insertRow();
    for(const value of [r.id,r.status,r.distance===null?"—":r.distance.toFixed(1)])tr.insertCell().textContent=value;
  }
  if(rows.length>1000)el("summary").textContent+=" · Table preview: first 1,000";
  const ctx=el("map").getContext("2d");ctx.clearRect(0,0,900,360);
  ctx.strokeStyle="#d8dfd1";ctx.beginPath();
  for(let x=0;x<=900;x+=50){ctx.moveTo(x,0);ctx.lineTo(x,360);}
  for(let y=0;y<=360;y+=50){ctx.moveTo(0,y);ctx.lineTo(900,y);}ctx.stroke();
  if(!rows.length)return;
  let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity;
  for(const r of rows)for(const p of [r.before,r.after])if(p){west=Math.min(west,p[0]);east=Math.max(east,p[0]);south=Math.min(south,p[1]);north=Math.max(north,p[1]);}
  const cos=Math.cos((south+north)*Math.PI/360),scale=Math.min(780/Math.max(.00001,(east-west)*cos),260/Math.max(.00001,north-south));
  const xy=p=>[450+(p[0]-(east+west)/2)*cos*scale,180-(p[1]-(north+south)/2)*scale];
  for(const r of rows){
    ctx.fillStyle=ctx.strokeStyle=colors[r.status];ctx.lineWidth=2;
    const [x,y]=xy(r.after||r.before);
    if(r.status==="Moved"){const [a,b]=xy(r.before);ctx.beginPath();ctx.arc(a,b,5,0,2*Math.PI);ctx.stroke();ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(x,y);ctx.stroke();}
    ctx.beginPath();ctx.arc(x,y,6,0,2*Math.PI);ctx.fill();
    if(rows.length<=12){ctx.fillText(r.id.slice(0,20),x+8,y-8);}
  }
}
function demo(){
  version++;
  const pack=items=>({type:"FeatureCollection",features:items.map(([id,x,y])=>({type:"Feature",id,properties:{},geometry:{type:"Point",coordinates:[x,y]}}))});
  render(compare(pack([["Library",103.82,1.32],["Clinic",103.83,1.34],["Playground",103.84,1.33]]),pack([["Library",103.82,1.32],["Clinic",103.836,1.336],["Park",103.85,1.325]]),"",20),"Singapore demo · fictional facilities");
}
el("demo").onclick=demo;
el("run").onclick=async()=>{
  const current=++version;
  try{
    const files=[el("oldFile").files[0],el("newFile").files[0]];
    if(files.some(f=>!f))throw Error("Choose both files.");
    const data=await Promise.all(files.map(async f=>JSON.parse(await f.text())));
    if(version===current)render(compare(...data,el("field").value.trim(),el("limit").valueAsNumber),files.map(f=>f.name).join(" → "));
  }catch(e){if(version===current){render([],"File comparison");el("summary").textContent=e.message;}}
};
el("download").onclick=()=>{
  const features=rows.filter(r=>r.status!=="Unchanged").map(r=>({type:"Feature",id:r.id,properties:{status:r.status,distance_m:r.distance},geometry:r.status==="Moved"?{type:"LineString",coordinates:[r.before,r.after]}:{type:"Point",coordinates:r.after||r.before}}));
  const url=URL.createObjectURL(new Blob([JSON.stringify({type:"FeatureCollection",features})],{type:"application/geo+json"}));
  const a=document.createElement("a");a.href=url;a.download="facility-changes.geojson";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
demo();
