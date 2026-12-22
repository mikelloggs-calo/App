import type { CSSProperties, ReactNode } from 'react';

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
  adelante: <path d="m9 6 6 6-6 6" />,
  arriba: <path d="m6 15 6-6 6 6" />,
  abajo: <path d="m6 9 6 6 6-6" />,
  menos: <path d="M5 12h14" />,
  pausa: <path d="M8 5v14M16 5v14" />,
  calentar: <path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.1 2-5.2 3.6-7 .4 1.8 1.3 3 2.6 3.6C11.6 8 13 5.3 15.6 3c-.2 2.7.9 4.6 2 6.3.8 1.3 1.4 2.6 1.4 4.6 0 4.2-3 7.1-7 7.1zM12 21c-1.7 0-2.8-1.2-2.8-2.8 0-1.8 1.4-2.8 2.8-4.4 1.4 1.6 2.8 2.6 2.8 4.4 0 1.6-1.1 2.8-2.8 2.8z" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.5v.5" />
    </>
  ),
  sube: <path d="m3 17 6-6 4 4 8-8M15 7h6v6" />,
  baja: <path d="m3 7 6 6 4-4 8 8M15 17h6v-6" />,
  ajustes: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
  sol: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  luna: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />,
  grafica: <path d="M4 4v15a1 1 0 0 0 1 1h15M8 15l3.5-4 3 2.5L20 7" />,
  tienda: <path d="M4 10v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9M3 9.5 4.6 4.7A1 1 0 0 1 5.5 4h13a1 1 0 0 1 .9.7L21 9.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5" />,
  escudo: (
    <>
      <path d="M12 3 5 5.8V11c0 4.6 3 8.4 7 10 4-1.6 7-5.4 7-10V5.8z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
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
      <span style={{ width: '100%', transform: `translateX(${v - 100}%)` }} />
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

/** Cabecera de una página: botón de atrás con el nombre de la pestaña a la que vuelve, y título. */
export function CabeceraPagina({ titulo, ante, atras, onAtras }: {
  titulo: ReactNode; ante?: ReactNode; atras: string; onAtras: () => void;
}) {
  return (
    <header className="cabecera-pagina">
      <button type="button" className="enlace cabecera-atras" onClick={onAtras}>
        <Icono nombre="atras" />
        <span className="solo-lector">Volver a </span>{atras}
      </button>
      {ante && <p className="antetitulo">{ante}</p>}
      <h1 className="titulo">{titulo}</h1>
    </header>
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
    <div className="segmentos" role="group" aria-label={etiqueta}
      style={{ '--n': opciones.length, '--i': opciones.findIndex((o) => o.id === valor) } as CSSProperties}>
      {opciones.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === valor} onClick={() => onCambio(o.id)}>{o.nombre}</button>
      ))}
    </div>
  );
}

/** Medida CSS: los números son píxeles. */
const medida = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v);

/** Bloque de carga con brillo animado. Decorativo: los lectores de pantalla lo ignoran. */
export function Esqueleto({ alto, ancho, radio, className }: {
  alto?: number | string; ancho?: number | string; radio?: number | string; className?: string;
}) {
  const style: CSSProperties = { height: medida(alto), width: medida(ancho), borderRadius: medida(radio) };
  return <span className={className ? `esqueleto ${className}` : 'esqueleto'} style={style} aria-hidden="true" />;
}

const ANCHOS = ['92%', '74%', '84%', '58%', '68%'];

/** Tarjeta de carga genérica: un título y unas líneas de texto. */
export function EsqueletoTarjeta({ lineas = 3 }: { lineas?: number }) {
  return (
    <div className="tarjeta esqueleto-tarjeta" role="status">
      <span className="solo-lector">Cargando…</span>
      <Esqueleto alto={18} ancho="45%" radio={6} />
      {Array.from({ length: lineas }, (_, i) => (
        <Esqueleto key={i} alto={12} ancho={ANCHOS[i % ANCHOS.length]} radio={6} />
      ))}
    </div>
  );
}

/** Pantalla de carga: cabecera y un par de tarjetas (respaldo de las pantallas perezosas). */
export function EsqueletoPantalla() {
  return (
    <div className="esqueleto-pantalla" role="status">
      <span className="solo-lector">Cargando…</span>
      <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 2 }}>
        <Esqueleto alto={14} ancho={96} radio={6} />
        <Esqueleto alto={32} ancho="58%" radio={8} />
      </div>
      <div className="tarjeta esqueleto-tarjeta" aria-hidden="true">
        <Esqueleto alto={18} ancho="40%" radio={6} />
        <Esqueleto alto={12} ancho="88%" radio={6} />
        <Esqueleto alto={12} ancho="70%" radio={6} />
        <Esqueleto alto={48} radio={14} />
      </div>
      <div className="tarjeta esqueleto-tarjeta" aria-hidden="true">
        <Esqueleto alto={18} ancho="52%" radio={6} />
        <Esqueleto alto={12} ancho="80%" radio={6} />
        <Esqueleto alto={12} ancho="64%" radio={6} />
      </div>
    </div>
  );
}
