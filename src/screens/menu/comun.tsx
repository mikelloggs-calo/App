// Piezas compartidas por las pantallas del menú.
import type { ReactNode } from 'react';
import { Icono } from '../../components/comunes.tsx';
import './menu.css';

// Iconos que aún no están en components/comunes.tsx (mismo estilo de trazo).
const EXTRA: Record<string, ReactNode> = {
  derecha: <path d="m9 6 6 6-6 6" />,
  abajo: <path d="m6 9 6 6 6-6" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.5v.01" />
    </>
  ),
  descargar: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  subir: <path d="M12 16V5M7 10l5-5 5 5M5 20h14" />,
  compartir: <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />,
  tienda: <path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6" />,
  escudo: <path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z" />,
};

export function IconoMenu({ nombre, tam = 22 }: { nombre: string; tam?: number }) {
  if (!(nombre in EXTRA)) return <Icono nombre={nombre} tam={tam} />;
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {EXTRA[nombre]}
    </svg>
  );
}

/** Botón "atrás" + título de una página a pantalla completa. */
export function CabeceraPagina({ titulo, ante, onAtras, textoAtras = 'Menú' }: {
  titulo: string; ante?: ReactNode; onAtras: () => void; textoAtras?: string;
}) {
  return (
    <div className="menu-cabecera">
      <button type="button" className="enlace menu-atras" onClick={onAtras}>
        <Icono nombre="atras" />
        {textoAtras}
      </button>
      {ante && <p className="antetitulo">{ante}</p>}
      <h1 className="titulo">{titulo}</h1>
    </div>
  );
}
