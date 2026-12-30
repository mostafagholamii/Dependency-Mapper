# Changelog

All notable changes to Dependency Mapper are documented in this file.

## [0.2.0] - 2026-12-29

### Added
- Clearly labeled simulated **ESXi 8.0.2 Reference Lab** (`source=esxi`) alongside real live Linux `/proc` discovery (`source=live`), featuring 4 Windows Server VMs (Active Directory/DNS, SQL Server 2022, IIS ERP, Veeam Backup), a Zabbix 7.0 LTS monitoring VM, and 3 Linux server VMs (HAProxy/VPN, Nginx/Portal, PostgreSQL 16/Redis 7) with datastores and vSwitches.
- `GET /api/v1/infrastructure` endpoint and dedicated **ESXi & VMs** inventory view with capacity meters, SPOF ranking, and CSV export.
- Reverse-dependency outage blast-radius simulation across AD, SQL/PostgreSQL, reverse proxy, storage, and networking links.
- Searchable **Dependency Matrix** view and JSON topology export.
- Focus presets (`All`, `ESXi Core`, `Windows AD & SQL`, `Zabbix`, `Linux Proxy`) and compact/detailed listening port toggle.

## [0.1.0] - 2026-12-29

### Added
- Read-only Linux discovery engine covering system metadata, `/proc` processes, systemd units with graceful fallback, `/proc/net/{tcp,tcp6,udp,udp6}` sockets, network interfaces, and socket connections.
- Secret redaction engine stripping sensitive CLI flags, inline credentials, URL passwords, bearer tokens, and JWTs.
- Evidence-based dependency inference engine classifying every relationship as `OBSERVED`, `INFERRED`, or `UNKNOWN`.
- Downstream impact / blast radius analyzer (`/api/v1/impact`).
- Interactive React Flow topology canvas with Dagre hierarchical layout, entity-group collapsing, protocol/evidence/state filtering, search highlighting, minimap, and evidence inspector drawer.
- Historical snapshot capture and side-by-side comparison backed by SQLite (`node:sqlite`) with atomic JSON fallback.
- Automated `node:test` test suite covering redaction, discovery parsing, graph inference, snapshot diffing, and frontend graph utilities.
- Documentation in English, Persian, and Arabic plus GitHub Actions CI workflow.
