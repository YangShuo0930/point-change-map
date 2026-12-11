# Point Change Map

[Open the interactive demo](https://yangshuo0930.github.io/point-change-map/)

A browser tool for planners comparing two editions of a facility inventory. Find added, removed and relocated facilities, inspect movement distances, and download the changes for QGIS. The opening example contains four fictional facilities in Singapore.

1. Open **Compare your own GeoJSON files** and choose the earlier and later Point FeatureCollections.
2. Enter a stable ID property shared by both editions, or leave it blank to use GeoJSON feature IDs.
3. Choose a movement threshold in metres and compare. Export the changed features as GeoJSON. A moved facility is a line from its earlier location to its later location.

Coordinates must be WGS84 longitude/latitude. IDs must be unique within each edition. This tool compares positions only. An absent ID means the record disappeared from the inventory; field verification is needed to establish whether a facility closed. The coordinate plot is designed for local study areas. The table previews up to 1,000 records; counts and export cover the full input.

Files stay in the browser. To use offline, download the repository and open index.html. No installation or map API key is required.

Run the comparison tests with Node.js: `node --test diff.test.js`.
