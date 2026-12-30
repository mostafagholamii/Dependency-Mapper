# Dependency Mapper

**Understand What Runs. Discover What Depends on What.**

Dependency Mapper is a read-only open-source Linux service and dependency discovery platform that inspects live `/proc` state, listening TCP/UDP sockets, network interfaces, systemd units (when available), and socket connections—then renders them into an evidence-based interactive infrastructure topology graph.

> Built as part of **Project 365**, focused on practical, technically meaningful systems engineering software.

## Screenshots

### ESXi Reference Lab — Topology Graph
![ESXi Reference Lab Topology Graph](docs/screenshots/esxi-topology.png)

### ESXi Host, Capacity & Single Points of Failure
![ESXi Host Inventory and SPOFs](docs/screenshots/esxi-inventory.png)

### Outage Blast-Radius Simulation (`DC01-WIN2022`)
![Outage Blast-Radius Simulation](docs/screenshots/outage-simulation.png)

### Live Linux Host Discovery (`/proc`)
![Live Linux Host Discovery](docs/screenshots/live-host.png)

## Key Features

- **Read-Only Discovery Engine**: Enumerates Linux processes (`/proc/<pid>/*`), TCP/UDP IPv4/IPv6 sockets (`/proc/net/*`), network interfaces (`ip -j addr` with Node fallback), socket connections, and systemd units (`systemctl` when present, graceful fallback when absent).
- **Evidence-Based Dependency Graph**: Built with React Flow (`@xyflow/react`) and Dagre hierarchical layout. Every relationship (`HOSTS`, `OWNS`, `BINDS`, `RUNS_AS`, `PARENT_OF`, `CONNECTS_TO`, `BELONGS_TO`) is labeled as **OBSERVED**, **INFERRED**, or **UNKNOWN** with source and confidence score.
- **Honest Permission & Exposure Reporting**: Never claims a `0.0.0.0` bind equals public Internet exposure. Surfaces restricted `/proc/<pid>/fd` and `/proc/<pid>/exe` access cleanly without crashing.
- **Secret Redaction by Default**: Sensitive CLI flags (`--password`, `--token`, `--api-key`, URL credentials, bearer tokens, JWTs) are replaced with `[REDACTED]` before reaching the API or snapshot storage. Environment variables (`/proc/<pid>/environ`) are never read.
- **ESXi Virtualized Datacenter Reference Lab (`source=esxi`)**: Switch seamlessly between the real live Linux `/proc` host scan (`source=live`) and a clearly labeled simulated enterprise VMware ESXi 8.0.2 lab featuring 4 Windows Servers (`DC01-WIN2022`, `SQL01-WIN2022`, `APP01-WIN2019`, `BACKUP01-WIN2022`), a Zabbix 7.0 LTS monitoring VM (`ZBX01-UBUNTU24`), 3 Linux server VMs (`LNX-GW01`, `LNX-WEB01`, `LNX-DB01`), datastores, virtual switches, and VLAN port groups.
- **Impact Analysis & Outage Simulation**: Selecting any node highlights connected edges and computes observed/inferred upstream and downstream blast radius (including reverse-dependency propagation across AD, databases, datastores, and vSwitches). Single Points of Failure (SPOFs) are ranked automatically and can be simulated directly on the canvas.
- **Dependency Matrix & Data Exports**: Searchable cross-host relationship matrix with JSON topology and CSV inventory exports.
- **Historical Snapshots & Diff**: Captures point-in-time metadata in SQLite (`node:sqlite`, with atomic JSON fallback) and compares two snapshots to detect added/stopped processes, port changes, service state transitions, interface changes, and edge changes.

## Architecture

This workspace runs a unified full-stack TypeScript runtime serving both the REST API and React frontend on a single port (`3000`):

