import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { Barra, Cabecera, Esqueleto, Icono } from '../../components/comunes.tsx';
import { euros } from '../../lib/compra.ts';
import { estadisticas, nuevaSesion, type Sesion } from '../../lib/entreno.ts';
import { pesosParaEmpezar } from '../../lib/sugerencias.ts';
import { entero, hoyIndice, reloj, useReloj, type Estado } from '../../lib/estado.ts';
import { MOMENTOS } from '../../data/recetas.ts';
import { EJERCICIOS_POR_ID, type Rutina } from '../../data/ejercicios.ts';
import type { PropsPantalla } from '../tipos.ts';
import {
  DIAS_RECORDS, cifrasEntreno, comidasHoy, cuandoProximo, duracion, entrenadoHoy, fechaLarga, fechaRelativa, nombrePerfil,
  proximoEntreno, resumenCompra, rutinaDelDia, saludo, semanaEntreno, siguienteEjercicio, ultimoEntreno, type EstadoDia,
} from './resumen.ts';
import './hoy.css';

const NOMBRE_MOMENTO = Object.fromEntries(MOMENTOS.map((m) => [m.id, m.nombre]));

type Ir = PropsPantalla['ir'];
/** Índice de la entrada escalonada (`.aparecer-escalonado`). */
const paso = (i: number) => ({ '--i': i }) as CSSProperties;
const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

