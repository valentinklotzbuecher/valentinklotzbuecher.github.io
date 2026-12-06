"""example/countries.csv: the hours of music by the artist's country.

The Spotify export names artists but not where they are from. This script
finds a country for each artist in MusicBrainz, a public catalogue of music
whose data are in the public domain (CC0). It does so on this machine: it
downloads the catalogue's tables and never asks the catalogue about a single
artist, so nothing about the listening leaves the machine.

The table it writes has no names: one row for each country with at least
three artists, and one last row for all the other countries together.

Four steps, run from any folder. <work> is a scratch folder outside every
repository: it holds the artists' names.

  python countries.py names <folder of the export> <work>
  curl -o <work>/area.tar.xz    $DUMP/area.tar.xz
  python countries.py areas <work>
  curl -s $DUMP/artist.tar.xz | xz -dc | tar -xO mbdump/artist \\
    | python countries.py filter <work>
  python countries.py match <work> <countries.csv>

$DUMP is the latest folder under
https://data.metabrainz.org/pub/musicbrainz/data/json-dumps/ . The artists'
file is about 2 GB and is read as it arrives: it is not kept. Needs orjson.
"""
import csv
import glob
import json
import os
import re
import sys
import tarfile
import unicodedata

import orjson

FEWEST = 3   # a country with fewer artists goes into the last row


def plain(s):
    """A name without capitals, accents and signs, to match on."""
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.casefold().replace("&", " and ")
    return re.sub(r"[\W_]+", " ", s).strip()


def names(export, work):
    """The artists of the export with their hours, by the rules of
    example/spotify.R: exact duplicates dropped, songs in the video files
    dropped, artists that were never played for 30 seconds left out."""
    seen, hours, streamed = set(), {}, set()
    for path in sorted(glob.glob(os.path.join(export, "Streaming_History*json"))):
        video = "Video" in os.path.basename(path)
        with open(path, encoding="utf-8") as f:
            for play in json.load(f):
                key = (video, json.dumps(play, sort_keys=True))
                if key in seen:
                    continue
                seen.add(key)
                if play.get("spotify_episode_uri") or not play.get("spotify_track_uri") or video:
                    continue
                artist = play.get("master_metadata_album_artist_name")
                if artist is None:
                    continue
                ms = play.get("ms_played") or 0
                hours[artist] = hours.get(artist, 0) + ms / 3600000
                if ms >= 30000:
                    streamed.add(artist)
    with open(os.path.join(work, "names.tsv"), "w", encoding="utf-8", newline="") as f:
        out = csv.writer(f, delimiter="\t")
        out.writerow(["artist", "hours", "plain"])
        for artist in sorted(streamed):
            out.writerow([artist, f"{hours[artist]:.6f}", plain(artist)])
    print(len(streamed), "artists,", round(sum(hours[a] for a in streamed), 1), "hours")


def areas(work):
    """Every area's country, found by climbing its "part of" links."""
    known, parent = {}, {}
    with tarfile.open(os.path.join(work, "area.tar.xz")) as tar:
        for line in tar.extractfile("mbdump/area"):
            a = orjson.loads(line)
            iso1 = a.get("iso-3166-1-codes") or []
            iso2 = a.get("iso-3166-2-codes") or []
            known[a["id"]] = (a.get("name") or "", iso1[0] if iso1 else "", iso2[0] if iso2 else "")
            for r in a.get("relations") or []:
                if r.get("type") == "part of" and r.get("direction") == "backward" and r.get("area"):
                    parent.setdefault(a["id"], []).append(r["area"]["id"])

    def country(i, seen=()):
        name, iso1, iso2 = known.get(i, ("", "", ""))
        if iso1:
            return iso1
        if iso2:
            return iso2.split("-")[0]
        for p in parent.get(i, []):
            if p not in seen:
                c = country(p, seen + (i,))
                if c:
                    return c
        return ""

    with open(os.path.join(work, "areas.tsv"), "w", encoding="utf-8", newline="") as f:
        out = csv.writer(f, delimiter="\t")
        out.writerow(["id", "country", "name"])
        for i, (name, iso1, iso2) in known.items():
            # a country's own name, for the table
            out.writerow([i, country(i), name if iso1 else ""])
    print(len(known), "areas")


