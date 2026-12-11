# Auditing Singapore MRT station coordinates across two data versions

An accessibility study might rerun its walking catchments after refreshing its station inventory. This example identifies which source points in the refreshed inventory merit a look before rerunning the analysis. It uses eight Downtown Line station codes, DT1 through DT8, from two published versions of the same community-maintained dataset.

## Run the case

1. Load the Singapore transit example at the [online demo](https://yangshuo0930.github.io/point-change-map/).
2. Compare by `station_code` at 20 metres. Select DT1 to inspect its points and the change to its `source` field.
3. Export the changes for review. In a planning workflow, confirm large discrepancies against the intended access point before using the updated coordinates.

To reproduce the input files, download the [July 2025 CSV](https://raw.githubusercontent.com/elliotwutingfeng/singapore_train_station_coordinates/786e1f17ac81/stations.csv) and [February 2026 CSV](https://raw.githubusercontent.com/elliotwutingfeng/singapore_train_station_coordinates/e1db52785bbb/operational_stations.csv). Keep the rows whose station codes are exactly DT1 through DT8 and retain `station_code`, `station_name`, `lat`, `lon` and `source`. Use `lon` for longitude and `lat` for latitude.

## What the comparison shows

Both samples contain the same eight station codes. **Five** coordinate differences exceed 20 metres and **seven** records change their source label. With attribute comparison enabled, the interface reports five moved points, two records with field changes only and one unchanged record. No codes are added or removed. Distances are straight-line estimates rounded to one decimal place.

| Code | Station | Coordinate difference | Source recorded in the two releases |
| --- | --- | ---: | --- |
| DT1 | Bukit Panjang | 107.5 m | OneMap → URA |
| DT2 | Cashew | 57.7 m | OneMap → URA |
| DT3 | Hillview | 1.0 m | OneMap → URA |
| DT4 | Hume | <0.1 m | URA → URA |
| DT5 | Beauty World | 0.5 m | OneMap → URA |
| DT6 | King Albert Park | 108.1 m | OneMap → URA |
| DT7 | Sixth Avenue | 40.1 m | OneMap → URA |
| DT8 | Tan Kah Kee | 59.3 m | OneMap → URA |

The dates refer to publication of the CSV versions. These differences describe how the two releases represent each station. Inferring a physical relocation or a change in pedestrian access would require independent evidence. This example covers one slice of the Downtown Line and uses a review threshold chosen for the exercise.

## Data attribution

The example extracts the station coordinates and source labels from Elliot Wuting Feng's Singapore Train Station Coordinates. Contains information from the Singapore Land Authority via OneMap and the Urban Redevelopment Authority via data.gov.sg, made available under the Singapore Open Data Licence v1.0. The repository records the data sources and licensing for each version. [July 2025 source and licence](https://github.com/elliotwutingfeng/singapore_train_station_coordinates/blob/786e1f17ac81/LICENSE-DATASET.md) · [February 2026 source and licence](https://github.com/elliotwutingfeng/singapore_train_station_coordinates/blob/e1db52785bbb/LICENSE-DATASET.md) · [Singapore Open Data Licence](https://data.gov.sg/open-data-licence)
