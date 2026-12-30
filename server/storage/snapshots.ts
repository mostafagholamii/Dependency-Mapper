import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DiscoveryResult, SnapshotMetadata, SnapshotRecord } from '../types';
import { sanitizeDisplayText } from '../security/redaction';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SQLITE_PATH = path.join(DATA_DIR, 'dependency-mapper.sqlite');
const JSON_FALLBACK_PATH = path.join(DATA_DIR, 'snapshots.json');

interface SqliteStatement {
  run: (...params: unknown[]) => unknown;
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Array<Record<string, unknown>>;
}

interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
}

let dbInstance: SqliteDatabase | null = null;
let storageEngine: 'sqlite' | 'json' = 'json';
let initPromise: Promise<void> | null = null;

async function ensureStoreInitialized(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    try {
      // Node 22 built-in SQLite (zero native addon compilation required)
      const sqliteMod = await import('node:sqlite');
      const DatabaseSyncCtor = sqliteMod.DatabaseSync as unknown as new (p: string) => SqliteDatabase;
      const db = new DatabaseSyncCtor(SQLITE_PATH);
      db.exec(`
        CREATE TABLE IF NOT EXISTS snapshots (
          id TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          notes TEXT NOT NULL,
          created_at TEXT NOT NULL,
          hostname TEXT NOT NULL,
          process_count INTEGER NOT NULL,
          service_count INTEGER NOT NULL,
          port_count INTEGER NOT NULL,
          interface_count INTEGER NOT NULL,
          edge_count INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        );
      `);
      dbInstance = db;
      storageEngine = 'sqlite';
    } catch {
      dbInstance = null;
      storageEngine = 'json';
      if (!fs.existsSync(JSON_FALLBACK_PATH)) {
        fs.writeFileSync(JSON_FALLBACK_PATH, '[]', 'utf8');
      }
    }
  })();
  return initPromise;
}

function readJsonRecords(): SnapshotRecord[] {
  try {
    const raw = fs.readFileSync(JSON_FALLBACK_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonRecords(records: SnapshotRecord[]): void {
  const tmp = `${JSON_FALLBACK_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(records, null, 2), 'utf8');
  fs.renameSync(tmp, JSON_FALLBACK_PATH);
}

export function buildSnapshotFromDiscovery(
  discovery: DiscoveryResult,
  label: string,
  notes: string,
  engine: 'sqlite' | 'json'
): SnapshotRecord {
  const safeLabel = sanitizeDisplayText(label, 80) || `Snapshot ${discovery.timestamp.slice(0, 19).replace('T', ' ')}`;
  const safeNotes = sanitizeDisplayText(notes, 400);

  return {
    id: crypto.randomUUID(),
    label: safeLabel,
    notes: safeNotes,
    createdAt: new Date().toISOString(),
    hostname: discovery.system.hostname,
    processCount: discovery.processes.length,
    serviceCount: discovery.services.length,
    portCount: discovery.ports.length,
    interfaceCount: discovery.interfaces.length,
    edgeCount: discovery.graph.edges.length,
    storageEngine: engine,
    data: {
      system: {
        hostname: discovery.system.hostname,
        osName: discovery.system.osName,
        kernel: discovery.system.kernel,
        systemdAvailable: discovery.system.systemdAvailable,
      },
      // Store only necessary metadata with already-redacted command lines
      processes: discovery.processes.map((p) => ({
        pid: p.pid,
        ppid: p.ppid,
        name: p.name,
        user: p.user,
        systemdUnit: p.systemdUnit,
        commandLine: p.commandLine,
      })),
      services: discovery.services.map((s) => ({
        unitName: s.unitName,
        activeState: s.activeState,
        subState: s.subState,
        mainPid: s.mainPid,
      })),
      ports: discovery.ports.map((p) => ({
        id: p.id,
        protocol: p.protocol,
        ipVersion: p.ipVersion,
        localAddress: p.localAddress,
        localPort: p.localPort,
        bindScope: p.bindScope,
        owningPid: p.owningPid,
        processName: p.processName,
      })),
      interfaces: discovery.interfaces.map((i) => ({
        name: i.name,
        operState: i.operState,
        addresses: i.addresses,
      })),
      edges: discovery.graph.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: e.type,
        evidence: e.evidence,
      })),
    },
  };
}

export async function getStorageEngine(): Promise<'sqlite' | 'json'> {
  await ensureStoreInitialized();
  return storageEngine;
}

export async function listSnapshots(): Promise<SnapshotMetadata[]> {
  await ensureStoreInitialized();
  if (dbInstance) {
    const rows = dbInstance
      .prepare(
        `SELECT id, label, notes, created_at, hostname, process_count, service_count, port_count, interface_count, edge_count
         FROM snapshots ORDER BY created_at DESC LIMIT 100`
      )
      .all();
    return rows.map((row) => ({
      id: String(row.id),
      label: String(row.label),
      notes: String(row.notes),
      createdAt: String(row.created_at),
      hostname: String(row.hostname),
      processCount: Number(row.process_count),
      serviceCount: Number(row.service_count),
      portCount: Number(row.port_count),
      interfaceCount: Number(row.interface_count),
      edgeCount: Number(row.edge_count),
      storageEngine: 'sqlite',
    }));
  }

  return readJsonRecords()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100)
    .map(({ data: _unused, ...meta }) => meta);
}

export async function getSnapshotById(id: string): Promise<SnapshotRecord | null> {
  await ensureStoreInitialized();
  if (dbInstance) {
    const row = dbInstance
      .prepare(`SELECT * FROM snapshots WHERE id = ?`)
      .get(id);
    if (!row) return null;
    return {
      id: String(row.id),
      label: String(row.label),
      notes: String(row.notes),
      createdAt: String(row.created_at),
      hostname: String(row.hostname),
      processCount: Number(row.process_count),
      serviceCount: Number(row.service_count),
      portCount: Number(row.port_count),
      interfaceCount: Number(row.interface_count),
      edgeCount: Number(row.edge_count),
      storageEngine: 'sqlite',
      data: JSON.parse(String(row.payload_json)),
    };
  }

  return readJsonRecords().find((r) => r.id === id) ?? null;
}

export async function saveSnapshot(
  discovery: DiscoveryResult,
  label: string,
  notes = ''
): Promise<SnapshotMetadata> {
  await ensureStoreInitialized();
  const record = buildSnapshotFromDiscovery(discovery, label, notes, storageEngine);

  if (dbInstance) {
    dbInstance
      .prepare(
        `INSERT INTO snapshots
         (id, label, notes, created_at, hostname, process_count, service_count, port_count, interface_count, edge_count, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.id,
        record.label,
        record.notes,
        record.createdAt,
        record.hostname,
        record.processCount,
        record.serviceCount,
        record.portCount,
        record.interfaceCount,
        record.edgeCount,
        JSON.stringify(record.data)
      );
  } else {
    const records = readJsonRecords();
    records.unshift(record);
    writeJsonRecords(records.slice(0, 100));
  }

  const { data: _unused, ...meta } = record;
  return meta;
}

export async function deleteSnapshot(id: string): Promise<boolean> {
  await ensureStoreInitialized();
  if (dbInstance) {
    const existing = dbInstance.prepare(`SELECT id FROM snapshots WHERE id = ?`).get(id);
    if (!existing) return false;
    dbInstance.prepare(`DELETE FROM snapshots WHERE id = ?`).run(id);
    return true;
  }

  const records = readJsonRecords();
  const filtered = records.filter((r) => r.id !== id);
  if (filtered.length === records.length) return false;
  writeJsonRecords(filtered);
  return true;
}
