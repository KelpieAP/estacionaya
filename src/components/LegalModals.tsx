import { useEffect } from 'react';
import { Code2, ExternalLink, X } from 'lucide-react';

interface LegalModalProps {
  mode: 'privacy' | 'howto' | 'code';
  githubRepoUrl?: string;
  onClose: () => void;
}

export function LegalModal({ mode, githubRepoUrl, onClose }: LegalModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[90] flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-xs">
      <div className="relative max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="sticky top-0 float-right cursor-pointer rounded-full border border-zinc-200 bg-zinc-100 p-1.5 text-zinc-700 hover:bg-zinc-200"
        >
          <X className="h-4 w-4" />
        </button>

        {mode === 'privacy' ? (
          <div className="space-y-3 text-xs leading-relaxed text-zinc-600">
            <h3 className="font-display text-2xl font-bold text-zinc-900">
              Aviso de Privacidad · EstacionaYa
            </h3>
            <p>
              De conformidad con la Ley Federal de Protección de Datos Personales en Posesión de
              los Particulares (LFPDPPP), <strong>EstacionaYa</strong> informa que el folio del
              boleto, las placas de demostración y el número celular a 10 dígitos (cuando se elige
              Notificación Push CoDi®) se utilizan únicamente para calcular la tarifa del
              estacionamiento, procesar el cobro CoDi® y habilitar el QR de salida en pluma.
            </p>
            <p>
              Los pagos se acreditan directamente a la cuenta del estacionamiento mediante el API de{' '}
              <strong>pey</strong> y la red <strong>CoDi®</strong> de Banco de México. EstacionaYa
              no almacena contraseñas bancarias ni números de tarjeta.
            </p>
            <p>
              Los estacionamientos, boletos y placas precargados son ficticios para fines de
              demostración en el Hackatón México 2026.
            </p>
            <p>
              <strong>Sin custodia de fondos:</strong> los cobros se liquidan directamente de cuenta a cuenta vía <strong>Banxico CoDi® / SPEI</strong> mediante la API de <strong>pey</strong> ($0.00 comisión bancaria), conforme a los lineamientos de interoperabilidad CoDi® y cumplimiento LFPDPPP.
            </p>
            <p>
              <strong>Analítica anónima de usabilidad:</strong> utilizamos Microsoft Clarity con enmascaramiento estricto de campos únicamente para analizar navegación y mejorar la experiencia de la demostración; nunca se capturan números telefónicos, RFC, CLABE ni datos bancarios.
            </p>
          </div>
        ) : mode === 'code' ? (
          <div className="space-y-4 text-xs leading-relaxed text-zinc-600">
            <div className="flex items-center gap-2 text-zinc-900">
              <Code2 className="h-4 w-4 text-yellow-600" />
              <span className="text-[11px] font-bold uppercase tracking-wider">
                Arquitectura técnica · EstacionaYa
              </span>
            </div>
            <h3 className="font-display text-2xl font-bold text-zinc-900">
              Cómo está construido EstacionaYa
            </h3>
            <div className="space-y-2.5">
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
                <p className="font-bold text-zinc-900">1. Cobro CoDi® desde el boleto</p>
                <p className="mt-1">
                  Genera solicitudes reales con <code className="font-mono">POST /codi/pn</code> y{' '}
                  <code className="font-mono">POST /codi/qr</code> vía pey, calculando tarifa sin
                  efectivo ni filas en cajero físico.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
                <p className="font-bold text-zinc-900">2. Webhooks firmados + idempotencia</p>
                <p className="mt-1">
                  Verifica firmas <code className="font-mono">standardwebhooks</code> sobre el{' '}
                  <code className="font-mono">rawBody</code> y registra cada pago en SQLite para
                  evitar doble cobro o doble validación.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
                <p className="font-bold text-zinc-900">3. Control de pluma de salida</p>
                <p className="mt-1">
                  Al confirmarse el pago emite un <strong>QR de Salida</strong> con 15 min de
                  gracia que abre automáticamente la pluma en{' '}
                  <code className="font-mono">POST /api/tickets/:id/validate-exit</code>.
                </p>
              </div>
            </div>
            {githubRepoUrl ? (
              <a
                href={githubRepoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3 text-xs font-bold text-yellow-400 hover:bg-zinc-800"
              >
                Abrir repositorio en GitHub
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <p className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2 text-[11px] text-zinc-500">
                Stack: React 19 + Vite + Tailwind + Express + SQLite (Node 24).
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4 text-xs leading-relaxed text-zinc-600">
            <h3 className="font-display text-2xl font-bold text-zinc-900">
              ¿Cómo funciona EstacionaYa?
            </h3>
            <div className="space-y-3">
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
                <p className="font-bold text-zinc-900">1. El conductor elige su boleto o placa</p>
                <p className="mt-1">
                  Desde su teléfono escanea el QR de su boleto de entrada y ve el monto exacto por
                  su tiempo de estancia, sin hacer fila en la maquinita de la plaza.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
                <p className="font-bold text-zinc-900">2. Paga con CoDi Push o QR ($0 comisión)</p>
                <p className="mt-1">
                  Paga directo desde su app bancaria en segundos sin buscar cambio ni billetes que
                  la máquina rechace.
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
                <p className="font-bold text-zinc-900">3. QR de Salida + Pluma Automática</p>
                <p className="mt-1">
                  Al caer el webhook de pey se activa su pase QR de salida con 15 minutos de gracia
                  y la pluma se levanta automáticamente al salir.
                </p>
              </div>
            </div>
          </div>
        )}
        <div className="mt-5 flex justify-end border-t border-black/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
