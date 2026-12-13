import { Banknote, CheckCircle2, Clock, Code2, Cpu, Gauge, QrCode, ShieldCheck } from 'lucide-react';

interface ProjectStorySectionProps {
  githubRepoUrl?: string;
  onOpenCodeModal: () => void;
}

export function ProjectStorySection({ githubRepoUrl, onOpenCodeModal }: ProjectStorySectionProps) {
  return (
    <section className="space-y-6 pt-4">
      <details className="group rounded-3xl border border-black/10 bg-white/85 px-6 py-4 shadow-2xs">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-neutral-600 select-none">
          <span>Historia, arquitectura y próximos pasos del proyecto</span>
          <span className="rounded-full bg-neutral-100 px-3 py-1 text-[11px] font-bold text-neutral-700 group-open:hidden">Ver detalles</span>
          <span className="hidden rounded-full bg-neutral-100 px-3 py-1 text-[11px] font-bold text-neutral-700 group-open:inline">Ocultar</span>
        </summary>
        <div className="mt-6 space-y-10">
      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-yellow-400">
          ¿Por qué nace EstacionaYa?
        </span>
        <h2 className="mt-3 font-display text-2xl font-bold text-zinc-900 sm:text-3xl">
          Adiós a las filas frente a la maquinita que no acepta billetes de $200.
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-600">
          Miles de conductores en plazas, hospitales y pensiones pierden tiempo buscando monedas o
          esperando en el cajero automático. Con <strong>EstacionaYa + CoDi® vía pey</strong>,
          pagas tu boleto caminando hacia el coche a $0 comisión y sales directo por la pluma.
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
            <Banknote className="h-5 w-5 text-zinc-800" />
            <h3 className="mt-2.5 text-sm font-bold text-zinc-900">
              Cajeros atorados con efectivo
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600">
              Mantener máquinas físicas de monedas y billetes cuesta miles de pesos al mes y falla
              en horas pico de salida.
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
            <Clock className="h-5 w-5 text-yellow-600" />
            <h3 className="mt-2.5 text-sm font-bold text-zinc-900">
              Filas y cuellos de botella
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600">
              Un solo cajero lento detiene a decenas de personas antes de subir a su vehículo o
              bloquea la caseta de salida.
            </p>
          </div>

          <div className="rounded-2xl border border-green-200 bg-green-50/60 p-4">
            <CheckCircle2 className="h-5 w-5 text-green-700" />
            <h3 className="mt-2.5 text-sm font-bold text-zinc-900">
              QR CoDi® + 15 min para salir
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600">
              Pagas desde el celular sin comisiones bancarias y el lector de la pluma abre en
              automático al escanear tu pase.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              <Gauge className="h-3.5 w-3.5 text-yellow-600" />
              Próximas actualizaciones
            </span>
            <h3 className="mt-1 font-display text-xl font-bold text-zinc-900">
              Integración completa para plazas comerciales y pensiones
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3.5 py-1.5 text-xs font-bold text-green-800">
              <span className="h-2 w-2 rounded-full bg-green-600" />
              Hoy en vivo: Cobro CoDi® real + QR de salida + Pluma en tiempo real
            </span>
            {githubRepoUrl ? (
              <a
                href={githubRepoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-bold text-yellow-400 hover:bg-zinc-800"
              >
                <Code2 className="h-3.5 w-3.5" />
                Ver el código
              </a>
            ) : (
              <button
                type="button"
                onClick={onOpenCodeModal}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-bold text-yellow-400 hover:bg-zinc-800"
              >
                <Code2 className="h-3.5 w-3.5" />
                Ver el código
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-900">
              <Cpu className="h-4 w-4 text-yellow-600" />
              Lectura de placas LPR
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              Cámara automática en barrera que abre al instante cuando la placa ya está pagada sin
              bajar la ventana.
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-900">
              <QrCode className="h-4 w-4 text-yellow-600" />
              Cortesías de tiendas y cine
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              Escaneo de sello digital en restaurantes y cines para descontar las primeras 2 horas
              antes del pago CoDi.
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-900">
              <ShieldCheck className="h-4 w-4 text-yellow-600" />
              Pensiones mensuales automáticas
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              Cobro mensual CoDi Push para locatarios y vecinos con acceso libre las 24 horas.
            </p>
          </div>
        </div>
      </div>
        </div>
      </details>
    </section>
  );
}
