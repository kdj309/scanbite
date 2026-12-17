# 0001. Look products up in our database, then Open Food Facts, then label photos

- Status: accepted
- Date: 2026-09-30

## Context

The first version read label photos with a vision model on every scan. That
meant a cost per scan and a photo request even for well-known products that
Open Food Facts (OFF) already describes.

## Decision

Resolve a barcode in this order (`ProductsService.resolveLive`):

1. **Our database.** If the barcode has a live product version, use it. This
   is a local query.
2. **OFF**, on first sight only (`src/off`). A found product is stored as a
   live version with source `off`, so each barcode reaches OFF at most once.
   How much we trust the read scales with OFF's own data-quality tags.
3. **Label photos.** If neither has the product, the app asks for up to 5
   photos, and the worker reads them all in one vision call. Gemini (via
   OpenRouter) reads first. If it fails or scores under 0.5 confidence,
   Claude reads instead.

Photos come from the camera only, never the gallery: an old or downloaded
photo may not show the pack in hand, and the result feeds health verdicts.

## Consequences

- Most scans of common products need no photo and cost nothing.
- Our database becomes the source of truth over time. It can drift from OFF,
  which `refresh-off-nutrition` handles.
- We depend on OFF's rate limits. Calls are cached and capped at 60 a minute
  in total and 10 a minute per account (see 0008).
