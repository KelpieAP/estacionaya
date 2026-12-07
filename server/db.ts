import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import QRCode from 'qrcode';
import type { ParkingLotDashboard, ParkingTicket, PeyMethod } from '../shared/types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'estacionaya.db'));
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS lots (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  rate_per_hour_mxn REAL NOT NULL,
  grace_minutes INTEGER NOT NULL DEFAULT 15
);

CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  lot_id TEXT NOT NULL,
  folio TEXT NOT NULL,
  plate TEXT NOT NULL,
  vehicle_label TEXT NOT NULL,
  level_label TEXT NOT NULL,
  entry_minutes_ago INTEGER NOT NULL,
  fee_mxn REAL NOT NULL,
  charged_amount_mxn REAL,
  is_demo_peso_mode INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'unpaid',
  pey_method TEXT,
  pey_transaction_id TEXT,
  pey_codi_id TEXT,
  pey_qr_id TEXT,
  pey_qr_data_url TEXT,
  phone_number TEXT,
  num_ref TEXT,
  exit_code TEXT,
  exit_qr_data_url TEXT,
  grace_expires_at TEXT,
  webhook_deliveries INTEGER NOT NULL DEFAULT 0,
  idempotency_blocked INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS processed_webhooks (
  idempotency_key TEXT PRIMARY KEY,
  webhook_id TEXT NOT NULL,
  transaction_id TEXT,
  event_type TEXT NOT NULL,
  ticket_id TEXT NOT NULL,
  raw_payload TEXT,
  processed_at TEXT NOT NULL
);
`);

interface LotSeed {
  id: string;
  name: string;
  city: string;
  ratePerHourMxn: number;
  graceMinutes: number;
  tickets: Array<{
    folio: string;
    plate: string;
    vehicleLabel: string;
    levelLabel: string;
    entryMinutesAgo: number;
    feeMxn: number;
    status: 'unpaid' | 'paid';
  }>;
}

const LOTS_SEED: LotSeed[] = [
  {
    id: 'plaza-antares',
    name: 'Plaza Antares',
    city: 'Polanco, CDMX',
    ratePerHourMxn: 28,
    graceMinutes: 15,
    tickets: [
      { folio: 'ANT-4082', plate: 'NZA-482-B', vehicleLabel: 'Mazda CX-5 Gris', levelLabel: 'Sótano 2 · Cajón B14', entryMinutesAgo: 135, feeMxn: 70, status: 'unpaid' },
      { folio: 'ANT-4095', plate: 'PXK-119-C', vehicleLabel: 'VW Jetta Blanco', levelLabel: 'Sótano 1 · Cajón A07', entryMinutesAgo: 78, feeMxn: 42, status: 'unpaid' },
      { folio: 'ANT-4103', plate: 'MTR-904-A', vehicleLabel: 'Nissan Kicks Rojo', levelLabel: 'Sótano 2 · Cajón C21', entryMinutesAgo: 42, feeMxn: 28, status: 'unpaid' },
      { folio: 'ANT-4061', plate: 'CDX-731-M', vehicleLabel: 'Honda Civic Azul', levelLabel: 'Sótano 1 · Cajón A02', entryMinutesAgo: 95, feeMxn: 56, status: 'paid' },
    ],
  },
  {
    id: 'pension-juarez',
    name: 'Pensión Juárez',
    city: 'Centro, GDL',
    ratePerHourMxn: 22,
    graceMinutes: 15,
    tickets: [
      { folio: 'JUA-1180', plate: 'JGL-552-K', vehicleLabel: 'Toyota Hilux Plata', levelLabel: 'Planta Baja · P09', entryMinutesAgo: 165, feeMxn: 66, status: 'unpaid' },
      { folio: 'JUA-1188', plate: 'JRN-210-D', vehicleLabel: 'Chevrolet Aveo Negro', levelLabel: 'Nivel 1 · C12', entryMinutesAgo: 50, feeMxn: 22, status: 'unpaid' },
      { folio: 'JUA-1194', plate: 'JKS-873-P', vehicleLabel: 'Kia Rio Blanco', levelLabel: 'Nivel 1 · C04', entryMinutesAgo: 108, feeMxn: 44, status: 'unpaid' },
      { folio: 'JUA-1172', plate: 'JTP-309-A', vehicleLabel: 'Suzuki Swift Rojo', levelLabel: 'Planta Baja · P03', entryMinutesAgo: 85, feeMxn: 44, status: 'paid' },
    ],
  },
  {
    id: 'torre-valle',
    name: 'Torre Valle',
    city: 'San Pedro, MTY',
    ratePerHourMxn: 32,
    graceMinutes: 15,
    tickets: [
      { folio: 'VAL-9012', plate: 'NLE-641-T', vehicleLabel: 'BMW X3 Grafito', levelLabel: 'E3 · Cajón V18', entryMinutesAgo: 118, feeMxn: 64, status: 'unpaid' },
      { folio: 'VAL-9019', plate: 'NLM-188-R', vehicleLabel: 'BYD Dolphin Blanco', levelLabel: 'E2 · Carga EV04', entryMinutesAgo: 45, feeMxn: 32, status: 'unpaid' },
      { folio: 'VAL-9025', plate: 'NLR-774-G', vehicleLabel: 'Ford Bronco Arena', levelLabel: 'E3 · Cajón V05', entryMinutesAgo: 175, feeMxn: 96, status: 'unpaid' },
      { folio: 'VAL-9004', plate: 'NLA-320-C', vehicleLabel: 'Seat Ibiza Gris', levelLabel: 'E1 · Cajón B11', entryMinutesAgo: 62, feeMxn: 32, status: 'paid' },
    ],
  },
];

async function buildExitQr(ticketId: string, exitCode: string): Promise<string> {
  return QRCode.toDataURL(
    JSON.stringify({ app: 'EstacionaYa', ticketId, exitCode, valid: true }),
    { width: 220, margin: 1, color: { dark: '#18181B', light: '#FFFFFF' } }
  );
}

async function seedLot(lot: LotSeed): Promise<void> {
  db.prepare(
    `INSERT OR REPLACE INTO lots (id, name, city, rate_per_hour_mxn, grace_minutes)
     VALUES (?, ?, ?, ?, ?)`
  ).run(lot.id, lot.name, lot.city, lot.ratePerHourMxn, lot.graceMinutes);

  const now = new Date().toISOString();
  for (let i = 0; i < lot.tickets.length; i++) {
    const t = lot.tickets[i];
    const id = `tkt_${lot.id}_${i + 1}`;
    const isPaid = t.status === 'paid';
    const exitCode = isPaid ? `SAL-${lot.id.slice(0, 3).toUpperCase()}-${40 + i}` : null;
    const exitQr = isPaid && exitCode ? await buildExitQr(id, exitCode) : null;
    const graceExpiresAt = isPaid
      ? new Date(Date.now() + lot.graceMinutes * 60_000).toISOString()
      : null;

    db.prepare(
      `INSERT INTO tickets
       (id, lot_id, folio, plate, vehicle_label, level_label, entry_minutes_ago, fee_mxn,
        charged_amount_mxn, is_demo_peso_mode, status, pey_method, exit_code, exit_qr_data_url,
        grace_expires_at, webhook_deliveries, idempotency_blocked, paid_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      id,
      lot.id,
      t.folio,
      t.plate,
      t.vehicleLabel,
      t.levelLabel,
      t.entryMinutesAgo,
      t.feeMxn,
      isPaid ? t.feeMxn : null,
      t.status,
      isPaid ? 'qr' : null,
      exitCode,
      exitQr,
      graceExpiresAt,
      isPaid ? 1 : 0,
      isPaid ? now : null,
      now
    );
  }
}

