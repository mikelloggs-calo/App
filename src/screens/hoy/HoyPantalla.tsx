import { useMemo } from 'react';
import { Barra, Cabecera, Icono } from '../../components/comunes.tsx';
import { euros } from '../../lib/compra.ts';
import { estadisticas, nuevaSesion } from '../../lib/entreno.ts';
import { entero, hoyIndice, reloj, useReloj, type Estado } from '../../lib/estado.ts';
import { calcularObjetivos } from '../../lib/nutricion.ts';
import { calcularDia, momentosDelDia } from '../../lib/plan.ts';
import { MOMENTOS } from '../../data/recetas.ts';
import { EJERCICIOS_POR_ID, type Rutina } from '../../data/ejercicios.ts';
import type { PropsPantalla } from '../tipos.ts';
import {
  cuandoProximo, duracion, entrenadoHoy, fechaLarga, fechaRelativa, nombrePerfil, proximoEntreno, resumenCompra,
  rutinaDelDia, semanaEntreno, ultimoEntreno, type EstadoDia,
} from './resumen.ts';
import './hoy.css';

const NOMBRE_MOMENTO = Object.fromEntries(MOMENTOS.map((m) => [m.id, m.nombre]));

function Ver({ texto, etiqueta, onClick }: { texto: string; etiqueta: string; onClick: () => void }) {
  return (
    <button type="button" className="enlace hoy-ver" aria-label={etiqueta} onClick={onClick}>
      {texto}
      <span className="hoy-flecha"><Icono nombre="atras" tam={18} /></span>
    </button>
  );
}

export default function HoyPantalla({ estado, actualizar, precios, ir }: PropsPantalla) {
  const ahora = useReloj(!!estado.sesion);
  const hoy = hoyIndice();
  const nombre = nombrePerfil(estado.perfil);

  return (
    <>
      <Cabecera ante={fechaLarga(new Date())} titulo={nombre ? `Hola, ${nombre}` : 'Hoy'} />

      {!estado.perfilConfigurado && (
        <section className="tarjeta hoy-bienvenida" aria-labelledby="hoy-bienvenida">
          <div className="fila-inicio">
            <span className="hoy-icono"><Icono nombre="persona" /></span>
            <h2 className="h2" id="hoy-bienvenida">Configura tu perfil</h2>
          </div>
          <p className="hoy-texto">
            Con tu edad, peso, actividad y objetivo calculamos tus calorías, tu proteína diaria y tu plan de comidas.
          </p>
          <button type="button" className="boton bloque" onClick={() => ir('perfil')}>Configurar perfil</button>
        </section>
      )}

      <EntrenoHoy estado={estado} hoy={hoy} ahora={ahora} actualizar={actualizar} ir={ir} />
      <SemanaEntreno estado={estado} />
      <NutricionHoy estado={estado} hoy={hoy} ir={ir} />
      <CompraResumen estado={estado} precios={precios} ir={ir} />
      <UltimoEntreno estado={estado} ir={ir} />
    </>
  );
}

type PropsBloque = Pick<PropsPantalla, 'estado' | 'ir'>;

function resumenRutina(r: Rutina) {
  const series = r.ejercicios.reduce((a, e) => a + e.series, 0);
  const n = r.ejercicios.length;
  return `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'} · ${series} series`;
}

