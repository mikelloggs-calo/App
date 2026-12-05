import { useId, useMemo, useState, type FormEvent } from 'react';
import { Barra, Cabecera, Icono, Segmentos } from '../../components/comunes.tsx';
import { claveEleccion, eleccionDe, euros, lineaCompra, listaCompra, opcionPorDefecto, type LineaCompra, type Precios } from '../../lib/compra.ts';
import type { Actualizar, Estado, Extra } from '../../lib/estado.ts';
import { textoCantidad } from '../../lib/plan.ts';
import type { PropsPantalla } from '../tipos.ts';
import {
  agruparPorSeccion,
  alternativaFuera,
  cadenaActiva,
  comparativa,
  detalleProducto,
  fechaPrecios,
  idExtra,
  necesidadesSemana,
  nuevaCompra,
  quitarExtrasMarcados,
  resumenSemana,
  textoEnvases,
  type Comparativa,
  type ResumenSemana,
} from './calculos.ts';
import Confirmacion from './Confirmacion.tsx';
import './compra.css';

function Flecha({ abierta }: { abierta: boolean }) {
  return (
    <svg className="cp-flecha" data-abierta={abierta} width={20} height={20} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

const nombreCadena = (precios: Precios | null, id: string) => precios?.cadenas.find((c) => c.id === id)?.nombre ?? id;

export default function CompraPantalla({ estado, actualizar, precios: estadoPrecios, ir }: PropsPantalla) {
  const precios = estadoPrecios.precios;
  const cadena = cadenaActiva(precios, estado.cadena);
  const { perfil, plan } = estado;
  const necesidades = useMemo(() => necesidadesSemana({ perfil, plan }), [perfil, plan]);
  const lineas = useMemo(
    () => listaCompra(precios, cadena, necesidades, estado.elecciones),
    [precios, cadena, necesidades, estado.elecciones],
  );
  const resumen = useMemo(() => resumenSemana(lineas, estado.marcados), [lineas, estado.marcados]);
  const comp = useMemo(() => (precios ? comparativa(precios, cadena, necesidades) : null), [precios, cadena, necesidades]);
  const secciones = useMemo(() => agruparPorSeccion(lineas), [lineas]);
  const [confirmarNueva, setConfirmarNueva] = useState(false);

  const alternar = (id: string) => actualizar((e) => ({ marcados: { ...e.marcados, [id]: !e.marcados[id] } }));
  const hayMarcas = Object.values(estado.marcados).some(Boolean);

  return (
    <>
      <Cabecera ante="Para tu plan de la semana" titulo="Compra" />

      {estadoPrecios.cargando && (
        <div className="tarjeta cargando" role="status">
          <p className="cp-sin-margen">Cargando los precios del día…</p>
        </div>
      )}
      {estadoPrecios.error && (
        <div className="aviso" role="alert">
          <p className="cp-sin-margen">
            <b>No se han podido cargar los precios</b> ({estadoPrecios.error}). La lista funciona igual, pero sin importes.
          </p>
          <button type="button" className="enlace" onClick={() => location.reload()}>
            <Icono nombre="cambiar" tam={18} /> Reintentar
          </button>
        </div>
      )}

      {precios && precios.cadenas.length > 0 && (
        <Segmentos etiqueta="Supermercado" valor={cadena} onCambio={(c) => actualizar({ cadena: c })}
          opciones={precios.cadenas.map((c) => ({ id: c.id, nombre: c.nombre }))} />
      )}
      {precios && (
        <p className="cp-sin-margen suave pequeno cp-fecha">
          Precios del {fechaPrecios(precios.fuente.actualizado, false)}
        </p>
      )}

      {lineas.length === 0 ? (
        <div className="tarjeta">
          <p className="vacio">Tu plan de comidas no tiene recetas esta semana, así que no hay nada que comprar.</p>
          <button type="button" className="boton" onClick={() => ir('comidas')}>Ir al plan de comidas</button>
        </div>
      ) : (
        <>
          <TarjetaResumen resumen={resumen} nombre={nombreCadena(precios, cadena)} conPrecios={!!precios} />
          {precios && comp && (
            <TarjetaComparativa comp={comp} cadena={cadena} total={lineas.length}
              onCadena={(c) => actualizar({ cadena: c })} />
          )}
          {secciones.map((s) => (
            <section key={s.seccion} aria-labelledby={`cp-${s.seccion}`} className="cp-seccion">
              <h2 className="etiqueta" id={`cp-${s.seccion}`}>{s.seccion}</h2>
              <ul className="tarjeta lista cp-lista">
                {s.lineas.map((l) => (
                  <Articulo key={l.id} linea={l} estado={estado} actualizar={actualizar} precios={precios}
                    cadena={cadena} marcado={!!estado.marcados[l.id]} onMarcar={() => alternar(l.id)} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <Extras estado={estado} actualizar={actualizar} onMarcar={alternar} />

      {confirmarNueva ? (
        <Confirmacion texto="¿Empezar una nueva compra? Se desmarcará todo y se borrarán los artículos extra que ya hayas marcado."
          si="Empezar de cero" onNo={() => setConfirmarNueva(false)}
          onSi={() => {
            actualizar((e) => nuevaCompra(e));
            setConfirmarNueva(false);
          }} />
      ) : (
        <button type="button" className="boton borde" disabled={!hayMarcas} onClick={() => setConfirmarNueva(true)}>
          <Icono nombre="cambiar" tam={18} /> Nueva compra
        </button>
      )}

      {precios && <Fuente precios={precios} />}
    </>
  );
}

function TarjetaResumen({ resumen, nombre, conPrecios }: { resumen: ResumenSemana; nombre: string; conPrecios: boolean }) {
  const { comprados, productos } = resumen;
  return (
    <div className="tarjeta acento">
      {conPrecios ? (
        <>
          <p className="cp-sin-margen suave">Total de la semana en {nombre}</p>
          <p className="grande num cp-sin-margen">{euros(resumen.total)}</p>
          <p className="cp-sin-margen">
            Te queda por comprar <b className="num">{euros(resumen.pendiente)}</b>
          </p>
        </>
      ) : (
        <p className="cp-sin-margen h3">Lista de la semana</p>
      )}
      <Barra pct={productos ? (comprados / productos) * 100 : 0} etiqueta="Productos comprados" />
      <p className="cp-sin-margen suave pequeno">
        {comprados} de {productos} productos en el carro
        {conPrecios && resumen.sinPrecio.length > 0 &&
          ` · ${resumen.sinPrecio.length} sin precio en ${nombre} (no suman al total)`}
      </p>
    </div>
  );
}

function TarjetaComparativa({ comp, cadena, total, onCadena }: {
  comp: Comparativa; cadena: string; total: number; onCadena: (c: string) => void;
}) {
  const baratoCompleto = comp.cadenas
    .filter((c) => c.encontrados === total)
    .reduce<string | null>((a, c) => (a == null || c.total < (comp.cadenas.find((x) => x.id === a)?.total ?? Infinity) ? c.id : a), null);
  return (
    <section className="tarjeta" aria-labelledby="cp-comparativa">
      <h2 className="h2" id="cp-comparativa">Comparativa por supermercado</h2>
      <p className="cp-sin-margen suave pequeno">Con el producto más barato de cada tienda para todo el plan de la semana.</p>
      <ul className="cp-cadenas">
        {comp.cadenas.map((c) => (
          <li key={c.id}>
            <button type="button" className="cp-cadena" aria-pressed={c.id === cadena} onClick={() => onCadena(c.id)}>
              <span className="cp-cadena-fila">
                <b>{c.nombre}</b>
                <b className="num">{c.encontrados ? euros(c.total) : '—'}</b>
              </span>
              <span className="cp-cadena-fila suave pequeno">
                <span>
                  {c.encontrados} de {total} productos
                  {c.id === baratoCompleto && <span className="chip acento cp-chip">Lo tiene todo y es la más barata</span>}
                </span>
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

      <div className="caja cp-optima">
        <p className="cp-sin-margen h3">Cesta óptima: <span className="num">{euros(comp.optima.total)}</span></p>
        <p className="cp-sin-margen pequeno">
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
    </section>
  );
}

function Articulo({ linea, estado, actualizar, precios, cadena, marcado, onMarcar }: {
  linea: LineaCompra;
  estado: Estado;
  actualizar: Actualizar;
  precios: Precios | null;
  cadena: string;
  marcado: boolean;
  onMarcar: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const idPanel = useId();
  const p = linea.producto;
  const opciones = precios?.ingredientes[linea.id]?.[cadena] ?? [];
  const porDefecto = precios ? opcionPorDefecto(precios, cadena, linea.id, linea.gramos) : 0;
  const elegida = Math.min(eleccionDe(estado.elecciones, cadena, linea.id) ?? porDefecto, Math.max(0, opciones.length - 1));
  const fuera = precios && !p ? alternativaFuera(precios, linea, cadena) : null;
  const envases = textoEnvases(linea);

  return (
    <li className="cp-linea">
      <div className="cp-fila">
        <button type="button" className="articulo cp-check" aria-pressed={marcado} onClick={onMarcar}>
          <span className="caja-check">{marcado && <Icono nombre="check" tam={16} grosor={3} />}</span>
          <span className="cp-texto">
            <span className="nombre-articulo">{linea.nombre}</span>
            <span className="suave pequeno">{textoCantidad(linea.id, linea.gramos)} para la semana</span>
          </span>
        </button>
        {linea.coste != null && <b className="num cp-coste">{euros(linea.coste)}</b>}
      </div>

      {p && (
        <>
          <button type="button" className="cp-producto" aria-expanded={abierto} aria-controls={idPanel}
            onClick={() => setAbierto((a) => !a)}>
            {p.foto && <img src={p.foto} alt="" width={40} height={40} loading="lazy" className="cp-foto"
              onError={(e) => (e.currentTarget.style.display = 'none')} />}
            <span className="cp-texto">
              <span className="cp-producto-nombre">{p.nombre}</span>
              <span className="suave pequeno">{detalleProducto(p, linea.id)}</span>
              {envases && <span className="suave pequeno">{envases}</span>}
            </span>
            <span className="solo-lector">{abierto ? 'Ocultar alternativas' : 'Ver alternativas'}</span>
            <Flecha abierta={abierto} />
          </button>
          {abierto && (
            <div id={idPanel} className="cp-panel">
              {opciones.length > 1 ? (
                <div role="group" aria-label={`Productos para ${linea.nombre}`} className="cp-opciones">
                  {opciones.map((op, i) => {
                    const l = lineaCompra(precios, cadena, linea.id, linea.gramos, i);
                    return (
                      <button key={i} type="button" className="opcion" aria-pressed={i === elegida}
                        onClick={() => actualizar((e) => ({ elecciones: { ...e.elecciones, [claveEleccion(cadena, linea.id)]: i } }))}>
                        <span className="cp-texto">
                          <b>{op.nombre}</b>
                          <span>{detalleProducto(op, linea.id)}</span>
                          {l.coste != null && <span>Para la semana: {euros(l.coste)}{i === porDefecto ? ' · la opción más barata' : ''}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="cp-sin-margen suave pequeno">No hay más productos equivalentes en {nombreCadena(precios, cadena)}.</p>
              )}
              {p.url && (
                <a className="enlace" href={p.url} target="_blank" rel="noopener noreferrer">
                  <Icono nombre="externo" tam={18} /> Ver en la tienda
                  <span className="solo-lector"> (se abre en otra pestaña)</span>
                </a>
              )}
            </div>
          )}
        </>
      )}

      {precios && !p && (
        <div className="cp-falta pequeno">
          <p className="cp-sin-margen">No lo hemos encontrado en {nombreCadena(precios, cadena)}.</p>
          {fuera?.linea.producto ? (
            <p className="cp-sin-margen suave">
              Más barato en <b>{fuera.nombre}</b>: {fuera.linea.producto.nombre} · {euros(fuera.linea.coste ?? 0)} para la semana.
            </p>
          ) : (
            <p className="cp-sin-margen suave">Tampoco está en las demás tiendas.</p>
          )}
          {fuera?.linea.producto?.url && (
            <a className="enlace" href={fuera.linea.producto.url} target="_blank" rel="noopener noreferrer">
              <Icono nombre="externo" tam={18} /> Ver en {fuera.nombre}
              <span className="solo-lector"> (se abre en otra pestaña)</span>
            </a>
          )}
        </div>
      )}
    </li>
  );
}

function Extras({ estado, actualizar, onMarcar }: { estado: Estado; actualizar: Actualizar; onMarcar: (id: string) => void }) {
  const [texto, setTexto] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const idCampo = useId();
  const marcados = estado.extras.filter((x) => estado.marcados[x.id]).length;

  const anadir = (e: FormEvent) => {
    e.preventDefault();
    const nombre = texto.trim();
    if (!nombre) return;
    const extra: Extra = { id: idExtra(), nombre };
    actualizar((s) => ({ extras: [...s.extras, extra] }));
    setTexto('');
  };
  const borrar = (id: string) =>
    actualizar((s) => {
      const m = { ...s.marcados };
      delete m[id];
      return { extras: s.extras.filter((x) => x.id !== id), marcados: m };
    });

  return (
    <section className="cp-seccion" aria-labelledby="cp-extras">
      <h2 className="etiqueta" id="cp-extras">Otros artículos</h2>
      <div className="tarjeta">
        <form className="cp-anadir" onSubmit={anadir}>
          <label htmlFor={idCampo} className="solo-lector">Añadir un artículo a la lista</label>
          <input id={idCampo} className="entrada" value={texto} onChange={(e) => setTexto(e.target.value)}
            placeholder="Ej.: papel de cocina" autoComplete="off" enterKeyHint="done" maxLength={80} />
          <button type="submit" className="boton" disabled={!texto.trim()}>
            <Icono nombre="mas" tam={18} /> Añadir
          </button>
        </form>
        {estado.extras.length === 0 ? (
          <p className="cp-sin-margen suave pequeno">Apunta aquí lo que necesites además del plan.</p>
        ) : (
          <ul className="lista cp-lista cp-sub">
            {estado.extras.map((x) => (
              <li key={x.id} className="cp-fila">
                <button type="button" className="articulo cp-check" aria-pressed={!!estado.marcados[x.id]} onClick={() => onMarcar(x.id)}>
                  <span className="caja-check">{estado.marcados[x.id] && <Icono nombre="check" tam={16} grosor={3} />}</span>
                  <span className="nombre-articulo">{x.nombre}</span>
                </button>
                <button type="button" className="icono-boton cp-borrar" aria-label={`Borrar ${x.nombre}`} onClick={() => borrar(x.id)}>
                  <Icono nombre="papelera" tam={20} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {marcados > 0 &&
          (confirmar ? (
            <Confirmacion texto={`¿Quitar de la lista ${marcados === 1 ? 'el artículo marcado' : `los ${marcados} artículos marcados`}?`}
              si="Quitar" onNo={() => setConfirmar(false)}
              onSi={() => {
                actualizar((e) => quitarExtrasMarcados(e));
                setConfirmar(false);
              }} />
          ) : (
            <button type="button" className="boton peligro" onClick={() => setConfirmar(true)}>
              <Icono nombre="papelera" tam={18} /> Quitar marcados
            </button>
          ))}
      </div>
    </section>
  );
}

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