export async function ensureSeeded(): Promise<void> {
  const row = db.prepare('SELECT COUNT(*) as c FROM lots').get() as { c: number };
  if (row.c === 0) {
    for (const lot of LOTS_SEED) {
      await seedLot(lot);
    }
  }
}

function mapTicket(row: Record<string, unknown>): ParkingTicket {
  return {
    id: String(row.id),
    lotId: String(row.lot_id),
    folio: String(row.folio),
    plate: String(row.plate),
    vehicleLabel: String(row.vehicle_label),
    levelLabel: String(row.level_label),
    entryMinutesAgo: Number(row.entry_minutes_ago),
    feeMxn: Number(row.fee_mxn),
    chargedAmountMxn: row.charged_amount_mxn !== null ? Number(row.charged_amount_mxn) : null,
    isDemoPesoMode: Boolean(row.is_demo_peso_mode),
    status: row.status as ParkingTicket['status'],
    peyMethod: (row.pey_method as PeyMethod | null) ?? null,
    peyTransactionId: (row.pey_transaction_id as string | null) ?? null,
    peyCodiId: (row.pey_codi_id as string | null) ?? null,
    peyQrId: (row.pey_qr_id as string | null) ?? null,
    peyQrDataUrl: (row.pey_qr_data_url as string | null) ?? null,
    phoneNumber: (row.phone_number as string | null) ?? null,
    numRef: (row.num_ref as string | null) ?? null,
    exitCode: (row.exit_code as string | null) ?? null,
    exitQrDataUrl: (row.exit_qr_data_url as string | null) ?? null,
    graceExpiresAt: (row.grace_expires_at as string | null) ?? null,
    webhookDeliveries: Number(row.webhook_deliveries || 0),
    idempotencyBlocked: Number(row.idempotency_blocked || 0),
    paidAt: (row.paid_at as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

export function listLotsSummary() {
  return db.prepare('SELECT id, name, city, rate_per_hour_mxn, grace_minutes FROM lots').all().map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: String(row.id),
      name: String(row.name),
      city: String(row.city),
      ratePerHourMxn: Number(row.rate_per_hour_mxn),
      graceMinutes: Number(row.grace_minutes),
    };
  });
}

