# Architecture Overview

Dependency Mapper follows a modular four-stage pipeline with strict separation between operating system inspection, evidence modeling, HTTP transport, and visual rendering.

## Data Flow

```text
Linux Kernel (/proc, /etc/os-release, ip -j addr, systemctl)
        │
        ▼
1. Independent Discovery Modules (server/discovery/)
   - system.ts, processes.ts, services.ts, sockets.ts, interfaces.ts
   - All CLI arguments redacted immediately via server/security/redaction.ts
        │
        ▼
2. Evidence-Based Graph Builder (server/graph/)
   - Nodes: server, service, process, port, interface, ip
   - Edges: HOSTS, OWNS, BINDS, RUNS_AS, PARENT_OF, CONNECTS_TO, BELONGS_TO
   - Classifications: OBSERVED, INFERRED, UNKNOWN
        │
        ▼
3. Validated REST API & Snapshot Store (server/api/, server/storage/)
   - Express + Zod input validation
   - SQLite (node:sqlite) parameterized persistence with atomic JSON fallback
        │
        ▼
4. Interactive Topology UI (src/)
   - React 19 + TypeScript + React Flow (@xyflow/react) + Dagre layout
   - Dedicated inventory views for Processes, Ports, Services, Network, Snapshots, and Security
```

## Key Architectural Decisions

- **Unified TypeScript Full-Stack Runtime**: In environments without Python/pip (such as lightweight Node containers), running the Express discovery backend and React frontend from one codebase avoids extra deployment moving parts while keeping direct `/proc` fidelity.
- **No Fabricated Application Dependencies**: Process-to-process `CONNECTS_TO` edges are emitted only when both socket endpoints resolve to observed local PIDs.
- **Graceful Non-Systemd Fallback**: When `/run/systemd/system` is absent, systemd discovery degrades honestly to an informational unavailable state without inventing units.
- **Honest Exposure Modeling**: Wildcard listeners (`0.0.0.0`, `::`) are flagged with firewall/NAT caveats instead of being misrepresented as publicly reachable.
