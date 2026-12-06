# What the tour says about its data, checked. Run from the repository root:
#
#   Rscript teaching/reproducible-research/_build/check-data.R
#
# The two tables are made by example/spotify.R from a Spotify export, which
# is not in this repository. This script reads the tables as they are
# committed. It stops if one of them holds more than it may, or if a number
# on the page no longer holds. Needs base R only.

tour <- "teaching/reproducible-research"

# --- example/spotify.csv: hours of music and of podcasts by quarter ----------
# The table may hold these four columns and nothing finer than a quarter.
spotify <- read.csv(file.path(tour, "example/spotify.csv"))
quarter <- as.Date(spotify$quarter)
stopifnot(
  identical(names(spotify), c("quarter", "kind", "hours", "days")),
  identical(sort(unique(spotify$kind)), c("music", "podcast")),
  nrow(spotify) == 2 * length(unique(quarter)),
  !anyNA(spotify),
  all(format(quarter, "%m-%d") %in% c("01-01", "04-01", "07-01", "10-01")),
  all(spotify$days >= 30 & spotify$days <= 92)
)
last_day <- max(quarter) + spotify$days[quarter == max(quarter)][1] - 1
podcasts_2026 <- spotify$kind == "podcast" & format(quarter, "%Y") == "2026"
listening <- list(
  hours = round(sum(spotify$hours)),
  first_quarter = format(min(quarter)),
  last_day = format(last_day),
  years = as.numeric(last_day - min(quarter) + 1) / 365.25,
  podcasts_2026_by_365 = round(sum(spotify$hours[podcasts_2026]) / 365, 1),
  podcasts_2026_by_days = round(sum(spotify$hours[podcasts_2026]) /
                                  sum(spotify$days[podcasts_2026]), 1)
)
str(listening)
stopifnot(
  listening$first_quarter == "2014-04-01",   # "the data start in April 2014"
  substr(listening$last_day, 1, 7) == "2026-09",   # "and stop in September 2026"
  listening$years > 12, listening$years < 13,      # the paper's title: twelve years
  listening$podcasts_2026_by_365 == 1.5,     # "where the first version had 1.5"
  listening$podcasts_2026_by_days == 2.0     # "2.0 hours of podcasts a day"
)

# --- example/artists.csv: one row for each artist, without the name -----------
# The table may hold these two columns: the year of the first play of 30
# seconds or more, and the hours in all, to one decimal.
artists <- read.csv(file.path(tour, "example/artists.csv"))
stopifnot(
  identical(names(artists), c("first_year", "hours")),
  !anyNA(artists),
  all(artists$first_year == floor(artists$first_year)),
  all(artists$hours >= 0),
  all(abs(artists$hours * 10 - round(artists$hours * 10)) < 1e-8),
  !is.unsorted(artists$first_year)
)
new <- table(artists$first_year)
music <- spotify$kind == "music"
music_by_year <- tapply(spotify$hours[music], format(quarter[music], "%Y"), sum)
rings <- list(
  artists = nrow(artists),
  first_year = min(artists$first_year),
  last_year = max(artists$first_year),
  new_2014 = new[["2014"]],
  by_2016 = sum(new[c("2014", "2015", "2016")]),
  most_music = names(which.max(music_by_year)),
  new_2017 = new[["2017"]],
  new_2021 = new[["2021"]],
  fewest_full_year = names(which.min(new[as.character(2015:2025)])),
  new_2023 = new[["2023"]],
  first_three_share = round(100 * sum(artists$hours[artists$first_year <= 2016]) /
                              sum(artists$hours)),
  # hours are rounded to one decimal: 0.1 or less is under nine minutes
  under_nine_minutes = mean(artists$hours <= 0.1)
)
str(rings)
stopifnot(
  rings$first_year == 2014, rings$last_year == 2026,
  rings$new_2014 == 124,                    # "It starts in 2014 with 124 artists"
  rings$by_2016 == 1948,                    # "By the end of 2016 there are 1,948"
  rings$most_music == "2017",               # "2017 is the year with the most music"
  rings$new_2017 == 1093,                   # "It adds 1,093 artists"
  rings$new_2021 == 246,                    # "2021 adds 246,
  rings$fewest_full_year == "2021",         #  the fewest of any full year"
  rings$new_2023 == 994,                    # "994 new artists"
  rings$artists == 8235,                    # "By September 2026 there are 8,235"
  rings$first_three_share == 59,            # "the first three rings got 59% of all the hours"
  abs(rings$under_nine_minutes - 0.5) < 0.01   # "Half of the artists got less than nine minutes"
)
cat("All statements hold.\n")
