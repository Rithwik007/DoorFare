# Timetable data

Raw feeds go in `data/raw/`, compiled feeds in `data/compiled/`. Both are git-ignored (decision 0024). Restart the server after compiling; each compiled network appears in "Plan a trip".

## Hyderabad · metro and city buses as one network (recommended)

After saving both zips below, compile them together so trips can mix bus and metro:

```powershell
node --max-old-space-size=6144 tools/build-timetable.mts hyderabad data/raw/hmrl.zip,data/raw/tgsrtc.zip "Hyderabad · Metro + city buses" "Contains data provided by Hyderabad Metro Rail Ltd. and by TGSRTC via Open Data Telangana" "Open Government Licence - India; Government Open Data Licence - India"
```

Compiling a feed on its own (below) is still possible; remove `data/compiled/hmrl.json` and `tgsrtc.json` if you use the combined network, or both appear.

## Hyderabad · HMRL metro (official)

1. Fill the form at https://hmrl.co.in/open-data/; the download link arrives by email.
2. Save the zip as `data/raw/hmrl.zip`, then:

```powershell
node --max-old-space-size=6144 tools/build-timetable.mts hmrl data/raw/hmrl.zip "Hyderabad · Metro" "Contains data provided by Hyderabad Metro Rail Ltd." "Open Government Licence - India"
```

## Hyderabad · TGSRTC city buses (official)

Form at https://www.tgsrtc.telangana.gov.in/open-data. Save as `data/raw/tgsrtc.zip`:

```powershell
node --max-old-space-size=6144 tools/build-timetable.mts tgsrtc data/raw/tgsrtc.zip "Hyderabad · City buses" "Contains data provided by TGSRTC via Open Data Telangana" "Government Open Data Licence - India"
```

## Bengaluru · BMTC (unofficial, ODbL-1.0)

```powershell
New-Item -ItemType Directory -Force data/raw
Invoke-WebRequest https://raw.githubusercontent.com/Vonter/bmtc-gtfs/main/gtfs/bmtc.zip -OutFile data/raw/bmtc.zip
node --max-old-space-size=6144 tools/build-timetable.mts bmtc data/raw/bmtc.zip "Bengaluru · BMTC buses" "Contains BMTC timetable data from the unofficial bmtc-gtfs dataset by Vonter, sourced from the Namma BMTC app" "ODbL-1.0"
```

## Any-town network (decision 0037)

`timetables/regions.json` pins each feed by address and SHA-256. This downloads what is missing and writes the compact files the server prefers:

```powershell
node --max-old-space-size=2000 tools/build-region.mts --fetch
```

Add `--regions-only` to skip the city packs. The feeds state no licence, so `data/` keeps them out of Git.
