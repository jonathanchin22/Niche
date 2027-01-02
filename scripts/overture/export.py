#!/usr/bin/env python3
"""Export coffee and bubble tea places in whole countries from Overture Maps.

Overture (https://overturemaps.org) publishes open place data built from Meta,
Microsoft, Foursquare and other sources. It lists far more cafés than
OpenStreetMap does, so states and countries can be bulk-imported from it; the
app keeps seeding everywhere else from OSM on demand.

    pip install duckdb
    python3 scripts/overture/export.py --release latest --countries US,CA --out overture.json

`--names` (a regex, matched against the lower-cased name) also takes places of
any category whose name matches, which is how bubble tea shops listed as juice
bars, dessert shops or restaurants are found. The import itself is
scripts/places/import.mjs (run by the import-places GitHub Action).
"""
import argparse
import json
import re
import urllib.request
import xml.etree.ElementTree as ET

import duckdb

BUCKET = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com"

# Boxes around each country, so only the nearby parts of the data are read; the
# address says which country a place is in. West, south, east, north.
BOXES = {"US": (-180, 18, -66, 72), "CA": (-142, 41, -52, 84)}

CATEGORIES = ["coffee_shop", "cafe", "coffee_roastery", "espresso_bar", "bubble_tea_shop", "tea_room"]


def latest_release():
    """The newest release folder in Overture's public bucket, e.g. 2026-11-19.0."""
    with urllib.request.urlopen(f"{BUCKET}/?list-type=2&prefix=release/&delimiter=/", timeout=30) as res:
        tree = ET.parse(res)
    ns = {"s3": "http://s3.amazonaws.com/doc/2006-03-01/"}
    releases = [p.text.split("/")[1] for p in tree.findall(".//s3:CommonPrefixes/s3:Prefix", ns)]
    releases = [r for r in releases if re.fullmatch(r"\d{4}-\d{2}-\d{2}\.\d+", r)]
    if not releases:
        raise SystemExit("couldn't list Overture releases")
    return max(releases)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--release", required=True, help="an Overture release, e.g. 2026-09-23.1, or 'latest'")
    ap.add_argument("--countries", required=True, help=f"ISO codes with commas, from {', '.join(BOXES)}")
    ap.add_argument("--names", help="also take places of any category whose lower-cased name matches this regex")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    countries = args.countries.split(",")
    boxes = [BOXES[c] for c in countries]
    xmin, ymin = (min(b[i] for b in boxes) for i in (0, 1))
    xmax, ymax = (max(b[i] for b in boxes) for i in (2, 3))
    release = latest_release() if args.release == "latest" else args.release
    print(f"Overture release {release}")

    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs;")
    # The bucket is public: sign nothing.
    con.execute("CREATE OR REPLACE SECRET overture (TYPE S3, KEY_ID '', SECRET '', REGION 'us-west-2');")
    rows = con.execute(
        f"""
        SELECT id, names.primary AS name, taxonomy.primary AS category, taxonomy.alternates AS alternates,
               confidence, operating_status, bbox.xmin AS lng, bbox.ymin AS lat,
               addresses[1].freeform AS address, addresses[1].locality AS city,
               addresses[1].region AS state, addresses[1].country AS country,
               brand.names.primary AS brand, websites[1] AS website
        FROM read_parquet('s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*', hive_partitioning=1)
        WHERE bbox.xmin BETWEEN ? AND ? AND bbox.ymin BETWEEN ? AND ?
          AND addresses[1].country IN ({",".join("?" * len(countries))})
          AND (taxonomy.primary IN ({",".join("?" * len(CATEGORIES))})
               OR list_has_any(taxonomy.alternates, ['coffee_shop', 'cafe', 'coffee_roastery', 'bubble_tea_shop'])
               OR (? IS NOT NULL AND regexp_matches(lower(names.primary), ?)))
        """,
        [xmin, xmax, ymin, ymax, *countries, *CATEGORIES, args.names, args.names or ""],
    ).fetchall()
    cols = [d[0] for d in con.description]
    places = [dict(zip(cols, r)) for r in rows]

    with open(args.out, "w") as f:
        json.dump(places, f, default=str)
    print(f"{len(places)} places → {args.out}")


if __name__ == "__main__":
    main()
