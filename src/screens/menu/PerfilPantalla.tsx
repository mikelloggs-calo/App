import { useEffect, useId, useRef, useState } from 'react';
import { CabeceraPagina, Icono, Segmentos } from '../../components/comunes.tsx';
import { MOMENTOS } from '../../data/recetas.ts';
import { ESTILOS, RACIONES_MAX, RACIONES_MIN, type Estilo } from '../../lib/nutricion.ts';
import { generarPlan } from '../../lib/plan.ts';
import type { PropsPantalla } from '../tipos.ts';
import { comportamientoScroll } from './comun.tsx';
import {
  alternarEvitar, borradorAPerfil, cambiaPlan, CLAVE_BORRADOR, hayCambios, ingredientesPorSeccion, leerBorrador,
  limitarRaciones, momentosSinRecetas, perfilABorrador, textoMarcados, type Borrador,
} from './formulario.ts';

function leerBorradorGuardado(): Borrador | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE_BORRADOR);
    return crudo ? leerBorrador(JSON.parse(crudo)) : null;
  } catch {
    return null;
  }
}

function guardarBorrador(b: Borrador | null) {
  try {
    if (b) sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(b));
    else sessionStorage.removeItem(CLAVE_BORRADOR);
  } catch {
    // Sin almacenamiento: el borrador solo vive mientras la pantalla está abierta.
  }
}

const GRUPOS = ingredientesPorSeccion();
const NOMBRE_MOMENTO = Object.fromEntries(MOMENTOS.map((m) => [m.id, m.nombre.toLowerCase()]));

