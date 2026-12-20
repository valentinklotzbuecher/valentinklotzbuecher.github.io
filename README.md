# valentinklotzbuecher.github.io

Source of my website, <https://valentinklotzbuecher.github.io>, built with
[Quarto](https://quarto.org).

- `index.qmd`: home page, with the interactive figures
- `teaching/reproducible-research/`: the tour *Reproducible research with R,
  Quarto and coding agents*, with its example paper (`example/`), its figure
  (`tour/`), the course in three days that it leads to (`course/`) and the
  examples from the seminar *Reproducible Research Pipelines with R and
  Quarto*. The home page does not link to it at present: the tour and the
  course are under review. They are published at their addresses.
  Its data are my Spotify history as three small tables in `example/`: hours
  by quarter (`spotify.csv`), one row for each artist without the name
  (`artists.csv`) and hours by the artist's country (`countries.csv`). Two
  more tables are about podcasts: hours by quarter, topic and language
  (`podcasts.csv`) and the 25 shows with the most hours (`podcast_shows.csv`).
  They are made from an export, which is not in this repository
- `research/helplines/`: a draft that the site does not publish, the tour
  *Measuring distress with helplines*. `quarto render --profile draft` renders
  the site with it
- `theme-light.scss`, `theme-dark.scss`: the design
- `fonts/`: the two typefaces, served with the site
- `_quarto-pub/`: the last version for the site's old address on Quarto Pub,
  one page that sends the visitor here. `quarto publish quarto-pub` in that
  folder publishes it there, until 31 December 2026

`quarto render` builds the site into `_site/`; `quarto publish gh-pages`
publishes it. The home page needs Python with pandas and plotly.

Licence: my text, figures and teaching materials are under CC BY 4.0, my code
is under the MIT licence. Parts made by others keep their own terms. See
`LICENSE.md`.
