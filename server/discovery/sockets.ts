import fs from 'node:fs/promises';
import type {
  BindScope,
  ConnectionInfo,
  ConnectionKind,
  DiscoveryError,
  PortInfo,
  ProcessInfo,
} from '../types';

const TCP_STATES: Record<string, string> = {
  '01': 'ESTABLISHED',
  '02': 'SYN_SENT',
  '03': 'SYN_RECV',
  '04': 'FIN_WAIT1',
  '05': 'FIN_WAIT2',
  '06': 'TIME_WAIT',
  '07': 'CLOSE',
  '08': 'CLOSE_WAIT',
  '09': 'LAST_ACK',
  '0A': 'LISTEN',
  '0B': 'CLOSING',
  '0C': 'NEW_SYN_RECV',
};

/**
 * Decodes a Linux /proc/net/tcp little-endian IPv4 hex string (e.g. "0100007F") into "127.0.0.1".
 */
export function decodeIpv4Hex(hex: string): string {
  if (!/^[0-9a-fA-F]{8}$/.test(hex)) return hex;
  const octets = [
    parseInt(hex.slice(6, 8), 16),
    parseInt(hex.slice(4, 6), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(0, 2), 16),
  ];
  return octets.join('.');
}

/**
 * Decodes a Linux /proc/net/tcp6 32-char hex address (four little-endian 32-bit words).
 * Recognizes unspecified (::), loopback (::1), and IPv4-mapped (::ffff:a.b.c.d).
 */
export function decodeIpv6Hex(hex: string): string {
  if (!/^[0-9a-fA-F]{32}$/.test(hex)) return hex;
  const bytes: number[] = [];
  for (let wordIdx = 0; wordIdx < 4; wordIdx += 1) {
    const word = hex.slice(wordIdx * 8, wordIdx * 8 + 8);
    bytes.push(
      parseInt(word.slice(6, 8), 16),
      parseInt(word.slice(4, 6), 16),
      parseInt(word.slice(2, 4), 16),
      parseInt(word.slice(0, 2), 16)
    );
  }

  // All zero -> ::
  if (bytes.every((b) => b === 0)) return '::';

  // Loopback -> ::1
  if (bytes.slice(0, 15).every((b) => b === 0) && bytes[15] === 1) return '::1';

  // IPv4-mapped IPv6 -> ::ffff:a.b.c.d
  if (
    bytes.slice(0, 10).every((b) => b === 0) &&
    bytes[10] === 0xff &&
    bytes[11] === 0xff
  ) {
    return `::ffff:${bytes[12]}.${bytes[13]}.${bytes[14]}.${bytes[15]}`;
  }

  // Standard 8-group compressed RFC 5952 formatting
  const groups: string[] = [];
  for (let i = 0; i < 16; i += 2) {
    const val = (bytes[i]! << 8) | bytes[i + 1]!;
    groups.push(val.toString(16));
  }

  // Compress longest run of zeros (length >= 2)
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < groups.length; i += 1) {
    if (groups[i] === '0') {
      if (curStart === -1) curStart = i;
      curLen += 1;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen >= 2) {
    const head = groups.slice(0, bestStart).join(':');
    const tail = groups.slice(bestStart + bestLen).join(':');
    return `${head}::${tail}`;
  }
  return groups.join(':');
}

export function classifyBindAddress(
  address: string,
  ipVersion: 'IPv4' | 'IPv6'
): { scope: BindScope; label: string; exposureNote: string } {
  const lower = address.toLowerCase();

  if (lower.startsWith('::ffff:')) {
    const embedded = lower.slice('::ffff:'.length);
    if (embedded === '127.0.0.1' || embedded.startsWith('127.')) {
      return {
        scope: 'loopback_v6',
        label: 'IPv4-mapped loopback',
        exposureNote: 'Localhost only (mapped IPv4 loopback). Not reachable from external interfaces.',
      };
    }
    return {
      scope: 'ipv4_mapped_v6',
      label: 'IPv4-mapped IPv6',
      exposureNote:
        'Bound via dual-stack IPv4-mapped IPv6 socket. Actual external reachability depends on firewall and upstream routing.',
    };
  }

  if (ipVersion === 'IPv4') {
    if (lower === '127.0.0.1' || lower.startsWith('127.')) {
      return {
        scope: 'loopback_v4',
        label: 'Loopback (IPv4)',
        exposureNote: 'Bound to local loopback only. Not directly reachable from other hosts.',
      };
    }
    if (lower === '0.0.0.0') {
      return {
        scope: 'wildcard_v4',
        label: 'All IPv4 interfaces (0.0.0.0)',
        exposureNote:
          'Listening on all IPv4 interfaces. This does NOT confirm public Internet exposure—check firewall rules, NAT, and cloud security groups.',
      };
    }
    return {
      scope: 'interface_v4',
      label: `Specific IPv4 (${address})`,
      exposureNote: `Bound to specific address ${address}. Reachability depends on routing and firewall policies.`,
    };
  }

  if (lower === '::1') {
    return {
      scope: 'loopback_v6',
      label: 'Loopback (IPv6)',
      exposureNote: 'Bound to IPv6 loopback only. Not directly reachable from other hosts.',
    };
  }
  if (lower === '::') {
    return {
      scope: 'wildcard_v6',
      label: 'All IPv6 interfaces (::)',
      exposureNote:
        'Listening on all IPv6 interfaces (and possibly IPv4 if dual-stack). Does NOT confirm public Internet exposure—verify firewall rules and routing.',
    };
  }
  return {
    scope: 'interface_v6',
    label: `Specific IPv6 (${address})`,
    exposureNote: `Bound to specific IPv6 address ${address}. Reachability depends on routing and firewall policies.`,
  };
}

