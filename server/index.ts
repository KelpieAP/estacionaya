import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import QRCode from 'qrcode';
import { PeyClient } from './peyClient.js';
import type { PeyMethod, SystemConfigStatus } from '../shared/types.js';
import {
  confirmTicketPaymentIdempotently,
  ensureSeeded,
  findTicketForWebhook,
  getLotDashboard,
  getTicketById,
  listLotsSummary,
  markTicketChargeRequested,
  registerVehicleEntry,
  resetLot,
  validateExitAtGate,
} from './db.js';
import { lotHub } from './events.js';

const PORT = Number(process.env.PORT || 3005);
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const GITHUB_REPO_URL = (process.env.GITHUB_REPO_URL || '').trim();

const peyClient = new PeyClient({
  apiKey: process.env.PEY_API_KEY,
  webhookSecret: process.env.PEY_WEBHOOK_SECRET,
  bankAccountId: process.env.PEY_BANK_ACCOUNT_ID,
});

const app = express();
app.use(cors());

/**
 * 1. WEBHOOK OFICIAL DE PEY (Standard Webhooks)
 */
app.post(
  '/api/webhooks/pey',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body || {});

    try {
      const { verified, webhookId, payload } = peyClient.verifyWebhook(rawBody, req.headers);

      const metadataTicketId =
        payload.metadata && typeof payload.metadata.ticketId === 'string'
          ? payload.metadata.ticketId
          : undefined;

      const ticket = findTicketForWebhook({
        ticketId: metadataTicketId,
        transactionId: payload.transactionId,
        qrId: payload.codiQrId || payload.id,
        numRef: payload.numRef,
      });

      if (!ticket) {
        res.status(200).json({ received: true, matched: false, webhookId });
        return;
      }

      const idempotencyKey = payload.transactionId
        ? `tx:${payload.transactionId}`
        : `wh:${webhookId}`;

      const result = await confirmTicketPaymentIdempotently({
        idempotencyKey,
        webhookId,
        transactionId: payload.transactionId,
        eventType: payload.type || 'codi.payment_received',
        ticketId: ticket.id,
        rawPayload: rawBody,
      });

      if (result.isDuplicate) {
        if (result.ticket && result.lot) {
          lotHub.emit(result.ticket.lotId, 'idempotency_blocked', {
            ticket: result.ticket,
            lot: result.lot,
          });
        }
        res.status(200).json({
          received: true,
          idempotentSkip: true,
          message: 'Boleto ya conciliado previamente; duplicado ignorado.',
        });
        return;
      }

      if (result.ticket && result.lot) {
        lotHub.emit(result.ticket.lotId, 'ticket_paid', {
          ticket: result.ticket,
          lot: result.lot,
          verified,
        });
      }

      res.status(200).json({
        received: true,
        verified,
        ticketId: result.ticket?.id,
        status: result.ticket?.status,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Firma de webhook inválida';
      res.status(400).json({ error: msg });
    }
  }
);

app.use(express.json({ limit: '1mb' }));

/**
 * 2. CONFIGURACIÓN DEL SISTEMA
 */
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'estacionaya',
    peyMode: peyClient.isProduction ? 'production' : 'sandbox',
    hasWebhookSecret: peyClient.hasWebhookSecret,
  });
});

app.get('/api/config', (_req, res) => {
  const status: SystemConfigStatus = {
    peyMode: peyClient.isProduction ? 'production' : 'sandbox',
    hasWebhookSecret: peyClient.hasWebhookSecret,
    publicBaseUrl: PUBLIC_BASE_URL,
    webhookEndpoint: `${PUBLIC_BASE_URL}/api/webhooks/pey`,
    githubRepoUrl: GITHUB_REPO_URL || undefined,
  };
  res.json(status);
});

/**
 * 3. ESTACIONAMIENTOS Y BOLETOS EN TIEMPO REAL
 */
app.get('/api/lots', (_req, res) => {
  res.json({ lots: listLotsSummary() });
});

