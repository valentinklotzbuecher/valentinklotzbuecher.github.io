# valentinklotzbuecher.github.io

Source of my website, <https://valentinklotzbuecher.github.io>, built with
[Quarto](https://quarto.org). The site is under construction.

- `index.qmd`: home page, with the interactive figures
- `teaching/reproducible-research/`: the tour *Reproducible research with R,
  Quarto and coding agents*, with its example paper (`example/`), its figure
  (`tour/`) and the examples from the seminar *Reproducible Research
  Pipelines with R and Quarto*. The home page links to it under Resources.
  The paper's data are my Spotify history as hours by quarter
  (`example/spotify.csv`); `example/spotify.R` makes that table from an
  export, which is not in this repository
- `research/helplines/`: a draft that the site does not publish, the tour
  *Measuring distress with helplines*. `quarto render --profile draft` renders
  the site with it
- `theme-light.scss`, `theme-dark.scss`: the design
- `fonts/`: the two typefaces, served with the site

`quarto render` builds the site into `_site/`; `quarto publish gh-pages`
publishes it. The home page needs Python with pandas and plotly.
