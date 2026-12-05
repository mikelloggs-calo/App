import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Barra, Icono, Segmentos } from '../../components/comunes.tsx';
import { entero } from '../../lib/estado.ts';
import {
  ACTIVIDADES, calcularObjetivos, ESTILOS, OBJETIVOS, progresoHaciaPeso, repartoPct,
  type Actividad, type Estilo, type Objetivo, type Sexo,
} from '../../lib/nutricion.ts';
import { generarPlan } from '../../lib/plan.ts';
import type { PropsPantalla } from '../tipos.ts';
import { CabeceraPagina, IconoMenu } from './comun.tsx';
import { CLAVE_BORRADOR, hayCambios, perfilABorrador, validarBorrador, type Borrador, type CampoNumerico } from './formulario.ts';


function leerBorradorGuardado(): Borrador | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE_BORRADOR);
    return crudo ? (JSON.parse(crudo) as Borrador) : null;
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

const dec = (n: number, d = 1) => n.toLocaleString('es-ES', { maximumFractionDigits: d });
const conSigno = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + dec(Math.abs(n), 2);

export default function PerfilPantalla({ estado, actualizar, volver }: PropsPantalla) {
  const guardado = estado.perfil;
  const [inicio] = useState(() => {
    const b = leerBorradorGuardado();
    const valido = b && typeof b === 'object' && 'peso' in b && b.actividad in ACTIVIDADES && b.objetivo in OBJETIVOS && b.estilo in ESTILOS;
    if (valido && hayCambios(b, guardado)) return { borrador: b, recuperado: true };
    return { borrador: perfilABorrador(guardado), recuperado: false };
  });
  const [b, setB] = useState<Borrador>(inicio.borrador);
  const [recuperado, setRecuperado] = useState(inicio.recuperado);
  const [tocados, setTocados] = useState<Partial<Record<CampoNumerico, boolean>>>({});
  const [intentado, setIntentado] = useState(false);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const refConfirmar = useRef<HTMLDivElement>(null);
  const refsCampos = useRef<Partial<Record<CampoNumerico, HTMLInputElement | null>>>({});

  const cambios = hayCambios(b, guardado);
  const { perfil, errores } = useMemo(() => validarBorrador(b), [b]);
  const objetivos = perfil ? calcularObjetivos(perfil) : null;

  useEffect(() => {
    guardarBorrador(cambios ? b : null);
  }, [b, cambios]);

  useEffect(() => {
    if (confirmarSalida) {
      refConfirmar.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      refConfirmar.current?.focus();
    }
  }, [confirmarSalida]);

  const cambiar = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setB((x) => ({ ...x, [k]: v }));
  const error = (c: CampoNumerico) => (tocados[c] || intentado ? errores[c] : undefined);

  function guardar(): boolean {
    if (!perfil) {
      setIntentado(true);
      setConfirmarSalida(false);
      const primero = (['edad', 'altura', 'peso', 'pesoObjetivo'] as CampoNumerico[]).find((c) => errores[c]);
      if (primero) refsCampos.current[primero]?.focus();
      return false;
    }
    actualizar((e) => {
      const cambiaPlan = e.perfil.estilo !== perfil.estilo || e.perfil.comidasDia !== perfil.comidasDia;
      return {
        perfil,
        perfilConfigurado: true,
        ...(cambiaPlan ? { plan: generarPlan(perfil.estilo, perfil.comidasDia) } : {}),
      };
    });
    guardarBorrador(null);
    volver();
    return true;
  }

  function salir() {
    if (cambios) setConfirmarSalida(true);
    else volver();
  }

  function descartar() {
    guardarBorrador(null);
    volver();
  }

  const campoNumero = (c: CampoNumerico, etiqueta: string, unidad: string, opts: { decimal?: boolean; ayuda?: string; opcional?: boolean } = {}) => {
    const id = `perfil-${c}`;
    const err = error(c);
    const descritoPor = [err ? `${id}-error` : '', opts.ayuda ? `${id}-ayuda` : ''].filter(Boolean).join(' ') || undefined;
    return (
      <div className="perfil-campo">
        <label htmlFor={id}>{etiqueta}{opts.opcional && <span className="solo-lector"> (opcional)</span>}</label>
        <div className="perfil-campo-unidad">
          <input id={id} ref={(el) => { refsCampos.current[c] = el; }} className="entrada num" type="text"
            inputMode={opts.decimal ? 'decimal' : 'numeric'} autoComplete="off" enterKeyHint="next"
            placeholder={opts.opcional ? 'Opcional' : undefined} value={b[c]} onChange={(ev) => cambiar(c, ev.target.value)}
            onBlur={() => setTocados((t) => ({ ...t, [c]: true }))}
            aria-invalid={err ? true : undefined} aria-describedby={descritoPor} />
          <span className="perfil-unidad" aria-hidden="true">{unidad}</span>
        </div>
        {opts.ayuda && <p className="perfil-ayuda" id={`${id}-ayuda`}>{opts.ayuda}</p>}
        {err && <p className="perfil-error" id={`${id}-error`}>{err}</p>}
      </div>
    );
  };

  const numErrores = Object.keys(errores).length;

  return (
    <>
      <CabeceraPagina titulo="Mi perfil" ante={estado.perfilConfigurado ? 'Datos y objetivo' : 'Primeros pasos'} onAtras={salir} />

      {recuperado && (
        <div className="aviso fila" role="status">
          <span>Hemos recuperado los cambios que no llegaste a guardar.</span>
          <button type="button" className="enlace" onClick={() => { setB(perfilABorrador(guardado)); setRecuperado(false); }}>
            Descartar
          </button>
        </div>
      )}

      {confirmarSalida && (
        <div className="tarjeta menu-confirmar" ref={refConfirmar} tabIndex={-1} role="alertdialog"
          aria-labelledby="perfil-salir-titulo" aria-describedby="perfil-salir-texto">
          <p className="h3" id="perfil-salir-titulo">Tienes cambios sin guardar</p>
          <p className="suave" id="perfil-salir-texto">
            {perfil ? '¿Quieres guardarlos antes de salir?' : 'Hay datos por corregir. Puedes corregirlos o salir sin guardar.'}
          </p>
          <div className="menu-acciones">
            {perfil && <button type="button" className="boton bloque" onClick={guardar}>Guardar y salir</button>}
            <button type="button" className="boton secundario bloque" onClick={() => setConfirmarSalida(false)}>Seguir editando</button>
            <button type="button" className="boton peligro bloque" onClick={descartar}>Salir sin guardar</button>
          </div>
        </div>
      )}

      {!estado.perfilConfigurado && !recuperado && (
        <p className="suave menu-parrafo">
          Revisa estos datos: con ellos calculamos tus calorías y tu proteína diarias y ajustamos el plan de comidas.
        </p>
      )}

      <form className="perfil-form" noValidate onSubmit={(ev) => { ev.preventDefault(); guardar(); }}>
        <section className="tarjeta" aria-labelledby="perfil-sobre-ti">
          <h2 className="h2" id="perfil-sobre-ti">Sobre ti</h2>
          <div className="perfil-campo">
            <label htmlFor="perfil-nombre">Nombre <span className="suave">(opcional)</span></label>
            <input id="perfil-nombre" className="entrada" type="text" autoComplete="given-name" enterKeyHint="next"
              maxLength={40} value={b.nombre} onChange={(ev) => cambiar('nombre', ev.target.value)} />
          </div>
          <div className="perfil-campo">
            <span className="perfil-etiqueta" aria-hidden="true">Sexo</span>
            <Segmentos<Sexo> etiqueta="Sexo" valor={b.sexo} onCambio={(v) => cambiar('sexo', v)}
              opciones={[{ id: 'hombre', nombre: 'Hombre' }, { id: 'mujer', nombre: 'Mujer' }]} />
          </div>
          <div className="rejilla-2">
            {campoNumero('edad', 'Edad', 'años')}
            {campoNumero('altura', 'Altura', 'cm')}
          </div>
          <div className="rejilla-2">
            {campoNumero('peso', 'Peso actual', 'kg', { decimal: true })}
            {campoNumero('pesoObjetivo', 'Peso objetivo', 'kg', { decimal: true, opcional: true })}
          </div>
        </section>

        <section className="tarjeta">
          <Opciones<Actividad> titulo="Nivel de actividad" valor={b.actividad} onCambio={(v) => cambiar('actividad', v)}
            opciones={Object.entries(ACTIVIDADES).map(([id, a]) => ({ id: id as Actividad, nombre: a.nombre, detalle: a.detalle }))} />
        </section>

        <section className="tarjeta">
          <Opciones<Objetivo> titulo="Objetivo" valor={b.objetivo} onCambio={(v) => cambiar('objetivo', v)}
            opciones={Object.entries(OBJETIVOS).map(([id, o]) => ({ id: id as Objetivo, nombre: o.nombre, detalle: o.descripcion }))} />
        </section>

        <section className="tarjeta">
          <Opciones<Estilo> titulo="Estilo de alimentación" valor={b.estilo} onCambio={(v) => cambiar('estilo', v)}
            opciones={Object.entries(ESTILOS).map(([id, e]) => ({ id: id as Estilo, nombre: e.nombre, detalle: e.descripcion }))} />
          <div className="perfil-campo" style={{ marginTop: 6 }}>
            <span className="perfil-etiqueta" aria-hidden="true">Comidas al día</span>
            <Segmentos<'3' | '4'> etiqueta="Comidas al día" valor={String(b.comidasDia) as '3' | '4'}
              onCambio={(v) => cambiar('comidasDia', v === '3' ? 3 : 4)}
              opciones={[{ id: '3', nombre: '3 comidas' }, { id: '4', nombre: '4 comidas' }]} />
            {(b.estilo !== guardado.estilo || b.comidasDia !== guardado.comidasDia) && (
              <p className="perfil-ayuda">Al guardar se creará un plan de comidas nuevo con este estilo y número de comidas.</p>
            )}
          </div>
        </section>

        <section className="tarjeta perfil-resultados" aria-labelledby="perfil-res-titulo">
          <div className="fila">
            <h2 className="h2" id="perfil-res-titulo">Tus objetivos diarios</h2>
            {cambios && <span className="chip acento">Sin guardar</span>}
          </div>
          {objetivos && perfil ? (
            <Resultados objetivos={objetivos} perfil={perfil} />
          ) : (
            <p className="suave menu-parrafo">
              Corrige {numErrores === 1 ? 'el dato marcado' : 'los datos marcados'} para ver tus calorías y macronutrientes.
            </p>
          )}
        </section>

        <div className="perfil-guardar">
          {intentado && numErrores > 0 && (
            <p className="perfil-error" role="alert">
              Revisa {numErrores === 1 ? 'el campo marcado' : `los ${numErrores} campos marcados`} en rojo.
            </p>
          )}
          <button type="submit" className="boton bloque">
            <Icono nombre="check" />
            {estado.perfilConfigurado ? 'Guardar cambios' : 'Guardar perfil'}
            {objetivos && <span className="num" style={{ fontWeight: 500, opacity: 0.9 }}>· {entero(objetivos.kcal)} kcal</span>}
          </button>
        </div>
      </form>
    </>
  );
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
          <button key={o.id} type="button" className="opcion" aria-pressed={o.id === valor} onClick={() => onCambio(o.id)}>
            <span className="perfil-marca" aria-hidden="true">{o.id === valor && <Icono nombre="check" tam={14} grosor={3} />}</span>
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

function Dato({ titulo, valor, unidad }: { titulo: string; valor: string; unidad?: string }) {
  return (
    <div className="caja">
      <span className="suave pequeno">{titulo}</span>
      <span className="num">{valor}</span>
      {unidad && <span className="suave pequeno">{unidad}</span>}
    </div>
  );
}

function Resultados({ objetivos: o, perfil }: { objetivos: ReturnType<typeof calcularObjetivos>; perfil: NonNullable<ReturnType<typeof validarBorrador>['perfil']> }) {
  const pct = repartoPct(o);
  const plan = OBJETIVOS[perfil.objetivo];
  const progreso = progresoHaciaPeso(perfil.pesoKg, perfil.pesoObjetivoKg, o.cambioSemanal);
  const minimo = perfil.sexo === 'hombre' ? 1500 : 1200;

  const estable = Math.abs(o.cambioSemanal) < 0.05;

  return (
    <>
      <div className="caja" style={{ background: 'var(--acento-tinte)' }} aria-live="polite">
        <span className="suave pequeno">Calorías objetivo</span>
        <span className="grande num" style={{ color: 'var(--acento)' }}>{entero(o.kcal)} kcal</span>
        <span className="pequeno suave">{plan.nombre}: {Math.round((plan.ajuste - 1) * 100) === 0 ? 'igual que tu gasto total' : `${plan.ajuste > 1 ? '+' : '−'}${Math.abs(Math.round((plan.ajuste - 1) * 100))} % sobre tu gasto total`}</span>
      </div>

      <div className="rejilla-3">
        <Dato titulo="En reposo" valor={entero(o.reposo)} unidad="kcal" />
        <Dato titulo="Gasto total" valor={entero(o.gastoTotal)} unidad="kcal" />
        <Dato titulo="Peso" valor={estable ? 'Estable' : conSigno(o.cambioSemanal)} unidad={estable ? 'sin cambios' : 'kg/semana'} />
      </div>

      <div className="perfil-macros" role="list" aria-label="Macronutrientes">
        {([
          ['Proteína', o.proteina, pct.proteina],
          ['Hidratos', o.hidratos, pct.hidratos],
          ['Grasa', o.grasa, pct.grasa],
        ] as const).map(([nombre, g, p]) => (
          <div className="perfil-macro" role="listitem" key={nombre}>
            <span>{nombre}</span>
            <Barra pct={p} />
            <span className="num"><b>{entero(g)} g</b> <span className="suave">· {p} %</span></span>
          </div>
        ))}
      </div>
      <p className="perfil-ayuda">
        Proteína: {dec(plan.proteinaKg)} g por kg de peso al día ({dec(o.proteina / Math.max(1, perfil.comidasDia), 0)} g por comida, aprox.).
      </p>

      {progreso && (
        <p className="perfil-ayuda">
          {progreso.tipo === 'alcanzado' && 'Ya estás en tu peso objetivo.'}
          {progreso.tipo === 'semanas' && `A este ritmo llegarías a ${dec(perfil.pesoObjetivoKg!)} kg en unas ${progreso.semanas} semanas (estimación orientativa).`}
          {progreso.tipo === 'sin_cambio' && `Con este objetivo tu peso se mantendría estable; para llegar a ${dec(perfil.pesoObjetivoKg!)} kg elige ${perfil.pesoObjetivoKg! < perfil.pesoKg ? 'Definición' : 'Volumen limpio'}.`}
          {progreso.tipo === 'sentido_contrario' && `Tu peso objetivo (${dec(perfil.pesoObjetivoKg!)} kg) va en sentido contrario a este objetivo; quizá te encaje mejor ${perfil.pesoObjetivoKg! < perfil.pesoKg ? 'Definición' : 'Volumen limpio'}.`}
        </p>
      )}

      {o.limitado && (
        <p className="aviso" style={{ margin: 0 }}>
          Hemos subido las calorías a {entero(o.kcal)} kcal, el mínimo de seguridad: no conviene comer por debajo de tu gasto en reposo
          ni de {entero(minimo)} kcal al día sin supervisión profesional.
        </p>
      )}

      <details className="perfil-detalles">
        <summary>
          ¿Cómo se calcula?
          <span className="menu-giro"><IconoMenu nombre="abajo" tam={18} /></span>
        </summary>
        <ul>
          <li><b>Gasto en reposo</b> con la ecuación de Mifflin-St Jeor: 10 × peso + 6,25 × altura − 5 × edad {perfil.sexo === 'hombre' ? '+ 5' : '− 161'}.</li>
          <li><b>Gasto total</b>: el de reposo × {dec(ACTIVIDADES[perfil.actividad].factor, 3)} por tu nivel de actividad ({ACTIVIDADES[perfil.actividad].nombre.toLowerCase()}).</li>
          <li><b>Calorías objetivo</b>: el gasto total ajustado a tu objetivo, sin bajar del gasto en reposo ni de {entero(minimo)} kcal.</li>
          <li><b>Proteína</b>: según la ISSN (2017), 1,4–2,0 g/kg si entrenas y algo más en déficit. <b>Grasa</b>: {plan.grasaPct} % de las calorías. <b>Hidratos</b>: el resto.</li>
          <li><b>Cambio de peso</b>: unas 7700 kcal por kilo; es una estimación y cada cuerpo responde distinto.</li>
        </ul>
      </details>
    </>
  );
}
