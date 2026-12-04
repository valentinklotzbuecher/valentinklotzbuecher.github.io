# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a personal academic homepage for Valentin Klotzbücher, built with [Quarto](https://quarto.org/). The site is published with GitHub Pages at https://valentinklotzbuecher.github.io. Until November 2026 it was published to Quarto Pub (https://valentink.quarto.pub/home), which stops accepting updates at the end of 2026.

This repository is public. Keep out of it, and out of its history, anything that is not meant for the site: contact details beyond those the site shows, unpublished research code, and anything about students.

## Build Commands

```bash
# Preview the site locally with live reload
quarto preview

# Render the site (generates HTML in _site/)
quarto render

# Publish to GitHub Pages (renders, then pushes _site/ to the gh-pages branch)
quarto publish gh-pages
```

`index.qmd` runs Python through the `homepage` Jupyter kernel, which lives in the project's `.venv`. direnv activates it in an interactive shell; anywhere else run `source .venv/bin/activate` first, or the render stops with "Jupyter kernel 'homepage' not found".

## Architecture

- **Quarto website project** configured in `_quarto.yml`
- Renders `index.qmd` and the tour page `teaching/reproducible-research/index.qmd` (cv.qmd and teaching.qmd are kept but commented out)
- Code execution: only `index.qmd` runs code, Python in the Jupyter kernel `homepage`. No page runs R, and freeze and cache are off.
- `_site/` is the build output and is not tracked. `quarto publish gh-pages` renders it on this machine and pushes it to the `gh-pages` branch, which GitHub Pages serves; `main` holds only the sources.
- The site has no CV: no old CV is to go up on the GitHub site (decided on 4 December 2026). `VK_CV_onlinelong.tex`, its class files and the PDF stay in the local folder and are ignored. Until that day the PDF was listed under `resources` in `_quarto.yml` and published when present, though no page linked to it. Do not add a CV link or list the PDF again without being asked. The unused `cv.qmd` still has a button to the PDF.
- The site is marked as under construction while it is being built here: `website.announcement` in `_quarto.yml` puts a strip under the navbar on every page, styled as `#quarto-announcement` in both theme files. The Quarto Pub site is still the one linked elsewhere. Remove the block, and the line in `README.md`, when this site takes over.
- Theme: Journal base theme with custom `theme-light.scss` and `theme-dark.scss` ("Old Print": ivory paper, spruce ink, mauve `#5A317E`). Keep the two files in step.
- Fonts: the two typefaces, Zen Kaku Gothic New and IBM Plex Mono, are served with the site from `fonts/` (since 4 December 2026; until then every page fetched them from Google Fonts). `fonts/fonts.scss` declares them. It is the theme layer between `journal` and the theme file, in `_quarto.yml` and in the tour page's front matter. `$web-font-path: false` in both theme files stops Journal from fetching a heading face of its own from Google. Sources, licences and the subset are in `fonts/README.md`. The two slide decks in `teaching/reproducible-research/slides/` are files of their own and still load their fonts from Google.
- A visit asks no other server for anything: the fonts are local, there is no search, and the figures' script comes from `cdn.plot.ly` only when a figure is opened. Check the browser's network log after a change to the theme or to the figures.
- Bibliography: `VKpublications.bib` with Nature citation style (`nature.csl`)
- Wording: the site's text is in Valentin's voice. Do not join two statements with ", and …"; write two sentences, or leave the second one out. Lists keep their commas.

## Key Files

