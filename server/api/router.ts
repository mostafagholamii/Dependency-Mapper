import { Router } from 'express';
import { z } from 'zod';
import { buildEsxiLabDiscovery } from '../discovery/esxiLab';
import { getOrRunDiscovery, runDiscovery } from '../discovery/orchestrator';
import { computeNodeImpact } from '../graph/impact';
import { compareSnapshots } from '../storage/diff';
import {
  deleteSnapshot,
  getSnapshotById,
  getStorageEngine,
  listSnapshots,
  saveSnapshot,
} from '../storage/snapshots';
import type { DataSourceMode, DiscoveryResult } from '../types';

const sourceQuerySchema = z.enum(['live', 'esxi']).optional().default('esxi');

const snapshotCreateSchema = z.object({
  label: z.string().trim().min(1, 'Snapshot label is required').max(80),
  notes: z.string().trim().max(400).optional().default(''),
  source: z.enum(['live', 'esxi']).optional().default('esxi'),
});

const snapshotCompareSchema = z.object({
  baseId: z.string().uuid('Invalid base snapshot ID'),
  targetId: z.string().uuid('Invalid target snapshot ID'),
});

const uuidParamSchema = z.string().uuid('Invalid snapshot ID');
const nodeIdSchema = z.string().trim().min(1).max(200);

let cachedEsxiLab: DiscoveryResult | null = null;

function getEsxiLab(forceRefresh = false): DiscoveryResult {
  if (!cachedEsxiLab || forceRefresh) {
    cachedEsxiLab = buildEsxiLabDiscovery();
  }
  return cachedEsxiLab;
}

async function resolveDiscovery(source: DataSourceMode, forceRefresh = false): Promise<DiscoveryResult> {
  if (source === 'esxi') {
    return getEsxiLab(forceRefresh);
  }
  return forceRefresh ? runDiscovery() : getOrRunDiscovery();
}