export default function PerfilPantalla({ estado, actualizar, volver, atras }: PropsPantalla) {
  const guardado = estado.perfil;
  const [inicio] = useState(() => {
    const b = leerBorradorGuardado();
    if (b && hayCambios(b, guardado)) return { borrador: b, recuperado: true };
    return { borrador: perfilABorrador(guardado), recuperado: false };
  });
  const [b, setB] = useState<Borrador>(inicio.borrador);
  const [recuperado, setRecuperado] = useState(inicio.recuperado);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const refConfirmar = useRef<HTMLDivElement>(null);
  const [direccion, setDireccion] = useState<'sube' | 'baja' | null>(null);

  const cambios = hayCambios(b, guardado);
  const perfil = borradorAPerfil(b);
  const nuevoPlan = cambiaPlan(guardado, perfil);
  const sinRecetas = momentosSinRecetas(b.estilo, b.comidasDia, b.evitar);

  useEffect(() => {
    guardarBorrador(cambios ? b : null);
  }, [b, cambios]);

  useEffect(() => {
    if (confirmarSalida) {
      refConfirmar.current?.scrollIntoView({ block: 'center', behavior: comportamientoScroll() });
      refConfirmar.current?.focus();
    }
  }, [confirmarSalida]);

  const cambiar = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setB((x) => ({ ...x, [k]: v }));

  function guardar() {
    actualizar((e) => ({
      perfil,
      perfilConfigurado: true,
      ...(cambiaPlan(e.perfil, perfil) ? { plan: generarPlan(perfil.estilo, perfil.comidasDia, 0, perfil.evitar) } : {}),
    }));
    guardarBorrador(null);
    volver();
  }

  function salir() {
    if (cambios) setConfirmarSalida(true);
    else volver();
  }

  function descartar() {
    guardarBorrador(null);
    volver();
  }

  const raciones = b.raciones;
  const mostrarGuardar = cambios || !estado.perfilConfigurado;

  function pasoRaciones(d: 1 | -1) {
    setDireccion(d === 1 ? 'sube' : 'baja');
    cambiar('raciones', limitarRaciones(raciones + d));
  }

  function deshacer() {
    setB(perfilABorrador(guardado));
    setRecuperado(false);
  }

  return (
    <>
      <CabeceraPagina titulo="Mis preferencias" ante={estado.perfilConfigurado ? 'Comidas y compra' : 'Primeros pasos'} atras={atras} onAtras={salir} />

      {recuperado && (
        <div className="aviso fila aparecer" role="status">
          <span>Hemos recuperado los cambios que no llegaste a guardar.</span>
          <button type="button" className="enlace" onClick={deshacer}>Descartar</button>
        </div>
      )}

      {confirmarSalida && (
        <div className="tarjeta menu-confirmar aparecer" ref={refConfirmar} tabIndex={-1} role="alertdialog"
          aria-labelledby="perfil-salir-titulo" aria-describedby="perfil-salir-texto">
          <p className="h3" id="perfil-salir-titulo">Tienes cambios sin guardar</p>
          <p className="suave" id="perfil-salir-texto">¿Quieres guardarlos antes de salir?</p>
          <div className="menu-acciones">
            <button type="button" className="boton bloque pulsable" onClick={guardar}>Guardar y salir</button>
            <button type="button" className="boton secundario bloque pulsable" onClick={() => setConfirmarSalida(false)}>Seguir editando</button>
            <button type="button" className="boton peligro bloque" onClick={descartar}>Salir sin guardar</button>
          </div>
        </div>
      )}

      {!estado.perfilConfigurado && !recuperado && (
        <p className="suave menu-parrafo">
          Cuéntanos cómo comes y para cuántas personas cocinas: con esto preparamos un plan de comidas variado y la lista de la compra.
        </p>
      )}

      <form className="perfil-form" noValidate onSubmit={(ev) => { ev.preventDefault(); guardar(); }}>
        <section className="tarjeta" aria-labelledby="perfil-sobre-ti">
          <h2 className="h2" id="perfil-sobre-ti">Sobre ti</h2>
          <div className="perfil-campo">
            <label htmlFor="perfil-nombre">Nombre <span className="suave">(opcional)</span></label>
            <input id="perfil-nombre" className="entrada" type="text" autoComplete="given-name" enterKeyHint="done"
              maxLength={40} value={b.nombre} onChange={(ev) => cambiar('nombre', ev.target.value)} />
            <p className="perfil-ayuda">Solo para saludarte en la pantalla de inicio.</p>
          </div>
        </section>

        <section className="tarjeta">
          <Opciones<Estilo> titulo="Estilo de alimentación" valor={b.estilo} onCambio={(v) => cambiar('estilo', v)}
            opciones={Object.entries(ESTILOS).map(([id, e]) => ({ id: id as Estilo, nombre: e.nombre, detalle: e.descripcion }))} />
        </section>

        <section className="tarjeta" aria-labelledby="perfil-organizacion">
          <h2 className="h2" id="perfil-organizacion">Organización</h2>
          <div className="perfil-campo">
            <span className="perfil-etiqueta" aria-hidden="true">Comidas al día</span>
            <Segmentos<'3' | '4'> etiqueta="Comidas al día" valor={String(b.comidasDia) as '3' | '4'}
              onCambio={(v) => cambiar('comidasDia', v === '3' ? 3 : 4)}
              opciones={[{ id: '3', nombre: '3 comidas' }, { id: '4', nombre: '4 comidas' }]} />
            <p className="perfil-ayuda">
              {b.comidasDia === 4 ? 'Desayuno, comida, merienda y cena.' : 'Desayuno, comida y cena.'}
            </p>
          </div>
          <div className="perfil-campo">
            <span className="perfil-etiqueta" id="perfil-raciones">Personas que comen</span>
            <div className="perfil-contador" role="group" aria-labelledby="perfil-raciones">
              <button type="button" className="perfil-paso pulsable" aria-label="Una persona menos"
                disabled={raciones <= RACIONES_MIN} onClick={() => pasoRaciones(-1)}>
                <Icono nombre="menos" />
              </button>
              <output className="perfil-valor" aria-live="polite" aria-atomic="true">
                <span className="perfil-numero-caja">
                  <span key={raciones} className="perfil-numero num" data-direccion={direccion ?? undefined}>{raciones}</span>
                </span>
                <span className="perfil-unidad">{raciones === 1 ? 'persona' : 'personas'}</span>
              </output>
              <button type="button" className="perfil-paso pulsable" aria-label="Una persona más"
                disabled={raciones >= RACIONES_MAX} onClick={() => pasoRaciones(1)}>
                <Icono nombre="mas" />
              </button>
            </div>
            <p className="perfil-ayuda">Las cantidades de la lista de la compra se multiplican por este número.</p>
          </div>
        </section>

        <section className="tarjeta" aria-labelledby="perfil-evitar">
          <h2 className="h2" id="perfil-evitar">Alimentos que prefieres evitar</h2>
          <p className="perfil-ayuda perfil-ayuda-larga">
            Toca lo que no quieras en tu plan: no se usarán recetas que lo lleven. Si tienes alguna alergia o intolerancia, revisa
            siempre también las etiquetas de los productos.
          </p>
          <div className="fila perfil-marcados">
            <span className={`chip num${b.evitar.length ? ' acento' : ''}`} aria-live="polite">{textoMarcados(b.evitar.length)}</span>
            <button type="button" className="enlace" onClick={() => cambiar('evitar', [])} disabled={b.evitar.length === 0}
              data-oculto={b.evitar.length === 0 || undefined}>
              Desmarcar todos
            </button>
          </div>
          {GRUPOS.map((g) => (
            <fieldset key={g.seccion} className="perfil-grupo">
              <legend>{g.seccion}</legend>
              <div className="perfil-chips">
                {g.ingredientes.map((i) => {
                  const marcado = b.evitar.includes(i.id);
                  return (
                    <label key={i.id} className="perfil-chip" data-marcado={marcado || undefined}>
                      <input type="checkbox" className="solo-lector" checked={marcado}
                        onChange={() => cambiar('evitar', alternarEvitar(b.evitar, i.id))} />
                      <span className="perfil-chip-marca" aria-hidden="true">
                        <span className="perfil-chip-mas"><Icono nombre="mas" tam={14} grosor={2.5} /></span>
                        <span className="perfil-chip-check"><Icono nombre="check" tam={14} grosor={3} /></span>
                      </span>
                      {i.nombre}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {sinRecetas.length > 0 && (
            <p className="aviso aparecer" role="status" style={{ margin: 0 }}>
              Con estas preferencias no queda ninguna receta para {lista(sinRecetas.map((m) => NOMBRE_MOMENTO[m]))}. Desmarca algún
              alimento o cambia el estilo para que el plan quede completo.
            </p>
          )}
        </section>

        <div className="perfil-guardar" data-visible={mostrarGuardar || undefined} inert={!mostrarGuardar}>
          <div className="perfil-guardar-panel">
            <p className="perfil-guardar-nota" aria-live="polite">
              {!cambios ? 'Puedes guardar las opciones tal como están.'
                : nuevoPlan ? 'Al guardar se creará un plan de comidas nuevo.' : 'Tienes cambios sin guardar.'}
            </p>
            <div className="perfil-guardar-botones">
              {cambios && estado.perfilConfigurado && (
                <button type="button" className="boton secundario pulsable" onClick={deshacer}>Deshacer</button>
              )}
              <button type="submit" className="boton pulsable">
                <Icono nombre="check" />
                {estado.perfilConfigurado ? 'Guardar cambios' : 'Guardar preferencias'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </>
  );
}

function lista(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;
}

function Opciones<T extends string>({ titulo, valor, opciones, onCambio }: {
  titulo: string; valor: T; opciones: { id: T; nombre: string; detalle: string }[]; onCambio: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="perfil-campo">
      <h2 className="h2" id={id}>{titulo}</h2>
      <div className="perfil-opciones" role="group" aria-labelledby={id}>
        {opciones.map((o) => (
          <button key={o.id} type="button" className="perfil-opcion pulsable" aria-pressed={o.id === valor} onClick={() => onCambio(o.id)}>
            <span className="perfil-marca" aria-hidden="true"><Icono nombre="check" tam={13} grosor={3.25} /></span>
            <span className="perfil-texto-opcion">
              <b>{o.nombre}</b>
              <span>{o.detalle}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