app.get('/api/lots/:id', (req, res) => {
  const lot = getLotDashboard(req.params.id);
  if (!lot) {
    res.status(404).json({ error: 'Estacionamiento no encontrado.' });
    return;
  }
  res.json({ lot });
});

app.get('/api/lots/:id/stream', (req, res) => {
  const lot = getLotDashboard(req.params.id);
  if (!lot) {
    res.status(404).json({ error: 'Estacionamiento no encontrado.' });
    return;
  }
  const unsubscribe = lotHub.subscribe(lot.id, res);
  req.on('close', unsubscribe);
});

app.post('/api/lots/:id/tickets', (req, res) => {
  const { plate, vehicleLabel, levelLabel, entryMinutesAgo } = req.body as {
    plate?: string;
    vehicleLabel?: string;
    levelLabel?: string;
    entryMinutesAgo?: number;
  };
  if (!plate || !plate.trim()) {
    res.status(400).json({ error: 'Ingresa las placas del vehículo.' });
    return;
  }
  const ticket = registerVehicleEntry(req.params.id, {
    plate: plate.trim(),
    vehicleLabel: vehicleLabel?.trim() || 'Automóvil particular',
    levelLabel: levelLabel?.trim() || 'Nivel 1 · General',
    entryMinutesAgo: Number(entryMinutesAgo) || 60,
  });
  if (!ticket) {
    res.status(404).json({ error: 'Estacionamiento no encontrado.' });
    return;
  }
  const updated = getLotDashboard(ticket.lotId)!;
  lotHub.emit(ticket.lotId, 'lot_updated', { lot: updated });
  res.status(201).json({ ticket, lot: updated });
});

app.post('/api/lots/:id/reset', async (req, res) => {
  const lot = await resetLot(req.params.id);
  if (!lot) {
    res.status(404).json({ error: 'Estacionamiento no encontrado.' });
    return;
  }
  lotHub.emit(lot.id, 'lot_updated', { lot });
  res.json({ lot });
});

/**
 * 4. COBRAR BOLETO POR CODI (PUSH /codi/pn O QR /codi/qr)
 */
app.post('/api/tickets/:id/pay', async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Boleto no encontrado.' });
    return;
  }
  if (ticket.status === 'paid' || ticket.status === 'exited') {
    res.status(400).json({ error: 'Este boleto ya fue pagado.' });
    return;
  }

  const lot = getLotDashboard(ticket.lotId)!;
  const { peyMethod, phoneNumber, isDemoPesoMode } = req.body as {
    peyMethod?: PeyMethod;
    phoneNumber?: string;
    isDemoPesoMode?: boolean;
  };

  const method: PeyMethod = peyMethod === 'qr' ? 'qr' : 'pn';
  const useDemoPeso = Boolean(isDemoPesoMode);
  const amount = useDemoPeso ? 0.01 : ticket.feeMxn;
  const numRef = String(Math.floor(1000000 + Math.random() * 8999999)).slice(0, 7);
  const concept = `${lot.name} ${ticket.folio}`.slice(0, 40);

  try {
    if (method === 'pn') {
      const push = await peyClient.createPushNotification({
        amount,
        phoneNumber: phoneNumber || '',
        concept,
        expiration: 360,
        numRef,
        metadata: { ticketId: ticket.id, lotId: lot.id, folio: ticket.folio },
      });

      const cleanPhone = (phoneNumber || '').replace(/\D/g, '').slice(-10);
      const updatedTicket = markTicketChargeRequested(ticket.id, {
        peyMethod: 'pn',
        chargedAmountMxn: amount,
        isDemoPesoMode: useDemoPeso,
        phoneNumber: cleanPhone,
        peyTransactionId: push.transactionId,
        peyCodiId: push.codiId,
        numRef,
      })!;

      const updatedLot = getLotDashboard(lot.id)!;
      lotHub.emit(lot.id, 'lot_updated', { lot: updatedLot });
      res.json({ ticket: updatedTicket, lot: updatedLot });
      return;
    }

    const qr = await peyClient.createQrCharge({
      amount,
      concept,
      expiration: 600,
      numRef,
      metadata: { ticketId: ticket.id, lotId: lot.id, folio: ticket.folio },
    });

    const updatedTicket = markTicketChargeRequested(ticket.id, {
      peyMethod: 'qr',
      chargedAmountMxn: amount,
      isDemoPesoMode: useDemoPeso,
      peyQrId: qr.id,
      peyQrDataUrl: qr.qrDataUrl,
      numRef,
    })!;

    const updatedLot = getLotDashboard(lot.id)!;
    lotHub.emit(lot.id, 'lot_updated', { lot: updatedLot });
    res.json({ ticket: updatedTicket, lot: updatedLot });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Error generando cobro CoDi' });
  }
});

