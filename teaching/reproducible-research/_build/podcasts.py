"""example/podcasts.csv and example/podcast_shows.csv: what the podcasts are about.

The Spotify export names the show of every podcast episode but not its
subject. The subject comes from a table that sorts each show into a topic and
a language by hand. That table is not in this repository: it names every show.
This script reads it and the export on this machine and asks no outside
service about any show.

  python podcasts.py <folder of the export> <table of shows> <out folder>

<table of shows> is a CSV with the columns raw_name, show, topic, language:
the show's name as the export has it, the name to print, its topic, its
language. A show that the table does not list gets the topic "Other" and the
language that most of its titles are in (German if most of them hold a German
word or letter, English otherwise).

It writes two tables into <out folder>:

  podcasts.csv       quarter, topic, language, hours
                     One row for each quarter, topic and language with any
                     listening. No show, no episode.
  podcast_shows.csv  show, topic, language, hours
                     The NAMED shows with the most hours, in all, without any
                     date. No other show is named in any table.

The rules for what counts are those of example/spotify.R: a play counts in the
quarter in which it ended (UTC), a record that the export repeats counts once,
and only the quarters of spotify.csv are kept. So the hours of podcasts.csv add
up to the podcast hours of spotify.csv, quarter by quarter; the script stops if
they do not. Needs pandas.
"""
import glob
import json
import os
import re
import sys

import pandas as pd

NAMED = 25  # the shows with the most hours that carry their name
GERMAN = re.compile(
    r"[äöüß]|\b(?:der|die|das|und|mit|ist|nicht|wie|ein|eine|für|über|auf|zum|zur|vom|wir|ich)\b",
    re.IGNORECASE,
)
HERE = os.path.dirname(os.path.abspath(__file__))
QUARTERLY = os.path.join(HERE, "..", "example", "spotify.csv")


def plays(folder):
    """Every record of the export once, with the fields this script uses."""
    files = sorted(glob.glob(os.path.join(folder, "*.json")))
    if not files:
        sys.exit(f"No JSON files in {folder}")
    frames = []
    for file in files:
        frame = pd.DataFrame(json.load(open(file, encoding="utf-8")))
        frame["video"] = "Video" in os.path.basename(file)
        frames.append(frame)
    return pd.concat(frames, ignore_index=True).drop_duplicates()


def main(folder, table, out):
    pod = plays(folder)
    pod = pod[pod["spotify_episode_uri"].notna()].copy()
    ended = pd.to_datetime(pod["ts"], utc=True)
    pod["quarter"] = ended.dt.tz_localize(None).dt.to_period("Q").dt.start_time.dt.strftime("%Y-%m-%d")
    pod["hours"] = pod["ms_played"] / 3600000

    # The quarters of the paper's table, and its podcast hours to check against
    paper = pd.read_csv(QUARTERLY)
    paper = paper[paper["kind"] == "podcast"].set_index("quarter")["hours"]
    pod = pod[pod["quarter"].isin(paper.index)]

    raw = pod["episode_show_name"].fillna("").str.strip()
    shows = pd.read_csv(table)
    shows = shows.assign(raw_name=shows["raw_name"].str.strip()).set_index("raw_name")
    german = (raw + " " + pod["episode_name"].fillna("")).str.contains(GERMAN)
    guessed = german.groupby(raw).mean().gt(0.5).map({True: "German", False: "English"})
    pod["show"] = raw.map(shows["show"]).fillna(raw)
    pod["topic"] = raw.map(shows["topic"]).fillna("Other")
    pod["language"] = raw.map(shows["language"]).fillna(raw.map(guessed))

    by_quarter = pod.groupby("quarter")["hours"].sum().round(1)
    off = (by_quarter.reindex(paper.index, fill_value=0) - paper).abs()
    if off.max() > 0.05:
        sys.exit(f"The podcast hours differ from spotify.csv, most in {off.idxmax()}: {off.max():.2f} hours")

    topics = (pod.groupby(["quarter", "topic", "language"], as_index=False)["hours"].sum()
              .assign(hours=lambda d: d["hours"].round(1)))
    topics = topics[topics["hours"] > 0]
    topics.to_csv(os.path.join(out, "podcasts.csv"), index=False)

    named = (pod.groupby("show", as_index=False)
             .agg(topic=("topic", "first"), language=("language", "first"), hours=("hours", "sum"))
             .sort_values("hours", ascending=False).head(NAMED)
             .assign(hours=lambda d: d["hours"].round(1)))
    named.to_csv(os.path.join(out, "podcast_shows.csv"), index=False)

    total = pod["hours"].sum()
    print(f"{len(topics)} rows in podcasts.csv, {total:.0f} hours of podcasts, "
          f"{pod['show'].nunique()} shows; the {NAMED} named shows hold "
          f"{100 * named['hours'].sum() / total:.0f}% of the hours; "
          f"topic 'Other': {100 * pod.loc[pod['topic'] == 'Other', 'hours'].sum() / total:.1f}%")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
