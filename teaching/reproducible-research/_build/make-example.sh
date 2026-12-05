#!/usr/bin/env bash
# The tour's example paper as rendered files, and the tour's pictures of it.
# Run from the repository root:
#
#   bash teaching/reproducible-research/_build/make-example.sh [folder]
#
# The paper reads example/spotify.csv, which example/spotify.R makes from a
# Spotify export. The export is not in this repository; the table is.
#
# Without a folder the files go to their places, example/ and tour/. With one
# they go there instead, to compare before replacing anything.
#
# The paper is rendered in a copy outside the website project: inside it
# Quarto would treat the paper as a page of the site. Two variants are made
# for the pictures only: the years from 2020 (the tour's "one more line") and
# the table the agent adds in the tour's task. That task is made up; the
# variant holds what the agent's change and the reader's reply come to.
#
# Needs R with tidyverse and knitr, Quarto (with Typst), LibreOffice
# (soffice), pdftoppm, Node with Playwright and Python with Pillow.
set -euo pipefail

build="$(cd "$(dirname "$0")" && pwd)"
tour="$(dirname "$build")"
dest_example="${1:-$tour/example}"
dest_tour="${1:-$tour/tour}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

mkdir -p "$work/v1" "$work/v2" "$work/v3" "$work/word" "$work/shots" "$dest_example" "$dest_tour"
cp "$tour/example/paper.qmd" "$tour/example/spotify.csv" "$work/v1/"
cp "$tour/example/spotify.csv" "$work/v2/"
cp "$tour/example/spotify.csv" "$work/v3/"

python3 - "$work" <<'EOF'
import sys
work = sys.argv[1]
base = open(f"{work}/v1/paper.qmd", encoding="utf-8").read()
# v2: the sample changes, one more line
old = 'spotify <- read_csv("spotify.csv")\n'
new = 'spotify <- read_csv("spotify.csv") |>\n  filter(year(quarter) >= 2020)\n'
assert base.count(old) == 1
open(f"{work}/v2/paper.qmd", "w", encoding="utf-8").write(base.replace(old, new))
# v3: what the agent adds in the tour's task, after the reader's reply: the
# chunk of the tour's panel of changed lines, with the days the data cover in
# place of 365, and the note asked for.
add = '''
```{r}
#| label: tbl-years
#| tbl-cap: "Hours a day, by year"
spotify |>
  group_by(year = year(quarter),
           kind) |>
  summarise(
    hours = sum(hours) / sum(days),
    .groups = "drop"
  ) |>
  pivot_wider(names_from = kind,
              values_from = hours) |>
  knitr::kable(digits = 1)
```

@tbl-years gives the hours a day. 2014 and 2026 are not full years in the
data: the table divides by the days they cover.
'''
open(f"{work}/v3/paper.qmd", "w", encoding="utf-8").write(base + add)
EOF

# The paper itself: a web page in one file, a PDF and a Word file
(cd "$work/v1" &&
  quarto render paper.qmd --to html -M embed-resources:true &&
  quarto render paper.qmd --to typst &&
  quarto render paper.qmd --to docx)
for v in v2 v3; do
  (cd "$work/$v" && quarto render paper.qmd --to html -M embed-resources:true)
done

# Pictures: the web pages by headless Chromium, the first page of the PDF and
# of the Word file (through LibreOffice) by pdftoppm
soffice --headless --convert-to pdf --outdir "$work/word" "$work/v1/paper.docx" > /dev/null
node "$build/shots.js" "$work"
pdftoppm -r 150 -png -f 1 -l 1 "$work/v1/paper.pdf" "$work/shots/pdf"
pdftoppm -r 150 -png -f 1 -l 1 "$work/word/paper.pdf" "$work/shots/word"

python3 - "$work/shots" "$dest_tour" <<'EOF'
import os, sys
from PIL import Image, ImageChops
shots, out = sys.argv[1], sys.argv[2]

def page(prefix, part=1.0, margin=70):
    """A page at its full width, cut to what is printed on it."""
    name = [f for f in os.listdir(shots) if f.startswith(prefix + "-")][0]
    im = Image.open(f"{shots}/{name}").convert("RGB")
    top = im.crop((0, 0, im.width, int(im.height * part)))
    box = ImageChops.difference(top, Image.new("RGB", top.size, (255, 255, 255))).getbbox()
    return im.crop((0, max(0, box[1] - margin), im.width, min(im.height, box[3] + margin)))

def save(im, name, colors=96):
    q = im.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    q.save(f"{out}/{name}", optimize=True)
    print(name, im.size, os.path.getsize(f"{out}/{name}"), "bytes")

save(Image.open(f"{shots}/v1.png").convert("RGB"), "paper-web.png")
save(Image.open(f"{shots}/v2.png").convert("RGB"), "paper-web-2020.png")
save(Image.open(f"{shots}/v3.png").convert("RGB"), "paper-web-agent.png")
save(page("pdf", part=0.85), "paper-pdf.png")       # without the page number
save(page("word"), "paper-word.png")
EOF

cp "$work/v1/paper.html" "$work/v1/paper.pdf" "$work/v1/paper.docx" "$dest_example/"
if [ "$dest_example" != "$tour/example" ]; then
  cp "$tour/example/paper.qmd" "$tour/example/spotify.csv" "$tour/example/spotify.R" "$dest_example/"
fi
(cd "$dest_example" && rm -f paper-source.zip && zip -q -X paper-source.zip paper.qmd spotify.csv spotify.R)
ls -l "$dest_example" "$dest_tour"