export default function HoyPantalla({ estado, actualizar, precios, ir }: PropsPantalla) {
  const hoy = hoyIndice();
  const nombre = nombrePerfil(estado.perfil);
  let i = 0;

  return (
    <div className="hoy aparecer-escalonado">
      <div style={paso(i++)}>
        <Cabecera
          ante={fechaLarga(new Date())}
          titulo={saludo(nombre)}
          accion={
            <button type="button" className="icono-boton hoy-ajustes" aria-label="Ajustes" onClick={() => ir('ajustes')}>
              <Icono nombre="ajustes" />
            </button>
          }
        />
      </div>

      {!estado.perfilConfigurado && <Bienvenida ir={ir} estilo={paso(i++)} />}
      <EntrenoHoy estado={estado} hoy={hoy} actualizar={actualizar} ir={ir} estilo={paso(i++)} />
      <TuSemana estado={estado} ir={ir} estilo={paso(i++)} />
      <ComidasHoy estado={estado} hoy={hoy} precios={precios} ir={ir} estilo={paso(i++)} />
      <CompraResumen estado={estado} precios={precios} ir={ir} estilo={paso(i++)} />
      <UltimoEntreno historial={estado.historial} ir={ir} estilo={paso(i++)} />
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Enlace "Ver …" de la esquina de una tarjeta. */
function Ver({ texto, etiqueta, icono = 'adelante', onClick }: { texto: string; etiqueta: string; icono?: string; onClick: () => void }) {
  return (
    <button type="button" className="enlace hoy-ver" aria-label={etiqueta} onClick={onClick}>
      {texto}
      <Icono nombre={icono} tam={18} />
    </button>
  );
}

function Tarjeta({ id, titulo, accion, estilo, className = '', ocupado, children }: {
  id: string; titulo: ReactNode; accion?: ReactNode; estilo: CSSProperties; className?: string; ocupado?: boolean; children: ReactNode;
}) {
  return (
    <section className={`tarjeta hoy-tarjeta ${className}`} style={estilo} aria-labelledby={id} aria-busy={ocupado || undefined}>
      <div className="hoy-cabeza">
        <h2 className="h2" id={id}>{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

function Bienvenida({ ir, estilo }: { ir: Ir; estilo: CSSProperties }) {
  return (
    <section className="tarjeta hoy-bienvenida" style={estilo} aria-labelledby="hoy-bienvenida">
      <h2 className="h2" id="hoy-bienvenida">Te damos la bienvenida</h2>
      <p className="hoy-texto">
        Cuéntanos cómo comes, para cuántas personas cocinas, qué prefieres evitar y dónde compras, y preparamos tu plan
        de comidas y tu lista de la compra.
      </p>
      <div className="hoy-botones">
        <button type="button" className="boton" onClick={() => ir('perfil')}>Configurar preferencias</button>
        <button type="button" className="boton secundario" onClick={() => ir('ajustes')}>Tema y supermercados</button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Entreno de hoy: la tarjeta principal.

const resumenRutina = (r: Rutina) => {
  const series = r.ejercicios.reduce((a, e) => a + e.series, 0);
  const n = r.ejercicios.length;
  return `${n} ${plural(n, 'ejercicio', 'ejercicios')}, ${series} series`;
};

function EntrenoHoy({ estado, hoy, actualizar, ir, estilo }: {
  estado: Estado; hoy: number; actualizar: PropsPantalla['actualizar']; ir: Ir; estilo: CSSProperties;
}) {
  const rutina = rutinaDelDia(estado, hoy);
  const empezar = (r: Rutina | null) => {
    // Si ya hay una sesión (otra pestaña, doble toque), no la pisamos.
    actualizar((e) => (e.sesion ? {} : { sesion: nuevaSesion(r, e.historial, Date.now(), pesosParaEmpezar(e)), descansoFin: null }));
    ir('entreno');
  };

  if (estado.sesion) return <SesionEnCurso sesion={estado.sesion} ir={ir} estilo={estilo} />;

  const hecho = entrenadoHoy(estado.historial);
  if (rutina && !hecho)
    return (
      <section className="tarjeta hoy-hero superficie-acento" style={estilo} aria-labelledby="hoy-entreno">
        <p className="hoy-ante">Entreno de hoy</p>
        <h2 className="hoy-rutina" id="hoy-entreno">{rutina.nombre}</h2>
        <p className="hoy-meta">{resumenRutina(rutina)}</p>
        {rutina.ejercicios.length > 0 && <ListaEjercicios rutina={rutina} />}
        <button type="button" className="boton bloque hoy-cta" onClick={() => empezar(rutina)}>
          <Icono nombre="play" tam={18} /> Empezar entreno
        </button>
      </section>
    );

  const proximo = proximoEntreno(estado, hoy);
  const textoProximo = proximo && (
    <>Lo próximo: <b className="hoy-tinta">{proximo.rutina.nombre}</b>, {cuandoProximo(proximo.enDias, proximo.dia)}.</>
  );
  return (
    <section className="tarjeta hoy-tarjeta hoy-reposo" style={estilo} aria-labelledby="hoy-entreno">
      <div className="hoy-reposo-cabeza">
        <span className={`hoy-sello${hecho ? ' hecho' : ''}`} aria-hidden="true">
          <Icono nombre={hecho ? 'check' : 'luna'} tam={22} grosor={hecho ? 2.6 : 2} />
        </span>
        <div>
          <p className="hoy-ante suave">Entreno de hoy</p>
          <h2 className="h2" id="hoy-entreno">{hecho ? 'Hecho, buen trabajo' : 'Hoy toca descanso'}</h2>
        </div>
      </div>
      <p className="hoy-texto suave">
        {hecho ? 'Descansar también es parte del entreno. ' : 'Recuperar también cuenta. '}
        {textoProximo ?? (hecho ? '' : 'No tienes entrenos planificados esta semana.')}
      </p>
      <div className="hoy-botones">
        {!hecho && !proximo && (
          <button type="button" className="boton" onClick={() => ir('rutinas')}>Planificar semana</button>
        )}
        <button type="button" className="boton secundario" onClick={() => empezar(null)}>
          <Icono nombre="mas" tam={18} /> Entreno libre
        </button>
      </div>
    </section>
  );
}

/** Cronómetro aislado: solo él se vuelve a pintar cada segundo. */
function Cronometro({ inicio }: { inicio: number }) {
  const ahora = useReloj(true);
  return (
    <span className="hoy-reloj num" role="timer" aria-label={`Tiempo: ${duracion(ahora - inicio)}`}>
      {reloj((ahora - inicio) / 1000)}
    </span>
  );
}

function SesionEnCurso({ sesion, ir, estilo }: { sesion: Sesion; ir: Ir; estilo: CSSProperties }) {
  const st = estadisticas(sesion);
  const siguiente = siguienteEjercicio(sesion);
  return (
    <section className="tarjeta hoy-hero superficie-acento" style={estilo} aria-labelledby="hoy-entreno">
      <div className="hoy-hero-fila">
        <p className="hoy-ante fila-inicio"><span className="hoy-vivo" aria-hidden="true" /> Entreno en curso</p>
        <Cronometro inicio={sesion.inicio} />
      </div>
      <h2 className="hoy-rutina" id="hoy-entreno">{sesion.nombre}</h2>
      {st.total > 0 && (
        <div className="hoy-avance">
          <p className="hoy-meta num">
            {st.hechas} de {st.total} series{siguiente ? <>. Sigue con <b>{siguiente}</b></> : ', todas hechas'}
          </p>
          <Barra pct={(st.hechas / st.total) * 100} etiqueta="Series hechas" />
        </div>
      )}
      <button type="button" className="boton bloque hoy-cta" onClick={() => ir('entreno')}>
        <Icono nombre="play" tam={18} /> Continuar entreno
      </button>
    </section>
  );
}

function ListaEjercicios({ rutina }: { rutina: Rutina }) {
  const max = 4;
  const ejercicios = rutina.ejercicios;
  return (
    <ul className="hoy-ejercicios">
      {ejercicios.slice(0, max).map((e, i) => (
        <li key={i}>
          <span>{EJERCICIOS_POR_ID[e.id]?.nombre ?? e.id}</span>
          <span className="num" aria-label={`${e.series} series de ${e.reps}`}>{e.series} × {e.reps}</span>
        </li>
      ))}
      {ejercicios.length > max && <li className="hoy-mas">y {ejercicios.length - max} más</li>}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Semana y cifras.

const TEXTO_DIA: Record<EstadoDia, string> = {
  hecho: 'hecho', hoy: 'hoy', planificado: 'planificado', 'sin-hacer': 'sin hacer', descanso: 'descanso',
};

const LEYENDA: { id: EstadoDia; texto: string }[] = [
  { id: 'hecho', texto: 'Hecho' },
  { id: 'planificado', texto: 'Planificado' },
  { id: 'sin-hacer', texto: 'Sin hacer' },
  { id: 'descanso', texto: 'Descanso' },
];

const MES = (d: Date) => d.toLocaleDateString('es-ES', { month: 'long' });

function TuSemana({ estado, ir, estilo }: { estado: Estado; ir: Ir; estilo: CSSProperties }) {
  const { dias, hechos, planificados } = useMemo(() => semanaEntreno(estado), [estado.historial, estado.semana, estado.rutinas]);
  const cifras = useMemo(() => cifrasEntreno(estado.historial), [estado.historial]);
  const conHistorial = estado.historial.length > 0;

  return (
    <Tarjeta id="hoy-semana" titulo="Tu semana" estilo={estilo}
      accion={<Ver texto="Panel" etiqueta="Abrir el panel de progreso" icono="grafica" onClick={() => ir('progreso')} />}>
      <p className="hoy-texto suave num hoy-sub">
        {planificados > 0
          ? hechos > 0
            ? `${hechos} de ${planificados} entrenos planificados`
            : `${planificados} ${plural(planificados, 'entreno planificado', 'entrenos planificados')}`
          : `${hechos} ${plural(hechos, 'entreno', 'entrenos')} esta semana`}
      </p>
      <ol className="hoy-semana">
        {dias.map((d) => (
          <li key={d.indice} className={`hoy-dia e-${d.estado}${d.rutina ? ' con-rutina' : ''}`}>
            <span className="hoy-letra" aria-hidden="true">{d.letra}</span>
            <span className="hoy-marca" aria-hidden="true">
              {d.estado === 'hecho' ? <Icono nombre="check" tam={18} grosor={2.6} /> : d.fecha.getDate()}
            </span>
            <span className="solo-lector">
              {d.nombre} {d.fecha.getDate()}: {d.rutina ? d.rutina.nombre : 'descanso'}, {TEXTO_DIA[d.estado]}
              {d.estado === 'hoy' && d.rutina ? ', pendiente' : ''}
            </span>
          </li>
        ))}
      </ol>
      <div className="hoy-leyenda pequeno suave" aria-hidden="true">
        {LEYENDA.filter((l) => dias.some((d) => d.estado === l.id)).map((l) => (
          <span key={l.id}><i className={`hoy-punto e-${l.id}`} /> {l.texto}</span>
        ))}
      </div>

      {conHistorial ? (
        <dl className="hoy-cifras">
          <Cifra valor={cifras.racha} texto={plural(cifras.racha, 'semana seguida', 'semanas seguidas')} />
          <Cifra valor={cifras.mes} texto={`${plural(cifras.mes, 'entreno', 'entrenos')} en ${MES(new Date())}`} />
          <Cifra valor={cifras.records.length} texto={`${plural(cifras.records.length, 'récord', 'récords')} en ${DIAS_RECORDS} días`}
            detalle={cifras.records.length ? cifras.records.join(', ') : undefined} />
        </dl>
      ) : (
        <p className="hoy-texto suave pequeno hoy-pista">
          Cuando guardes tu primer entreno verás aquí tu racha de semanas, tus entrenos del mes y tus récords.
        </p>
      )}
    </Tarjeta>
  );
}

function Cifra({ valor, texto, detalle }: { valor: number; texto: string; detalle?: string }) {
  return (
    <div className={`hoy-cifra${valor === 0 ? ' cero' : ''}`} title={detalle}>
      <dt>{texto}{detalle && <span className="solo-lector">: {detalle}</span>}</dt>
      <dd className="num">{valor}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Comidas y compra (solo nombres de recetas y precios: nada nutricional).

function ComidasHoy({ estado, hoy, precios, ir, estilo }: {
  estado: Estado; hoy: number; precios: PropsPantalla['precios']; ir: Ir; estilo: CSSProperties;
}) {
  const { comidas, coste } = useMemo(
    () => comidasHoy(estado, hoy, precios.precios),
    [estado.plan, estado.perfil, estado.cadena, hoy, precios.precios],
  );
  const cadena = precios.precios?.cadenas.find((c) => c.id === estado.cadena)?.nombre ?? estado.cadena;
  const cargando = precios.cargando && comidas.length > 0;

  return (
    <Tarjeta id="hoy-comidas" titulo="Comidas de hoy" estilo={estilo} ocupado={cargando}
      accion={<Ver texto="Plan" etiqueta="Ver el plan de comidas" onClick={() => ir('comidas')} />}>
      {comidas.length ? (
        <ul className="hoy-comidas">
          {comidas.map((c) => (
            <li key={c.momento}>
              <span className="hoy-momento">{NOMBRE_MOMENTO[c.momento] ?? c.momento}</span>
              <span className="hoy-plato">{c.receta.nombre}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hoy-texto suave">No hay comidas planificadas para hoy.</p>
      )}
      {cargando ? (
        <div className="hoy-pie" aria-hidden="true"><Esqueleto alto={14} ancho="62%" /></div>
      ) : coste && coste.total > 0 ? (
        <p className="pequeno suave hoy-pie num">
          Cocinar lo de hoy cuesta unos <b className="hoy-tinta">{euros(coste.total)}</b> en {cadena}
          {coste.sinPrecio > 0
            ? ` (sin contar ${coste.sinPrecio === 1 ? '1 ingrediente sin precio' : `${coste.sinPrecio} ingredientes sin precio`})`
            : ''}.
        </p>
      ) : null}
    </Tarjeta>
  );
}

function CompraResumen({ estado, precios, ir, estilo }: {
  estado: Estado; precios: PropsPantalla['precios']; ir: Ir; estilo: CSSProperties;
}) {
  const r = useMemo(
    () => resumenCompra(estado, precios.precios),
    [estado.perfil, estado.plan, estado.marcados, estado.extras, estado.cadena, estado.elecciones, precios.precios],
  );
  const p = r.precios;
  const cargando = precios.cargando && r.pendientes > 0;

  return (
    <Tarjeta id="hoy-compra" titulo="Compra" estilo={estilo} ocupado={cargando}
      accion={<Ver texto="Lista" etiqueta="Ver la lista de la compra" onClick={() => ir('compra')} />}>
      {r.pendientes === 0 ? (
        <div className="fila-inicio">
          <span className="hoy-sello hecho pequeno-sello" aria-hidden="true"><Icono nombre="check" tam={18} grosor={2.6} /></span>
          <p className="hoy-texto">Tienes todo lo de la semana.</p>
        </div>
      ) : (
        <>
          <p className="hoy-pendientes">
            <b className="num">{r.pendientes}</b>
            <span>{plural(r.pendientes, 'producto por comprar', 'productos por comprar')} de la lista de esta semana</span>
          </p>
          {cargando ? (
            <div className="hoy-caja" aria-hidden="true">
              <div className="fila"><Esqueleto alto={16} ancho="40%" /><Esqueleto alto={20} ancho={64} /></div>
              <Esqueleto alto={12} ancho="75%" />
            </div>
          ) : p ? (
            <div className="hoy-caja">
              <div className="fila">
                <span>Total en {p.cadena}</span>
                <b className="num hoy-total">{euros(p.total)}</b>
              </div>
              {p.sinPrecio > 0 && (
                <p className="pequeno suave">
                  {p.sinPrecio === 1 ? '1 producto no tiene precio' : `${p.sinPrecio} productos no tienen precio`} en {p.cadena}.
                </p>
              )}
              {p.alternativa && (
                <p className="pequeno suave">
                  <b className="hoy-ahorro">En {p.alternativa.nombre} ahorrarías {euros(p.alternativa.ahorro)}</b>, comparando{' '}
                  {p.alternativa.productos === 1 ? 'el producto' : `los ${p.alternativa.productos} productos`} que tienen los dos.
                </p>
              )}
            </div>
          ) : precios.error || !precios.precios ? (
            <p className="pequeno suave">No se han podido cargar los precios. Se volverán a pedir la próxima vez que abras la app.</p>
          ) : null}
          {cargando && <span className="solo-lector">Cargando precios</span>}
        </>
      )}
    </Tarjeta>
  );
}

// ---------------------------------------------------------------------------

function UltimoEntreno({ historial, ir, estilo }: { historial: Sesion[]; ir: Ir; estilo: CSSProperties }) {
  const u = useMemo(() => ultimoEntreno(historial), [historial]);
  if (!u) return null;
  return (
    <Tarjeta id="hoy-ultimo" titulo="Último entreno" estilo={estilo}
      accion={<Ver texto="Historial" etiqueta="Ver el historial de entrenos" onClick={() => ir('entreno')} />}>
      <p className="hoy-texto hoy-ultimo-nombre">
        <b>{u.sesion.nombre}</b> <span className="suave">{fechaRelativa(u.sesion.inicio).toLowerCase()}</span>
        {u.records > 0 && <span className="chip acento">{u.records} {plural(u.records, 'récord', 'récords')}</span>}
      </p>
      <dl className="hoy-datos">
        <div><dt>Duración</dt><dd className="num">{u.ms != null ? duracion(u.ms) : '—'}</dd></div>
        <div><dt>Volumen</dt><dd className="num">{entero(u.volumen)} kg</dd></div>
        <div><dt>Series</dt><dd className="num">{u.series}</dd></div>
      </dl>
    </Tarjeta>
  );
}
