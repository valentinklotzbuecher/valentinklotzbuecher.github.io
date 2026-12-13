# Two small tables from a Spotify export. You can run this on your own. Ask
# Spotify for your "Extended streaming history"; it arrives as a folder of
# JSON files. Put the folder next to this script. Then run the script: in
# RStudio with Source, or in a terminal:
#
#   Rscript spotify.R "Spotify Extended Streaming History"
#
# The name of the folder can be left out if it is the one above.
#
# spotify.csv: hours of music and of podcasts by quarter.
# artists.csv: one row per artist, without the name.
#
# Neither holds a day, a song or a name.

library(tidyverse)
library(jsonlite)

# The folder of the export: named on the command line, or under the name
# that the export comes with
folder <- commandArgs(trailingOnly = TRUE)[1]
if (is.na(folder)) folder <- "Spotify Extended Streaming History"
files <- list.files(folder, "^Streaming_History.*json$", full.names = TRUE)
if (length(files) == 0) stop("No Streaming_History files in ", folder)

# One row per play, from all files. A play has the time it ended (ts, in
# UTC), how long it lasted (ms_played) and what was played.
plays <- files |>
  map(\(file) fromJSON(file) |> mutate(video = str_detect(file, "Video"))) |>
  bind_rows() |>
  distinct() |>                        # the export repeats some records
  mutate(
    kind = case_when(
      !is.na(spotify_episode_uri) ~ "podcast",
      # in the video files, songs are clips of a few seconds
      !is.na(spotify_track_uri) & !video ~ "music"
    ),
    day = as_date(ymd_hms(ts)),
    quarter = floor_date(day, "quarter")
  ) |>
  filter(!is.na(kind))                 # audiobooks are left out

# The days the export covers in each quarter: the first and the last
# quarter are not complete
days <- tibble(day = seq(min(plays$day), max(plays$day), by = "day")) |>
  count(quarter = floor_date(day, "quarter"), name = "days")

spotify <- plays |>
  count(quarter, kind, wt = ms_played / 3600000, name = "hours") |>
  complete(quarter = days$quarter, kind, fill = list(hours = 0)) |>
  left_join(days, by = "quarter") |>
  filter(days >= 30) |>                # a quarter needs a month of data
  mutate(hours = round(hours, 1))

write_csv(spotify, "spotify.csv")

# One row per artist: the year of the first play of 30 seconds or more, and
# the hours in all. The name is left behind.
music <- plays |>
  filter(kind == "music") |>
  rename(artist = master_metadata_album_artist_name)

artists <- music |>
  filter(ms_played >= 30000) |>
  summarise(first_year = min(year(day)), .by = artist) |>
  left_join(summarise(music, hours = sum(ms_played) / 3600000, .by = artist),
            by = "artist") |>
  arrange(first_year, desc(hours)) |>
  transmute(first_year, hours = round(hours, 1))

write_csv(artists, "artists.csv")
