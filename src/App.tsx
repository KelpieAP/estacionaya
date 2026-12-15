import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Printer,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  ParkingLotDashboard,
  ParkingTicket,
  PeyMethod,
  SystemConfigStatus,
} from '../shared/types';
import { LegalModal } from './components/LegalModals';
import { ProjectStorySection } from './components/ProjectStorySection';
import { CompactMenu } from './components/CompactMenu';
import { RevealSection } from './components/RevealSection';
import { ReceiptModal } from './components/ReceiptModal';

interface LotSummary {
  id: string;
  name: string;
  city: string;
  ratePerHourMxn: number;
  graceMinutes: number;
}

function formatElapsed(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00` : `00:${String(m).padStart(2, '0')}:00`;
}

export default function App() {
  const [config, setConfig] = useState<SystemConfigStatus | null>(null);
  const [lots, setLots] = useState<LotSummary[]>([]);
  const [activeLotId, setActiveLotId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('lote') || 'plaza-antares';
  });
  const [standaloneTicketId, setStandaloneTicketId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('vista') === 'conductor' ? params.get('boleto') : null;
  });

  const [lot, setLot] = useState<ParkingLotDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDemoPesoMode, setIsDemoPesoMode] = useState(true);

  const [selectedTicketId, setSelectedTicketId] = useState<string>('');
  const [peyMethod, setPeyMethod] = useState<PeyMethod>('qr');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [paying, setPaying] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [confirmingDemo, setConfirmingDemo] = useState(false);
  const [gateResult, setGateResult] = useState<{ allowed: boolean; reason: string; folio?: string } | null>(null);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [testingIdempId, setTestingIdempId] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newPlate, setNewPlate] = useState('');
  const [newVehicle, setNewVehicle] = useState('');
  const [newLevel, setNewLevel] = useState('Sótano 1 · Cajón A12');
  const [newMinutes, setNewMinutes] = useState(90);
  const [addingVehicle, setAddingVehicle] = useState(false);

  const [legalModal, setLegalModal] = useState<'privacy' | 'howto' | 'code' | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((curr) => (curr?.text === text ? null : curr)), 4200);
  };

  useEffect(() => {
    if (window.location.pathname === '/caseta') {
      window.history.replaceState({}, '', '/#control-pluma');
    }
    fetch('/api/config')
      .then((r) => r.json())
      .then((c: SystemConfigStatus) => setConfig(c))
      .catch(() => null);

    fetch('/api/lots')
      .then((r) => r.json())
      .then((d: { lots: LotSummary[] }) => setLots(d.lots))
      .catch(() => null);
  }, []);

  useEffect(() => {
    setLoading(true);
    setGateResult(null);
    setPushError(null);

    fetch(`/api/lots/${activeLotId}`)
      .then((r) => r.json())
      .then((d: { lot?: ParkingLotDashboard }) => {
        if (d.lot) {
          setLot(d.lot);
          const firstUnpaid = d.lot.tickets.find((t) => t.status === 'unpaid' || t.status === 'pending');
          setSelectedTicketId(firstUnpaid?.id || d.lot.tickets[0]?.id || '');
        }
      })
      .finally(() => setLoading(false));

    const es = new EventSource(`/api/lots/${activeLotId}/stream`);
    es.addEventListener('lot_updated', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as { lot: ParkingLotDashboard };
      setLot(data.lot);
    });
    es.addEventListener('ticket_paid', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as {
        ticket: ParkingTicket;
        lot: ParkingLotDashboard;
      };
      setLot(data.lot);
      showToast('ok', `Boleto ${data.ticket.folio} liquidado vía CoDi · QR de salida listo`);
    });
    es.addEventListener('idempotency_blocked', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as { lot: ParkingLotDashboard };
      setLot(data.lot);
      showToast('ok', 'Webhook duplicado bloqueado por idempotencia.');
    });

    return () => es.close();
  }, [activeLotId]);

  const activeTicket =
    lot && standaloneTicketId
      ? lot.tickets.find((t) => t.id === standaloneTicketId) || lot.tickets[0] || null
      : lot?.tickets.find((t) => t.id === selectedTicketId) || lot?.tickets[0] || null;

  useEffect(() => {
    if (!activeTicket || activeTicket.status !== 'pending' || config?.peyMode !== 'production') {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/tickets/${activeTicket.id}/check-status`, { method: 'POST' });
        if (!res.ok) return;
        const data = (await res.json()) as { paid?: boolean; lot?: ParkingLotDashboard };
        if (data.paid && data.lot) setLot(data.lot);
      } catch {
        // ignore
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [activeTicket?.id, activeTicket?.status, config?.peyMode]);

  const selectLot = (id: string) => {
    setActiveLotId(id);
    const url = new URL(window.location.href);
    url.searchParams.set('lote', id);
    window.history.replaceState({}, '', url.toString());
  };

  const handlePayTicket = async (override?: PeyMethod) => {
    if (!activeTicket) return;
    const chosen = override || peyMethod;
    if (chosen === 'pn' && phoneNumber.replace(/\D/g, '').length < 10) {
      showToast('err', 'Ingresa tu celular a 10 dígitos para enviar el cobro Push.');
      return;
    }
    setPaying(true);
    setPushError(null);
    try {
      const res = await fetch(`/api/tickets/${activeTicket.id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ peyMethod: chosen, phoneNumber, isDemoPesoMode }),
      });
      const data = (await res.json()) as { lot?: ParkingLotDashboard; error?: string };
      if (!res.ok) throw new Error(data.error || 'Error generando cobro CoDi');
      if (data.lot) setLot(data.lot);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error generando cobro CoDi';
      if (chosen === 'pn') setPushError(msg);
      else showToast('err', msg);
    } finally {
      setPaying(false);
    }
  };

  const handleDemoConfirm = async () => {
    if (!activeTicket) return;
    setConfirmingDemo(true);
    try {
      const res = await fetch(`/api/tickets/${activeTicket.id}/demo-confirm`, { method: 'POST' });
      const data = (await res.json()) as { lot?: ParkingLotDashboard; error?: string };
      if (!res.ok) throw new Error(data.error || 'No se pudo confirmar');
      if (data.lot) setLot(data.lot);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Error confirmando boleto');
    } finally {
      setConfirmingDemo(false);
    }
  };

  const handleValidateGate = async (ticketId: string, folio: string) => {
    setValidatingId(ticketId);
    try {
      const res = await fetch(`/api/tickets/${ticketId}/validate-exit`, { method: 'POST' });
      const data = (await res.json()) as {
        allowed: boolean;
        reason: string;
        lot?: ParkingLotDashboard;
      };
      setGateResult({ allowed: data.allowed, reason: data.reason, folio });
      if (data.lot) setLot(data.lot);
    } finally {
      setValidatingId(null);
    }
  };

  const handleTestIdempotency = async (ticketId: string) => {
    setTestingIdempId(ticketId);
    try {
      const res = await fetch(`/api/tickets/${ticketId}/test-idempotency`, { method: 'POST' });
      const data = (await res.json()) as { lot?: ParkingLotDashboard };
      if (data.lot) setLot(data.lot);
      showToast('ok', 'Webhook duplicado bloqueado por idempotencia.');
    } finally {
      setTestingIdempId(null);
    }
  };

  const handleAddVehicle = async () => {
    if (!lot || !newPlate.trim()) return;
    setAddingVehicle(true);
    try {
      const res = await fetch(`/api/lots/${lot.id}/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plate: newPlate.trim(),
          vehicleLabel: newVehicle.trim() || 'Automóvil particular',
          levelLabel: newLevel.trim() || 'Nivel 1 · General',
          entryMinutesAgo: newMinutes,
        }),
      });
      const data = (await res.json()) as {
        ticket?: ParkingTicket;
        lot?: ParkingLotDashboard;
        error?: string;
      };
      if (!res.ok || !data.ticket) throw new Error(data.error || 'Error registrando vehículo');
      if (data.lot) setLot(data.lot);
      setSelectedTicketId(data.ticket.id);
      setShowAddModal(false);
      setNewPlate('');
      setNewVehicle('');
      showToast('ok', `Boleto ${data.ticket.folio} generado.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Error registrando vehículo');
    } finally {
      setAddingVehicle(false);
    }
  };

  const handleReset = async () => {
    if (!lot) return;
    setResetting(true);
    try {
      const res = await fetch(`/api/lots/${lot.id}/reset`, { method: 'POST' });
      const data = (await res.json()) as { lot?: ParkingLotDashboard };
      if (data.lot) {
        setLot(data.lot);
        const firstUnpaid = data.lot.tickets.find((t) => t.status === 'unpaid');
        setSelectedTicketId(firstUnpaid?.id || data.lot.tickets[0]?.id || '');
        setGateResult(null);
        showToast('ok', 'Estacionamiento reiniciado.');
      }
    } finally {
      setResetting(false);
    }
  };

  if (standaloneTicketId && lot && activeTicket) {
    const isPaid = activeTicket.status === 'paid' || activeTicket.status === 'exited';
    return (
      <div className="min-h-screen bg-[#111315] px-4 py-6 text-white">
        {toast && (
          <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-[80] pointer-events-auto rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
            {toast.text}
          </div>
        )}
        <div className="mx-auto max-w-md space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F59E0B] font-bold text-[#111315]">
                P
              </div>
              <div>
                <p className="text-lg font-bold leading-none">EstacionaYa</p>
                <p className="text-[11px] text-zinc-400">{lot.name}</p>
              </div>
            </div>
            <span className="rounded-md bg-amber-400/15 px-3 py-1 font-mono text-[11px] font-bold text-amber-300">
              {isDemoPesoMode ? 'Demo $0.01 MXN' : `$${lot.ratePerHourMxn}/hr`}
            </span>
          </div>

          <div className="rounded-2xl border-2 border-[#111315] bg-white p-6 text-[#111315] shadow-2xl">
            <div className="flex items-baseline justify-between border-b-2 border-dashed border-zinc-300 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-zinc-500">BOLETO {activeTicket.folio}</span>
                <h1 className="text-2xl font-bold">{activeTicket.plate}</h1>
                <p className="text-xs text-zinc-500">{activeTicket.vehicleLabel} · {formatElapsed(activeTicket.entryMinutesAgo)}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-zinc-500">Total</p>
                <p className="font-mono text-3xl font-bold">${(isDemoPesoMode ? 0.01 : activeTicket.feeMxn).toFixed(2)}</p>
              </div>
            </div>

            {isPaid ? (
              <div className="mt-5 rounded-xl bg-green-600 p-5 text-center text-white">
                <CheckCircle2 className="mx-auto h-8 w-8" />
                <p className="mt-2 text-lg font-bold">¡Boleto pagado con CoDi®!</p>
                {activeTicket.exitQrDataUrl && (
                  <img src={activeTicket.exitQrDataUrl} alt="QR de salida" className="mx-auto mt-4 h-44 w-44 rounded-xl bg-white p-2" />
                )}
                <p className="mt-3 font-mono text-xs font-bold">{activeTicket.exitCode}</p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-100 p-1">
                  <button type="button" onClick={() => setPeyMethod('qr')} className={`cursor-pointer rounded-lg py-2 text-xs font-bold ${peyMethod === 'qr' ? 'bg-[#111315] text-[#F59E0B]' : 'text-zinc-600'}`}>
                    Código QR CoDi
                  </button>
                  <button type="button" onClick={() => setPeyMethod('pn')} className={`cursor-pointer rounded-lg py-2 text-xs font-bold ${peyMethod === 'pn' ? 'bg-[#111315] text-[#F59E0B]' : 'text-zinc-600'}`}>
                    Push celular
                  </button>
                </div>
                {peyMethod === 'pn' && (
                  <input type="tel" maxLength={14} value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="Celular 10 dígitos" className="w-full rounded-xl border border-zinc-300 px-4 py-3 font-mono text-xs" />
                )}
                {activeTicket.status === 'pending' ? (
                  <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-center">
                    {activeTicket.peyQrDataUrl && <img src={activeTicket.peyQrDataUrl} alt="QR CoDi" className="mx-auto h-44 w-44 rounded-lg bg-white p-1.5" />}
                    <button type="button" disabled={confirmingDemo} onClick={() => void handleDemoConfirm()} className="w-full cursor-pointer rounded-lg border border-green-700 bg-green-50 py-2.5 text-xs font-bold text-green-900">
                      Simular pago (vista rápida)
                    </button>
                  </div>
                ) : (
                  <button type="button" disabled={paying} onClick={() => void handlePayTicket()} className="w-full cursor-pointer rounded-xl bg-[#111315] py-3.5 text-sm font-bold text-[#F59E0B]">
                    {peyMethod === 'qr' ? 'Generar QR CoDi' : 'Enviar cobro Push'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2 text-center text-[11px] text-zinc-400">
            <button
              type="button"
              onClick={() => {
                setStandaloneTicketId(null);
                const url = new URL(window.location.href);
                url.searchParams.delete('vista');
                url.searchParams.delete('boleto');
                window.history.replaceState({}, '', url.toString());
              }}
              className="cursor-pointer font-semibold text-[#F59E0B] underline"
            >
              ← Volver a EstacionaYa
            </button>
            <p>
              Proyecto desarrollado para el <strong>Hackatón México 2026</strong> · Creado por{' '}
              <strong className="text-white">Kelpie Alcalá</strong>.
            </p>
            <button type="button" onClick={() => setLegalModal('privacy')} className="cursor-pointer underline">
              Aviso de Privacidad
            </button>
          </div>
        </div>
        {legalModal && <LegalModal mode={legalModal} githubRepoUrl={config?.githubRepoUrl} onClose={() => setLegalModal(null)} />}
      </div>
    );
  }

  const isPaidSelected = activeTicket && (activeTicket.status === 'paid' || activeTicket.status === 'exited');
  const gateOpen = gateResult?.allowed === true || Boolean(isPaidSelected);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F2F3F5] text-[#111315]">
      {toast && (
        <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-[80] pointer-events-auto max-w-sm rounded-xl border-2 border-[#111315] bg-white px-4 py-3 text-xs font-semibold shadow-xl">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${toast.type === 'ok' ? 'bg-green-600' : 'bg-red-600'}`} />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Bold Swiss Transit Stripe Header */}
      <header className="sticky top-0 z-30 border-b-[6px] border-[#F59E0B] bg-[#111315] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-10">
          <div className="flex items-center gap-3">
            <span className="rounded-md bg-[#F59E0B] px-2.5 py-1 text-sm font-bold text-[#111315]">P</span>
            <span className="text-xl font-bold tracking-tight">EstacionaYa</span>
            <span className="hidden font-mono text-xs text-amber-300 sm:inline">NIVEL S2 · BARRERA ACTIVA</span>
          </div>

          <div className="flex items-center gap-5 text-xs font-semibold text-zinc-300">
            <a href="#boleto-cajero" className="hidden hover:text-white sm:inline">Cajero QR</a>
            <a href="#control-pluma" className="hidden hover:text-white sm:inline">Pluma Automática</a>
            <CompactMenu
              isDemoPesoMode={isDemoPesoMode}
              onToggleDemoPeso={() => {
                setIsDemoPesoMode((v) => {
                  const next = !v;
                  showToast('ok', next ? 'Modo Jurado ($0.01 MXN) activado.' : 'Modo Monto Real activado.');
                  return next;
                });
              }}
              peyMode={config?.peyMode}
              videoUrl="https://youtu.be/iOsk4yjehXQ"
              githubRepoUrl={config?.githubRepoUrl}
              onAddVehicle={() => setShowAddModal(true)}
              onReset={lot ? () => void handleReset() : undefined}
              resetting={resetting}
              onOpenHowTo={() => setLegalModal('howto')}
              onOpenCode={() => setLegalModal('code')}
              onOpenPrivacy={() => setLegalModal('privacy')}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-10 px-5 py-10 sm:px-10">
        {/* Lot Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {lots.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => selectLot(l.id)}
                className={`cursor-pointer rounded-lg border-2 px-4 py-2 text-xs font-bold transition ${
                  l.id === activeLotId
                    ? 'border-[#111315] bg-[#111315] text-[#F59E0B]'
                    : 'border-zinc-300 bg-white text-zinc-700 hover:border-[#111315]'
                }`}
              >
                {l.name}
              </button>
            ))}
          </div>
          {lot && (
            <div className="font-mono text-xs font-bold text-zinc-600">
              {(() => {
                const paidCount = lot.tickets.filter((t) => t.status === 'paid' || t.status === 'exited').length;
                return `Cobrado hoy (${paidCount} ${paidCount === 1 ? 'boleto' : 'boletos'}): `;
              })()}
              <span className="text-green-700">${lot.totalCollectedMxn.toFixed(2)} MXN</span> · Ahorro (4.06%): ${lot.savedCommissionMxn.toFixed(2)} MXN
            </div>
          )}
        </div>

        {loading || !lot ? (
          <div className="flex h-80 items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-zinc-500" />
          </div>
        ) : (
          <>
            {/* Kiosk Stage: Physical Notched Ticket + Animated Pluma Barrier */}
            <RevealSection>
              <div className="grid items-start gap-8 lg:grid-cols-2">
                {/* LEFT: NOTCHED PHYSICAL PARKING TICKET */}
                <section id="boleto-cajero" className="relative overflow-hidden rounded-2xl border-2 border-[#111315] bg-white p-7 shadow-lg">
                  {activeTicket && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-amber-700">
                          BOLETO DIGITAL · {activeTicket.folio}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-[#111315] px-2.5 py-1 font-mono text-xs font-bold text-white">
                            PLACA {activeTicket.plate}
                          </span>
                          <a
                            href={`/?lote=${encodeURIComponent(lot.id)}&boleto=${encodeURIComponent(activeTicket.id)}&vista=conductor`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 px-2 py-1 text-[11px] font-bold hover:border-[#111315]"
                          >
                            Móvil <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>

                      <h1 className="mt-4 text-3xl leading-[1.06] font-bold sm:text-4xl">
                        Paga tu boleto antes de subir al auto.
                      </h1>
                      <p className="mt-2 text-sm text-zinc-600">
                        Sin filas en el cajero ni monedas. Escanea CoDi® y la pluma de salida abre en automático.
                      </p>

                      {/* Dashed Divider with Side Notches */}
                      <div className="relative -mx-7 my-6 border-t-2 border-dashed border-zinc-300">
                        <span className="absolute -top-3 -left-3 h-6 w-6 rounded-full border-2 border-[#111315] bg-[#F2F3F5]" />
                        <span className="absolute -top-3 -right-3 h-6 w-6 rounded-full border-2 border-[#111315] bg-[#F2F3F5]" />
                      </div>

                      <div className="grid grid-cols-2 gap-3.5">
                        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                          <div className="font-mono text-[11px] text-zinc-500">TIEMPO TRANSCURRIDO</div>
                          <div className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-bold">
                            <Clock className="h-4 w-4 text-zinc-500" />
                            {formatElapsed(activeTicket.entryMinutesAgo)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[#F59E0B] bg-amber-50 p-4">
                          <div className="font-mono text-[11px] font-bold text-amber-900">TARIFA EXACTA CODI®</div>
                          <div className="mt-1 font-mono text-2xl font-bold">
                            ${activeTicket.feeMxn.toFixed(2)}
                          </div>
                          {(isPaidSelected ? activeTicket.chargedAmountMxn === 0.01 : isDemoPesoMode) && (
                            <span className="mt-1 inline-block rounded-full bg-amber-200/80 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-950">
                              Demo Jurado: $0.01 MXN
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-5">
                        {isPaidSelected ? (
                          <div className="space-y-3 rounded-xl border border-green-300 bg-green-50 p-5 text-center">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-600 px-3 py-1 text-xs font-bold text-white">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Pagado CoDi® · {lot.graceMinutes} min para salir (si vence, calcula excedente)
                            </span>
                            {activeTicket.exitQrDataUrl && (
                              <img src={activeTicket.exitQrDataUrl} alt="Pase QR de salida" className="mx-auto h-36 w-36 rounded-xl border border-green-200 bg-white p-1.5" />
                            )}
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => void handleValidateGate(activeTicket.id, activeTicket.folio)}
                                disabled={validatingId === activeTicket.id}
                                className="cursor-pointer rounded-lg bg-green-700 py-2.5 text-xs font-bold text-white"
                              >
                                Validar en pluma →
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowReceiptModal(true)}
                                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-green-300 bg-white py-2.5 text-xs font-bold text-green-900"
                              >
                                <Printer className="h-3.5 w-3.5" /> Comprobante
                              </button>
                            </div>
                          </div>
                        ) : activeTicket.status === 'pending' ? (
                          <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-center">
                            {activeTicket.peyMethod === 'qr' && activeTicket.peyQrDataUrl ? (
                              <img src={activeTicket.peyQrDataUrl} alt="QR CoDi" className="mx-auto h-40 w-40 rounded-xl border border-zinc-300 bg-white p-1.5" />
                            ) : (
                              <p className="text-xs font-bold">Push CoDi enviado al ***{activeTicket.phoneNumber?.slice(-4)}</p>
                            )}
                            <button
                              type="button"
                              disabled={confirmingDemo}
                              onClick={() => void handleDemoConfirm()}
                              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-green-700 bg-green-50 py-2.5 text-xs font-bold text-green-900"
                            >
                              <ShieldCheck className="h-4 w-4" /> Simular pago (vista rápida)
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-100 p-1">
                              <button type="button" onClick={() => setPeyMethod('qr')} className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${peyMethod === 'qr' ? 'bg-[#111315] text-[#F59E0B]' : 'text-zinc-600'}`}>
                                <QrCode className="h-3.5 w-3.5" /> Código QR CoDi
                              </button>
                              <button type="button" onClick={() => setPeyMethod('pn')} className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${peyMethod === 'pn' ? 'bg-[#111315] text-[#F59E0B]' : 'text-zinc-600'}`}>
                                <Smartphone className="h-3.5 w-3.5" /> Push celular
                              </button>
                            </div>
                            {peyMethod === 'pn' && (
                              <input type="tel" maxLength={14} value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} placeholder="Celular 10 dígitos" className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono text-xs" />
                            )}
                            <button
                              type="button"
                              disabled={paying || (peyMethod === 'pn' && phoneNumber.replace(/\D/g, '').length < 10)}
                              onClick={() => void handlePayTicket()}
                              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#111315] py-3.5 text-xs font-bold text-[#F59E0B] hover:bg-zinc-800 disabled:opacity-45"
                            >
                              {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                              {peyMethod === 'qr' ? 'Generar QR CoDi para salir' : 'Enviar cobro Push'}
                            </button>
                            {pushError && (
                              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-900">
                                <p className="font-bold">{pushError}</p>
                                <button type="button" onClick={() => { setPeyMethod('qr'); void handlePayTicket('qr'); }} className="mt-2 w-full cursor-pointer rounded-md bg-[#111315] py-1.5 font-bold text-[#F59E0B]">
                                  Pagar con QR en su lugar
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </section>

                {/* RIGHT: ANIMATED PLUMA BARRIER + EXIT QR PASS */}
                <section id="control-pluma" className="space-y-6">
                  <div className="rounded-2xl border-2 border-[#111315] bg-white p-7 shadow-lg">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-xl">Control de Pluma · Salida Norte</strong>
                      <span
                        className={`signal-blink rounded-full px-3 py-1 text-xs font-bold ${
                          gateOpen ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {gateOpen ? '● PASE ACTIVO' : '● CERRADA'}
                      </span>
                    </div>

                    {/* Barrier Stage (generous headroom so raised arm never clips) */}
                    <div className="mt-5 flex h-52 items-end overflow-hidden rounded-xl border border-zinc-300 bg-zinc-50 px-6 pt-10 pb-6">
                      <div className="h-20 w-9 shrink-0 rounded-md border-2 border-[#111315] bg-[#F59E0B]" />
                      <div
                        style={{ transform: gateOpen ? 'rotate(-32deg)' : 'rotate(0deg)' }}
                        className={`mb-10 -ml-1.5 h-3.5 w-44 origin-left rounded-md border-2 border-[#111315] transition-transform duration-700 ease-out ${
                          gateOpen
                            ? 'bg-[repeating-linear-gradient(45deg,#16A34A,#16A34A_16px,#FFFFFF_16px,#FFFFFF_32px)]'
                            : 'bg-[repeating-linear-gradient(45deg,#EF4444,#EF4444_16px,#FFFFFF_16px,#FFFFFF_32px)]'
                        }`}
                      />
                      <div className="ml-auto text-right">
                        <div className={`font-mono text-[11px] font-bold ${gateOpen ? 'text-green-700' : 'text-red-700'}`}>
                          {gateOpen ? 'SEÑAL ABIERTA' : 'ESPERANDO SPEI'}
                        </div>
                        <div className="text-sm font-bold">
                          {gateOpen ? 'Pluma levantada' : 'Pluma abajo'}
                        </div>
                      </div>
                    </div>

                    {gateResult && (
                      <p className={`mt-3 rounded-lg px-3.5 py-2 font-mono text-xs font-semibold ${gateResult.allowed ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
                        {gateResult.reason}
                      </p>
                    )}

                    <div className="mt-4 flex items-center justify-between rounded-xl bg-[#111315] px-5 py-4 text-white">
                      <div>
                        <div className="font-mono text-[11px] text-[#F59E0B]">PASE DE SALIDA QR</div>
                        <div className="text-sm font-bold">
                          {activeTicket ? `Folio ${activeTicket.folio} · ${activeTicket.plate}` : 'Selecciona un boleto'}
                        </div>
                      </div>
                      {isPaidSelected && activeTicket?.exitQrDataUrl ? (
                        <img
                          src={activeTicket.exitQrDataUrl}
                          alt="Pase QR de salida"
                          className="h-14 w-14 rounded-lg bg-white p-1"
                        />
                      ) : (
                        <QrCode className="h-9 w-9 text-[#F59E0B]" />
                      )}
                    </div>
                  </div>

                  {/* Compact Vehicle List */}
                  <div className="overflow-hidden rounded-2xl border-2 border-[#111315] bg-white">
                    <div className="border-b border-zinc-200 px-5 py-3.5 text-sm font-bold">
                      Vehículos en estacionamiento
                    </div>
                    <div className="divide-y divide-zinc-100">
                      {lot.tickets.map((t) => {
                        const paid = t.status === 'paid' || t.status === 'exited';
                        return (
                          <div
                            key={t.id}
                            className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 ${
                              activeTicket?.id === t.id ? 'bg-amber-50/80' : 'hover:bg-zinc-50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedTicketId(t.id)}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                            >
                              <span className="font-mono text-xs font-bold">{t.folio}</span>
                              <span className="rounded bg-[#111315] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F59E0B]">{t.plate}</span>
                              <span className={`text-[11px] font-bold ${paid ? 'text-green-700' : 'text-zinc-500'}`}>
                                {paid ? `Pagado ✓ ($${t.feeMxn})` : `$${t.feeMxn} MXN`}
                              </span>
                            </button>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleValidateGate(t.id, t.folio)}
                                className={`cursor-pointer rounded-lg px-3 py-1 text-[11px] font-bold ${
                                  paid ? 'bg-green-700 text-white' : 'border border-zinc-300 text-zinc-700'
                                }`}
                              >
                                {paid ? 'Abrir pluma' : (
                                  <span className="inline-flex items-center gap-1"><ShieldAlert className="h-3 w-3 text-red-600" />Probar</span>
                                )}
                              </button>
                              {paid && t.webhookDeliveries > 0 && (
                                <button
                                  type="button"
                                  onClick={() => void handleTestIdempotency(t.id)}
                                  disabled={testingIdempId === t.id}
                                  title="Prueba de idempotencia: reenvía el mismo webhook para verificar que no haya doble cobro"
                                  className="cursor-pointer rounded-lg border border-zinc-300 px-2 py-1 text-[10px] font-semibold"
                                >
                                  Anti-duplicado ({t.idempotencyBlocked})
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>
            </RevealSection>

            <RevealSection delayMs={120}>
              <ProjectStorySection
                githubRepoUrl={config?.githubRepoUrl}
                onOpenCodeModal={() => setLegalModal('code')}
              />
            </RevealSection>
          </>
        )}
      </main>

      <footer className="border-t border-zinc-300 bg-white py-7">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 text-xs text-zinc-500 sm:px-10">
          <div className="space-y-1">
            <p className="font-medium text-[#111315]">
              Proyecto desarrollado para el <strong>Hackatón México 2026</strong> · Creado por{' '}
              <strong>Kelpie Alcalá</strong>.
            </p>
            <p className="text-[11px]">
              <strong>EstacionaYa</strong> integra pagos CoDi® mediante el API de pey. No es un
              producto oficial de pey ni de Banco de México. Estacionamientos y placas precargadas
              son ficticios para demostración.
            </p>
          </div>
          <div className="flex items-center gap-4 font-semibold text-[#111315]">
            <button type="button" onClick={() => setLegalModal('privacy')} className="cursor-pointer hover:underline">
              Aviso de Privacidad
            </button>
            <button type="button" onClick={() => setLegalModal('howto')} className="cursor-pointer hover:underline">
              Cómo funciona
            </button>
          </div>
        </div>
      </footer>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border-2 border-[#111315] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Registrar entrada de vehículo</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="cursor-pointer rounded p-1 text-zinc-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <input type="text" value={newPlate} onChange={(e) => setNewPlate(e.target.value)} placeholder="Placas (ej. ABC-123-D)" className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono uppercase" />
              <input type="text" value={newVehicle} onChange={(e) => setNewVehicle(e.target.value)} placeholder="Auto y color" className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5" />
              <div className="grid grid-cols-2 gap-2">
                <input type="text" value={newLevel} onChange={(e) => setNewLevel(e.target.value)} placeholder="Nivel / cajón" className="rounded-xl border border-zinc-300 px-3.5 py-2.5" />
                <input type="number" min={15} max={720} value={newMinutes} onChange={(e) => setNewMinutes(Number(e.target.value))} placeholder="Minutos" className="rounded-xl border border-zinc-300 px-3.5 py-2.5 font-mono" />
              </div>
              <button type="button" disabled={addingVehicle || !newPlate.trim()} onClick={() => void handleAddVehicle()} className="w-full cursor-pointer rounded-xl bg-[#111315] py-3 font-bold text-[#F59E0B] disabled:opacity-45">
                {addingVehicle ? 'Generando boleto...' : 'Generar boleto digital'}
              </button>
            </div>
          </div>
        </div>
      )}

      {legalModal && (
        <LegalModal mode={legalModal} githubRepoUrl={config?.githubRepoUrl} onClose={() => setLegalModal(null)} />
      )}

      {showReceiptModal && lot && activeTicket && (
        <ReceiptModal
          onClose={() => setShowReceiptModal(false)}
          accentColor="#111315"
          badgeText="BOLETO PAGADO CODI® · $0.00 COMISIÓN"
          title={`Comprobante · ${lot.name}`}
          subtitle={lot.city}
          folio={`${activeTicket.folio} · Salida ${activeTicket.exitCode || 'ACTIVA'}`}
          rows={[
            { label: 'Placas', value: activeTicket.plate, bold: true },
            { label: 'Vehículo', value: activeTicket.vehicleLabel },
            { label: 'Ubicación', value: activeTicket.levelLabel },
            { label: 'Estancia', value: formatElapsed(activeTicket.entryMinutesAgo) },
            { label: 'Tolerancia de salida', value: `${lot.graceMinutes} minutos` },
            { label: 'Comisión bancaria', value: '$0.00 MXN' },
          ]}
          totalLabel="Tarifa liquidada con CoDi®"
          totalValue={`$${activeTicket.feeMxn.toFixed(2)} MXN`}
          demoNote={
            activeTicket.chargedAmountMxn === 0.01
              ? 'Modo Demo Jurado: cobro real enviado a Banxico CoDi® por $0.01 MXN'
              : undefined
          }
          qrDataUrl={activeTicket.exitQrDataUrl}
          qrCaption={`Pase de salida QR · ${activeTicket.exitCode || ''}`}
        />
      )}
    </div>
  );
}
