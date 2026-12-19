# Thoughts Tracker

A personal thought and idea tracker built with React. It runs entirely in the browser and keeps everything in `localStorage`, with no server and no database.

## Run

```bash
npm install
npm run dev       # local dev server
npm run build     # static site in dist/, can be hosted anywhere
```

## Understanding a thought

Each thought can have:

- **Type:** Need, Want, Idea or Worry
- **Strength:** 1–10. Use **Check in** on a card to re-rate it later; every rating is kept as history.
- **Urgency:** Now, Soon or Someday
- **Reasons:** why you're thinking it, each tagged People, Experience, Necessity, Emotion or Media / Ads

## Export

Dashboard → **Export CSV** downloads one row per thought, with reason counts per source, the main driver, strength first/current/change, and the full strength history.

## Notes

- Data is saved under the `thoughts-tracker:v1` key in this browser only. Clearing site data deletes it.
- Sections are hash routes (`#/incoming`, `#/action`, `#/pending`, `#/completed`, `#/eliminated`), so refreshing and the back button keep your place.
