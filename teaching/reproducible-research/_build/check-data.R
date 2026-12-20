# What the tour and the course say about their data, checked. Run from the
# repository root:
#
#   Rscript teaching/reproducible-research/_build/check-data.R
#
# Two tables are made by example/spotify.R from a Spotify export, which is
# not in this repository, and a third by _build/countries.py from that export
# and a public catalogue. This script reads the tables as they are committed.
# It stops if one of them holds more than it may, or if a number on the page
# no longer holds. Needs base R only.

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
  hours_from_2020 = round(sum(spotify$hours[quarter >= as.Date("2020-01-01")])),
  quarters = length(unique(quarter)),
  first_quarter = format(min(quarter)),
  last_day = format(last_day),
  years = as.numeric(last_day - min(quarter) + 1) / 365.25,
  podcasts_2026_by_365 = round(sum(spotify$hours[podcasts_2026]) / 365, 1),
  podcasts_2026_by_days = round(sum(spotify$hours[podcasts_2026]) /
                                  sum(spotify$days[podcasts_2026]), 1)
)
# the plot's reading in the first tour
by_year <- function(kind) tapply(spotify$hours[spotify$kind == kind],
                                 format(quarter[spotify$kind == kind], "%Y"), sum)
rate <- spotify$hours / spotify$days
listening$music_peak <- format(quarter[spotify$kind == "music"][which.max(rate[spotify$kind == "music"])], "%Y")
listening$podcasts_ahead <- names(which(by_year("podcast") > by_year("music")))
str(listening)
stopifnot(
  listening$hours == 6549,             # course, day 1: "The data contain 6549 hours"
  listening$hours_from_2020 == 4594,   # course, day 1: "now says 4594 hours"
  listening$quarters == 50,            # course, day 1: "The data cover 50 quarters."
  listening$music_peak == "2017",                        # "I listened to the most music in 2017"
  identical(listening$podcasts_ahead, c("2025", "2026")),   # "Since 2025 ... more podcasts than music"
  listening$first_quarter == "2014-04-01",   # "the data start in April 2014"
  substr(listening$last_day, 1, 7) == "2026-09",   # "and end in September 2026"
  listening$years > 12, listening$years < 13,      # the paper's title: twelve years
  listening$podcasts_2026_by_365 == 1.5,     # "The first version showed 1.5"
  listening$podcasts_2026_by_days == 2.0     # "2.0 hours of podcasts per day"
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
  first_three_share = round(100 * sum(artists$hours[artists$first_year <= 2016]) /
                              sum(artists$hours)),
  # hours are rounded to one decimal: 0.1 or less is under nine minutes
  under_nine_minutes = mean(artists$hours <= 0.1)
)
str(rings)
stopifnot(
  rings$first_year == 2014, rings$last_year == 2026,
  rings$new_2014 == 124,                    # "The data start in 2014 with 124 artists"
  rings$by_2016 == 1948,                    # "At the end of 2016 there are 1,948 artists"
  rings$most_music == "2017",               # "2017 is the year with the most music"
  rings$new_2017 == 1093,                   # "It adds 1,093 artists"
  rings$new_2021 == 246,                    # "2021 adds 246 artists,
  rings$fewest_full_year == "2021",         #  the smallest number of a complete year"
  rings$artists == 8235,                    # "In September 2026 there are 8,235 artists"
  rings$first_three_share == 59,            # "The first three rings have 59% of all hours"
  abs(rings$under_nine_minutes - 0.5) < 0.01   # "Half of the artists have less than nine minutes"
)

# --- example/countries.csv: hours of music by the artist's country ------------
# The table may hold these four columns: a country's code and name, the
# number of artists and their hours. No country with fewer than three
# artists has a row of its own: the last row holds those together.
# "NA" is Namibia here, not a missing value.
countries <- read.csv(file.path(tour, "example/countries.csv"), na.strings = "",
                      stringsAsFactors = FALSE)
last <- nrow(countries)
stopifnot(
  identical(names(countries), c("code", "country", "artists", "hours")),
  !anyNA(countries[-last, ]), is.na(countries$code[last]),
  all(countries$artists[-last] >= 3),
  !anyDuplicated(countries$code),
  sum(countries$artists) <= nrow(artists)
)
map <- list(
  countries = last - 1,
  others = as.integer(sub(" .*", "", countries$country[last])),
  share_of_music = round(100 * sum(countries$hours) / sum(spotify$hours[music])),
  us_and_uk = round(100 * sum(countries$hours[countries$code %in% c("US", "GB")]) /
                      sum(countries$hours))
)
str(map)
stopifnot(
  map$others == 39,              # "one row for the 39 other countries together"
  map$share_of_music == 94,      # "a country for 94% of the hours of music"
  map$us_and_uk == 73            # "The United States and the United Kingdom together have 73%"
)

# --- example/podcasts.csv and podcast_shows.csv: what the podcasts are about ---
# Hours of podcasts by quarter, topic and language, and the names of the 25
# shows with the most hours. No other show is named, and no episode.
podcasts <- read.csv(file.path(tour, "example/podcasts.csv"), stringsAsFactors = FALSE)
shows <- read.csv(file.path(tour, "example/podcast_shows.csv"), stringsAsFactors = FALSE)
stopifnot(
  identical(names(podcasts), c("quarter", "topic", "language", "hours")),
  identical(names(shows), c("show", "topic", "language", "hours")),
  !anyNA(podcasts), !anyNA(shows), all(podcasts$hours > 0),
  nrow(shows) == 25,             # "names the 25 shows with the most hours"
  !anyDuplicated(shows$show), !is.unsorted(rev(shows$hours)),
  all(shows$topic %in% podcasts$topic), all(shows$language %in% podcasts$language),
  all(podcasts$quarter %in% spotify$quarter)
)
# The same hours as the paper's table, quarter by quarter. Both tables round
# to one decimal, so a quarter may differ by a tenth for each of its rows.
by_quarter <- tapply(podcasts$hours, podcasts$quarter, sum)
paper <- spotify[spotify$kind == "podcast", ]
gap <- abs(by_quarter[paper$quarter[paper$hours > 0]] - paper$hours[paper$hours > 0])
rows <- table(podcasts$quarter)[names(gap)]
stopifnot(!anyNA(gap), all(gap <= 0.05 * (rows + 1) + 1e-9),
          all(shows$hours <= max(tapply(podcasts$hours, podcasts$topic, sum))))
topic_year <- tapply(podcasts$hours, list(substr(podcasts$quarter, 1, 4), podcasts$topic), sum)
topic_year[is.na(topic_year)] <- 0
first <- function(year) colnames(topic_year)[which.max(topic_year[year, ])]
stream <- list(
  topics = length(setdiff(unique(podcasts$topic), "Other")),
  first_2021 = first("2021"), first_2022 = first("2022"), first_2024 = first("2024"),
  first_2026 = first("2026"),
  ai_and_ideas_2025 = round(topic_year["2025", c("AI & tech", "Ideas & rationality")])
)
str(stream)
stopifnot(
  stream$topics == 7,                              # "I sorted the shows into seven topics"
  stream$first_2021 == "Science",                  # "In 2021 and 2022 most hours were about science"
  stream$first_2022 == "Science",
  stream$first_2024 == "Ideas & rationality",      # "In 2024 most were about ideas and rationality"
  abs(diff(stream$ai_and_ideas_2025)) <= 2,        # "In 2025 artificial intelligence had as many hours"
  stream$first_2026 == "AI & tech"                 # "In 2026 it has the most"
)
cat("All statements hold.\n")
