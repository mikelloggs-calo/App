import { lazy, Suspense } from 'react';

// La ficha (animación + textos de técnica) se descarga solo cuando se abre por primera vez.
const Ficha = lazy(() => import('./FichaEjercicio.tsx'));

export function VerFicha({ ejercicioId, onCerrar }: { ejercicioId: string; onCerrar: () => void }) {
  return (
    <Suspense fallback={null}>
      <Ficha ejercicioId={ejercicioId} onCerrar={onCerrar} />
    </Suspense>
  );
}