export function getLotDashboard(lotId: string): ParkingLotDashboard | null {
  const lotRow = db.prepare('SELECT * FROM lots WHERE id = ?').get(lotId) as Record<string, unknown> | undefined;
  if (!lotRow) return null;

  const ticketRows = db
    .prepare('SELECT * FROM tickets WHERE lot_id = ? ORDER BY created_at DESC, id ASC')
    .all(lotId) as Array<Record<string, unknown>>;
  const tickets = ticketRows.map(mapTicket);

  const paidTickets = tickets.filter((t) => t.status === 'paid' || t.status === 'exited');
  const totalCollectedMxn = round2(paidTickets.reduce((acc, t) => acc + t.feeMxn, 0));
  const savedCommissionMxn = round2(totalCollectedMxn * 0.036 + paidTickets.length * 4.5);

  return {
    id: String(lotRow.id),
    name: String(lotRow.name),
    city: String(lotRow.city),
    ratePerHourMxn: Number(lotRow.rate_per_hour_mxn),
    graceMinutes: Number(lotRow.grace_minutes),
    tickets,
    totalCollectedMxn,
    paidCount: paidTickets.length,
    activeCount: tickets.filter((t) => t.status !== 'exited').length,
    savedCommissionMxn,
  };
}

export function getTicketById(ticketId: string): ParkingTicket | null {
  const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as Record<string, unknown> | undefined;
  return row ? mapTicket(row) : null;
}