/**
 * 5. POLLING DE ESTATUS EN PEY (FALLBACK)
 */
app.post('/api/tickets/:id/check-status', async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Boleto no encontrado.' });
    return;
  }
  if (ticket.status === 'paid' || ticket.status === 'exited') {
    res.json({ paid: true, ticket, lot: getLotDashboard(ticket.lotId) });
    return;
  }
  if (!peyClient.isProduction) {
    res.json({ paid: false, ticket });
    return;
  }

  try {
    const check =
      ticket.peyMethod === 'pn' && ticket.peyTransactionId
        ? await peyClient.checkPushTransactionStatus(ticket.peyTransactionId)
        : ticket.peyMethod === 'qr' && ticket.peyQrId
          ? await peyClient.checkQrTransactionStatus(ticket.peyQrId)
          : { paid: false };

    if (!check.paid) {
      res.json({ paid: false, ticket });
      return;
    }

    const txId = check.transactionId || ticket.peyTransactionId || `poll_${ticket.id}`;
    const result = await confirmTicketPaymentIdempotently({
      idempotencyKey: `tx:${txId}`,
      webhookId: `poll_${Date.now()}`,
      transactionId: txId,
      eventType: ticket.peyMethod === 'qr' ? 'codi.qr.payment_received' : 'codi.pn.payment_received',
      ticketId: ticket.id,
      rawPayload: JSON.stringify(check.raw || { polled: true, txId }),
    });

    if (!result.isDuplicate && result.ticket && result.lot) {
      lotHub.emit(ticket.lotId, 'ticket_paid', {
        ticket: result.ticket,
        lot: result.lot,
        verified: true,
      });
    }

    res.json({ paid: true, ticket: result.ticket, lot: result.lot });
  } catch {
    res.json({ paid: false, ticket });
  }
});

/**
 * 6. CONFIRMACIÓN SANDBOX LOCAL (BLOQUEADA CON 403 EN PRODUCCIÓN)
 */
app.post('/api/tickets/:id/sandbox-confirm', async (req, res) => {
  if (peyClient.isProduction) {
    res.status(403).json({
      error: 'Deshabilitado en producción. El boleto se libera únicamente cuando llega el webhook de pey.',
    });
    return;
  }

  const ticket = getTicketById(req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Boleto no encontrado.' });
    return;
  }

  const txId = ticket.peyTransactionId || `01SBX${crypto.randomBytes(10).toString('hex').toUpperCase()}`;
  const result = await confirmTicketPaymentIdempotently({
    idempotencyKey: `tx:${txId}`,
    webhookId: `msg_sbx_${crypto.randomBytes(4).toString('hex')}`,
    transactionId: txId,
    eventType: ticket.peyMethod === 'qr' ? 'codi.qr.payment_received' : 'codi.pn.payment_received',
    ticketId: ticket.id,
    rawPayload: JSON.stringify({ transactionId: txId, sandbox: true, ticketId: ticket.id }),
  });

  if (!result.isDuplicate && result.ticket && result.lot) {
    lotHub.emit(ticket.lotId, 'ticket_paid', { ticket: result.ticket, lot: result.lot, verified: true });
  }

  res.json({ ok: true, ticket: result.ticket, lot: result.lot });
});

