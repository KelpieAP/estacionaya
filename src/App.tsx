import { useEffect, useState } from 'react';
import {
  CarFront,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  HelpCircle,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Ticket,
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
import { LiveEngineShowcase } from './components/LiveEngineShowcase';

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
  return h > 0 ? `${h}h ${m}m` : `${m} min`;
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
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((curr) => (curr?.text === text ? null : curr)), 4200);
  };

  useEffect(() => {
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

  // Polling fallback when waiting for real CoDi confirmation
  useEffect(() => {
    if (
      !activeTicket ||
      activeTicket.status !== 'pending' ||
      config?.peyMode !== 'production'
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/tickets/${activeTicket.id}/check-status`, { method: 'POST' });
        if (!res.ok) return;
        const data = (await res.json()) as { paid?: boolean; lot?: ParkingLotDashboard };
        if (data.paid && data.lot) setLot(data.lot);
      } catch {
        // ignore transient poll errors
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
      await fetch(`/api/tickets/${ticketId}/test-idempotency`, { method: 'POST' });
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

  // --- STANDALONE DRIVER VIEW (?vista=conductor) ---
  if (standaloneTicketId && lot && activeTicket) {
    const isPaid = activeTicket.status === 'paid' || activeTicket.status === 'exited';
    return (
      <div className="min-h-screen bg-[#18181B] px-4 py-6 text-white">
        {toast && (
          <div className="fixed top-4 right-4 z-50 rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
            {toast.text}
          </div>
        )}
        <div className="mx-auto max-w-md space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-yellow-400 font-display text-lg font-bold text-zinc-950">
                P
              </div>
              <div>
                <p className="font-display text-lg font-bold leading-none">EstacionaYa</p>
                <p className="text-[11px] text-zinc-400">{lot.name}</p>
              </div>
            </div>
            <span className="rounded-full border border-yellow-400/40 bg-yellow-400/15 px-3 py-1 text-[11px] font-bold text-yellow-300">
              {isDemoPesoMode ? 'Demo $0.01 MXN' : `Tarifa $${lot.ratePerHourMxn}/hr`}
            </span>
          </div>

          <div className="overflow-hidden rounded-3xl bg-white p-6 text-zinc-900 shadow-2xl">
            <div className="flex items-baseline justify-between border-b border-zinc-200 pb-4">
              <div>
                <span className="font-mono text-xs font-bold uppercase text-zinc-500">
                  Boleto {activeTicket.folio}
                </span>
                <h1 className="font-display text-2xl font-bold text-zinc-900">
                  {activeTicket.plate}
                </h1>
                <p className="text-xs text-zinc-500">
                  {activeTicket.vehicleLabel} · Estancia {formatElapsed(activeTicket.entryMinutesAgo)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-zinc-500">Total</p>
                <p className="font-display text-3xl font-bold text-zinc-900">
                  ${(isDemoPesoMode ? 0.01 : activeTicket.feeMxn).toFixed(2)}
                </p>
              </div>
            </div>

            {isPaid ? (
              <div className="mt-5 rounded-2xl bg-green-600 p-5 text-center text-white">
                <CheckCircle2 className="mx-auto h-8 w-8 text-green-100" />
                <p className="mt-2 font-display text-xl font-bold">
                  ¡Boleto pagado con CoDi®!
                </p>
                <p className="mt-1 text-xs text-green-100">
                  Presenta este QR en la pluma · {lot.graceMinutes} min de gracia
                </p>
                {activeTicket.exitQrDataUrl && (
                  <img
                    src={activeTicket.exitQrDataUrl}
                    alt="QR de salida"
                    className="mx-auto mt-4 h-44 w-44 rounded-2xl bg-white p-2"
                  />
                )}
                <p className="mt-3 font-mono text-xs font-bold">{activeTicket.exitCode}</p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-zinc-100 p-1">
                  <button
                    type="button"
                    onClick={() => setPeyMethod('qr')}
                    className={`cursor-pointer rounded-xl py-2 text-xs font-bold ${
                      peyMethod === 'qr' ? 'bg-zinc-900 text-yellow-400' : 'text-zinc-600'
                    }`}
                  >
                    Código QR CoDi
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeyMethod('pn')}
                    className={`cursor-pointer rounded-xl py-2 text-xs font-bold ${
                      peyMethod === 'pn' ? 'bg-zinc-900 text-yellow-400' : 'text-zinc-600'
                    }`}
                  >
                    Push a mi cel
                  </button>
                </div>

                {peyMethod === 'pn' && (
                  <input
                    type="tel"
                    maxLength={14}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="Celular 10 dígitos (ej. 5512345678)"
                    className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 font-mono text-xs text-zinc-900"
                  />
                )}

                {activeTicket.status === 'pending' ? (
                  <div className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-center">
                    {activeTicket.peyMethod === 'qr' && activeTicket.peyQrDataUrl ? (
                      <img
                        src={activeTicket.peyQrDataUrl}
                        alt="QR CoDi"
                        className="mx-auto h-44 w-44 rounded-xl border border-zinc-200 bg-white p-1.5"
                      />
                    ) : (
                      <Loader2 className="mx-auto h-7 w-7 animate-spin text-zinc-900" />
                    )}
                    <button
                      type="button"
                      disabled={confirmingDemo}
                      onClick={() => void handleDemoConfirm()}
                      className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-green-600 bg-green-50 py-3 text-xs font-bold text-green-900 hover:bg-green-100"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Simular pago (vista rápida)
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={paying}
                    onClick={() => void handlePayTicket()}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-4 text-sm font-bold text-yellow-400 hover:bg-zinc-800"
                  >
                    {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                    {peyMethod === 'qr' ? 'Generar QR CoDi para pagar' : 'Enviar cobro Push'}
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
              className="cursor-pointer font-semibold text-yellow-400 underline"
            >
              ← Volver a la consola completa de EstacionaYa
            </button>
            <p>
              Proyecto desarrollado para el <strong>Hackatón México 2026</strong> · Creado por{' '}
              <strong className="text-white">Kelpie Alcalá</strong>.
            </p>
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="cursor-pointer underline"
            >
              Aviso de Privacidad
            </button>
          </div>
        </div>
        {legalModal && (
          <LegalModal
            mode={legalModal}
            githubRepoUrl={config?.githubRepoUrl}
            onClose={() => setLegalModal(null)}
          />
        )}
      </div>
    );
  }

  const isPaidSelected = activeTicket && (activeTicket.status === 'paid' || activeTicket.status === 'exited');
  const gateOpen = gateResult?.allowed === true;

  return (
    <div className="min-h-screen bg-[#F4F4F5] text-[#18181B]">
      {toast && (
        <div className="fixed top-4 right-4 z-50 max-w-sm rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-xs font-semibold shadow-xl">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                toast.type === 'ok' ? 'bg-green-600' : 'bg-red-600'
              }`}
            />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Urban Signage Top Bar */}
      <header className="border-b border-zinc-800 bg-[#18181B] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-yellow-400 font-display text-lg font-bold text-zinc-950">
                P
              </div>
              <span className="font-display text-2xl font-bold leading-none text-white">
                EstacionaYa
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {lots.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => selectLot(l.id)}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition ${
                    l.id === activeLotId
                      ? 'bg-yellow-400 text-zinc-950'
                      : 'text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsDemoPesoMode((v) => !v)}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                isDemoPesoMode
                  ? 'border-yellow-400/50 bg-yellow-400/15 text-yellow-300'
                  : 'border-zinc-700 bg-zinc-800 text-zinc-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isDemoPesoMode ? 'bg-yellow-400' : 'bg-zinc-500'
                }`}
              />
              Demo $0.01 MXN
            </button>

            {config && (
              <span className="hidden items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 sm:inline-flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    config.peyMode === 'production' ? 'bg-green-500' : 'bg-amber-400'
                  }`}
                />
                {config.peyMode === 'production' ? 'Producción' : 'Prueba local'}
              </span>
            )}

            <button
              type="button"
              onClick={() => setLegalModal('howto')}
              className="flex cursor-pointer items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Cómo funciona</span>
            </button>

                        <a
              href="https://youtu.be/YMzpDczH3Gg"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
            >
              <span>▶</span>
              Video Demo
            </a>
            {config?.githubRepoUrl ? (
              <a
                href={config.githubRepoUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-full bg-yellow-400 px-3 py-1 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
              >
                <Code2 className="h-3.5 w-3.5" />
                Ver el código
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setLegalModal('code')}
                className="flex cursor-pointer items-center gap-1.5 rounded-full bg-yellow-400 px-3 py-1 text-xs font-bold text-zinc-950 hover:bg-yellow-300"
              >
                <Code2 className="h-3.5 w-3.5" />
                Ver el código
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        {/* Hero */}
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-3.5 py-1 text-[11px] font-bold tracking-wide text-zinc-700">
              <span className="h-1.5 w-1.5 rounded-full bg-yellow-500" />
              Hackatón México 2026 · Proyecto participante
            </div>
            <h1 className="font-display text-4xl font-bold leading-tight text-zinc-900 sm:text-5xl">
              Paga tu boleto en segundos y levanta la pluma al salir.
            </h1>
            <p className="mt-2.5 text-sm text-zinc-600">
              Cero filas en la maquinita: cobra por CoDi® ($0 comisión), entrega pase QR de salida
              y valida la barrera en vivo.
            </p>
          </div>

          {lot && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-2.5 text-xs shadow-xs">
              <div>
                <span className="text-[11px] text-zinc-500">Cobrado</span>
                <p className="font-display text-base font-bold text-green-700">
                  ${lot.totalCollectedMxn.toFixed(0)} MXN
                </p>
              </div>
              <div className="h-7 w-px bg-zinc-200" />
              <div>
                <span className="text-[11px] text-zinc-500">Ahorro comisión</span>
                <p className="font-display text-base font-bold text-zinc-900">
                  ${lot.savedCommissionMxn.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="ml-1 flex cursor-pointer items-center gap-1 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-yellow-400 hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Entrada
              </button>
              <button
                type="button"
                onClick={() => void handleReset()}
                disabled={resetting}
                className="flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reiniciar
              </button>
            </div>
          )}
        </div>
                  {/* Quick-start 3-step bar */}
        <div className=" flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-black/10 bg-white/90 px-4 py-2.5 text-xs font-medium text-neutral-700 shadow-2xs">
          <span className="font-bold text-neutral-900">Cómo probar en 3 pasos:</span>
          <span className="rounded-full bg-neutral-100 px-3 py-1">1. Elige un boleto activo</span>
          <span className="text-neutral-400">→</span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-800">2. Paga con CoDi® ($0.01 Demo)</span>
          <span className="text-neutral-400">→</span>
          <span className="rounded-full bg-neutral-100 px-3 py-1">3. Libera pase QR y pluma</span>
        </div>

        {loading || !lot ? (
          <div className="flex h-80 items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-zinc-500" />
          </div>
        ) : (
        <div className="grid items-start gap-6 lg:grid-cols-12">
            {/* LEFT 5 COLS: DIGITAL KIOSK FOR DRIVER */}
            <section className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-lg lg:col-span-5">
              <div className="flex items-center justify-between bg-[#18181B] px-5 py-4 text-white">
                <div className="flex items-center gap-2.5">
                  <Ticket className="h-5 w-5 text-yellow-400" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Cajero Digital CoDi®
                    </p>
                    <p className="font-display text-base font-bold">{lot.name} · {lot.city}</p>
                  </div>
                </div>
                {activeTicket && (
                  <a
                    href={`/?lote=${encodeURIComponent(lot.id)}&boleto=${encodeURIComponent(activeTicket.id)}&vista=conductor`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-yellow-300 hover:bg-white/20"
                  >
                    Vista móvil
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              {activeTicket ? (
                <div className="space-y-5 p-6">
                  {/* Ticket Summary */}
                  <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-zinc-500">
                          Folio {activeTicket.folio}
                        </span>
                        <h2 className="font-display text-2xl font-bold text-zinc-900">
                          {activeTicket.plate}
                        </h2>
                        <p className="text-xs text-zinc-600">
                          {activeTicket.vehicleLabel} · {activeTicket.levelLabel}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-200 px-2.5 py-1 font-mono text-[11px] font-bold text-zinc-800">
                        <Clock className="h-3 w-3" />
                        {formatElapsed(activeTicket.entryMinutesAgo)}
                      </span>
                    </div>

                    <div className="mt-4 flex items-baseline justify-between border-t border-zinc-200 pt-3">
                      <div>
                        <p className="text-xs text-zinc-500">Tarifa (${lot.ratePerHourMxn}/hr)</p>
                        {isDemoPesoMode && activeTicket.feeMxn > 0.01 && (
                          <p className="text-[11px] font-semibold text-green-700">
                            Demo $0.01 MXN (tarifa real ${activeTicket.feeMxn.toFixed(2)})
                          </p>
                        )}
                      </div>
                      <p className="font-display text-3xl font-bold text-zinc-900">
                        ${(isPaidSelected
                          ? activeTicket.chargedAmountMxn ?? activeTicket.feeMxn
                          : isDemoPesoMode
                            ? 0.01
                            : activeTicket.feeMxn
                        ).toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {isPaidSelected ? (
                    /* PAID EXIT QR PASS */
                    <div className="space-y-4 rounded-2xl border border-green-200 bg-green-50 p-5 text-center">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-600 px-3 py-1 text-xs font-bold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Pagado vía CoDi® · {lot.graceMinutes} min para salir
                      </span>

                      {activeTicket.exitQrDataUrl && (
                        <img
                          src={activeTicket.exitQrDataUrl}
                          alt="Pase QR de salida"
                          className="mx-auto h-36 w-36 rounded-2xl border border-green-200 bg-white p-2 shadow-xs"
                        />
                      )}

                      <p className="font-mono text-xs font-bold text-green-900">
                        Código de salida: {activeTicket.exitCode}
                      </p>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleValidateGate(activeTicket.id, activeTicket.folio)}
                          disabled={validatingId === activeTicket.id}
                          className="cursor-pointer rounded-xl bg-green-700 py-2.5 text-xs font-bold text-white hover:bg-green-800"
                        >
                          Validar en pluma →
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-green-300 bg-white py-2.5 text-xs font-bold text-green-900 hover:bg-green-100"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Comprobante
                        </button>
                      </div>
                    </div>
                  ) : activeTicket.status === 'pending' ? (
                    /* WAITING FOR CODI PAYMENT */
                    <div className="space-y-3 rounded-2xl border border-yellow-300 bg-yellow-50/70 p-4 text-center">
                      {activeTicket.peyMethod === 'qr' && activeTicket.peyQrDataUrl ? (
                        <>
                          <img
                            src={activeTicket.peyQrDataUrl}
                            alt="QR CoDi"
                            className="mx-auto h-40 w-40 rounded-2xl border border-zinc-200 bg-white p-1.5"
                          />
                          <p className="text-xs font-bold text-zinc-900">
                            Escanea desde la sección CoDi de tu banco
                          </p>
                        </>
                      ) : (
                        <>
                          <Loader2 className="mx-auto h-7 w-7 animate-spin text-zinc-900" />
                          <p className="text-xs font-bold text-zinc-900">
                            Push CoDi enviado al ***{activeTicket.phoneNumber?.slice(-4)}
                          </p>
                        </>
                      )}

                      <button
                        type="button"
                        disabled={confirmingDemo}
                        onClick={() => void handleDemoConfirm()}
                        className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-green-700 bg-green-50 py-2.5 text-xs font-bold text-green-900 hover:bg-green-100"
                      >
                        <ShieldCheck className="h-4 w-4 text-green-700" />
                        Simular pago (vista rápida)
                      </button>
                      <p className="text-[10px] text-zinc-500">
                        Opcional sin banco a la mano · El cobro CoDi real sigue activo
                      </p>
                    </div>
                  ) : (
                    /* CHOOSE QR OR PUSH */
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-zinc-200 bg-zinc-100 p-1">
                        <button
                          type="button"
                          onClick={() => setPeyMethod('qr')}
                          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold ${
                            peyMethod === 'qr'
                              ? 'bg-zinc-900 text-yellow-400'
                              : 'text-zinc-600'
                          }`}
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          Código QR (/codi/qr)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPeyMethod('pn')}
                          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold ${
                            peyMethod === 'pn'
                              ? 'bg-zinc-900 text-yellow-400'
                              : 'text-zinc-600'
                          }`}
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          Push (/codi/pn)
                        </button>
                      </div>

                      {peyMethod === 'pn' && (
                        <input
                          type="tel"
                          maxLength={14}
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="Celular 10 dígitos (ej. 5512345678)"
                          className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
                        />
                      )}

                      <button
                        type="button"
                        disabled={
                          paying ||
                          (peyMethod === 'pn' && phoneNumber.replace(/\D/g, '').length < 10)
                        }
                        onClick={() => void handlePayTicket()}
                        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3.5 text-xs font-bold text-yellow-400 transition hover:bg-zinc-800 disabled:opacity-45"
                      >
                        {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                        {peyMethod === 'qr' ? 'Generar QR CoDi para salir' : 'Enviar cobro Push'}
                      </button>

                      {pushError && (
                        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-900">
                          <p className="font-bold">No se pudo enviar el Push ({pushError}).</p>
                          <button
                            type="button"
                            onClick={() => {
                              setPeyMethod('qr');
                              void handlePayTicket('qr');
                            }}
                            className="mt-2 flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg bg-zinc-900 py-2 text-[11px] font-bold text-yellow-400"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            Pagar con Código QR en su lugar
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : null}
            </section>

            {/* RIGHT 7 COLS: LIVE EXIT BARRIER + TICKET LIST */}
            <div className="space-y-6 lg:col-span-7">
              {/* Animated Barrier Gate Simulator */}
              <section className="overflow-hidden rounded-3xl border border-zinc-800 bg-[#18181B] p-6 text-white shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-yellow-400">
                      Caseta · Lector de Pluma en Vivo
                    </p>
                    <h2 className="font-display text-xl font-bold">
                      {gateOpen
                        ? `PLUMA ABIERTA · Pase autorizado (${gateResult?.folio})`
                        : gateResult
                          ? 'ACCESO RESTRINGIDO · Saldo pendiente'
                          : 'PLUMA EN ESPERA · Escanea un boleto abajo'}
                    </h2>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                      gateOpen
                        ? 'bg-green-500/20 text-green-300 border border-green-500/40'
                        : 'bg-red-500/20 text-red-300 border border-red-500/40'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        gateOpen ? 'bg-green-400 animate-pulse' : 'bg-red-400'
                      }`}
                    />
                    {gateOpen ? 'VERDE · PASA' : 'ROJO · CERRADA'}
                  </span>
                </div>

                {/* Visual Animated Barrier */}
                <div className="mt-5 flex items-end gap-4 rounded-2xl border border-zinc-700 bg-zinc-900/90 p-5">
                  <div className="flex h-16 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-yellow-400 text-zinc-950">
                    <CarFront className="h-6 w-6" />
                  </div>
                  <div className="relative flex-1 pb-2">
                    <div
                      className={`h-3.5 origin-left rounded-full transition-transform duration-500 ${
                        gateOpen
                          ? '-rotate-45 bg-gradient-to-r from-green-400 to-green-500'
                          : 'rotate-0 bg-[repeating-linear-gradient(45deg,#EF4444,#EF4444_12px,#FFFFFF_12px,#FFFFFF_24px)]'
                      }`}
                    />
                  </div>
                </div>

                {gateResult && (
                  <p
                    className={`mt-3 rounded-xl px-3.5 py-2 font-mono text-xs font-semibold ${
                      gateResult.allowed
                        ? 'bg-green-950 text-green-300 border border-green-700'
                        : 'bg-red-950 text-red-300 border border-red-700'
                    }`}
                  >
                    {gateResult.reason}
                  </p>
                )}
              </section>

              {/* Tickets Registry Table */}
              <section className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-xs">
                <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
                  <h3 className="font-display text-base font-bold text-zinc-900">
                    Vehículos en estacionamiento
                  </h3>
                  <span className="text-xs text-zinc-500">
                    Toca un boleto para cobrar a la izquierda
                  </span>
                </div>

                <div className="divide-y divide-zinc-100">
                  {lot.tickets.map((t) => {
                    const selected = activeTicket?.id === t.id;
                    const paid = t.status === 'paid' || t.status === 'exited';
                    return (
                      <div
                        key={t.id}
                        onClick={() => setSelectedTicketId(t.id)}
                        className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 px-6 py-4 transition ${
                          selected ? 'bg-yellow-50/70' : 'hover:bg-zinc-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-zinc-900">
                              {t.folio}
                            </span>
                            <span className="rounded-md bg-zinc-900 px-2 py-0.5 font-mono text-[11px] font-bold text-yellow-400">
                              {t.plate}
                            </span>
                            {t.status === 'exited' ? (
                              <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-800">
                                Salió ✓
                              </span>
                            ) : paid ? (
                              <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-800">
                                Pagado CoDi ✓
                              </span>
                            ) : t.status === 'pending' ? (
                              <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-[10px] font-bold text-yellow-800">
                                Cobro activo
                              </span>
                            ) : (
                              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-600">
                                En estancia
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-zinc-500">
                            {t.vehicleLabel} · {formatElapsed(t.entryMinutesAgo)} · ${t.feeMxn} MXN
                          </p>
                        </div>

                        <div
                          className="flex items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => void handleValidateGate(t.id, t.folio)}
                            disabled={validatingId === t.id}
                            className={`cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                              paid
                                ? 'bg-green-700 text-white hover:bg-green-800'
                                : 'border border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900'
                            }`}
                          >
                            {paid ? 'Validar en pluma' : (
                              <span className="inline-flex items-center gap-1">
                                <ShieldAlert className="h-3 w-3 text-red-600" />
                                Probar salida
                              </span>
                            )}
                          </button>

                          {paid && t.webhookDeliveries > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleTestIdempotency(t.id)}
                              disabled={testingIdempId === t.id}
                              className="cursor-pointer rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[10px] font-semibold text-zinc-600 hover:border-zinc-400"
                            >
                              Idemp. ({t.idempotencyBlocked})
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        )}

        <LiveEngineShowcase />
        <ProjectStorySection
          githubRepoUrl={config?.githubRepoUrl}
          onOpenCodeModal={() => setLegalModal('code')}
        />
      </main>

      <footer className="mt-12 border-t border-zinc-200 py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-zinc-500 sm:px-6">
          <div className="space-y-1">
            <p className="font-medium text-zinc-800">
              Proyecto desarrollado para el <strong>Hackatón México 2026</strong> · Creado por{' '}
              <strong>Kelpie Alcalá</strong>.
            </p>
            <p className="text-[11px]">
              <strong>EstacionaYa</strong> integra pagos CoDi® mediante el API de pey. No es un
              producto oficial de pey ni de Banco de México. Estacionamientos y placas precargadas
              son ficticios para demostración.
            </p>
          </div>
          <div className="flex items-center gap-4 font-semibold text-zinc-900">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="cursor-pointer hover:underline"
            >
              Aviso de Privacidad
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('howto')}
              className="cursor-pointer hover:underline"
            >
              Cómo funciona
            </button>
          </div>
        </div>
      </footer>

      {/* Add Vehicle Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-zinc-900">
                Registrar entrada de vehículo
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="cursor-pointer rounded-full border border-zinc-200 p-1.5 text-zinc-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <input
                type="text"
                value={newPlate}
                onChange={(e) => setNewPlate(e.target.value)}
                placeholder="Placas (ej. ABC-123-D)"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 font-mono uppercase text-zinc-900"
              />
              <input
                type="text"
                value={newVehicle}
                onChange={(e) => setNewVehicle(e.target.value)}
                placeholder="Auto y color (ej. Nissan Versa Blanco)"
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-zinc-900"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newLevel}
                  onChange={(e) => setNewLevel(e.target.value)}
                  placeholder="Nivel / cajón"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-zinc-900"
                />
                <input
                  type="number"
                  min={15}
                  max={720}
                  value={newMinutes}
                  onChange={(e) => setNewMinutes(Number(e.target.value))}
                  placeholder="Minutos"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 font-mono text-zinc-900"
                />
              </div>
              <button
                type="button"
                disabled={addingVehicle || !newPlate.trim()}
                onClick={() => void handleAddVehicle()}
                className="w-full cursor-pointer rounded-xl bg-zinc-900 py-3 font-bold text-yellow-400 hover:bg-zinc-800 disabled:opacity-45"
              >
                {addingVehicle ? 'Generando boleto...' : 'Generar boleto digital'}
              </button>
            </div>
          </div>
        </div>
      )}

      {legalModal && (
        <LegalModal
          mode={legalModal}
          githubRepoUrl={config?.githubRepoUrl}
          onClose={() => setLegalModal(null)}
        />
      )}
    </div>
  );
}