- **Backend (`server.ts`, `server/`)**: Express + TypeScript + Zod validation
  - `server/security/redaction.ts`: CLI secret redaction, text sanitization, allowlisted `execFile` runner (`shell: false`)
  - `server/discovery/`: Independent modules for `system`, `processes`, `services`, `sockets`, `interfaces`, `orchestrator`, and `esxiLab`
  - `server/graph/`: Evidence-based graph builder (`builder.ts`) and reverse-dependency blast-radius/SPOF analyzer (`impact.ts`)
  - `server/storage/`: Parameterized SQLite snapshot store (`snapshots.ts`) and pure diff engine (`diff.ts`)
  - `server/api/router.ts`: Typed REST API endpoints under `/api/v1` (accepting `?source=esxi|live`)
- **Frontend (`src/`)**: React 19 + TypeScript + Vite + Tailwind CSS v4 + React Flow + Lucide Icons

See [docs/architecture.md](docs/architecture.md) and [docs/api.md](docs/api.md) for detailed design notes.

## Quick Start

### Requirements

- Linux host with `/proc` filesystem (Ubuntu, Debian, Fedora, Arch, Alpine, or containerized Linux)
- Node.js 22+ (required for built-in `node:sqlite`; older Node falls back to atomic JSON snapshots)
- Optional: `iproute2` (`ip -j addr`) and `systemd` (`systemctl`)

### Local Development

```bash
npm install
BIND_HOST=127.0.0.1 npm run dev
```

Open `http://127.0.0.1:3000` in your browser.

### Production Build

```bash
npm run build
BIND_HOST=127.0.0.1 NODE_ENV=production npm start
```

### Docker Compose

See [`docker-compose.yml`](docker-compose.yml). Note that `network_mode: host` and `pid: host` are optional and strictly read-only when inspecting host-level processes/sockets.

## REST API

All discovery endpoints accept `?source=esxi|live` (`esxi` by default for the reference lab; `live` for real `/proc` inspection).

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service health and snapshot storage engine |
| `GET` | `/api/v1/system` | Host OS, kernel, memory, uptime, privilege context, summary |
| `GET` | `/api/v1/infrastructure` | Hypervisor, VMs, datastores, vSwitches, and SPOFs (`esxi` mode) |
| `GET` | `/api/v1/processes` | Discovered processes with redacted command lines |
| `GET` | `/api/v1/services` | Read-only systemd / Windows SCM units (or graceful unavailable state) |
| `GET` | `/api/v1/ports` | Listening TCP/UDP IPv4/IPv6 sockets with bind scope |
| `GET` | `/api/v1/interfaces` | Network interfaces and assigned IP addresses |
| `GET` | `/api/v1/connections` | Active/loopback/outbound socket connections |
| `GET` | `/api/v1/graph` | Complete dependency graph with evidence metadata |
| `GET` | `/api/v1/impact?nodeId=...` | Upstream dependencies and reverse-dependency blast radius |
| `POST` | `/api/v1/discovery/refresh` | Trigger an immediate read-only discovery scan |
| `GET` | `/api/v1/snapshots` | List saved historical snapshots |
| `POST` | `/api/v1/snapshots` | Save a redacted metadata snapshot (`source`: `esxi` or `live`) |
| `POST` | `/api/v1/snapshots/compare` | Compare two snapshots by UUID |
| `DELETE` | `/api/v1/snapshots/:id` | Delete a saved snapshot |

## Security Model & Permissions

Read [SECURITY.md](SECURITY.md) before exposing this tool outside `localhost`.

- **Default bind**: Standalone Linux deployments should set `BIND_HOST=127.0.0.1`. Do not expose the API directly to the public Internet without authentication and TLS termination.
- **Unprivileged vs Elevated**: Basic discovery works without root. Reading `/proc/<pid>/fd` and `/proc/<pid>/exe` for processes owned by other users requires `CAP_DAC_READ_SEARCH` or elevated privileges.

## Testing

```bash
npm run test
npm run lint
npm run build
```

## Documentation Languages

- English: [README.md](README.md)
- Persian (فارسی): [docs/README.fa.md](docs/README.fa.md)
- Arabic (العربية): [docs/README.ar.md](docs/README.ar.md)

## Contributing & License

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
Released under the [MIT License](LICENSE).
