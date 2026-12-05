// Piezas compartidas por las pantallas del menú.
import type { ReactNode } from 'react';
import { Icono } from '../../components/comunes.tsx';
import './menu.css';

// Iconos que no están en components/comunes.tsx (mismo estilo de trazo).
const EXTRA: Record<string, ReactNode> = {
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.5v.01" />
    </>
  ),
  descargar: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  subir: <path d="M12 16V5M7 10l5-5 5 5M5 20h14" />,
  compartir: <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />,
  aviso: <path d="M12 4 2.5 20h19zM12 10v4.5M12 17.5v.01" />,
};

export function IconoMenu({ nombre, tam = 22, grosor = 2 }: { nombre: string; tam?: number; grosor?: number }) {
  if (!(nombre in EXTRA)) return <Icono nombre={nombre} tam={tam} grosor={grosor} />;
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={grosor}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {EXTRA[nombre]}
    </svg>
  );
}

/** Tono del cuadrado del icono de una fila (todos salen de los tokens del tema). */
export type Tono = 'acento' | 'exito' | 'aviso' | 'neutro' | 'peligro';

/** Cuadrado de color con un icono, como en los ajustes de iOS. */
export function IconoFila({ nombre, tono = 'acento' }: { nombre: string; tono?: Tono }) {
  return (
    <span className="menu-icono" data-tono={tono} aria-hidden="true">
      <IconoMenu nombre={nombre} tam={19} />
    </span>
  );
}

/** Contenido de una fila de ajustes: icono, título, detalle y chevron. */
export function ContenidoFila({ icono, tono, titulo, detalle, chevron = true }: {
  icono: string; tono?: Tono; titulo: ReactNode; detalle?: ReactNode; chevron?: boolean;
}) {
  return (
    <>
      <IconoFila nombre={icono} tono={tono} />
      <span className="menu-fila-texto">
        <span className="menu-fila-titulo">{titulo}</span>
        {detalle && <span className="menu-fila-detalle">{detalle}</span>}
      </span>
      {chevron && <span className="menu-chevron" aria-hidden="true"><Icono nombre="adelante" tam={18} grosor={2.25} /></span>}
    </>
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

/** Desplazamiento suave salvo con movimiento reducido. */
export function comportamientoScroll(): ScrollBehavior {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
