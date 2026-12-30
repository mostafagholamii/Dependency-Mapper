import os from 'node:os';
import type { DiscoveryError, InterfaceAddress, NetworkInterfaceInfo } from '../types';
import { runReadOnlyCommand, sanitizeDisplayText } from '../security/redaction';

interface IpAddrJsonEntry {
  ifname?: string;
  operstate?: string;
  mtu?: number;
  link_type?: string;
  address?: string;
  flags?: string[];
  addr_info?: Array<{
    family?: string;
    local?: string;
    prefixlen?: number;
    scope?: string;
  }>;
}

export function parseIpAddrJson(raw: string): NetworkInterfaceInfo[] {
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];

  return parsed
    .filter((entry): entry is IpAddrJsonEntry => entry && typeof entry.ifname === 'string')
    .map((entry) => {
      const addresses: InterfaceAddress[] = (entry.addr_info ?? [])
        .filter((a) => (a.family === 'inet' || a.family === 'inet6') && typeof a.local === 'string')
        .map((a) => ({
          family: a.family === 'inet6' ? 'IPv6' : 'IPv4',
          address: sanitizeDisplayText(a.local!, 80),
          prefixLen: Number.isFinite(a.prefixlen) ? a.prefixlen! : a.family === 'inet6' ? 128 : 32,
          scope: sanitizeDisplayText(a.scope ?? 'unknown', 32),
        }));

      const rawMac = typeof entry.address === 'string' ? entry.address : null;
      const macAddress = rawMac && rawMac !== '00:00:00:00:00:00' ? rawMac : null;
      const linkType = sanitizeDisplayText(entry.link_type ?? 'unknown', 32);

      return {
        name: sanitizeDisplayText(entry.ifname!, 64),
        operState: sanitizeDisplayText(entry.operstate ?? 'UNKNOWN', 24).toUpperCase(),
        macAddress,
        mtu: Number.isFinite(entry.mtu) ? entry.mtu! : null,
        interfaceType: inferInterfaceType(entry.ifname!, linkType),
        flags: Array.isArray(entry.flags) ? entry.flags.map((f) => sanitizeDisplayText(String(f), 32)) : [],
        addresses,
      };
    });
}

function inferInterfaceType(name: string, linkType: string): string {
  if (name === 'lo' || linkType === 'loopback') return 'loopback';
  if (name.startsWith('docker') || name.startsWith('br-')) return 'bridge';
  if (name.startsWith('veth')) return 'veth';
  if (name.startsWith('wl') || name.startsWith('wlan')) return 'wireless';
  if (name.startsWith('tun') || name.startsWith('tap') || name.startsWith('wg')) return 'tunnel';
  if (linkType === 'ether' || name.startsWith('eth') || name.startsWith('en')) return 'ethernet';
  return linkType || 'virtual';
}

function fallbackOsInterfaces(): NetworkInterfaceInfo[] {
  const ifaces = os.networkInterfaces();
  const result: NetworkInterfaceInfo[] = [];

  for (const [name, list] of Object.entries(ifaces)) {
    if (!list) continue;
    const addresses: InterfaceAddress[] = list.map((info) => ({
      family: info.family === 'IPv6' ? 'IPv6' : 'IPv4',
      address: info.address,
      prefixLen: info.cidr ? Number.parseInt(info.cidr.split('/')[1] ?? '32', 10) : 32,
      scope: info.internal ? 'host' : 'global',
    }));
    const firstMac = list.find((i) => i.mac && i.mac !== '00:00:00:00:00:00')?.mac ?? null;
    result.push({
      name,
      operState: 'UNKNOWN',
      macAddress: firstMac,
      mtu: null,
      interfaceType: inferInterfaceType(name, list.some((i) => i.internal) ? 'loopback' : 'unknown'),
      flags: [],
      addresses,
    });
  }
  return result;
}

export async function discoverInterfaces(): Promise<{
  interfaces: NetworkInterfaceInfo[];
  errors: DiscoveryError[];
}> {
  const errors: DiscoveryError[] = [];
  const timestamp = new Date().toISOString();

  try {
    const { stdout } = await runReadOnlyCommand('ip', ['-j', 'addr'], 3000);
    const interfaces = parseIpAddrJson(stdout);
    if (interfaces.length > 0) {
      return { interfaces, errors };
    }
  } catch (err) {
    errors.push({
      module: 'interfaces',
      code: 'COMMAND_FAILED',
      message: `Unable to run "ip -j addr" (${(err as Error).message}). Using Node os.networkInterfaces() fallback.`,
      target: 'ip',
      timestamp,
    });
  }

  return { interfaces: fallbackOsInterfaces(), errors };
}
