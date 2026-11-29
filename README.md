# valentinklotzbuecher.github.io

Source of my website, <https://valentinklotzbuecher.github.io>, built with
[Quarto](https://quarto.org). The site is under construction.

- `index.qmd`: home page, with the interactive figures
- `resources.qmd`: the Resources page
- `teaching/reproducible-research/`: the short course *Reproducible research
  with R, Quarto and coding agents*, with the examples from the seminar
  *Reproducible Research Pipelines with R and Quarto*
- `theme-light.scss`, `theme-dark.scss`: the design

`quarto render` builds the site into `_site/`, and `quarto publish gh-pages`
publishes it. The home page needs Python with pandas and plotly.
