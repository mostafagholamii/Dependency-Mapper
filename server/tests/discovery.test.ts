import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyBindAddress,
  decodeIpv4Hex,
  decodeIpv6Hex,
  parseProcNetTable,
} from '../discovery/sockets';
import {
  extractSystemdUnitFromCgroup,
  parseProcStat,
  parseProcStatus,
} from '../discovery/processes';
import { parseIpAddrJson } from '../discovery/interfaces';
import {
  parseSystemdListUnitsJson,
  parseSystemdListUnitsText,
} from '../discovery/services';

test('decodes little-endian IPv4 hex addresses from /proc/net/tcp', () => {
  assert.equal(decodeIpv4Hex('0100007F'), '127.0.0.1');
  assert.equal(decodeIpv4Hex('00000000'), '0.0.0.0');
  assert.equal(decodeIpv4Hex('01A9FEA9'), '169.254.169.1');
});

test('decodes IPv6 hex addresses including wildcard, loopback, and IPv4-mapped', () => {
  assert.equal(decodeIpv6Hex('00000000000000000000000000000000'), '::');
  assert.equal(decodeIpv6Hex('00000000000000000000000001000000'), '::1');
  assert.equal(
    decodeIpv6Hex('0000000000000000FFFF00000100007F'),
    '::ffff:127.0.0.1'
  );
});

test('classifies bind scopes honestly without claiming public exposure', () => {
  const wildcard = classifyBindAddress('0.0.0.0', 'IPv4');
  assert.equal(wildcard.scope, 'wildcard_v4');
  assert.match(wildcard.exposureNote, /NOT confirm public Internet exposure/i);

  const loopback = classifyBindAddress('127.0.0.1', 'IPv4');
  assert.equal(loopback.scope, 'loopback_v4');

  const mapped = classifyBindAddress('::ffff:127.0.0.1', 'IPv6');
  assert.equal(mapped.scope, 'loopback_v6');

  const specific = classifyBindAddress('10.0.1.15', 'IPv4');
  assert.equal(specific.scope, 'interface_v4');
});

test('parses /proc/net/tcp rows accurately', () => {
  const sample = [
    '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode',
    '   0: 00000000:0BB8 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0      418 1',
    '   1: 0100007F:AD0E 0100007F:D958 01 00000000:00000000 00:00000000 00000000  1000        0      372 1',
  ].join('\n');

  const entries = parseProcNetTable(sample, 'TCP', 'IPv4');
  assert.equal(entries.length, 2);
  assert.equal(entries[0]?.localAddress, '0.0.0.0');
  assert.equal(entries[0]?.localPort, 3000);
  assert.equal(entries[0]?.state, 'LISTEN');
  assert.equal(entries[0]?.inode, '418');
  assert.equal(entries[1]?.state, 'ESTABLISHED');
  assert.equal(entries[1]?.remotePort, 55640);
});

test('parses /proc/<pid>/stat with spaces inside process name', () => {
  const line =
    '42 (my worker proc) S 1 42 42 0 -1 4194304 100 0 0 0 12 3 0 0 20 0 4 0 1234 10485760 512';
  const parsed = parseProcStat(line);
  assert.ok(parsed);
  assert.equal(parsed.comm, 'my worker proc');
  assert.equal(parsed.state, 'S');
  assert.equal(parsed.ppid, 1);
  assert.equal(parsed.threads, 4);
  assert.equal(parsed.utimeTicks, 12);
  assert.equal(parsed.stimeTicks, 3);
});

test('parses /proc/<pid>/status and cgroup systemd units', () => {
  const status = parseProcStatus('Name:\tnginx\nUid:\t33\t33\t33\t33\nVmRSS:\t2048 kB\n');
  assert.equal(status.name, 'nginx');
  assert.equal(status.uid, 33);
  assert.equal(status.vmRssBytes, 2048 * 1024);

  const cg = extractSystemdUnitFromCgroup('0::/system.slice/nginx.service');
  assert.equal(cg.unit, 'nginx.service');

  const nonSystemd = extractSystemdUnitFromCgroup('0::/docker/abcdef123456');
  assert.equal(nonSystemd.unit, null);
});

test('parses ip -j addr output and systemd unit formats', () => {
  const ipJson = JSON.stringify([
    {
      ifname: 'eth0',
      operstate: 'UP',
      mtu: 1500,
      link_type: 'ether',
      address: 'aa:bb:cc:dd:ee:ff',
      flags: ['UP', 'LOWER_UP'],
      addr_info: [{ family: 'inet', local: '10.0.0.10', prefixlen: 24, scope: 'global' }],
    },
  ]);
  const ifaces = parseIpAddrJson(ipJson);
  assert.equal(ifaces.length, 1);
  assert.equal(ifaces[0]?.name, 'eth0');
  assert.equal(ifaces[0]?.interfaceType, 'ethernet');
  assert.equal(ifaces[0]?.addresses[0]?.address, '10.0.0.10');

  const jsonUnits = parseSystemdListUnitsJson(
    JSON.stringify([
      { unit: 'ssh.service', load: 'loaded', active: 'active', sub: 'running', description: 'SSH' },
      { unit: 'sysinit.target', load: 'loaded', active: 'active', sub: 'active', description: 'Ignore' },
    ])
  );
  assert.equal(jsonUnits.length, 1);
  assert.equal(jsonUnits[0]?.unit, 'ssh.service');

  const textUnits = parseSystemdListUnitsText(
    'nginx.service loaded active running A high performance web server\n'
  );
  assert.equal(textUnits.length, 1);
  assert.equal(textUnits[0]?.sub, 'running');
});
