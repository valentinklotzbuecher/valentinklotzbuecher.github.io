# The data behind the tour's figure: tour/old-terror.json, which the figure
# reads, and the same groups as a table, tour/groups.csv. Run from the
# repository root:  Rscript teaching/reproducible-research/_build/make-tour-data.R
#
# Source: data/old_terror.dta, J. Tschantret's dataset of the "old terrorism"
# (International Interactions 45(5), 2019) as used in Klotzbuecher, Krieger
# and Meierrieks (2021). Kept here: the 173 groups that formed 1860 to 1950.
# Needs haven, dplyr, jsonlite and maps.
#
# The script also checks what the page says about the example paper's data,
# example/spotify.csv. That table is not made here: example/spotify.R makes
# it from a Spotify export, which is not in this repository.

suppressPackageStartupMessages({
  library(dplyr)
})
tour <- "teaching/reproducible-research"

raw <- haven::read_dta("data/old_terror.dta")

groups <- raw |>
  transmute(
    group = as.character(Group),
    country = as.character(Country),
    city = as.character(City),
    start = as.integer(StrYear),
    end = as.integer(EndYear),          # missing: the end year is unknown
    ideology = as.character(Ideology),
    lon = round(as.numeric(`_xcity`), 3),
    lat = round(as.numeric(`_ycity`), 3)
  ) |>
  filter(start >= 1860, start <= 1950) |>
  mutate(city = ifelse(city == ".", NA, city)) |>
  arrange(start, group)

# --- What the page says in words, checked here ------------------------------
sr <- groups$ideology %in% c("Anarchist", "Leftist")   # the paper's subject
life <- groups$end - groups$start
per_year <- table(groups$start)
# Active in a year: formed by then and not yet ended. The one group whose end
# year is unknown counts in the year it formed only, as the figure draws it.
active <- function(y, keep = TRUE) {
  sum(groups$start <= y & keep &
        ifelse(is.na(groups$end), groups$start == y, groups$end >= y))
}
years <- 1860:1950
facts <- list(
  n = nrow(groups),
  n_sr = sum(sr),
  n_before_1914 = sum(groups$start < 1914),
  end_unknown = sum(is.na(groups$end)),
  formed_by_1899 = sum(groups$start <= 1899),
  formed_1900_1913 = sum(groups$start >= 1900 & groups$start <= 1913),
  peak_year = as.integer(names(per_year)[which.max(per_year)]),
  peak_n = max(per_year),
  peak_russia = sum(groups$start == 1905 & grepl("^Russia", groups$country)),
  n_1931 = sum(groups$start == 1931),
  shanghai_1931 = sum(groups$start == 1931 & groups$city == "Shanghai", na.rm = TRUE),
  sr_1903_1908 = sum(sr & groups$start >= 1903 & groups$start <= 1908),
  sr_median_life = median(life[sr], na.rm = TRUE),
  sr_active_peak = max(sapply(years, active, keep = sr)),
  sr_active_peak_year = years[which.max(sapply(years, active, keep = sr))],
  all_active_peak = max(sapply(years, active)),
  all_active_peak_years = range(years[sapply(years, active) == max(sapply(years, active))]),
  active_1950 = active(1950),
  sr_formed_after_1913 = sum(sr & groups$start > 1913),
  other_formed_after_1913 = sum(!sr & groups$start > 1913),
  last_end = max(groups$end, na.rm = TRUE),
  countries = n_distinct(groups$country)
)
str(facts)

stopifnot(
  facts$n == 173, facts$n_sr == 81, facts$n_before_1914 == 103,
  facts$end_unknown == 1,
  facts$peak_year == 1905, facts$peak_n == 12, facts$peak_russia == 8,
  facts$n_1931 == 9, facts$shanghai_1931 == 6,
  facts$sr_active_peak == 20, facts$sr_active_peak_year == 1907,
  facts$formed_by_1899 == 43, facts$formed_1900_1913 == 60,
  facts$sr_1903_1908 == 26, facts$sr_median_life == 2,
  facts$sr_formed_after_1913 == 24, facts$other_formed_after_1913 == 46,
  facts$active_1950 == 9, facts$last_end == 1969
)

# --- The groups as a table, linked under the figure ---------------------------
write.csv(groups, file.path(tour, "tour/groups.csv"),
          row.names = FALSE, na = "", fileEncoding = "UTF-8")

# --- The example paper's data, checked ----------------------------------------
# Hours of music and of podcasts by quarter. The table may hold these four
# columns and nothing finer than a quarter: no days, no songs, no artists.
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