- `_quarto.yml` - Main site configuration (navbar, theme, rendering options, static resources). Search is off (`search: false`): the site has two pages. The navbar has three items, News, Research and Resources, each a section of the home page. It carries no Contact item (dropped on 4 December 2026: three items read better) and no profile links: the first lines of the home page link to "Get in touch", the section that closes it
- `index.qmd` - Home page: bio, then the News, Research and Resources sections, which the navbar links to as anchors, then "Get in touch" (`#contact`), which the bio links to. Each interactive figure sits directly under the paper it belongs to, as a collapsed callout with the class `.paper-figure` (a quiet mono line instead of a ruled row); a callout between two list entries ends one list and starts the next, which is intended. The figure of German helpline calls reads sheet `Fig 2` of `data/SI_Data.xlsx`: one set of twenty topics for both helplines, in three age groups that the sheet identifies only by their number of observations. From July to November 2026 the page showed each helpline's own topics instead (sheets `Fig S3` and `Fig S4`, last in commit `d80e435`)
- The figures are not drawn when the page loads. `lazy_plot()` in the first chunk of `index.qmd` prints each figure as an empty holder (`.plot-holder > .lazy-plot`) with its specification as JSON beside it, in a chunk with `output: asis`. The script at the end of the page fetches Plotly when a figure is first opened and draws the figures that can be seen; a figure in a hidden tab is drawn when its tab is shown. The same script sets the size of the two figures that depend on their width (`SIZE`: the map and the US figure) and highlights a clicked line. Until 4 December 2026 the chunks called `fig.show()`, and every visit loaded Plotly, MathJax, require.js and jQuery, about 2 MB, for three closed figures
- "The Sources of Researcher Variation in Economics" (*Journal of Economic Literature*, forthcoming) is the paper of the Many-Economists Collaborative. Valentin took part as one of its many members and is not a named author. The Research entry therefore reads "by N. Huntington-Klein, C. Pörtner & The Many-Economists Collaborative on Researcher Variation, of which I am a member", and the News line calls it the paper of the Many-Economists project. Do not word it as his paper or list it "with ..." like his own (user, 4 December 2026). Its DOI, `10.1257/jel.20261837`, did not resolve on that day, so the links go to the journal's page for the article
- The lists under Research are in date order, newest first. "Lost in Lockdown?" has no link and the home page has none to a CV: both were offered and declined on 4 December 2026
- Research has three groups: "Meta-science contributions", "Measuring distress with helplines" and "Political economy". The second was headed "Helpline research" until 4 December 2026. Its three papers measure through helpline data: a heading that names a subject, "Mental health", was offered that day and declined as not accurate (user: "the papers are more about measuring through helpline data")
- Resources is a section of the home page (`#resources`) of two sentences: one links to GitHub, one to the tour. Keep it to that. Until 4 December 2026 it was a page of its own (`resources.qmd`, last in commit `7e3d619`). That day the navbar item first opened the tour directly (`214dbfd`), then the section held a `.ledger` of two entries with a link to each repository (`73398e9`), which was more than it needed. `/resources.html` is an alias of the home page: an alias cannot name a section, so that address lands at the top of the page. The review skills, their talk and the journal club talk are left off the site on purpose (not developed enough to point people to); do not list them without being asked
- `teaching/reproducible-research/` - The short tour "Reproducible research with R, Quarto and coding agents": `index.qmd` is its page; `slides/`, `handouts/`, `source/` and `template/` hold the examples, finished files from the 2024/25 Freiburg seminar "Reproducible Research Pipelines with R and Quarto" that are copied to the site as they are
- `theme-light.scss`, `theme-dark.scss` - SCSS theme overrides, including the `.ledger` list (label in the left gutter, then title, description and a `.ledger-links` row; used for the tour's examples), code blocks and their file-name labels and the tours ("Scrollytelling" block). Everything read as text shares one width, `$measure` (38em, about 75 characters a line): paragraphs and plain lists directly under a section, the News list and the labelled lists; rules under headings, figures, code and the tours use the full body width. The rules for printed R output, chunk tables and R figure plates are left from the guides the tour replaced and style nothing at present. Below 992 px the home page stacks the portrait above the name. The template (solana) centres the name there and leaves the portrait at the left; both themes range the name left instead, so that portrait, name and text share one edge
- `fonts/` - The two typefaces as woff2 files, their licences, `fonts.scss` and a `README.md`
- `VKpublications.bib` - BibTeX bibliography for academic publications

## Tour page and seminar materials

- The tour page replaced three pages in November 2026: the seminar's page of examples and the guides "R and Quarto: a short start" and "Coding agents with GitHub" (all three last in commit `917bd66`). Its front matter lists the two guides' addresses under `aliases`, so `/resources/r-quarto.html` and `/resources/coding-agents.html` redirect to it.
- It is for a broad audience and short on purpose: it shows what R, Quarto and a coding agent do and leaves the details to the sources it links. A first merged version was nearly twice as long and was cut on 30 November 2026 because it was too much (that version is in commit `925c58d`). Do not add back an R walk-through, installation steps, a table of formats, an instruction file or a list of prompts, a contents row, icons on its headings, or a description of the seminar (sessions, dates, assignments, grading). The example instruction file for agents lives in the thesis template instead, as `AGENTS.md` in `valentinklotzbuecher/ufr_thesis`, and the page links to it.
- It has two scrollytelling tours, closeread sections (`:::{.cr-section}`): the text scrolls, the panel beside it stays. The first switches from a source file to its outputs. The second follows one task given to a coding agent in four steps: the request, the changed lines, the one line to question and the reply; its panels are text, with no pictures. It changes the `report.qmd` of the first tour: keep the two in step.
- For the tours the page's format is `closeread-html`, which does not inherit the site's `format: html` settings, so theme, page layout and body width are repeated in its front matter. The pictures in `tour/` are screenshots of the posted examples (headless Chrome for the HTML files, `pdftoppm` for the PDF pages); retake them if an example changes. The styles are the "Scrollytelling" block in both theme files. A tour keeps to the page's text column (closeread would stretch it across the screen), so it lines up with the title and the lists at every width; on a narrow screen the panel is pinned to the top so that a step's text arrives below it.
- The subtitle says that the page is an AI summary of the seminar materials, and the sentence after the second tour that its task is made up. Keep both true when the page changes.
- Facts about the tools (Claude Code, Codex, Copilot coding agent, instruction files such as `AGENTS.md`) come from code.claude.com, agents.md and docs.github.com (checked November 2026); recheck before changing them.
- Only the curated set in `teaching/reproducible-research/` is in the repository and published. Nothing there is rendered by the site: the slide decks and handouts are the HTML and PDF files produced in 2024, and each zip in `source/` is one session's project folder without data.
- The seminar's original working folder, `seminar_2024/` (raw data, knitr caches, RStudio state, every draft), was removed in November 2026. Its `.gitignore` rule stays as a guard: the folder was half a gigabyte, held files over GitHub's 100 MB limit, and contained material that must not be published.
- The decks were slimmed after the fact: about 17 MB of embedded fonts were taken out of each, and a MathJax setting asks for MathJax's own web fonts.
- The decks wear the website's design. Their theme is `teaching/reproducible-research/_theme/slides.scss`; `python3 teaching/reproducible-research/_theme/apply-theme.py` writes its rules into the deck files (between marker comments, so it can be re-run) and stores it as `custom.scss` in each deck's source zip. Edit the scss, run the script, never edit the theme inside a deck. `_theme/` itself is not published.
- Not published: the course's introductory slides, the causal-inference session (source only, no rendered version), the final take-home assignment and all solutions. The posted handout, slides and template still end with the take-home tasks they were handed out with.

## Traps

- Quarto resolves navbar links through `index.qmd`, so rendering even one page needs the Jupyter kernel `homepage` (pandas, plotly, openpyxl, numpy). In a fresh container, create it with `python -m ipykernel install --user --name homepage`.
- closeread's stylesheet loads after the theme's. A theme rule with the same selector as one of closeread's loses without a sign: the tour's step spacing and text alignment were ignored for that reason. The tour rules that must win therefore start with `main`. Check the computed style after changing a tour rule.
- Plotly sizes its drawing to the plot element's whole box, padding and border included. A frame on the plot element is therefore drawn over along its right edge; the plate is on its holder instead, `.plot-holder`.
- No chunk of `index.qmd` may put HTML into its output. Quarto adds require.js and jQuery from a CDN to a page as soon as one chunk output is `text/html`, which it takes for a widget, and it does so for a chunk with `output: false` too. Plotly's own renderer also writes a script into the head that asks `cdn.plot.ly` on every visit. With require.js on the page Plotly does not set `window.Plotly`, and no figure would load. So figures go through `lazy_plot()`, which prints, and never through `fig.show()` or `display(HTML(...))`. The first chunk sets `pio.renderers.default = "json"` as a guard, because a chunk that ends with a figure displays it. After a change, look for `require` and `jquery` in `_site/index.html`.
- Plotly differs between machines. This container renders with plotly.py 7.1 (plotly.js 4.1.1). The published site is rendered on Valentin's machine, on 30 November 2026 with plotly.js 3.3.1, which plotly.py 6.5.1 and 6.5.2 ship. The page takes the script's address and its integrity hash from the installed package, so it works with either. plotly.py 7 writes a figure's height on a wrapper where version 6 wrote it on the plot; code that relies on Plotly's own markup breaks on one of the two, which is one reason the holder is the page's own. After a change to the figure code, test with both: `pip install --no-deps --target <dir> plotly==6.5.2`, then render with `PYTHONPATH=<dir>`.
- A `url()` in a theme layer is read from the project folder, not from the folder of the file it stands in. Quarto copies each file named that way to `site_libs/bootstrap/` under the same path. `fonts/fonts.scss` therefore writes `url("fonts/...")`; with `../fonts/...` the render stops with a NotFound error.
- No page runs R. The code panels of the tour page show `{{r}}` chunks and inline R as text; if a page there ever gets the knitr engine, knitr will evaluate that inline R, even inside code spans.

## Extensions

- `schochastics/academicons` - Academic icon font (ORCID, Google Scholar, etc.)
- `qmd-lab/closeread` - Scrollytelling/close reading extension
- `bootstrap-icons` - Bootstrap icon set
