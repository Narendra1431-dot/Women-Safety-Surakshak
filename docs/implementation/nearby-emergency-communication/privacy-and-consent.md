# Privacy and Consent

- Opt-in/opt-out `discoverable` toggle in `RadarScreen`.
- Rotating pseudonymous BLE tokens (`SR1|...`) with 15-min TTL; never broadcasts phone numbers, IMEI, IMSI, or GPS in BLE packets.
- Connection consent required before messaging (`403` without `accepted` connection or active SOS).
- `POST /api/radar/block` and `POST /api/radar/report` immediately sever connections, hide users from discovery, and block messages and SOS popups.
