# Loupe

Loupe is a static, dependency-free framework for exploring a structured specification as
a zoomable, hyperlinked graph: a 00 config, a Python compiler, and a vanilla JS/SVG runtime.
This repository is self-contained: it ships the Software Factory spec set as its example
content, so everything runs out of the box.

- **00 is the config:** [`specs/00.config.json`](specs/00.config.json) declares chapters,
  trust zones, locales (en / pt-BR), graph views, speed control, animated flows and extensions.
- **Compiler:** [`scripts/build_loupe.py`](scripts/build_loupe.py) validates the config,
  extracts chapters, parses diagrams, lays out the cloud deterministically, lints flows,
  merges translations and emits the committed bundles in `build/`.
- **Runtime:** [`index.html`](index.html) plus classic scripts in `js/` (router, camera, SVG
  graph, reader, flow player, inspector, search, extension host, a11y tree).

## Quick start

```sh
open index.html                      # works from file://, no server
python3 scripts/build_loupe.py       # recompile after editing content or config
python3 scripts/build_loupe.py --check
python3 -m unittest discover -s tests -v
```

## Navigating

- Overview: a cloud of 14 chapter regions in 5 trust zones. Drag to pan, wheel to zoom, `F` to fit.
- Leaves: `§` opens a section in the reader, `↗` is a portal to another chapter.
- Routes: `#/`, `#/v/01`, `#/v/01/read/ledger`, `#/v/00/n/intake`.
- Keys: `/` search · `L` language · `[` `]` speed · `F` fit · `Space` play · `?` help.

## Translation

UI strings live in `i18n/{en,pt-BR}.json`. Chapter prose translations are sidecars at
`specs/i18n/pt-BR/NN-slug.html`, one `<section data-source-hash>` per translated section.
Missing sections fall back to English and are badged; a changed English section makes its
translation **stale** and lists it in `build/REPORT.md`.

## Speed

One control (`[` / `]`, `?speed=`): 0.25×–2×, default 0.5×, persisted in localStorage and
respected under `prefers-reduced-motion`.

## Animations

A flow is data in the config: ordered `at`/`edge`/`jump` steps over one view's nodes and
edges, with optional `focus` nodes and captions. The compiler rejects any flow that uses a
node or edge the view does not contain.

## Extensions

Manifest folders with VS Code-style `contributes` (views, nodes, edges, leaves, animations,
translations, inspector sections, commands, filters, themes, lenses). Data extensions run
no code; `trust: "script"` requires a pinned SHA-256 and receives a frozen API
(`on`, `addInspectorSection`, `addCommand`, `t`, `log`). See `extensions/`.

## Layout

```
specs/00.config.json     the 00 config
specs/*.html             example chapters (source of truth)
specs/diagrams/*.mmd     graph sources
specs/i18n/pt-BR/        translation sidecars
scripts/build_loupe.py   compiler
index.html, js/, css/    runtime
i18n/                    UI dictionaries
extensions/              manifest extensions
build/                   GENERATED, committed
tests/                   unittest suite + browser smoke test
```