def filter_(work):
    """Read the catalogue's artists, one JSON object a line, from standard
    input. Keep those whose name or alias is one of the wanted names."""
    with open(os.path.join(work, "names.tsv"), encoding="utf-8") as f:
        wanted = {row["plain"] for row in csv.DictReader(f, delimiter="\t")}
    wanted.discard("")

    def area(x):
        if not x:
            return None
        return {"id": x.get("id"), "iso1": x.get("iso-3166-1-codes") or [],
                "iso2": x.get("iso-3166-2-codes") or []}

    n = kept = 0
    with open(os.path.join(work, "candidates.jsonl"), "wb") as out:
        for line in sys.stdin.buffer:
            n += 1
            try:
                a = orjson.loads(line)
            except orjson.JSONDecodeError:
                continue
            hits = {}
            name = plain(a.get("name") or "")
            if name in wanted:
                hits[name] = "name"
            for alias in a.get("aliases") or []:
                p = plain(alias.get("name") or "")
                if p in wanted and p not in hits:
                    hits[p] = "alias"
            if not hits:
                continue
            kept += 1
            rating = a.get("rating") or {}
            out.write(orjson.dumps({
                "name": a.get("name") or "", "hits": hits, "country": a.get("country") or "",
                "area": area(a.get("area")), "begin": area(a.get("begin-area")),
                # how much the catalogue knows about the entry
                "known": len(a.get("relations") or []) + 3 * len(a.get("tags") or [])
                         + (rating.get("votes-count") or 0) + len(a.get("aliases") or []),
            }) + b"\n")
    print(n, "artists read,", kept, "kept", file=sys.stderr)


def match(work, target):
    """Give each artist a country and add the hours up by country."""
    area_country, country_name = {}, {}
    with open(os.path.join(work, "areas.tsv"), encoding="utf-8") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            area_country[row["id"]] = row["country"]
            if row["name"]:
                country_name[row["country"]] = row["name"]

    def of_area(a):
        if not a:
            return ""
        if a["iso1"]:
            return a["iso1"][0]
        if a["iso2"]:
            return a["iso2"][0].split("-")[0]
        return area_country.get(a["id"], "")

    entries = {}
    with open(os.path.join(work, "candidates.jsonl"), "rb") as f:
        for line in f:
            c = orjson.loads(line)
            country = c["country"] or of_area(c["area"]) or of_area(c["begin"])
            for name, via in c["hits"].items():
                entries.setdefault(name, []).append((via, -c["known"], country, c["name"]))

    with open(os.path.join(work, "names.tsv"), encoding="utf-8") as f:
        artists = list(csv.DictReader(f, delimiter="\t"))
    total = sum(float(a["hours"]) for a in artists)
    by_country, placed, doubtful = {}, 0.0, 0.0
    for a in artists:
        # The closer the spelling, the better: the very same name, the same
        # but for capitals, the same but for signs and accents, an alias.
        # Within one kind the entry the catalogue knows most about wins.
        def kind(e):
            if e[0] != "name":
                return 3
            return 0 if e[3] == a["artist"] else 1 if e[3].casefold() == a["artist"].casefold() else 2
        found = sorted((kind(e),) + e[1:] for e in entries.get(a["plain"], []))
        if not found or not found[0][2]:
            continue
        best, hours = found[0], float(a["hours"])
        # codes that are not countries of today: Europe, the world, the Soviet Union
        if best[2] in ("XE", "XW", "SU"):
            continue
        placed += hours
        # a namesake of the same kind, from another country, at least half as well known
        if any(e[0] == best[0] and e[2] and e[2] != best[2] and -e[1] * 2 >= -best[1] for e in found[1:]):
            doubtful += hours
        row = by_country.setdefault(best[2], [0, 0.0])
        row[0] += 1
        row[1] += hours

    shown = sorted(((c, n, h) for c, (n, h) in by_country.items() if n >= FEWEST), key=lambda r: -r[2])
    rest = [(c, n, h) for c, (n, h) in by_country.items() if n < FEWEST]
    with open(target, "w", encoding="utf-8", newline="") as f:
        out = csv.writer(f)
        out.writerow(["code", "country", "artists", "hours"])
        for c, n, h in shown:
            out.writerow([c, country_name.get(c, c), n, f"{h:.1f}"])
        out.writerow(["", f"{len(rest)} other countries", sum(r[1] for r in rest), f"{sum(r[2] for r in rest):.1f}"])
    print(len(artists), "artists,", round(total, 1), "hours")
    print("with a country:", sum(n for n, h in by_country.values()), "artists,",
          f"{placed / total:.1%} of the hours; doubtful: {doubtful / total:.1%} of the hours")
    print(len(shown), "countries in the table,", len(rest), "in its last row")


if __name__ == "__main__":
    step, args = sys.argv[1], sys.argv[2:]
    {"names": names, "areas": areas, "filter": filter_, "match": match}[step](*args)
