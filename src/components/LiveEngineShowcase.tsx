import { useState } from 'react';
import { Activity, ArrowRight, ShieldCheck, Sparkles, Zap } from 'lucide-react';

export function LiveEngineShowcase() {
  const [volume, setVolume] = useState<number>(180);
  const [ticket, setTicket] = useState<number>(55);

  const monthlyGross = volume * ticket * 30;
  const monthlySavings = Math.round(monthlyGross * 0.0406);
  const annualSavings = monthlySavings * 12;

  return (
    <section id="motor-codi" className="mt-10">
      <div className="overflow-hidden rounded-2xl border-2 border-[#111315] bg-[#E7E9ED] p-6 text-[#111315] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-300 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#111315] bg-white px-3 py-1 font-mono text-[11px] font-bold">
              <span className="h-2 w-2 rounded-full bg-green-600" />
              Red CoDi® Banxico / SPEI 24/7
            </span>
            <span className="rounded-md border border-zinc-300 bg-white/70 px-3 py-1 text-[11px] font-semibold text-zinc-700">
              Estacionamientos &amp; Plazas
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-zinc-700">
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3.5 w-3.5 text-[#D97706]" /> Apertura &lt; 3 seg
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-green-700" /> HMAC-SHA256
            </span>
          </div>
        </div>

        <div className="mt-6">
          <p className="mb-3 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#B45309]">
            <Activity className="h-3.5 w-3.5" />
            Motor CoDi® Estacionamientos
          </p>
          <div className="grid items-center gap-3 md:grid-cols-7">
            <div className="rounded-xl border border-zinc-300 bg-white p-3.5">
              <div className="font-mono text-[10px] font-bold uppercase text-[#D97706]">1. Boleto</div>
              <div className="mt-1 text-xs font-bold">Placa / QR</div>
              <div className="mt-0.5 text-[11px] text-zinc-500">Tarifa exacta</div>
            </div>
            <div className="hidden items-center px-1 md:flex">
              <div className="flow-track w-full"><div className="flow-dot" /></div>
            </div>
            <div className="rounded-xl border border-zinc-300 bg-white p-3.5">
              <div className="font-mono text-[10px] font-bold uppercase text-[#D97706]">2. API pey</div>
              <div className="mt-1 text-xs font-bold">Cobro CoDi®</div>
              <div className="mt-0.5 text-[11px] text-zinc-500">Sin cajero físico</div>
            </div>
            <div className="hidden items-center px-1 md:flex">
              <div className="flow-track w-full"><div className="flow-dot" style={{ animationDelay: '0.7s' }} /></div>
            </div>
            <div className="rounded-xl border border-zinc-300 bg-white p-3.5">
              <div className="font-mono text-[10px] font-bold uppercase text-[#D97706]">3. Banxico</div>
              <div className="mt-1 text-xs font-bold">SPEI $0.00</div>
              <div className="mt-0.5 text-[11px] text-zinc-500">Sin efectivo</div>
            </div>
            <div className="hidden items-center px-1 md:flex">
              <div className="flow-track w-full"><div className="flow-dot" style={{ animationDelay: '1.4s' }} /></div>
            </div>
            <div className="rounded-xl border-2 border-green-600 bg-green-50 p-3.5">
              <div className="font-mono text-[10px] font-bold uppercase text-green-700">4. Salida</div>
              <div className="mt-1 text-xs font-bold">Pluma abierta ✓</div>
              <div className="mt-0.5 text-[11px] text-green-800">15 min tolerancia</div>
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-5 rounded-xl border border-zinc-300 bg-white p-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#B45309]">
              <Sparkles className="h-3.5 w-3.5" />
              Simulador de ahorro vs cajeros y terminal bancaria (4.06% IVA incl.)
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs text-zinc-600">
                <span className="flex justify-between">
                  <span>Boletos al día</span>
                  <strong className="font-mono text-[#111315]">{volume}</strong>
                </span>
                <input
                  type="range"
                  min={30}
                  max={500}
                  step={10}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="mt-2 w-full cursor-pointer accent-[#F59E0B]"
                />
              </label>
              <label className="block text-xs text-zinc-600">
                <span className="flex justify-between">
                  <span>Tarifa promedio</span>
                  <strong className="font-mono text-[#111315]">${ticket.toLocaleString('es-MX')}</strong>
                </span>
                <input
                  type="range"
                  min={25}
                  max={250}
                  step={5}
                  value={ticket}
                  onChange={(e) => setTicket(Number(e.target.value))}
                  className="mt-2 w-full cursor-pointer accent-[#F59E0B]"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-zinc-300 bg-[#F2F3F5] p-4 lg:col-span-5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-600">Ahorro mensual</span>
              <span className="font-mono text-2xl font-bold text-green-700">
                ${monthlySavings.toLocaleString('es-MX')} MXN
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2 text-xs">
              <span className="text-zinc-600">Ahorro anual proyectado</span>
              <span className="inline-flex items-center gap-1 font-mono font-bold text-[#111315]">
                <ArrowRight className="h-3 w-3 text-[#D97706]" />
                ${annualSavings.toLocaleString('es-MX')} MXN/año
              </span>
            </div>
            <div className="mt-3 space-y-1.5 text-[10px] text-zinc-600">
              <div className="flex items-center gap-2">
                <span className="w-20">CoDi® pey</span>
                <div className="h-2 flex-1 rounded-full bg-green-100">
                  <div className="h-2 w-2 rounded-full bg-green-600" />
                </div>
                <span className="font-mono font-bold text-green-700">$0.00</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-20">Tarjeta 4.06%</span>
                <div className="h-2 flex-1 rounded-full bg-rose-100">
                  <div className="h-2 w-full rounded-full bg-rose-500/80" />
                </div>
                <span className="font-mono font-bold text-rose-600">-${monthlySavings.toLocaleString('es-MX')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