# --- The interactive figure's data -------------------------------------------
# Equal Earth projection (Savric, Patterson and Jenny 2019), in radians
equal_earth <- function(lon, lat) {
  a1 <- 1.340264; a2 <- -0.081106; a3 <- 0.000893; a4 <- 0.003796
  m <- sqrt(3) / 2
  lam <- lon * pi / 180
  th <- asin(m * sin(lat * pi / 180))
  list(
    x = lam * cos(th) / (m * (a1 + 3 * a2 * th^2 + th^6 * (7 * a3 + 9 * a4 * th^2))),
    y = th * (a1 + a2 * th^2 + th^6 * (a3 + a4 * th^2))
  )
}
# Screen units: x to the right, y down, 100 units per radian of the projection
px <- function(lon, lat) {
  p <- equal_earth(lon, lat)
  list(x = round(p$x * 100, 1), y = round(-p$y * 100, 1))
}

# Land: the country polygons of the maps package (Natural Earth), thinned.
# Drawn in one colour without borders, so today's borders do not show.
world <- maps::map("world", plot = FALSE, fill = TRUE, wrap = c(-180, 180))
brk <- c(0, which(is.na(world$x)), length(world$x) + 1)
thin <- function(x, y, tol) {      # Douglas-Peucker
  n <- length(x)
  if (n < 3) return(rep(TRUE, n))
  keep <- rep(FALSE, n); keep[c(1, n)] <- TRUE
  stack <- list(c(1, n))
  while (length(stack)) {
    s <- stack[[length(stack)]]; stack[[length(stack)]] <- NULL
    i <- s[1]; j <- s[2]
    if (j <= i + 1) next
    dx <- x[j] - x[i]; dy <- y[j] - y[i]; len <- sqrt(dx^2 + dy^2)
    k <- (i + 1):(j - 1)
    d <- if (len == 0) sqrt((x[k] - x[i])^2 + (y[k] - y[i])^2)
         else abs(dy * (x[k] - x[i]) - dx * (y[k] - y[i])) / len
    if (max(d) > tol) {
      m <- k[which.max(d)]; keep[m] <- TRUE
      stack <- c(stack, list(c(i, m)), list(c(m, j)))
    }
  }
  keep
}
land <- character(0)
land_x <- numeric(0); land_y <- numeric(0)
for (b in seq_len(length(brk) - 1)) {
  idx <- (brk[b] + 1):(brk[b + 1] - 1)
  lon <- world$x[idx]; lat <- world$y[idx]
  if (length(lon) < 4 || max(lat) < -58) next            # no Antarctica
  if (diff(range(lon)) < 1.5 && diff(range(lat)) < 1.5) next   # no specks
  p <- px(lon, lat)
  k <- thin(p$x, p$y, tol = 0.5)
  if (sum(k) < 4) next
  land <- c(land, paste0("M", paste(p$x[k], p$y[k], sep = " ", collapse = "L"), "Z"))
  land_x <- c(land_x, p$x[k]); land_y <- c(land_y, p$y[k])
}
land <- paste(land, collapse = "")
cat("land path:", nchar(land), "characters\n")

# Two names in the file are misspelt; they are shown corrected
show_country <- function(x) {
  x <- gsub("Ottomon", "Ottoman", x)
  x[x == "Mand Palest"] <- "Mandatory Palestine"
  x
}
# What the map shows at a step of the story: the box around a region, as
# x0, y0, x1, y1 in the map's units
box <- function(lon, lat) {
  e <- expand.grid(lon = seq(lon[1], lon[2], length.out = 25),
                   lat = seq(lat[1], lat[2], length.out = 25))
  q <- px(e$lon, e$lat)
  c(min(q$x), min(q$y), max(q$x), max(q$y))
}
# The world without its polar edges (45 degrees south to 70 north): a wider
# strip, which fills the figure's map better. No group formed outside it.
strip <- box(c(-180, 180), c(-45, 70))
views <- list(
  world = c(min(land_x), strip[2], max(land_x), strip[4]),
  europe = box(c(-11, 60), c(35, 66)),
  asia = box(c(98, 146), c(16, 50))
)
stopifnot(all(groups$lat > -45 & groups$lat < 70, na.rm = TRUE))

code <- c(Anarchist = "a", Leftist = "l", Nationalist = "n", Rightist = "r",
          Religious = "g", Other = "o")
p <- px(groups$lon, groups$lat)
out <- list(
  facts = facts[c("n", "n_sr", "last_end")],
  land = land,
  views = views,
  groups = lapply(seq_len(nrow(groups)), function(i) {
    g <- groups[i, ]
    list(n = g$group, c = show_country(g$country), s = g$start,
         e = if (is.na(g$end)) NULL else g$end, i = unname(code[g$ideology]),
         x = if (is.na(g$lon)) NULL else p$x[i],
         y = if (is.na(g$lat)) NULL else p$y[i])
  })
)
json <- jsonlite::toJSON(out, auto_unbox = TRUE, null = "null", digits = NA)
dir.create(file.path(tour, "tour"), showWarnings = FALSE)
writeLines(json, file.path(tour, "tour/old-terror.json"), useBytes = TRUE)
cat("old-terror.json:", file.size(file.path(tour, "tour/old-terror.json")), "bytes\n")