function EntrenoHoy({ estado, hoy, ahora, actualizar, ir }: PropsBloque & { hoy: number; ahora: number; actualizar: PropsPantalla['actualizar'] }) {
  const rutina = rutinaDelDia(estado, hoy);
  const empezar = (r: Rutina | null) => {
    actualizar({ sesion: nuevaSesion(r, estado.historial), descansoFin: null });
    ir('entreno');
  };

  if (estado.sesion) {
    const st = estadisticas(estado.sesion);
    return (
      <section className="tarjeta acento" aria-labelledby="hoy-entreno">
        <p className="hoy-ante fila-inicio"><span className="punto-vivo" aria-hidden="true" /> Entreno en curso</p>
        <div className="fila hoy-cabeza">
          <h2 className="h2" id="hoy-entreno">{estado.sesion.nombre}</h2>
          <span className="grande num" aria-label={`Tiempo: ${duracion(ahora - estado.sesion.inicio)}`}>
            {reloj((ahora - estado.sesion.inicio) / 1000)}
          </span>
        </div>
        {st.total > 0 && (
          <>
            <p className="suave hoy-texto num">{st.hechas} de {st.total} series hechas</p>
            <Barra pct={(st.hechas / st.total) * 100} etiqueta="Series hechas" />
          </>
        )}
        <button type="button" className="boton blanco bloque" onClick={() => ir('entreno')}>
          <Icono nombre="play" tam={18} /> Continuar
        </button>
      </section>
    );
  }

  const hecho = entrenadoHoy(estado.historial);
  if (rutina && !hecho) {
    return (
      <section className="tarjeta acento" aria-labelledby="hoy-entreno">
        <p className="hoy-ante">Entreno de hoy</p>
        <h2 className="h2 hoy-rutina" id="hoy-entreno">{rutina.nombre}</h2>
        <p className="suave hoy-texto">{resumenRutina(rutina)}</p>
        {rutina.ejercicios.length > 0 && <ListaEjercicios rutina={rutina} />}
        <button type="button" className="boton blanco bloque" onClick={() => empezar(rutina)}>
          <Icono nombre="play" tam={18} /> Empezar
        </button>
      </section>
    );
  }

  const proximo = proximoEntreno(estado, hoy);
  return (
    <section className="tarjeta" aria-labelledby="hoy-entreno">
      <p className="hoy-ante suave">Entreno de hoy</p>
      {hecho ? (
        <>
          <div className="fila-inicio">
            <span className="hoy-icono hecho"><Icono nombre="check" /></span>
            <h2 className="h2" id="hoy-entreno">Entreno hecho</h2>
          </div>
          <p className="hoy-texto suave">
            Hoy ya has entrenado. Toca recuperar: come bien y descansa.
            {proximo && <> Próximo: <b className="hoy-tinta">{proximo.rutina.nombre}</b>, {cuandoProximo(proximo.enDias, proximo.dia)}.</>}
          </p>
        </>
      ) : (
        <>
          <h2 className="h2" id="hoy-entreno">Hoy toca descanso</h2>
          <p className="hoy-texto suave">
            {proximo
              ? <>Próximo entreno: <b className="hoy-tinta">{proximo.rutina.nombre}</b>, {cuandoProximo(proximo.enDias, proximo.dia)}.</>
              : 'No tienes entrenos planificados en la semana.'}
          </p>
        </>
      )}
      <div className="hoy-botones">
        {!hecho && !proximo ? (
          <button type="button" className="boton" onClick={() => ir('rutinas')}>Planificar semana</button>
        ) : null}
        <button type="button" className="boton secundario" onClick={() => empezar(hecho ? rutina : null)}>
          {hecho && rutina ? `Repetir ${rutina.nombre}` : 'Entreno libre'}
        </button>
      </div>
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
      {ejercicios.length > max && <li className="suave">y {ejercicios.length - max} más</li>}
    </ul>
  );
}

const TEXTO_DIA: Record<EstadoDia, string> = {
  hecho: 'hecho',
  hoy: 'hoy',
  planificado: 'planificado',
  'sin-hacer': 'sin hacer',
  descanso: 'descanso',
};

const LEYENDA: { id: EstadoDia; texto: string }[] = [
  { id: 'hecho', texto: 'Hecho' },
  { id: 'planificado', texto: 'Planificado' },
  { id: 'sin-hacer', texto: 'Sin hacer' },
  { id: 'descanso', texto: 'Descanso' },
];

function SemanaEntreno({ estado }: { estado: Estado }) {
  const { dias, hechos, planificados } = semanaEntreno(estado);
  return (
    <section className="tarjeta" aria-labelledby="hoy-semana">
      <div className="fila">
        <h2 className="h2" id="hoy-semana">Tu semana</h2>
        <span className="suave pequeno num">
          {planificados > 0 ? `${hechos} de ${planificados} entrenos` : `${hechos} ${hechos === 1 ? 'entreno' : 'entrenos'}`}
        </span>
      </div>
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
    </section>
  );
}