/**
 * 6a. CONFIRMACIÓN RÁPIDA DE DEMOSTRACIÓN (OPCIONAL PARA JUECES)
 */
app.post('/api/tickets/:id/demo-confirm', async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Boleto no encontrado.' });
    return;
  }

  const txId = ticket.peyTransactionId || `01DEMO${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const result = await confirmTicketPaymentIdempotently({
    idempotencyKey: `tx:${txId}`,
    webhookId: `msg_demo_${crypto.randomBytes(4).toString('hex')}`,
    transactionId: txId,
    eventType: ticket.peyMethod === 'qr' ? 'codi.qr.payment_received' : 'codi.pn.payment_received',
    ticketId: ticket.id,
    rawPayload: JSON.stringify({ transactionId: txId, demoSimulated: true, ticketId: ticket.id }),
  });

  if (!result.isDuplicate && result.ticket && result.lot) {
    lotHub.emit(ticket.lotId, 'ticket_paid', { ticket: result.ticket, lot: result.lot, verified: true });
  }

  res.json({ ok: true, demoSimulated: true, ticket: result.ticket, lot: result.lot });
});

/**
 * 7. VALIDAR EN PLUMA DE SALIDA + IDEMPOTENCIA + QR CONDUCTOR
 */
app.post('/api/tickets/:id/validate-exit', (req, res) => {
  const check = validateExitAtGate(req.params.id);
  if (!check.ticket) {
    res.status(404).json(check);
    return;
  }
  if (check.allowed && check.lot) {
    lotHub.emit(check.ticket.lotId, 'lot_updated', { lot: check.lot });
  }
  res.json(check);
});

app.post('/api/tickets/:id/test-idempotency', async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Boleto no encontrado.' });
    return;
  }
  if (ticket.status !== 'paid' && ticket.status !== 'exited') {
    res.status(400).json({ error: 'El boleto debe estar pagado para probar idempotencia.' });
    return;
  }

  const txId = ticket.peyTransactionId || `tx_${ticket.id}`;
  const result = await confirmTicketPaymentIdempotently({
    idempotencyKey: `tx:${txId}`,
    webhookId: `replay_${Date.now()}`,
    transactionId: txId,
    eventType: ticket.peyMethod === 'qr' ? 'codi.qr.payment_received' : 'codi.pn.payment_received',
    ticketId: ticket.id,
    rawPayload: JSON.stringify({ replayTest: true, transactionId: txId }),
  });

  if (result.ticket && result.lot) {
    lotHub.emit(ticket.lotId, 'idempotency_blocked', { ticket: result.ticket, lot: result.lot });
  }

  res.json({ idempotentSkip: result.isDuplicate, ticket: result.ticket, lot: result.lot });
});

app.get('/api/tickets/:id/driver-qr', async (req, res) => {
  const ticket = getTicketById(req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Boleto no encontrado.' });
    return;
  }
  const hostUrl = `${req.protocol}://${req.get('host')}`;
  const baseUrl = PUBLIC_BASE_URL.includes('localhost') && req.get('host') ? hostUrl : PUBLIC_BASE_URL;
  const driverUrl = `${baseUrl}/?lote=${encodeURIComponent(ticket.lotId)}&boleto=${encodeURIComponent(ticket.id)}&vista=conductor`;
  const qrDataUrl = await QRCode.toDataURL(driverUrl, {
    width: 240,
    margin: 2,
    color: { dark: '#18181B', light: '#FFFFFF' },
  });
  res.json({ driverUrl, qrDataUrl });
});

const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

await ensureSeeded();

app.listen(PORT, () => {
  console.log(`\n🅿️  EstacionaYa corriendo en http://localhost:${PORT}`);
  console.log(`   • Modo CoDi:   ${peyClient.isProduction ? 'PRODUCCIÓN REAL (api.pey.mx)' : 'SANDBOX LOCAL (agrega PEY_API_KEY en .env para producción)'}`);
  console.log(`   • Webhook URL: ${PUBLIC_BASE_URL}/api/webhooks/pey\n`);
});