export function createApiRouter(): Router {
  const router = Router();

  router.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Same-origin CSRF protection for state-changing requests
  router.use((req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return next();
    }
    const origin = req.headers.origin;
    if (origin) {
      const expectedHost = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
      try {
        const originHost = new URL(origin).host;
        if (expectedHost && originHost !== expectedHost) {
          return res.status(403).json({
            error: { code: 'FORBIDDEN_ORIGIN', message: 'Cross-origin mutation request rejected.' },
          });
        }
      } catch {
        return res.status(403).json({
          error: { code: 'INVALID_ORIGIN', message: 'Invalid Origin header.' },
        });
      }
    }
    return next();
  });

  const parseSource = (raw: unknown): DataSourceMode => {
    const parsed = sourceQuerySchema.safeParse(raw);
    return parsed.success ? parsed.data : 'esxi';
  };

  router.get('/health', async (_req, res) => {
    try {
      const engine = await getStorageEngine();
      res.json({
        status: 'ok',
        service: 'dependency-mapper',
        readOnly: true,
        storageEngine: engine,
        sources: ['esxi', 'live'],
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        error: { code: 'HEALTH_CHECK_FAILED', message: (err as Error).message },
      });
    }
  });

  router.get('/system', async (req, res) => {
    try {
      const data = await resolveDiscovery(parseSource(req.query.source));
      res.json({
        discoveryId: data.discoveryId,
        sourceMode: data.sourceMode,
        sourceLabel: data.sourceLabel,
        isSimulated: data.isSimulated,
        timestamp: data.timestamp,
        durationMs: data.durationMs,
        system: data.system,
        hypervisor: data.hypervisor,
        singlePointsOfFailure: data.singlePointsOfFailure,
        summary: data.summary,
        errors: data.errors,
        warnings: data.warnings,
      });
    } catch (err) {
      res.status(500).json({
        error: { code: 'DISCOVERY_ERROR', message: (err as Error).message },
      });
    }
  });

  router.get('/infrastructure', async (_req, res) => {
    try {
      const data = getEsxiLab(false);
      res.json({
        discoveryId: data.discoveryId,
        timestamp: data.timestamp,
        isSimulated: true,
        hypervisor: data.hypervisor,
        singlePointsOfFailure: data.singlePointsOfFailure,
        summary: data.summary,
      });
    } catch (err) {
      res.status(500).json({
        error: { code: 'INFRASTRUCTURE_ERROR', message: (err as Error).message },
      });
    }
  });

  router.get('/processes', async (req, res) => {
    try {
      const data = await resolveDiscovery(parseSource(req.query.source));
      res.json({
        discoveryId: data.discoveryId,
        sourceMode: data.sourceMode,
        timestamp: data.timestamp,
        total: data.processes.length,
        processes: data.processes,
        errors: data.errors.filter((e) => e.module === 'processes'),
      });
    } catch (err) {
      res.status(500).json({
        error: { code: 'PROCESS_DISCOVERY_ERROR', message: (err as Error).message },
      });
    }
  });

  router.get('/services', async (req, res) => {
    try {
      const data = await resolveDiscovery(parseSource(req.query.source));
      res.json({
        discoveryId: data.discoveryId,
        sourceMode: data.sourceMode,
        timestamp: data.timestamp,
        systemdAvailable: data.system.systemdAvailable,
        systemdReason: data.system.systemdReason,
        total: data.services.length,
        services: data.services,
        errors: data.errors.filter((e) => e.module === 'services'),
      });
    } catch (err) {
      res.status(500).json({
        error: { code: 'SERVICE_DISCOVERY_ERROR', message: (err as Error).message },
      });
    }
  });

  router.get('/ports', async (req, res) => {
    try {
      const data = await resolveDiscovery(parseSource(req.query.source));
      res.json({
        discoveryId: data.discoveryId,
        sourceMode: data.sourceMode,
        timestamp: data.timestamp,
        total: data.ports.length,
        ports: data.ports,
        errors: data.errors.filter((e) => e.module === 'ports'),
      });
    } catch (err) {
      res.status(500).json({
        error: { code: 'PORT_DISCOVERY_ERROR', message: (err as Error).message },
      });
    }
  });

  router.get('/interfaces', async (req, res) => {
    try {
      const data = await resolveDiscovery(parseSource(req.query.source));
      res.json({
        discoveryId: data.discoveryId,
        sourceMode: data.sourceMode,
        timestamp: data.timestamp,
        total: data.interfaces.length,
        interfaces: data.interfaces,
        errors: data.errors.filter((e) => e.module === 'interfaces'),
      });
    } catch (err) {
      res.status(500).json({
        error: { code: 'INTERFACE_DISCOVERY_ERROR', message: (err as Error).message },
      });
    }
  });

  router.get('/connections', async (req, res) => {
    try {
      const data = await resolveDiscovery(parseSource(req.query.source));
      res.json({
        discoveryId: data.discoveryId,
        sourceMode: data.sourceMode,
        timestamp: data.timestamp,
        total: data.connections.length,
        connections: data.connections,
        errors: data.errors.filter((e) => e.module === 'connections' || e.module === 'ports'),
      });
    } catch (err) {
      res.status(500).json({
        error: { code: 'CONNECTION_DISCOVERY_ERROR', message: (err as Error).message },
      });
    }
  });

  router.get('/graph', async (req, res) => {
    try {
      const data = await resolveDiscovery(parseSource(req.query.source));
      res.json({
        discoveryId: data.discoveryId,
        sourceMode: data.sourceMode,
        sourceLabel: data.sourceLabel,
        isSimulated: data.isSimulated,
        timestamp: data.timestamp,
        durationMs: data.durationMs,
        system: data.system,
        hypervisor: data.hypervisor,
        singlePointsOfFailure: data.singlePointsOfFailure,
        summary: data.summary,
        graph: data.graph,
        errors: data.errors,
        warnings: data.warnings,
      });
    } catch (err) {
      res.status(500).json({
        error: { code: 'GRAPH_ERROR', message: (err as Error).message },
      });
    }
  });

  router.get('/impact', async (req, res) => {
    const parsed = nodeIdSchema.safeParse(req.query.nodeId);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'INVALID_NODE_ID', message: 'A valid nodeId query parameter is required.' },
      });
    }
    try {
      const data = await resolveDiscovery(parseSource(req.query.source));
      const exists = data.graph.nodes.some((n) => n.id === parsed.data);
      if (!exists) {
        return res.status(404).json({
          error: { code: 'NODE_NOT_FOUND', message: `Node "${parsed.data}" was not found.` },
        });
      }
      return res.json(computeNodeImpact(data.graph, parsed.data));
    } catch (err) {
      return res.status(500).json({
        error: { code: 'IMPACT_ERROR', message: (err as Error).message },
      });
    }
  });

  router.post('/discovery/refresh', async (req, res) => {
    try {
      const source = parseSource(req.query.source ?? req.body?.source);
      const data = await resolveDiscovery(source, true);
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: { code: 'REFRESH_ERROR', message: (err as Error).message },
      });
    }
  });

  // Historical snapshots & change detection
  router.get('/snapshots', async (_req, res) => {
    try {
      const [snapshots, engine] = await Promise.all([listSnapshots(), getStorageEngine()]);
      res.json({ storageEngine: engine, snapshots });
    } catch (err) {
      res.status(500).json({
        error: { code: 'SNAPSHOT_LIST_ERROR', message: (err as Error).message },
      });
    }
  });

  router.post('/snapshots', async (req, res) => {
    const parsed = snapshotCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid snapshot request.',
        },
      });
    }
    try {
      const discovery = await resolveDiscovery(parsed.data.source);
      const snapshot = await saveSnapshot(discovery, parsed.data.label, parsed.data.notes);
      return res.status(201).json({ snapshot });
    } catch (err) {
      return res.status(500).json({
        error: { code: 'SNAPSHOT_SAVE_ERROR', message: (err as Error).message },
      });
    }
  });

  router.post('/snapshots/compare', async (req, res) => {
    const parsed = snapshotCompareSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Two valid snapshot UUIDs are required.',
        },
      });
    }
    if (parsed.data.baseId === parsed.data.targetId) {
      return res.status(400).json({
        error: { code: 'SAME_SNAPSHOT', message: 'Select two different snapshots to compare.' },
      });
    }
    try {
      const [base, target] = await Promise.all([
        getSnapshotById(parsed.data.baseId),
        getSnapshotById(parsed.data.targetId),
      ]);
      if (!base || !target) {
        return res.status(404).json({
          error: { code: 'SNAPSHOT_NOT_FOUND', message: 'One or both snapshots were not found.' },
        });
      }
      return res.json(compareSnapshots(base, target));
    } catch (err) {
      return res.status(500).json({
        error: { code: 'SNAPSHOT_COMPARE_ERROR', message: (err as Error).message },
      });
    }
  });

  router.get('/snapshots/:id', async (req, res) => {
    const parsed = uuidParamSchema.safeParse(req.params.id);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'INVALID_ID', message: 'Invalid snapshot UUID.' },
      });
    }
    try {
      const snapshot = await getSnapshotById(parsed.data);
      if (!snapshot) {
        return res.status(404).json({
          error: { code: 'SNAPSHOT_NOT_FOUND', message: 'Snapshot not found.' },
        });
      }
      return res.json({ snapshot });
    } catch (err) {
      return res.status(500).json({
        error: { code: 'SNAPSHOT_GET_ERROR', message: (err as Error).message },
      });
    }
  });

  router.delete('/snapshots/:id', async (req, res) => {
    const parsed = uuidParamSchema.safeParse(req.params.id);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'INVALID_ID', message: 'Invalid snapshot UUID.' },
      });
    }
    try {
      const deleted = await deleteSnapshot(parsed.data);
      if (!deleted) {
        return res.status(404).json({
          error: { code: 'SNAPSHOT_NOT_FOUND', message: 'Snapshot not found.' },
        });
      }
      return res.json({ deleted: true, id: parsed.data });
    } catch (err) {
      return res.status(500).json({
        error: { code: 'SNAPSHOT_DELETE_ERROR', message: (err as Error).message },
      });
    }
  });

  router.use((_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'API endpoint not found.' },
    });
  });

  return router;
}
