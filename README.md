# Point Change Map

Compare two versions of a facility inventory in your browser. See which records were added, removed, moved or edited, then send the changes to a spreadsheet or QGIS.

**[Open the tool](https://yangshuo0930.github.io/point-change-map/)** · **[Singapore rail case study](docs/transit-case.md)** · [Product research](docs/product-research.md)

![Point Change Map showing a fixture comparison and the change review table](docs/preview.png)

## Try it in a minute

1. Open the tool. The opening sample shows a fictional Singapore inventory with changes across all four categories.
2. Select **Singapore rail case** to compare eight Downtown Line station records across two published releases. At a 20 m tolerance, five station coordinates merit a closer look.
3. Select a record ID or a point on the plot to see the earlier and later coordinates and field values. Use the change counts to filter the review.

## Compare your own files

1. Choose or drop an earlier and a later file. Each can be a UTF-8, comma-delimited CSV or GeoJSON Point FeatureCollection.
2. Pick a stable, unique ID in each file. CSV also needs longitude and latitude columns. GeoJSON can use a feature ID or a property. Both files use WGS84 longitude/latitude in decimal degrees.
3. Choose a movement tolerance and compare. A matched point counts as moved when the distance exceeds the tolerance. Field edits are still listed for moved points. Clear **Check attribute edits** to compare locations alone.
4. Export all changed records as CSV or GeoJSON. CSV includes both sets of coordinates and the field changes. The GeoJSON output is a Point layer for QGIS. It uses the later position when present and the earlier position for removed records, with the earlier coordinates also available in properties.

The map shows a local coordinate plot with pan, zoom, point selection and movement tracks. The table supports ID search and pagination. A missing ID in the later file indicates a missing record in that version. For an actual opening, closure or relocation, check the underlying source.

Files stay in the browser. Each input is limited to 25 MB and 100,000 points. Attribute comparison uses exact field names and values. For example, a CSV text value of "42" differs from a GeoJSON number of 42. The plot and approximate straight-line distances are intended for local-scale review.

## Run locally

Download a copy of the repository and open **index.html** in a modern browser. The application and both examples work offline. Run the comparison and import tests with Node.js using **node --test**.

## 中文简介

在浏览器里比较两版设施或站点清单。上传 CSV 或 GeoJSON，按唯一编号配对，查看新增、缺失、移动和字段修改，并导出到 Excel 或 QGIS。网页内置一个虚构设施示例和两版新加坡地铁点位的真实数据案例。
