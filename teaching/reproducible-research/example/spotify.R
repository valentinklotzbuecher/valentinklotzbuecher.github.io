# spotify.csv: hours of music and of podcasts by quarter, made from a Spotify
# export. You can run this on your own. Ask Spotify for your "Extended
# streaming history"; it arrives as a folder of JSON files. Then:
#
#   Rscript spotify.R "Spotify Extended Streaming History"
#
# The table has four columns and nothing finer than a quarter: no days, no
# songs, no artists.

library(tidyverse)
library(jsonlite)

folder <- commandArgs(trailingOnly = TRUE)[1]
if (is.na(folder)) stop("Give the folder of the export, in quotes.")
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