function NutricionHoy({ estado, hoy, ir }: PropsBloque & { hoy: number }) {
  const { objetivos, dia } = useMemo(() => {
    const objetivos = calcularObjetivos(estado.perfil);
    const dia = calcularDia(estado.plan[hoy] ?? {}, momentosDelDia(estado.perfil.comidasDia), objetivos);
    return { objetivos, dia };
  }, [estado.perfil, estado.plan, hoy]);

  return (
    <section className="tarjeta" aria-labelledby="hoy-comidas">
      <div className="fila">
        <h2 className="h2" id="hoy-comidas">Comidas de hoy</h2>
        <Ver texto="Ver plan" etiqueta="Ver el plan de comidas" onClick={() => ir('comidas')} />
      </div>
      <div className="rejilla-2">
        <Macro titulo="Calorías" valor={dia.total.kcal} objetivo={objetivos.kcal} unidad="kcal" />
        <Macro titulo="Proteína" valor={dia.total.proteina} objetivo={objetivos.proteina} unidad="g" />
      </div>
      {dia.comidas.length ? (
        <ul className="lista hoy-comidas">
          {dia.comidas.map((c) => (
            <li key={c.momento}>
              <span className="hoy-momento">{NOMBRE_MOMENTO[c.momento] ?? c.momento}</span>
              <span className="hoy-plato">{c.receta.nombre}</span>
              <span className="suave pequeno num">{entero(c.macros.kcal)} kcal</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="vacio">No hay comidas planificadas para hoy.</p>
      )}
      {!estado.perfilConfigurado && (
        <p className="pequeno suave hoy-nota">Calculado con un perfil de ejemplo hasta que configures el tuyo.</p>
      )}
    </section>
  );
}

function Macro({ titulo, valor, objetivo, unidad }: { titulo: string; valor: number; objetivo: number; unidad: string }) {
  return (
    <div className="caja hoy-macro">
      <span className="pequeno suave">{titulo}</span>
      <span className="num"><b className="hoy-valor">{entero(valor)}</b> <span className="pequeno">{unidad}</span></span>
      <span className="pequeno suave num">Objetivo: {entero(objetivo)} {unidad}</span>
      <Barra pct={objetivo > 0 ? (valor / objetivo) * 100 : 0} etiqueta={`${titulo} planificadas frente al objetivo`} />
    </div>
  );
}

function CompraResumen({ estado, precios, ir }: PropsBloque & { precios: PropsPantalla['precios'] }) {
  const r = useMemo(
    () => resumenCompra(estado, precios.precios),
    [estado.perfil, estado.plan, estado.marcados, estado.extras, estado.cadena, estado.elecciones, precios.precios],
  );
  const p = r.precios;
  return (
    <section className="tarjeta" aria-labelledby="hoy-compra">
      <div className="fila">
        <h2 className="h2" id="hoy-compra">Compra</h2>
        <Ver texto="Ver lista" etiqueta="Ver la lista de la compra" onClick={() => ir('compra')} />
      </div>
      {r.pendientes === 0 ? (
        <div className="fila-inicio">
          <span className="hoy-icono hecho"><Icono nombre="check" /></span>
          <p className="hoy-texto">Lo tienes todo para la semana.</p>
        </div>
      ) : (
        <>
          <p className="hoy-texto hoy-pendientes">
            <b className="grande num">{r.pendientes}</b>
            <span>{r.pendientes === 1 ? 'producto por comprar' : 'productos por comprar'}<br />de la lista de esta semana</span>
          </p>
          {p ? (
            <div className="caja hoy-precio">
              <div className="fila">
                <span>En {p.cadena}</span>
                <b className="num">{euros(p.total)}</b>
              </div>
              {p.sinPrecio > 0 && (
                <p className="pequeno suave">
                  {p.sinPrecio === 1 ? '1 producto no tiene precio' : `${p.sinPrecio} productos no tienen precio`} en {p.cadena}.
                </p>
              )}
              {p.alternativa && (
                <p className="chip acento hoy-ahorro">
                  En {p.alternativa.nombre} ahorrarías {euros(p.alternativa.ahorro)}
                </p>
              )}
            </div>
          ) : precios.cargando ? (
            <p className="pequeno suave">Cargando precios…</p>
          ) : precios.error || !precios.precios ? (
            <p className="pequeno suave">No se han podido cargar los precios. Lo intentaremos de nuevo al abrir la app.</p>
          ) : null}
        </>
      )}
    </section>
  );
}

function UltimoEntreno({ estado, ir }: PropsBloque) {
  const u = ultimoEntreno(estado.historial);
  if (!u) return null;
  return (
    <section className="tarjeta" aria-labelledby="hoy-ultimo">
      <div className="fila">
        <h2 className="h2" id="hoy-ultimo">Último entreno</h2>
        <Ver texto="Progreso" etiqueta="Ver tu progreso" onClick={() => ir('progreso')} />
      </div>
      <p className="hoy-texto">
        <b>{u.sesion.nombre}</b> <span className="suave">· {fechaRelativa(u.sesion.inicio)}</span>
      </p>
      <div className="rejilla-3">
        <Dato titulo="Duración" valor={u.ms != null ? duracion(u.ms) : '—'} />
        <Dato titulo="Volumen" valor={`${entero(u.volumen)} kg`} />
        <Dato titulo="Series" valor={String(u.series)} />
      </div>
    </section>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="caja hoy-dato">
      <span className="pequeno suave">{titulo}</span>
      <b className="num">{valor}</b>
    </div>
  );
}