function isLoopback(addr: string): boolean {
  const lower = addr.toLowerCase();
  return (
    lower === '127.0.0.1' ||
    lower.startsWith('127.') ||
    lower === '::1' ||
    lower === '::ffff:127.0.0.1'
  );
}

interface RawSocketEntry {
  protocol: 'TCP' | 'UDP';
  ipVersion: 'IPv4' | 'IPv6';
  localAddress: string;
  localPort: number;
  remoteAddress: string;
  remotePort: number;
  state: string;
  uid: number;
  inode: string;
}

export function parseProcNetTable(
  content: string,
  protocol: 'TCP' | 'UDP',
  ipVersion: 'IPv4' | 'IPv6'
): RawSocketEntry[] {
  const lines = content.split('\n').slice(1);
  const entries: RawSocketEntry[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const cols = line.split(/\s+/);
    if (cols.length < 10) continue;

    const localPart = cols[1];
    const remotePart = cols[2];
    const stateHex = cols[3];
    const uidRaw = cols[7];
    const inode = cols[9];

    if (!localPart || !remotePart || !stateHex || !inode) continue;
    const [localHex, localPortHex] = localPart.split(':');
    const [remoteHex, remotePortHex] = remotePart.split(':');
    if (!localHex || !localPortHex || !remoteHex || !remotePortHex) continue;

    const decode = ipVersion === 'IPv4' ? decodeIpv4Hex : decodeIpv6Hex;
    const localAddress = decode(localHex);
    const remoteAddress = decode(remoteHex);
    const localPort = parseInt(localPortHex, 16);
    const remotePort = parseInt(remotePortHex, 16);
    const uid = Number.parseInt(uidRaw ?? '-1', 10);

    if (!Number.isFinite(localPort) || !Number.isFinite(remotePort)) continue;

    const state = TCP_STATES[stateHex.toUpperCase()] ?? `STATE_${stateHex}`;
    entries.push({
      protocol,
      ipVersion,
      localAddress,
      localPort,
      remoteAddress,
      remotePort,
      state,
      uid: Number.isFinite(uid) ? uid : -1,
      inode,
    });
  }

  return entries;
}

function classifyConnectionKind(
  entry: RawSocketEntry,
  listeningPorts: Set<number>
): ConnectionKind {
  if (entry.state === 'LISTEN' || (entry.protocol === 'UDP' && entry.remotePort === 0)) {
    return 'listening';
  }
  if (entry.state === 'ESTABLISHED') {
    if (isLoopback(entry.localAddress) && isLoopback(entry.remoteAddress)) {
      return 'loopback';
    }
    if (!listeningPorts.has(entry.localPort) && entry.remotePort > 0) {
      return 'outbound';
    }
    return 'established';
  }
  return 'other';
}

