import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Code2, HelpCircle, Menu, Play, Plus, RotateCcw, ShieldCheck } from 'lucide-react';

interface CompactMenuProps {
  isDemoPesoMode: boolean;
  onToggleDemoPeso: () => void;
  peyMode?: string;
  videoUrl: string;
  githubRepoUrl?: string;
  onAddVehicle?: () => void;
  onReset?: () => void;
  resetting?: boolean;
  onOpenHowTo: () => void;
  onOpenCode: () => void;
  onOpenPrivacy: () => void;
}

export function CompactMenu({
  isDemoPesoMode,
  onToggleDemoPeso,
  peyMode,
  videoUrl,
  githubRepoUrl,
  onAddVehicle,
  onReset,
  resetting,
  onOpenHowTo,
  onOpenCode,
  onOpenPrivacy,
}: CompactMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-600 bg-zinc-800 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-zinc-700"
      >
        <Menu className="h-3.5 w-3.5 text-[#F59E0B]" />
        <span>Menú</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 origin-top-right rounded-xl border-2 border-[#111315] bg-white p-2 text-[#111315] shadow-2xl">
          <button
            type="button"
            onClick={onToggleDemoPeso}
            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold hover:bg-zinc-100"
          >
            <span className="flex flex-col text-left leading-tight">
              <span>Modo Jurado ($0.01 MXN)</span>
              <span className="text-[10px] font-normal opacity-70">QR/Push real sin registro</span>
            </span>
            <span
              className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${
                isDemoPesoMode ? 'bg-amber-100 text-amber-900' : 'bg-zinc-100 text-zinc-600'
              }`}
            >
              {isDemoPesoMode ? 'Activo' : 'Monto real'}
            </span>
          </button>

          {peyMode && (
            <div className="flex items-center justify-between rounded-lg px-3 py-1.5 text-[11px] text-zinc-500">
              <span>Red CoDi® / pey</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#111315]">
                <span className={`h-1.5 w-1.5 rounded-full ${peyMode === 'production' ? 'bg-green-600' : 'bg-amber-500'}`} />
                {peyMode === 'production' ? 'Producción en vivo' : 'Sandbox'}
              </span>
            </div>
          )}

          {(onAddVehicle || onReset) && <div className="my-1.5 border-t border-zinc-200" />}

          {onAddVehicle && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddVehicle();
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-zinc-100"
            >
              <Plus className="h-3.5 w-3.5 text-[#D97706]" />
              <span>Registrar entrada de auto</span>
            </button>
          )}

          {onReset && (
            <button
              type="button"
              disabled={resetting}
              onClick={() => {
                setOpen(false);
                onReset();
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-zinc-100 disabled:opacity-50"
            >
              <RotateCcw className={`h-3.5 w-3.5 text-zinc-600 ${resetting ? 'animate-spin' : ''}`} />
              <span>Reiniciar estacionamiento</span>
            </button>
          )}

          <div className="my-1.5 border-t border-zinc-200" />

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenHowTo();
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-zinc-100"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#D97706]" />
            <span>Cómo funciona</span>
          </button>

          <a
            href={videoUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium hover:bg-zinc-100"
          >
            <Play className="h-3.5 w-3.5 text-[#D97706]" />
            <span>Video Demo (YouTube)</span>
          </a>

          {githubRepoUrl ? (
            <a
              href={githubRepoUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium hover:bg-zinc-100"
            >
              <Code2 className="h-3.5 w-3.5 text-[#D97706]" />
              <span>Ver el código</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenCode();
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-zinc-100"
            >
              <Code2 className="h-3.5 w-3.5 text-[#D97706]" />
              <span>Ver el código</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenPrivacy();
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-zinc-100"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#D97706]" />
            <span>Aviso de Privacidad</span>
          </button>
        </div>
      )}
    </div>
  );
}
