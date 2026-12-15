# Limitations

1. The `<5s` Nearby Help target depends on GPS fix availability and external OpenStreetMap/Overpass or Google Places latency when cache is cold.
2. Android `ACTION_CALL` / `SEND_SMS` require user-granted runtime permissions and active SIM/cellular service; otherwise Surakshak falls back to `ACTION_DIAL` and the SMS composer.
3. Community Feed backend state is in-memory in Express; production multi-instance deployments should persist to Firestore or PostgreSQL.
