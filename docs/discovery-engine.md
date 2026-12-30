# Discovery Engine Specification

Each module under `server/discovery/` runs read-only and returns structured `DiscoveryError` records on permission restrictions or unavailable kernel files instead of crashing the scan.

## Modules

- **System (`system.ts`)**: Reads `/etc/os-release`, `/proc/meminfo`, `/proc/uptime`, `/proc/loadavg`, plus Node `os` metadata and active UID privilege context.
- **Processes (`processes.ts`)**: Enumerates numeric `/proc/<pid>` directories, parses `stat` (including process names containing spaces), `status`, `cmdline` (redacted via `redactCommandLine`), `exe`, `cgroup` (extracting `.service` units when present), and socket inode links in `/proc/<pid>/fd`.
- **Services (`services.ts`)**: Checks `/run/systemd/system`. When active, executes read-only `systemctl list-units --type=service --all --no-pager --output=json` (with plain-text fallback) and `systemctl show` for `MainPID`, `Type`, and `FragmentPath`.
- **Sockets (`sockets.ts`)**: Decodes little-endian hex IPv4 and IPv6 addresses from `/proc/net/{tcp,tcp6,udp,udp6}`, distinguishes loopback, wildcard, interface-specific, and IPv4-mapped IPv6 listeners, and maps socket inodes back to process file descriptors.
- **Interfaces (`interfaces.ts`)**: Runs `ip -j addr` (with `os.networkInterfaces()` fallback) to collect interface state, MTU, MAC address, flags, and assigned IPv4/IPv6 addresses.