export async function discoverSockets(
  processes: ProcessInfo[],
  localAddresses: Set<string>
): Promise<{
  ports: PortInfo[];
  connections: ConnectionInfo[];
  errors: DiscoveryError[];
}> {
  const errors: DiscoveryError[] = [];
  const timestamp = new Date().toISOString();

  // Build inode -> ProcessInfo map from observed /proc/<pid>/fd symlinks
  const inodeToProcess = new Map<string, ProcessInfo>();
  for (const proc of processes) {
    for (const inode of proc.socketInodes) {
      if (!inodeToProcess.has(inode)) {
        inodeToProcess.set(inode, proc);
      }
    }
  }

  const sources: Array<{
    file: string;
    protocol: 'TCP' | 'UDP';
    ipVersion: 'IPv4' | 'IPv6';
  }> = [
    { file: '/proc/net/tcp', protocol: 'TCP', ipVersion: 'IPv4' },
    { file: '/proc/net/tcp6', protocol: 'TCP', ipVersion: 'IPv6' },
    { file: '/proc/net/udp', protocol: 'UDP', ipVersion: 'IPv4' },
    { file: '/proc/net/udp6', protocol: 'UDP', ipVersion: 'IPv6' },
  ];

  const allEntries: RawSocketEntry[] = [];

  await Promise.all(
    sources.map(async (src) => {
      try {
        const content = await fs.readFile(src.file, 'utf8');
        allEntries.push(...parseProcNetTable(content, src.protocol, src.ipVersion));
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        errors.push({
          module: 'ports',
          code: code === 'EACCES' || code === 'EPERM' ? 'PERMISSION_DENIED' : 'UNAVAILABLE',
          message:
            code === 'ENOENT'
              ? `${src.file} is not available on this host.`
              : `Unable to read ${src.file}: ${code ?? 'unknown error'}.`,
          target: src.file,
          timestamp,
        });
      }
    })
  );

  // Extract listening sockets
  const ports: PortInfo[] = [];
  const listeningPortNumbers = new Set<number>();
  const seenPortKeys = new Set<string>();

  for (const entry of allEntries) {
    const isListening =
      (entry.protocol === 'TCP' && entry.state === 'LISTEN') ||
      (entry.protocol === 'UDP' && entry.remotePort === 0 && entry.localPort > 0);

    if (!isListening) continue;

    const dedupeKey = `${entry.protocol}:${entry.ipVersion}:${entry.localAddress}:${entry.localPort}`;
    if (seenPortKeys.has(dedupeKey)) continue;
    seenPortKeys.add(dedupeKey);

    listeningPortNumbers.add(entry.localPort);
    const owner = inodeToProcess.get(entry.inode) ?? null;
    const bindInfo = classifyBindAddress(entry.localAddress, entry.ipVersion);

    ports.push({
      id: `port:${entry.protocol.toLowerCase()}:${entry.ipVersion.toLowerCase()}:${entry.localAddress}:${entry.localPort}`,
      protocol: entry.protocol,
      ipVersion: entry.ipVersion,
      localAddress: entry.localAddress,
      localPort: entry.localPort,
      bindScope: bindInfo.scope,
      bindLabel: bindInfo.label,
      exposureNote: bindInfo.exposureNote,
      inode: entry.inode,
      uid: entry.uid,
      owningPid: owner ? owner.pid : null,
      processName: owner ? owner.name : null,
      systemdUnit: owner ? owner.systemdUnit : null,
      evidence: owner ? 'OBSERVED' : 'UNKNOWN',
      evidenceSource: owner
        ? `/proc/net/${entry.protocol.toLowerCase()}${entry.ipVersion === 'IPv6' ? '6' : ''} inode ${entry.inode} matched /proc/${owner.pid}/fd`
        : `/proc/net/${entry.protocol.toLowerCase()}${entry.ipVersion === 'IPv6' ? '6' : ''} inode ${entry.inode} (PID hidden by permissions)`,
    });
  }

  ports.sort((a, b) => a.localPort - b.localPort || a.protocol.localeCompare(b.protocol));

  // Build lookup of local endpoint (address:port) -> socket entry to match both sides of loopback connections
  const endpointOwnerMap = new Map<string, { pid: number; name: string }>();
  for (const entry of allEntries) {
    const owner = inodeToProcess.get(entry.inode);
    if (owner) {
      endpointOwnerMap.set(`${entry.protocol}:${entry.localAddress}:${entry.localPort}`, {
        pid: owner.pid,
        name: owner.name,
      });
    }
  }

  const connections: ConnectionInfo[] = [];
  for (let i = 0; i < allEntries.length; i += 1) {
    const entry = allEntries[i]!;
    const kind = classifyConnectionKind(entry, listeningPortNumbers);
    if (kind === 'listening') continue;

    const localOwner = inodeToProcess.get(entry.inode) ?? null;
    const remoteNormalized = entry.remoteAddress.replace(/^::ffff:/i, '');
    const isRemoteLocal =
      isLoopback(entry.remoteAddress) ||
      localAddresses.has(entry.remoteAddress) ||
      localAddresses.has(remoteNormalized);

    let remoteOwner: { pid: number; name: string } | null = null;
    if (isRemoteLocal) {
      remoteOwner =
        endpointOwnerMap.get(`${entry.protocol}:${entry.remoteAddress}:${entry.remotePort}`) ??
        endpointOwnerMap.get(`${entry.protocol}:${remoteNormalized}:${entry.remotePort}`) ??
        null;
    }

    const bothObserved = Boolean(localOwner && remoteOwner);
    const localOnly = Boolean(localOwner);

    connections.push({
      id: `conn:${entry.protocol.toLowerCase()}:${entry.inode}:${i}`,
      protocol: entry.protocol,
      ipVersion: entry.ipVersion,
      state: entry.state,
      kind,
      localAddress: entry.localAddress,
      localPort: entry.localPort,
      remoteAddress: entry.remoteAddress,
      remotePort: entry.remotePort,
      inode: entry.inode,
      uid: entry.uid,
      localPid: localOwner ? localOwner.pid : null,
      localProcessName: localOwner ? localOwner.name : null,
      remotePid: remoteOwner ? remoteOwner.pid : null,
      remoteProcessName: remoteOwner ? remoteOwner.name : null,
      evidence: bothObserved ? 'OBSERVED' : localOnly ? 'INFERRED' : 'UNKNOWN',
      evidenceSource: bothObserved
        ? `/proc/net socket inode ${entry.inode} matched both local PID ${localOwner!.pid} and peer PID ${remoteOwner!.pid}`
        : localOnly
          ? `/proc/net socket inode ${entry.inode} matched local PID ${localOwner!.pid}; peer PID unavailable`
          : `/proc/net socket inode ${entry.inode} ownership unavailable under current user permissions`,
    });
  }

  return { ports, connections, errors };
}
