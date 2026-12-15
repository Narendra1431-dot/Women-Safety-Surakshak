# Bug 4: Nearby Help — Battery & Performance Protection

1. **AbortSignal Cancellation**: Leaving `Nearby Help` (`viewMode !== 'help'`) or changing radius aborts pending `fetchRealNearbyHelpPlaces` requests immediately.
2. **In-Flight Deduplication & Caching**: Prevents duplicate concurrent GPS/network calls and reuses 60s area-scoped results until explicit **Refresh**.
3. **Pagination (`nearbyVisibleCount = 25`)**: Incrementally renders 25 nearby cards at a time with `Load More` to keep mobile DOM rendering fast.
4. **No Continuous GPS Polling on Nearby Help**: Uses one fresh fix on open/recenter rather than tight background polling.
