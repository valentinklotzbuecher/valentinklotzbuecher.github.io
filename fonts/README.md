# Fonts

The site is set in Zen Kaku Gothic New (text) and IBM Plex Mono (labels, code,
figures). The files are served with the site, so that a visit does not call
Google Fonts. `fonts.scss` declares them and is listed in both themes. Quarto
copies the files it names to `site_libs/bootstrap/fonts/`; `_quarto.yml`
publishes the two licence texts.

| Files | Source | Change |
|:--|:--|:--|
| `ZenKakuGothicNew-{400,500,700}.woff2` | `google/fonts`, `ofl/zenkakugothicnew`, version 1.002 | Subset to Latin, punctuation, arrows and math operators with fontTools `pyftsubset` |
| `IBMPlexMono-{400,400i,500}-latin{,-ext}.woff2` | Google Fonts CSS2 API, Latin and Latin Extended files, version 2.3 | None |

The files were prepared on 27 October 2026 and copied here on 4 December 2026.
Both families are licensed under the SIL Open Font License 1.1
(`OFL-ZenKakuGothicNew.txt`, `OFL-IBMPlexMono.txt`).

The Zen Kaku Gothic New subset has no Latin Extended letters such as š or ł:
a browser takes those from the next font in the stack. On 4 December 2026 no
page used one in running text. Check again when a name with such a letter is
added (`fonttools` reads a file's character map).
