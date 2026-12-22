import { memo, useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Cabecera, Esqueleto, Icono } from '../../components/comunes.tsx';
import { Modal, TituloHoja, useModal } from '../../components/Hoja.tsx';
import { avisar } from '../../lib/avisos.ts';
import {
  claveEleccion,
  eleccionDe,
  euros,
  lineaCompra,
  listaCompra,
  opcionPorDefecto,
  type LineaCompra,
  type Precios,
} from '../../lib/compra.ts';
import type { Actualizar, Extra } from '../../lib/estado.ts';
import { textoCantidad } from '../../lib/plan.ts';
import type { Destino, PropsPantalla } from '../tipos.ts';
import {
  agruparPorSeccion,
  alternativaFuera,
  cadenaActiva,
  comparativa,
  detalleProducto,
  fechaPrecios,
  hayComparativa,
  idExtra,
  marcadosAlFinal,
  necesidadesSemana,
  nuevaCompra,
  progresoCarro,
  quitarExtrasMarcados,
  resumenSemana,
  textoEnvases,
  type Comparativa,
  type ResumenSemana,
} from './calculos.ts';
import './compra.css';

const nombreCadena = (precios: Precios | null, id: string) => precios?.cadenas.find((c) => c.id === id)?.nombre ?? id;

/** Flecha de desplegar (estática: se hoista fuera de los renders). */
const FLECHA = (
  <svg className="cp-flecha" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** Casilla con fondo que crece y un check que se dibuja (ver .cp-caja en compra.css). */
const CASILLA = (
  <span className="cp-caja" aria-hidden="true">
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={3}
      strokeLinecap="round" strokeLinejoin="round">
      <path className="cp-tic" d="m5 12.5 4.5 4.5L19 7" pathLength={1} />
    </svg>
  </span>
);

/** Foto de un producto de la web del súper: perezosa, sin enviar referer y oculta si falla. */
function Foto({ src }: { src: string }) {
  const [fallo, setFallo] = useState(false);
  if (fallo) return null;
  return (
    <img src={src} alt="" width={38} height={38} className="cp-foto" loading="lazy" decoding="async"
      referrerPolicy="no-referrer" onError={() => setFallo(true)} />
  );
}

function EnlaceExterno({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="enlace" href={href} target="_blank" rel="noopener noreferrer">
      <Icono nombre="externo" tam={18} /> {children}
      <span className="solo-lector"> (se abre en otra pestaña)</span>
    </a>
  );
}

export default function CompraPantalla({ estado, actualizar, precios: estadoPrecios, ir }: PropsPantalla) {
  const precios = estadoPrecios.precios;
  const cargando = estadoPrecios.cargando && !precios;
  const cadena = cadenaActiva(precios, estado.cadena);
  const { perfil, plan, marcados, elecciones, extras } = estado;

  const necesidades = useMemo(() => necesidadesSemana({ perfil, plan }), [perfil, plan]);
  // Marcar un producto solo cambia `marcados`: la lista y la comparativa no se recalculan.
  const lineas = useMemo(() => listaCompra(precios, cadena, necesidades, elecciones), [precios, cadena, necesidades, elecciones]);
  const secciones = useMemo(() => agruparPorSeccion(lineas), [lineas]);
  const resumen = useMemo(() => resumenSemana(lineas, marcados), [lineas, marcados]);
  const varias = hayComparativa(precios);
  const comp = useMemo(
    () => (precios && varias ? comparativa(precios, cadena, necesidades) : null),
    [precios, varias, cadena, necesidades],
  );

  const alternar = useCallback((id: string) => actualizar((e) => ({ marcados: { ...e.marcados, [id]: !e.marcados[id] } })), [actualizar]);
  const elegir = useCallback(
    (id: string, i: number) => actualizar((e) => ({ elecciones: { ...e.elecciones, [claveEleccion(cadena, id)]: i } })),
    [actualizar, cadena],
  );
  const cambiarCadena = useCallback((c: string) => actualizar({ cadena: c }), [actualizar]);
  const [comparando, setComparando] = useState(false);
  const empezarDeCero = () => {
    const antes = { marcados, extras };
    actualizar((e) => nuevaCompra(e));
    avisar('Nueva compra empezada', () => actualizar(antes));
  };
  const hayMarcas = resumen.comprados > 0 || extras.some((x) => marcados[x.id]);

  return (
    <>
      <Cabecera ante="Para tu plan de la semana" titulo="Compra" />

      {estadoPrecios.error && !precios && (
        <div className="aviso cp-aviso" role="alert">
          <p className="cp-sin-margen">
            <b>No se han podido cargar los precios</b> ({estadoPrecios.error}). La lista funciona igual, pero sin importes.
          </p>
          <button type="button" className="enlace" onClick={() => location.reload()}>
            <Icono nombre="cambiar" tam={18} /> Reintentar
          </button>
        </div>
      )}

      {cargando ? (
        <div className="cp-selector-carga" aria-hidden="true">
          <Esqueleto alto={44} ancho="100%" radio={999} />
          <Esqueleto alto={12} ancho={170} />
        </div>
      ) : (
        precios && <SelectorCadena precios={precios} cadena={cadena} onCadena={cambiarCadena} />
      )}

      {lineas.length === 0 ? (
        <div className="tarjeta cp-vacia">
          <p className="vacio">Tu plan de comidas no tiene recetas esta semana, así que no hay nada que comprar.</p>
          <button type="button" className="boton" onClick={() => ir('comidas')}>Ir al plan de comidas</button>
        </div>
      ) : (
        <>
          <TarjetaResumen resumen={resumen} nombre={nombreCadena(precios, cadena)} conPrecios={!!precios} cargando={cargando} />
          {(comp || (cargando && estado.cadenasActivas.length > 1)) && (
            <button type="button" className="tarjeta cp-comparar pulsable" disabled={!comp} onClick={() => setComparando(true)}>
              <span className="cp-comparar-icono" aria-hidden="true"><Icono nombre="tienda" /></span>
              <span className="cp-comparar-texto">
                <b>Comparar supermercados</b>
                {comp
                  ? <small>{textoComparar(comp)}</small>
                  : <Esqueleto alto={12} ancho="70%" />}
              </span>
              <Icono nombre="adelante" tam={20} />
            </button>
          )}
          {precios && !varias && <SoloUnaCadena nombre={nombreCadena(precios, cadena)} ir={ir} />}
          {secciones.map((s) => (
            <SeccionLista key={s.seccion} seccion={s.seccion} lineas={s.lineas} marcados={marcados} elecciones={elecciones}
              precios={precios} cadena={cadena} cargando={cargando} onMarcar={alternar} onElegir={elegir} />
          ))}
        </>
      )}

      <Extras extras={extras} marcados={marcados} actualizar={actualizar} onMarcar={alternar} />

      <button type="button" className="boton borde" disabled={!hayMarcas} onClick={empezarDeCero}>
        <Icono nombre="cambiar" tam={18} /> Nueva compra
      </button>

      {precios && <Fuente precios={precios} />}

      {comparando && comp && (
        <HojaComparativa comp={comp} cadena={cadena} total={lineas.length} onCadena={cambiarCadena} onCerrar={() => setComparando(false)} />
      )}
    </>
  );
}

// ---------------------------------------------------------------- Supermercado

const SelectorCadena = memo(function SelectorCadena({ precios, cadena, onCadena }: {
  precios: Precios; cadena: string; onCadena: (c: string) => void;
}) {
  const fecha = fechaPrecios(precios.fuente.actualizado, false);
  if (precios.cadenas.length <= 1)
    return (
      <p className="cp-sin-margen suave pequeno cp-fecha">
        Precios de <b className="cp-tinta">{nombreCadena(precios, cadena)}</b> del {fecha}
      </p>
    );
  return (
    <div className="cp-selector">
      <div className="cp-cadenas-chips" role="group" aria-label="Supermercado">
        {precios.cadenas.map((c) => (
          <button key={c.id} type="button" className="pulsable" aria-pressed={c.id === cadena} onClick={() => onCadena(c.id)}>
            {c.nombre}
          </button>
        ))}
      </div>
      <p className="cp-sin-margen suave pequeno cp-fecha">Precios del {fecha}</p>
    </div>
  );
});

// ---------------------------------------------------------------- Resumen

const TarjetaResumen = memo(function TarjetaResumen({ resumen, nombre, conPrecios, cargando }: {
  resumen: ResumenSemana; nombre: string; conPrecios: boolean; cargando: boolean;
}) {
  const { comprados, productos } = resumen;
  const pct = progresoCarro(resumen);
  const completo = productos > 0 && comprados === productos;
  return (
    <section className="cp-resumen superficie-acento" aria-label="Resumen de la compra">
      {cargando ? (
        <div className="cp-resumen-cifras cp-resumen-carga" aria-hidden="true">
          <Esqueleto alto={14} ancho="55%" className="cp-esq-claro" />
          <Esqueleto alto={34} ancho={140} className="cp-esq-claro" />
          <Esqueleto alto={14} ancho="40%" className="cp-esq-claro" />
        </div>
      ) : conPrecios ? (
        <div className="cp-resumen-cifras">
          <p className="cp-sin-margen cp-resumen-ante">{completo ? 'Todo en el carro' : 'Te queda por comprar'}</p>
          <p className="cp-sin-margen cp-resumen-total num">{euros(resumen.pendiente)}</p>
          <p className="cp-sin-margen cp-resumen-ante">
            de <span className="num">{euros(resumen.total)}</span> en {nombre}
          </p>
        </div>
      ) : (
        <div className="cp-resumen-cifras">
          <p className="cp-sin-margen cp-resumen-ante">{completo ? 'Todo en el carro' : 'Te queda por comprar'}</p>
          <p className="cp-sin-margen cp-resumen-total num">
            {productos - comprados} {productos - comprados === 1 ? 'producto' : 'productos'}
          </p>
        </div>
      )}
      <div className="cp-barra" role="progressbar" aria-label="Productos en el carro" aria-valuemin={0}
        aria-valuemax={productos} aria-valuenow={comprados} aria-valuetext={`${comprados} de ${productos}`}>
        <span style={{ transform: `scaleX(${pct})` }} />
      </div>
      <p className="cp-sin-margen cp-resumen-pie">
        <span className="num">{comprados} de {productos}</span> en el carro
        {conPrecios && resumen.sinPrecio.length > 0 &&
          ` · ${resumen.sinPrecio.length} sin precio, no ${resumen.sinPrecio.length === 1 ? 'suma' : 'suman'}`}
      </p>
      {cargando && <span className="solo-lector" role="status">Cargando los precios del día</span>}
    </section>
  );
});

// ---------------------------------------------------------------- Comparativa

/** Lo que se gana comparando, en una línea. */
function textoComparar(comp: Comparativa): string {
  const a = comp.ahorro?.importe ?? 0;
  return a >= 0.01 ? `Repartiéndola ahorras ${euros(a)}` : 'La tienda elegida ya es la más barata';
}

function SoloUnaCadena({ nombre, ir }: { nombre: string; ir: (d: Destino) => void }) {
  return (
    <section className="tarjeta cp-comp" aria-labelledby="cp-comparar">
      <h2 className="h2" id="cp-comparar">Compara supermercados</h2>
      <p className="cp-sin-margen suave cp-parrafo">
        Ahora solo tienes activado {nombre}. Activa otro en Ajustes para ver dónde sale más barata la semana y la cesta
        óptima repartida entre tiendas.
      </p>
      <button type="button" className="boton secundario pulsable" onClick={() => ir('ajustes')}>
        <Icono nombre="ajustes" tam={18} /> Elegir supermercados
      </button>
    </section>
  );
}

function HojaComparativa({ comp, cadena, total, onCadena, onCerrar }: {
  comp: Comparativa; cadena: string; total: number; onCadena: (c: string) => void; onCerrar: () => void;
}) {
  const control = useModal(onCerrar);
  const idTitulo = useId();
  const { baratoCompleto, maximo } = useMemo(() => {
    let barato: { id: string; total: number } | null = null;
    let max = 0;
    for (const c of comp.cadenas) {
      if (c.total > max) max = c.total;
      if (c.encontrados === total && (!barato || c.total < barato.total)) barato = c;
    }
    return { baratoCompleto: barato?.id ?? null, maximo: max };
  }, [comp, total]);

  return (
    <Modal control={control} aria-labelledby={idTitulo}>
      <div className="hoja-cabecera">
        <TituloHoja id={idTitulo} onCerrar={() => control.cerrar()}>Comparar supermercados</TituloHoja>
        <p className="cp-sin-margen suave cp-parrafo">
          Toda la semana con el producto más barato. Toca una tienda para usar sus precios.
        </p>
      </div>
      <div className="hoja-cuerpo cp-comp-cuerpo">
      <div className="cp-optima">
        <p className="cp-sin-margen cp-optima-titulo">
          <span>Cesta óptima</span>
          <b className="num">{euros(comp.optima.total)}</b>
        </p>
        <p className="cp-sin-margen pequeno suave">
          Comprando cada cosa donde sale más barata
          {comp.optima.sinPrecio > 0 && ` (${comp.optima.sinPrecio} sin precio en ninguna tienda)`}.
        </p>
        {comp.ahorro && (
          <p className="cp-sin-margen pequeno">
            {comp.ahorro.importe >= 0.01 ? (
              <>Frente a comprarlo todo en la tienda elegida ahorras <b className="num">{euros(comp.ahorro.importe)}</b> en los {comp.ahorro.productos} productos que tiene.</>
            ) : (
              <>En los {comp.ahorro.productos} productos que tiene, la tienda elegida ya es la más barata.</>
            )}
          </p>
        )}
        <ul className="cp-reparto">
          {comp.optima.reparto.map((r) => (
            <li key={r.nombre} className="fila pequeno">
              <span>{r.nombre} · {r.productos} {r.productos === 1 ? 'producto' : 'productos'}</span>
              <b className="num">{euros(r.total)}</b>
            </li>
          ))}
        </ul>
      </div>

      <ul className="cp-cadenas">
        {comp.cadenas.map((c) => (
          <li key={c.id}>
            <button type="button" className="cp-cadena pulsable" aria-pressed={c.id === cadena} onClick={() => onCadena(c.id)}>
              <span className="cp-cadena-fila">
                <b>{c.nombre}</b>
                <b className="num">{c.encontrados ? euros(c.total) : '—'}</b>
              </span>
              <span className="cp-cadena-barra" aria-hidden="true">
                <span style={{ transform: `scaleX(${maximo ? c.total / maximo : 0})` }} />
              </span>
              <span className="cp-cadena-fila suave pequeno">
                <span>
                  {c.encontrados} de {total} productos
                </span>
                {c.id === baratoCompleto && <span className="chip acento cp-chip">La más barata con todo</span>}
              </span>
              {c.faltan.length > 0 && (
                <span className="suave pequeno cp-faltan">
                  Falta: {c.faltan.length > 6 ? `${c.faltan.slice(0, 6).join(', ')} y ${c.faltan.length - 6} más` : c.faltan.join(', ')}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- Lista por secciones

/**
 * Animación FLIP al reordenar: antes de que React mueva los nodos se guarda su posición y,
 * tras el cambio, cada uno sale desde donde estaba (solo transform).
 */
function useReordenAnimado(claves: string) {
  const nodos = useRef(new Map<string, HTMLElement>());
  const previas = useRef<Map<string, number> | null>(null);
  const ultima = useRef(claves);
  if (ultima.current !== claves) {
    ultima.current = claves;
    // Posición visual actual (incluye una animación anterior a medias: así se puede interrumpir).
    previas.current = new Map([...nodos.current].map(([k, el]) => [k, el.getBoundingClientRect().top]));
  }
  useLayoutEffect(() => {
    const antes = previas.current;
    previas.current = null;
    if (!antes || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = [...nodos.current];
    for (const [, el] of els) {
      el.style.transition = 'none';
      el.style.transform = '';
    }
    const movidos: HTMLElement[] = [];
    for (const [k, el] of els) {
      const y = antes.get(k);
      const d = y == null ? 0 : y - el.getBoundingClientRect().top;
      if (Math.abs(d) < 1) continue;
      el.style.transform = `translateY(${d}px)`;
      movidos.push(el);
    }
    if (movidos.length) void movidos[0].offsetHeight; // fija la posición de partida antes de animar
    for (const [, el] of els) {
      el.style.transition = '';
      el.style.transform = '';
    }
  }, [claves]);
  return nodos.current;
}

const SeccionLista = memo(function SeccionLista({ seccion, lineas, marcados, elecciones, precios, cadena, cargando, onMarcar, onElegir }: {
  seccion: string;
  lineas: LineaCompra[];
  marcados: Record<string, boolean>;
  elecciones: Record<string, number>;
  precios: Precios | null;
  cadena: string;
  cargando: boolean;
  onMarcar: (id: string) => void;
  onElegir: (id: string, i: number) => void;
}) {
  const id = useId();
  const orden = useMemo(() => marcadosAlFinal(lineas, marcados), [lineas, marcados]);
  const nodos = useReordenAnimado(useMemo(() => orden.map((l) => l.id).join('|'), [orden]));
  const hechos = useMemo(() => lineas.filter((l) => marcados[l.id]).length, [lineas, marcados]);
  return (
    <section aria-labelledby={id} className="cp-seccion">
      <h2 className="etiqueta cp-etiqueta" id={id}>
        <span>{seccion}</span>
        <span className="num cp-contador">{hechos}/{lineas.length}</span>
      </h2>
      <ul className="tarjeta cp-lista">
        {orden.map((l) => (
          <li key={l.id} className="cp-linea" data-marcado={!!marcados[l.id]}
            ref={(el) => {
              if (el) nodos.set(l.id, el);
              return () => void nodos.delete(l.id);
            }}>
            <Articulo linea={l} marcado={!!marcados[l.id]} eleccion={eleccionDe(elecciones, cadena, l.id)}
              precios={precios} cadena={cadena} cargando={cargando} onMarcar={onMarcar} onElegir={onElegir} />
          </li>
        ))}
      </ul>
    </section>
  );
});

const Articulo = memo(function Articulo({ linea, marcado, eleccion, precios, cadena, cargando, onMarcar, onElegir }: {
  linea: LineaCompra;
  marcado: boolean;
  eleccion: number | undefined;
  precios: Precios | null;
  cadena: string;
  cargando: boolean;
  onMarcar: (id: string) => void;
  onElegir: (id: string, i: number) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  // El panel se monta la primera vez que se abre y se queda para poder animar el cierre.
  const [montado, setMontado] = useState(false);
  const idPanel = useId();
  const p = linea.producto;
  const fuera = useMemo(() => (precios && !p ? alternativaFuera(precios, linea, cadena) : null), [precios, p, linea, cadena]);
  const envases = textoEnvases(linea);

  return (
    <>
      <div className="cp-fila">
        <button type="button" className="cp-check" aria-pressed={marcado} onClick={() => onMarcar(linea.id)}>
          {CASILLA}
          <span className="cp-texto">
            <span className="cp-nombre">{linea.nombre}</span>
            <span className="suave pequeno">{textoCantidad(linea.id, linea.gramos)} para la semana</span>
          </span>
        </button>
        {cargando ? (
          <Esqueleto alto={18} ancho={56} />
        ) : (
          linea.coste != null && <b className="num cp-coste">{euros(linea.coste)}</b>
        )}
      </div>

      {cargando && (
        <div className="cp-sangria cp-producto-carga" aria-hidden="true">
          <Esqueleto alto={14} ancho="62%" />
          <Esqueleto alto={12} ancho="44%" />
        </div>
      )}

      {p && (
        <>
          <button type="button" className="cp-producto cp-sangria" aria-expanded={abierto} aria-controls={idPanel}
            onClick={() => {
              setMontado(true);
              setAbierto((a) => !a);
            }}>
            {p.foto && <Foto key={p.foto} src={p.foto} />}
            <span className="cp-texto">
              <span className="cp-producto-nombre">{p.nombre}</span>
              <span className="suave pequeno">{envases ?? detalleProducto(p, linea.id)}</span>
            </span>
            <span className="solo-lector">{abierto ? 'Ocultar alternativas' : 'Ver alternativas'}</span>
            {FLECHA}
          </button>
          <div id={idPanel} className="cp-desplegable cp-sangria" data-abierto={abierto} inert={!abierto}>
            <div className="cp-desplegable-dentro">
              {montado && precios && (
                <Alternativas linea={linea} precios={precios} cadena={cadena} eleccion={eleccion} onElegir={onElegir} />
              )}
            </div>
          </div>
        </>
      )}

      {precios && !p && (
        <div className="cp-falta cp-sangria pequeno">
          <p className="cp-sin-margen">No lo hemos encontrado en {nombreCadena(precios, cadena)}.</p>
          {fuera?.linea.producto ? (
            <p className="cp-sin-margen">
              Más barato en <b>{fuera.nombre}</b>: {fuera.linea.producto.nombre} · <span className="num">{euros(fuera.linea.coste ?? 0)}</span> para la semana.
            </p>
          ) : (
            <p className="cp-sin-margen">
              {precios.cadenas.length > 1 ? 'Tampoco está en las demás tiendas.' : 'Activa más supermercados en Ajustes para buscarlo en otras tiendas.'}
            </p>
          )}
          {fuera?.linea.producto?.url && <EnlaceExterno href={fuera.linea.producto.url}>Ver en {fuera.nombre}</EnlaceExterno>}
        </div>
      )}
    </>
  );
});

function Alternativas({ linea, precios, cadena, eleccion, onElegir }: {
  linea: LineaCompra; precios: Precios; cadena: string; eleccion: number | undefined; onElegir: (id: string, i: number) => void;
}) {
  const opciones = precios.ingredientes[linea.id]?.[cadena] ?? [];
  const porDefecto = opcionPorDefecto(precios, cadena, linea.id, linea.gramos);
  const elegida = Math.min(eleccion ?? porDefecto, Math.max(0, opciones.length - 1));
  const costes = useMemo(
    () => opciones.map((_, i) => lineaCompra(precios, cadena, linea.id, linea.gramos, i).coste),
    [opciones, precios, cadena, linea.id, linea.gramos],
  );
  const url = linea.producto?.url;
  return (
    <div className="cp-panel">
      {opciones.length > 1 ? (
        <div role="group" aria-label={`Productos para ${linea.nombre}`} className="cp-opciones">
          {opciones.map((op, i) => (
            <button key={i} type="button" className="opcion cp-opcion" aria-pressed={i === elegida} onClick={() => onElegir(linea.id, i)}>
              <span className="cp-texto">
                <b>{op.nombre}</b>
                <span>{detalleProducto(op, linea.id)}</span>
                {costes[i] != null && (
                  <span>
                    Para la semana: <span className="num">{euros(costes[i]!)}</span>
                    {i === porDefecto ? ' · la opción más barata' : ''}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="cp-sin-margen suave pequeno">No hay más productos equivalentes en {nombreCadena(precios, cadena)}.</p>
      )}
      {url && <EnlaceExterno href={url}>Ver en la tienda</EnlaceExterno>}
    </div>
  );
}

// ---------------------------------------------------------------- Extras

const Extras = memo(function Extras({ extras, marcados, actualizar, onMarcar }: {
  extras: Extra[]; marcados: Record<string, boolean>; actualizar: Actualizar; onMarcar: (id: string) => void;
}) {
  const [texto, setTexto] = useState('');
  const idCampo = useId();
  const idTitulo = useId();
  const marcadosExtra = extras.filter((x) => marcados[x.id]).length;

  const anadir = (e: FormEvent) => {
    e.preventDefault();
    const nombre = texto.trim();
    if (!nombre) return;
    const extra: Extra = { id: idExtra(), nombre };
    actualizar((s) => ({ extras: [...s.extras, extra] }));
    setTexto('');
  };
  const deshacer = () => actualizar({ extras, marcados });
  const borrar = ({ id, nombre }: Extra) => {
    actualizar((s) => {
      const m = { ...s.marcados };
      delete m[id];
      return { extras: s.extras.filter((x) => x.id !== id), marcados: m };
    });
    avisar(`«${nombre.length > 28 ? `${nombre.slice(0, 27)}…` : nombre}» quitado`, deshacer);
  };

  return (
    <section className="cp-seccion" aria-labelledby={idTitulo}>
      <h2 className="etiqueta cp-etiqueta" id={idTitulo}>Otros artículos</h2>
      <div className="tarjeta">
        <form className="cp-anadir" onSubmit={anadir}>
          <label htmlFor={idCampo} className="solo-lector">Añadir un artículo a la lista</label>
          <input id={idCampo} className="entrada" value={texto} onChange={(e) => setTexto(e.target.value)}
            placeholder="Ej.: papel de cocina" autoComplete="off" enterKeyHint="done" maxLength={80} />
          <button type="submit" className="boton pulsable" disabled={!texto.trim()}>
            <Icono nombre="mas" tam={18} /> Añadir
          </button>
        </form>
        {extras.length === 0 ? (
          <p className="cp-sin-margen suave pequeno">Apunta aquí lo que necesites además del plan.</p>
        ) : (
          <ul className="cp-lista cp-sub">
            {extras.map((x) => (
              <li key={x.id} className="cp-linea cp-fila" data-marcado={!!marcados[x.id]}>
                <button type="button" className="cp-check" aria-pressed={!!marcados[x.id]} onClick={() => onMarcar(x.id)}>
                  {CASILLA}
                  <span className="cp-texto">
                    <span className="cp-nombre">{x.nombre}</span>
                  </span>
                </button>
                <button type="button" className="icono-boton cp-borrar" aria-label={`Borrar ${x.nombre}`} onClick={() => borrar(x)}>
                  <Icono nombre="papelera" tam={20} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {marcadosExtra > 0 && (
          <button type="button" className="boton peligro" onClick={() => {
            actualizar((e) => quitarExtrasMarcados(e));
            avisar(marcadosExtra === 1 ? 'Artículo quitado' : `${marcadosExtra} artículos quitados`, deshacer);
          }}>
            <Icono nombre="papelera" tam={18} /> Quitar marcados
          </button>
        )}
      </div>
    </section>
  );
});

function Fuente({ precios }: { precios: Precios }) {
  const atrasadas = precios.cadenas.filter((c) => !c.fresco).map((c) => c.nombre);
  return (
    <p className="pequeno suave cp-fuente">
      Precios de las webs de cada supermercado, actualizados el {fechaPrecios(precios.fuente.actualizado)}. Fuente:{' '}
      <a href={precios.fuente.url} target="_blank" rel="noopener noreferrer">
        {precios.fuente.nombre}<span className="solo-lector"> (se abre en otra pestaña)</span>
      </a>
      . Pueden variar en tienda y según el código postal.
      {atrasadas.length > 0 && ` Los de ${atrasadas.join(', ')} no se han podido actualizar hoy.`}
    </p>
  );
}
