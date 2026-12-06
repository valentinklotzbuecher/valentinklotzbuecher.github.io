# tour/world.json: what the map of the tour's last part draws. Run from the
# repository root:
#
#   Rscript teaching/reproducible-research/_build/make-map.R
#
# It reads example/countries.csv (hours of music by the artist's country,
# made by _build/countries.py) and adds the shapes: the land in one piece of
# path, the two views of the map, and a place for each country's circle.
# Needs jsonlite and maps.

tour <- "teaching/reproducible-research"
# "NA" is Namibia here, not a missing value
table <- read.csv(file.path(tour, "example/countries.csv"), na.strings = "",
                  stringsAsFactors = FALSE, encoding = "UTF-8")
rest <- table[is.na(table$code), ]
countries <- table[!is.na(table$code), ]
stopifnot(nrow(rest) == 1, !anyDuplicated(countries$code))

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
# Drawn in one colour without borders.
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
land_x <- numeric(0)
piece <- data.frame()            # one row for each piece of land: its name, how large, where
for (b in seq_len(length(brk) - 1)) {
  idx <- (brk[b] + 1):(brk[b + 1] - 1)
  lon <- world$x[idx]; lat <- world$y[idx]
  n <- length(lon)
  # the piece's size (shoelace, in square degrees) and the middle of its box
  size <- abs(sum(lon * c(lat[-1], lat[1]) - c(lon[-1], lon[1]) * lat)) / 2
  piece <- rbind(piece, data.frame(name = world$names[b], size = size,
                                   lon = mean(range(lon)), lat = mean(range(lat))))
  if (n < 4 || max(lat) < -58) next                        # no Antarctica
  if (diff(range(lon)) < 1.5 && diff(range(lat)) < 1.5) next   # no specks
  p <- px(lon, lat)
  k <- thin(p$x, p$y, tol = 0.5)
  if (sum(k) < 4) next
  land <- c(land, paste0("M", paste(p$x[k], p$y[k], sep = " ", collapse = "L"), "Z"))
  land_x <- c(land_x, p$x[k])
}
land <- paste(land, collapse = "")
cat("land path:", nchar(land), "characters\n")

# A country's circle stands in the middle of its largest piece of land. The
# package's own way from a name to a code takes Nigeria for Niger, so the
# pieces are looked up from the code, by the whole name.
at <- do.call(rbind, lapply(countries$code, function(code) {
  name <- maps::iso.expand(code, regex = TRUE)
  own <- piece[grepl(paste0("^(", name, ")(:|$)"), piece$name, perl = TRUE), ]
  if (!nrow(own)) stop("no place on the map for ", code)
  own[which.max(own$size), ]
}))
p <- px(at$lon, at$lat)

# What the map shows: the box around a region, as x0, y0, x1, y1
box <- function(lon, lat) {
  e <- expand.grid(lon = seq(lon[1], lon[2], length.out = 25),
                   lat = seq(lat[1], lat[2], length.out = 25))
  q <- px(e$lon, e$lat)
  c(min(q$x), min(q$y), max(q$x), max(q$y))
}
strip <- box(c(-180, 180), c(-48, 72))      # the world without its polar edges
views <- list(
  world = c(min(land_x), strip[2], max(land_x), strip[4]),
  europe = box(c(-12, 33), c(35, 68))
)

out <- list(
  land = land,
  views = views,
  hours = round(sum(table$hours), 1),
  rest = list(countries = as.integer(sub(" .*", "", rest$country)), artists = rest$artists, hours = rest$hours),
  countries = lapply(seq_len(nrow(countries)), function(i) {
    list(c = countries$code[i], n = countries$country[i], a = countries$artists[i],
         h = countries$hours[i], x = p$x[i], y = p$y[i])
  })
)
json <- jsonlite::toJSON(out, auto_unbox = TRUE, digits = NA)
writeLines(json, file.path(tour, "tour/world.json"), useBytes = TRUE)
cat("world.json:", file.size(file.path(tour, "tour/world.json")), "bytes;",
    nrow(countries), "countries placed\n")
