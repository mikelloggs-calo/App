// Ajustes: tema de color y supermercados (solo se descargan los precios de los activos).
import { useState, type ReactNode } from 'react';
import { Esqueleto, Icono, Segmentos } from '../../components/comunes.tsx';
import { CADENAS_DISPONIBLES, entero, type Tema } from '../../lib/estado.ts';
import type { PropsPantalla } from '../tipos.ts';
import { alternarCadena, elegirPrincipal, puedeDesactivar, tamanoDescarga, textoTamano } from './logica.ts';
import './ajustes.css';

const TEMAS: { id: Tema; nombre: string }[] = [
  { id: 'sistema', nombre: 'Sistema' },
  { id: 'claro', nombre: 'Claro' },
  { id: 'oscuro', nombre: 'Oscuro' },
];

const EXPLICA_TEMA: Record<Tema, string> = {
  sistema: 'Cambia solo entre claro y oscuro según el ajuste del iPhone.',
  claro: 'Siempre en claro, aunque el iPhone esté en modo oscuro.',
  oscuro: 'Siempre en oscuro, aunque el iPhone esté en modo claro.',
};

const nombreDe = (id: string) => CADENAS_DISPONIBLES.find((c) => c.id === id)?.nombre ?? id;

export default function AjustesPantalla({ estado, actualizar, precios, volver }: PropsPantalla) {
  const [aviso, setAviso] = useState('');
  const indice = precios.indice ?? null;
  const activas = estado.cadenasActivas;
  const descarga = indice ? tamanoDescarga(indice, activas) : null;

  const alternar = (id: string) => {
    const cambio = alternarCadena(estado, id);
    if (!cambio) return;
    actualizar((e) => alternarCadena(e, id) ?? {});
    const activa = !activas.includes(id);
    setAviso(
      cambio.cadena
        ? `${nombreDe(id)} desactivado. Ahora el principal es ${nombreDe(cambio.cadena)}.`
        : `${nombreDe(id)} ${activa ? 'activado' : 'desactivado'}.`,
    );
  };

  const elegir = (id: string) => actualizar((e) => elegirPrincipal(e, id) ?? {});

  return (
    <>
      <header className="aj-cabecera">
        <button type="button" className="enlace aj-atras" onClick={volver}>
          <Icono nombre="atras" />
          Menú
        </button>
        <h1 className="titulo">Ajustes</h1>
      </header>

      <section className="aj-grupo" aria-labelledby="aj-tema">
        <h2 id="aj-tema" className="aj-grupo-titulo">Apariencia</h2>
        <div className="tarjeta">
          <Segmentos etiqueta="Tema" valor={estado.tema} opciones={TEMAS} onCambio={(tema) => actualizar({ tema })} />
          <p className="pequeno suave aj-nota">{EXPLICA_TEMA[estado.tema]}</p>
        </div>
      </section>

      <section className="aj-grupo" aria-labelledby="aj-super">
        <h2 id="aj-super" className="aj-grupo-titulo">Supermercados</h2>
        <div className="tarjeta aj-super">
          <p className="aj-intro">
            Solo se descargan los precios de los supermercados activos: la app pesa menos y abre antes.
          </p>
          <ul className="aj-lista">
            {CADENAS_DISPONIBLES.map((c) => (
              <FilaCadena
                key={c.id}
                id={c.id}
                nombre={c.nombre}
                activa={activas.includes(c.id)}
                principal={estado.cadena === c.id}
                bloqueada={!puedeDesactivar(estado, c.id)}
                detalle={<Detalle id={c.id} precios={precios} />}
                onAlternar={() => alternar(c.id)}
              />
            ))}
          </ul>
          {activas.length === 1 && (
            <p className="pequeno suave aj-nota" id="aj-minimo">Tiene que quedar al menos un supermercado activo.</p>
          )}
          <div className="aj-descarga">
            <div className="fila">
              <span className="pequeno">Descarga con tu selección</span>
              {descarga ? (
                <b className="num aj-peso">{textoTamano(descarga.activas)}</b>
              ) : precios.cargando ? (
                <Esqueleto alto={14} ancho={52} radio={6} />
              ) : (
                <span className="pequeno suave">—</span>
              )}
            </div>
            <div className="aj-medidor" aria-hidden="true">
              <span style={{ transform: `scaleX(${descarga && descarga.total ? descarga.activas / descarga.total : 0})` }} />
            </div>
            {descarga && (
              <p className="pequeno suave aj-nota">
                De {textoTamano(descarga.total)} con todos. Se guarda en el iPhone para usarla sin conexión.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="aj-grupo" aria-labelledby="aj-principal">
        <h2 id="aj-principal" className="aj-grupo-titulo">Supermercado principal</h2>
        <div className="tarjeta">
          <p className="pequeno suave aj-nota">El que usan la lista de la compra y el coste de las comidas.</p>
          <div className="aj-principales" role="group" aria-labelledby="aj-principal">
            {CADENAS_DISPONIBLES.filter((c) => activas.includes(c.id)).map((c) => (
              <button key={c.id} type="button" className="aj-opcion" aria-pressed={estado.cadena === c.id} onClick={() => elegir(c.id)}>
                <span className="aj-radio" aria-hidden="true" />
                {c.nombre}
              </button>
            ))}
          </div>
        </div>
      </section>

      {indice && indice.fuente.actualizado && (
        <p className="pequeno suave aj-pie">
          Precios del {fecha(indice.fuente.actualizado)}, de {indice.fuente.nombre}.
        </p>
      )}

      <p className="solo-lector" role="status" aria-live="polite">{aviso}</p>
    </>
  );
}

function fecha(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
}

function FilaCadena({ id, nombre, activa, principal, bloqueada, detalle, onAlternar }: {
  id: string;
  nombre: string;
  activa: boolean;
  principal: boolean;
  bloqueada: boolean;
  detalle: ReactNode;
  onAlternar: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        role="switch"
        className="aj-fila"
        aria-checked={activa}
        aria-disabled={bloqueada || undefined}
        aria-describedby={`aj-det-${id}${bloqueada ? ' aj-minimo' : ''}`}
        onClick={onAlternar}
      >
        <span className="aj-fila-texto">
          <span className="aj-nombre">
            {nombre}
            {principal && <span className="aj-marca">Principal</span>}
          </span>
          <span className="aj-detalle" id={`aj-det-${id}`}>{detalle}</span>
        </span>
        <span className="aj-interruptor" aria-hidden="true">
          <span />
        </span>
      </button>
    </li>
  );
}

function Detalle({ id, precios }: { id: string; precios: PropsPantalla['precios'] }) {
  const indice = precios.indice;
  if (!indice) {
    return precios.cargando ? <Esqueleto alto={11} ancho={132} radio={5} className="aj-esqueleto" /> : <>Sin datos de precios ahora</>;
  }
  const c = indice.cadenas.find((x) => x.id === id);
  if (!c) return <>Hoy no hay precios de este supermercado</>;
  if (precios.fallidas?.includes(id)) return <span className="aj-error">No se han podido descargar sus precios</span>;
  const base = `${entero(c.productos)} productos, ${textoTamano(c.gzip || c.bytes)}`;
  if (precios.pendientes?.includes(id)) return <>{base}. Descargando…</>;
  return <>{base}</>;
}
