# Community Privacy

- `approximateAreaFromCoords()` rounds coordinates to ~1.1 km (`Near lat.toFixed(2), lng.toFixed(2) (~1 km area)`) so exact GPS/home coordinates are never exposed publicly.
- `isAnonymous` masks `authorId` and sets `authorName = 'Anonymous Member'`.
- Private photos/audio (`hasMediaAttachment: false` by default) are never auto-published to the public feed without explicit consent.
- Moderation supports `helpful`, `outdated`, `report` (auto-hides at threshold 3), and `block_author`.
