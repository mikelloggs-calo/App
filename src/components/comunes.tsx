import type { ReactNode } from 'react';

const RUTAS: Record<string, ReactNode> = {
  hoy: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  entreno: <path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12" />,
  progreso: <path d="M3 20h18M6 16v-4M11 16V7M16 16v-6M20 16V4" />,
  comidas: <path d="M5 3v5a2 2 0 0 0 4 0V3M7 10v11M17 21V3c-2 1.5-3 4-3 7h3" />,
  compra: (
    <>
      <circle cx="9" cy="20" r="1.5" />
      <circle cx="18" cy="20" r="1.5" />
      <path d="M2 3h3l2.6 12.2a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L21 7H6" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  persona: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  mas: <path d="M12 5v14M5 12h14" />,
  cambiar: <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5" />,
  reloj: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  papelera: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3" />,
  atras: <path d="m15 6-6 6 6 6" />,
  editar: <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />,
  externo: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  play: <path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor" />,
};

export function Icono({ nombre, tam = 22, grosor = 2 }: { nombre: keyof typeof RUTAS | string; tam?: number; grosor?: number }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={grosor}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {RUTAS[nombre]}
    </svg>
  );
}

export function Barra({ pct, etiqueta }: { pct: number; etiqueta?: string }) {
  const v = Math.max(0, Math.min(100, pct));
  return (
    <div className="barra" role={etiqueta ? 'progressbar' : undefined} aria-label={etiqueta}
      aria-valuenow={etiqueta ? Math.round(v) : undefined} aria-valuemin={etiqueta ? 0 : undefined} aria-valuemax={etiqueta ? 100 : undefined}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

export function Cabecera({ ante, titulo, accion }: { ante?: ReactNode; titulo: ReactNode; accion?: ReactNode }) {
  return (
    <div className="fila" style={{ alignItems: 'flex-end' }}>
      <div style={{ minWidth: 0 }}>
        {ante && <p className="antetitulo">{ante}</p>}
        <h1 className="titulo">{titulo}</h1>
      </div>
      {accion}
    </div>
  );
}

export function SelectorDias({ dia, onDia, lunes, letras }: { dia: number; onDia: (d: number) => void; lunes: Date; letras: string[] }) {
  return (
    <div className="dias" role="group" aria-label="Día de la semana">
      {letras.map((l, i) => {
        const f = new Date(lunes);
        f.setDate(lunes.getDate() + i);
        return (
          <button key={i} type="button" className="dia" aria-pressed={i === dia} onClick={() => onDia(i)}
            aria-label={f.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' })}>
            <small>{l}</small>
            <b>{f.getDate()}</b>
          </button>
        );
      })}
    </div>
  );
}

export function Segmentos<T extends string>({ valor, opciones, onCambio, etiqueta }: {
  valor: T; opciones: { id: T; nombre: string }[]; onCambio: (v: T) => void; etiqueta: string;
}) {
  return (
    <div className="segmentos" role="group" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === valor} onClick={() => onCambio(o.id)}>{o.nombre}</button>
      ))}
    </div>
  );
}
