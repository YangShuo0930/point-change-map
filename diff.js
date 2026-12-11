"use strict";
function indexPoints(collection, field) {
  if (collection?.type !== "FeatureCollection" || !Array.isArray(collection.features))
    throw Error("Expected a GeoJSON FeatureCollection.");
  const points = new Map();
  for (const [i, feature] of collection.features.entries()) {
    const coords = feature?.geometry?.coordinates;
    if (feature?.type !== "Feature" || feature.geometry?.type !== "Point" ||
        !Array.isArray(coords) || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1]) ||
        Math.abs(coords[0]) > 180 || Math.abs(coords[1]) > 90)
      throw Error("Invalid longitude/latitude point at row " + (i + 1));
    const raw = field ? feature.properties?.[field] : feature.id;
    if (!["number","string"].includes(typeof raw) || !String(raw).trim())
      throw Error("Missing ID at row " + (i + 1));
    const id = String(raw);
    if (points.has(id)) throw Error("Duplicate ID: " + id);
    points.set(id, coords.slice(0, 2));
  }
  return points;
}
function metres(a,b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b[1]-a[1])*rad/2)**2 + Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin((b[0]-a[0])*rad/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}
function compare(oldData,newData,field="",threshold=0) {
  if (!Number.isFinite(threshold) || threshold<0) throw Error("Enter a non-negative distance.");
  const old=indexPoints(oldData,field), next=indexPoints(newData,field);
  return Array.from(new Set([...old.keys(), ...next.keys()]), id => {
    const before=old.get(id), after=next.get(id);
    const distance=before && after ? metres(before,after) : null;
    const status=!before ? "Added" : !after ? "Removed" : distance>threshold ? "Moved" : "Unchanged";
    return {id,status,before,after,distance};
  });
}
if (typeof module !== "undefined") module.exports={compare,metres};
