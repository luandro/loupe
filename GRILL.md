# Grill: decisions Loupe needs from its owner

Status: **DECIDED** (owner answer or senior verdict), **OPEN** (owner decision still needed).
Defaults in brackets are what the build does today.

## Decided

1. **What does "observable" mean?** The owner answered (2026-12-08): a **live dashboard** that
   looks like `00-architecture-map.svg` but lets you slowly dive into each loop and shows its
   diagrams and outputs (artifacts or long-term actions). Loops: input, intake, spec, plan,
   build, review, cleanup.
   Senior verdict (Opus + Codex): this is a **state overlay on the authored 00 map**, not a
   second spatial model. Three levels: map → loop panel → chapter reader.
2. **What is 00?** The owner wants 00 to read like a manual to the system. Seniors: one job
   per file. `architecture/model.json` describes what the system is, `00-architecture.html`
   is the authored manual (repeated structural tables generated), and `00.config.json` is the
   Loupe composition config. It configures presentation, not factory policy.
3. **Is `model.json` referenced or absorbed?** Referenced. It already feeds the SVG renderer,
   the shared layout module and the Loupe compiler; CI checks both outputs.
4. **00 → NN mapping.** Senior mapping: Input → 05 (12 supports); Intake/Spec → 05 (07
   supports); Plan → 06 (01); Build → 10 `#run` (06 dispatch, 08 adapters, 09 isolation);
   Review → 10 `#review` (07 policy, 05 approval); Cleanup → 06 `#workspace` (00 Reflection,
   10 evidence, 12 history). Merge/effects stay visibly on 11.
5. **Committed generated bundles?** Keep. Zero-setup `file://`, already CI-checked, about
   528 KiB. Never commit operational snapshots.
6. **How deep should pt-BR go?** Owner: not now. Prioritize getting 00/01 ready; the rest
   follows. UI and graph labels are translated; 00 and 01 prose is partial.
7. **Are flows normative?** No. They are demonstrations, lint-checked against the model's
   edges so they cannot invent a path.
8. **Cloud or authored diagram?** Authored layout. The chapter cloud is removed from the
   primary experience; the rendered map SVG is the home view.
9. **Do script extensions exist?** Owner: abstract every JS bit into config other views can
   reuse. The runtime keeps one small generic player (a clock scaled by speed plus
   `data-*` attributes); CSS draws motion. No bespoke JS per walkthrough.

## Open (owner needed)

10. **Cleanup loop ownership.** No chapter owns "update docs/context, organize artifacts into
    visual history". New chapter, or a section of 12? [06 `#workspace` + 00 Reflection for now]
11. **Runtime re-layout or dragging?** [no: positions are compile-time and deterministic]
12. **Do the standalone chapter pages change?** [only an "Explore in Loupe" link]
13. **Keep the old `<img>` map animation?** [yes, unchanged; Loupe's player is the interactive one]
14. **Generic framework or this system's explorer?** [build for Software Factory, keep a seam]
15. **Browser floor and mobile?** [evergreen Chromium/Firefox/Safari ≥16; mobile usable]
16. **The name.** [Loupe]
17. **The one task Loupe must make fast?** Watching what the factory is doing is now a strong
    candidate next to finding a fact. [find a fact]

## Live state contract

A snapshot is one JSON object. It may arrive through `loupe/state/latest.js` (gitignored, the
factory writes it), through `?live=<http(s) url>` polling when served, or by import.

```json
{ "source": "factory-instance", "revision": 42, "observedAt": "2026-12-08T09:58:00Z",
  "loops": { "build": { "status": "running",
    "counts": { "queued": 1, "running": 3, "blocked": 0 },
    "currentItem": "lane 2 candidate", "lastEvent": "verified on the exact commit",
    "artifacts": [], "actions": [] } },
  "events": [ { "at": "09:58", "stage": "build", "text": "candidate verified" } ] }
```

Rules: missing data is **unknown**, never idle or zero. A failed refresh keeps the last
observation with a stale marker. Loupe never infers success from elapsed time.
