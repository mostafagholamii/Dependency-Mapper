# Security Model

See also the root [SECURITY.md](../SECURITY.md).

## Threat Model Highlights

- **Unprivileged Execution**: The server can run under a non-root service account without crashing on `EACCES` / `EPERM` when inspecting `/proc/<pid>/fd` or `/proc/<pid>/exe`.
- **Command Injection Prevention**: Only allowlisted commands (`ip`, `systemctl`, `uname`) may run via `execFile` with `shell: false`. No user input is concatenated into shell strings.
- **Secret Handling**: `/proc/<pid>/environ` is never opened. Command-line arguments are filtered through regex-based redaction covering sensitive flags, URL credentials, bearer tokens, JWTs, and common API token prefixes before leaving the discovery layer.
- **Storage Safety**: Historical snapshots only store redacted metadata and use parameterized SQLite queries (`?`).
- **Network Binding**: Production Linux deployments should explicitly set `BIND_HOST=127.0.0.1` and place authentication and TLS in front of the service before allowing remote access.
