# API Reference

All endpoints are served under `/api/v1` and return JSON. Errors use a structured envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Snapshot label is required"
  }
}
```

## Source Selection

Discovery endpoints accept an optional `?source=esxi|live` query parameter (defaults to `esxi`):
- `esxi` — Deterministic, simulated VMware ESXi 8.0.2 datacenter reference lab (`isSimulated: true`).
- `live` — Real-time read-only discovery of the local Linux host `/proc` filesystem (`isSimulated: false`).

## Endpoints

- `GET /api/v1/health` — Returns service health, `readOnly: true`, and active snapshot storage engine (`sqlite` or `json`).
- `GET /api/v1/system` — Returns host metadata, discovery summary counts, warnings, and structured discovery errors.
- `GET /api/v1/infrastructure` — Returns ESXi hypervisor specs, virtual machines, datastores, virtual switches, physical NICs, and computed Single Points of Failure (`null` in `live` mode).
- `GET /api/v1/processes` — Returns discovered processes with redacted command lines and permission notes.
- `GET /api/v1/services` — Returns `systemdAvailable`, `systemdReason`, and service unit records.
- `GET /api/v1/ports` — Returns listening TCP/UDP IPv4/IPv6 sockets with bind scope classification and evidence attribution.
- `GET /api/v1/interfaces` — Returns network interfaces and assigned IPv4/IPv6 addresses.
- `GET /api/v1/connections` — Returns non-listening socket entries classified as `loopback`, `outbound`, `established`, or `other`.
- `GET /api/v1/graph` — Returns the complete dependency graph (`nodes`, `edges`, `stats`) plus summary metadata.
- `GET /api/v1/impact?nodeId=<id>` — Returns upstream dependencies and downstream blast radius (up to depth 3, including reverse-dependency traversal).
- `POST /api/v1/discovery/refresh` — Re-runs discovery for the selected `?source` and updates the cached result.
- `GET /api/v1/snapshots` — Lists up to 100 saved snapshot metadata entries.
- `POST /api/v1/snapshots` — Body: `{ "label": string, "notes"?: string, "source"?: "esxi" | "live" }`. Saves a redacted metadata snapshot.
- `POST /api/v1/snapshots/compare` — Body: `{ "baseId": uuid, "targetId": uuid }`. Computes process, port, service, interface, and edge diffs.
- `DELETE /api/v1/snapshots/:id` — Deletes a saved snapshot by UUID.