export function registerVehicleEntry(
  lotId: string,
  input: { plate: string; vehicleLabel: string; levelLabel: string; entryMinutesAgo: number }
): ParkingTicket | null {
  const lotRow = db.prepare('SELECT * FROM lots WHERE id = ?').get(lotId) as Record<string, unknown> | undefined;
  if (!lotRow) return null;

  const rate = Number(lotRow.rate_per_hour_mxn);
  const mins = Math.max(15, Math.min(720, Math.round(input.entryMinutesAgo || 60)));
  const halfHours = Math.max(1, Math.ceil(mins / 30));
  const feeMxn = round2((rate / 2) * halfHours);
  const id = `tkt_${crypto.randomBytes(4).toString('hex')}`;
  const folio = `${lotId.slice(0, 3).toUpperCase()}-${Math.floor(4200 + Math.random() * 5700)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO tickets
     (id, lot_id, folio, plate, vehicle_label, level_label, entry_minutes_ago, fee_mxn,
      is_demo_peso_mode, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'unpaid', ?)`
  ).run(
    id,
    lotId,
    folio,
    input.plate.toUpperCase(),
    input.vehicleLabel,
    input.levelLabel,
    mins,
    feeMxn,
    now
  );

  return getTicketById(id);
}

export function markTicketChargeRequested(
  ticketId: string,
  fields: {
    peyMethod: PeyMethod;
    chargedAmountMxn: number;
    isDemoPesoMode: boolean;
    phoneNumber?: string;
    peyTransactionId?: string;
    peyCodiId?: string;
    peyQrId?: string;
    peyQrDataUrl?: string;
    numRef: string;
  }
): ParkingTicket | null {
  db.prepare(
    `UPDATE tickets
     SET status = 'pending',
         pey_method = ?,
         charged_amount_mxn = ?,
         is_demo_peso_mode = ?,
         phone_number = COALESCE(?, phone_number),
         pey_transaction_id = COALESCE(?, pey_transaction_id),
         pey_codi_id = COALESCE(?, pey_codi_id),
         pey_qr_id = COALESCE(?, pey_qr_id),
         pey_qr_data_url = COALESCE(?, pey_qr_data_url),
         num_ref = ?
     WHERE id = ? AND status IN ('unpaid', 'pending')`
  ).run(
    fields.peyMethod,
    fields.chargedAmountMxn,
    fields.isDemoPesoMode ? 1 : 0,
    fields.phoneNumber ?? null,
    fields.peyTransactionId ?? null,
    fields.peyCodiId ?? null,
    fields.peyQrId ?? null,
    fields.peyQrDataUrl ?? null,
    fields.numRef,
    ticketId
  );
  return getTicketById(ticketId);
}

export function findTicketForWebhook(params: {
  ticketId?: string;
  transactionId?: string;
  qrId?: string;
  numRef?: string;
}): ParkingTicket | null {
  if (params.ticketId) {
    const t = getTicketById(params.ticketId);
    if (t) return t;
  }
  if (params.transactionId) {
    const row = db
      .prepare('SELECT * FROM tickets WHERE pey_transaction_id = ? LIMIT 1')
      .get(params.transactionId) as Record<string, unknown> | undefined;
    if (row) return mapTicket(row);
  }
  if (params.qrId) {
    const row = db
      .prepare('SELECT * FROM tickets WHERE pey_qr_id = ? LIMIT 1')
      .get(params.qrId) as Record<string, unknown> | undefined;
    if (row) return mapTicket(row);
  }
  if (params.numRef) {
    const row = db
      .prepare('SELECT * FROM tickets WHERE num_ref = ? LIMIT 1')
      .get(params.numRef) as Record<string, unknown> | undefined;
    if (row) return mapTicket(row);
  }
  return null;
}

