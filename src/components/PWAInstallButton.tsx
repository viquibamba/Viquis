import { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <div className="rounded-2xl bg-[#161619] border border-[#26262B] p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Smartphone className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">Instalar Viquis en Chrome</div>
            <div className="text-xs text-[#8E8E93] mt-0.5">
              {isInstallable
                ? 'Agrégala a tu inicio o escritorio como app.'
                : 'Ábrela directo desde Chrome o tu pantalla de inicio.'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowGuide((prev) => !prev);
            }
          }}
          className="h-9 px-3.5 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1.5 hover:bg-[#E5E5EA] transition-colors shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          {isInstallable ? 'Instalar' : 'Cómo'}
        </button>
      </div>

      {showGuide && (
        <div className="rounded-xl bg-[#111114] border border-[#26262C] px-3 py-2.5 text-xs text-[#D4D4D8] leading-relaxed">
          {isIOS ? (
            <>
              En Safari toca <strong>Compartir</strong> y elige{' '}
              <strong>Agregar a pantalla de inicio</strong>.
            </>
          ) : (
            <>
              Primero publica la app con el botón <strong>Publicar</strong>, ábrela en Chrome y
              toca el icono de instalar en la barra o el menú <strong>⋮ → Instalar app</strong>.
            </>
          )}
        </div>
      )}
    </div>
  );
}
