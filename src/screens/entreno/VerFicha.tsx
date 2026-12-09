import { lazy, Suspense } from 'react';
import type { Sesion } from '../../lib/entreno.ts';

// La ficha y el calentamiento (animaciones + textos) se descargan solo al abrirlos por primera vez.
const Ficha = lazy(() => import('./FichaEjercicio.tsx'));
const Hoja = lazy(() => import('./HojaCalentamiento.tsx'));

export function VerFicha({ ejercicioId, onCerrar }: { ejercicioId: string; onCerrar: () => void }) {
  return (
    <Suspense fallback={null}>
      <Ficha ejercicioId={ejercicioId} onCerrar={onCerrar} />
    </Suspense>
  );
}

export function VerCalentamiento(p: { ejercicioIds: string[]; kg?: number | null; historial: Sesion[]; onCerrar: () => void }) {
  return (
    <Suspense fallback={null}>
      <Hoja {...p} />
    </Suspense>
  );
}
