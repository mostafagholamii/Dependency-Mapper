# Security Policy

## Core Security Guarantees

Dependency Mapper is designed to be **strictly read-only**:

1. **No Process Modification**: The application never terminates, restarts, signals, or modifies any process, service, socket, or firewall rule.
2. **No Arbitrary Command Execution**: The API exposes no shell or command execution endpoints. Read-only system utilities (`ip`, `systemctl`, `uname`) are allowlisted and executed exclusively via `execFile` with `shell: false`.
3. **Command-Line Secret Redaction**: Sensitive flags (`--password`, `--token`, `--secret`, `--api-key`, URL credentials, bearer tokens, JWTs, common API keys) are replaced with `[REDACTED]` before API serialization or snapshot persistence.
4. **No Environment Variable Collection**: `/proc/<pid>/environ` is never read. Private keys, SSH keys, TLS certificates, and credentials are never collected.
5. **Input Validation & Parameterized Storage**: All REST inputs are validated with Zod schemas. SQLite snapshot queries use parameterized prepared statements (`?` placeholders).
6. **Same-Origin Protection**: State-changing API routes reject cross-origin requests whose `Origin` header does not match the serving host.

## Network Exposure Warning

- For standalone Linux server usage, **always bind to localhost**: `BIND_HOST=127.0.0.1`.
- Never expose the API directly to the public Internet without a reverse proxy providing TLS and authentication.
- Note that inside cloud preview sandboxes (such as AI Studio), the runtime proxy requires `0.0.0.0:3000`.

## Privilege Guidance

Running as an unprivileged user is supported and recommended for initial inspection:
- **Works unprivileged**: Host info, network interfaces, listening socket lists, own-user process details and port attribution, read-only systemd queries.
- **Requires elevated privileges (`CAP_DAC_READ_SEARCH` or root)**: Reading `/proc/<pid>/fd` (PID-to-port attribution) and `/proc/<pid>/exe` for processes owned by other users.

## Reporting a Vulnerability

Please report security issues privately via the repository's Security Advisory channel rather than opening a public issue containing exploit details.