export async function confirmTicketPaymentIdempotently(params: {
  idempotencyKey: string;
  webhookId: string;
  transactionId?: string;
  eventType: string;
  ticketId: string;
  rawPayload: string;
}): Promise<{ isDuplicate: boolean; ticket: ParkingTicket | null; lot: ParkingLotDashboard | null }> {
  const existing = db
    .prepare('SELECT idempotency_key FROM processed_webhooks WHERE idempotency_key = ?')
    .get(params.idempotencyKey);

  if (existing) {
    db.prepare(
      'UPDATE tickets SET webhook_deliveries = webhook_deliveries + 1, idempotency_blocked = idempotency_blocked + 1 WHERE id = ?'
    ).run(params.ticketId);
    const ticket = getTicketById(params.ticketId);
    return {
      isDuplicate: true,
      ticket,
      lot: ticket ? getLotDashboard(ticket.lotId) : null,
    };
  }

  const current = getTicketById(params.ticketId);
  if (!current) return { isDuplicate: false, ticket: null, lot: null };

  const lotRow = db.prepare('SELECT grace_minutes FROM lots WHERE id = ?').get(current.lotId) as
    | { grace_minutes: number }
    | undefined;
  const graceMinutes = lotRow?.grace_minutes ?? 15;
  const exitCode = current.exitCode || `SAL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const exitQrDataUrl = current.exitQrDataUrl || (await buildExitQr(current.id, exitCode));
  const nowIso = new Date().toISOString();
  const graceExpiresAt = new Date(Date.now() + graceMinutes * 60_000).toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO processed_webhooks
       (idempotency_key, webhook_id, transaction_id, event_type, ticket_id, raw_payload, processed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.idempotencyKey,
      params.webhookId,
      params.transactionId ?? null,
      params.eventType,
      params.ticketId,
      params.rawPayload,
      nowIso
    );

    db.prepare(
      `UPDATE tickets
       SET status = CASE WHEN status = 'exited' THEN 'exited' ELSE 'paid' END,
           pey_transaction_id = COALESCE(?, pey_transaction_id),
           exit_code = ?,
           exit_qr_data_url = ?,
           grace_expires_at = ?,
           webhook_deliveries = webhook_deliveries + 1,
           paid_at = COALESCE(paid_at, ?)
       WHERE id = ?`
    ).run(params.transactionId ?? null, exitCode, exitQrDataUrl, graceExpiresAt, nowIso, params.ticketId);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const updated = getTicketById(params.ticketId)!;
  return {
    isDuplicate: false,
    ticket: updated,
    lot: getLotDashboard(updated.lotId),
  };
}

export function validateExitAtGate(ticketId: string): {
  allowed: boolean;
  reason: string;
  ticket: ParkingTicket | null;
  lot: ParkingLotDashboard | null;
} {
  const ticket = getTicketById(ticketId);
  if (!ticket) {
    return { allowed: false, reason: 'BOLETO NO ENCONTRADO', ticket: null, lot: null };
  }
  if (ticket.status === 'paid' || ticket.status === 'exited') {
    if (ticket.status === 'paid') {
      db.prepare("UPDATE tickets SET status = 'exited' WHERE id = ?").run(ticket.id);
    }
    const updated = getTicketById(ticket.id)!;
    return {
      allowed: true,
      reason: `PLUMA ABIERTA · Boleto ${updated.folio} (${updated.plate}) liquidado vía CoDi®`,
      ticket: updated,
      lot: getLotDashboard(updated.lotId),
    };
  }
  return {
    allowed: false,
    reason: `ACCESO DENEGADO · Saldo pendiente de $${ticket.feeMxn.toFixed(2)} MXN`,
    ticket,
    lot: getLotDashboard(ticket.lotId),
  };
}

export async function resetLot(lotId: string): Promise<ParkingLotDashboard | null> {
  const seed = LOTS_SEED.find((l) => l.id === lotId);
  if (!seed) return null;

  db.prepare('DELETE FROM processed_webhooks WHERE ticket_id IN (SELECT id FROM tickets WHERE lot_id = ?)').run(lotId);
  db.prepare('DELETE FROM tickets WHERE lot_id = ?').run(lotId);
  await seedLot(seed);
  return getLotDashboard(lotId);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
