import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Barra, Cabecera, Icono, Segmentos, SelectorDias } from '../../components/comunes.tsx';
import { INGREDIENTES_POR_ID } from '../../data/ingredientes.ts';
import { MOMENTOS, type Momento } from '../../data/recetas.ts';
import { euros, type Precios } from '../../lib/compra.ts';
import { DIAS, entero, hoyIndice, LETRAS } from '../../lib/estado.ts';
import { calcularObjetivos, ESTILOS, OBJETIVOS, type Objetivos } from '../../lib/nutricion.ts';
import {
  ajustarPlan,
  calcularDia,
  calcularSemana,
  generarPlan,
  momentosDelDia,
  PROTEINA_MIN_TOMA,
  siguienteReceta,
  textoCantidad,
  type ComidaDelDia,
  type DiaCalculado,
} from '../../lib/plan.ts';
import type { PropsPantalla } from '../tipos.ts';
import './comidas.css';
import {
  complementoProteina,
  consejoEntreno,
  costeDia,
  costeLista,
  faltaProteina,
  nombreCadena,
  rankingProteina,
  tomasBajasEnProteina,
  type CosteLista,
} from './recomendaciones.ts';

const g = (n: number) => `${Math.round(n)} g`;
const NOMBRE_MOMENTO = Object.fromEntries(MOMENTOS.map((m) => [m.id, m.nombre])) as Record<Momento, string>;
/** "el desayuno", "la comida"… */
const conArticulo = (m: Momento) => (m === 'desayuno' ? 'el ' : 'la ') + NOMBRE_MOMENTO[m].toLowerCase();

function lunesDeEstaSemana(): Date {
  const hoy = new Date();
  const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  lunes.setDate(lunes.getDate() - hoyIndice(hoy));
  return lunes;
}

export default function ComidasPantalla({ estado, actualizar, precios, ir }: PropsPantalla) {
  const { perfil } = estado;
  const [dia, setDia] = useState(hoyIndice);
  const lunes = useMemo(lunesDeEstaSemana, []);
  const objetivos = useMemo(() => calcularObjetivos(perfil), [perfil]);
  const momentos = useMemo(() => momentosDelDia(perfil.comidasDia), [perfil.comidasDia]);
  const p = precios.precios;

  // Si has cambiado de estilo o de número de comidas y el plan guardado ya no encaja,
  // se rehace la semana optimizada para tu perfil actual.
  const [rehecho, setRehecho] = useState(false);
  useEffect(() => {
    if (!ajustarPlan(estado.plan, perfil.estilo, perfil.comidasDia)) return;
    actualizar({ plan: generarPlan(perfil.estilo, perfil.comidasDia, 0, calcularObjetivos(perfil)) });
    setRehecho(true);
  }, [estado.plan, perfil, actualizar]);

  const diaCalc = useMemo(() => calcularDia(estado.plan[dia] ?? {}, momentos, objetivos), [estado.plan, dia, momentos, objetivos]);
  const coste = useMemo(() => (p ? costeDia(p, estado.cadena, diaCalc) : null), [p, estado.cadena, diaCalc]);
  const costeSemana = useMemo(() => {
    if (!p) return null;
    const semana = calcularSemana(estado.plan, momentos, objetivos);
    return costeLista(p, estado.cadena, semana.flatMap((d) => d.comidas.flatMap((c) => c.gramos)));
  }, [p, estado.cadena, estado.plan, momentos, objetivos]);

  const plan = OBJETIVOS[perfil.objetivo];
  const ante = `${plan.nombre} · ${entero(objetivos.kcal)} kcal · ${objetivos.proteina} g proteína`;

  const cambiarReceta = (m: Momento) =>
    actualizar((e) => ({
      plan: Array.from({ length: 7 }, (_, i) => {
        const d = { ...(e.plan[i] ?? {}) };
        if (i === dia) d[m] = siguienteReceta(d[m], m, e.perfil.estilo);
        return d;
      }),
    }));

  return (
    <>
      <Cabecera ante={ante} titulo="Comidas" />

      {!estado.perfilConfigurado && (
        <div className="aviso cm-aviso-perfil">
          <p>
            Estás viendo un plan para un perfil de ejemplo ({perfil.pesoKg} kg, {perfil.edad} años). Completa tu perfil
            para ajustar las calorías y la proteína a ti.
          </p>
          <button type="button" className="enlace" onClick={() => ir('perfil')}>
            <Icono nombre="persona" tam={18} />
            Completar mi perfil
          </button>
        </div>
      )}

      {rehecho && (
        <p className="aviso" role="status">
          Hemos rehecho tu semana para que encaje con tu dieta {ESTILOS[perfil.estilo].nombre.toLowerCase()} y tus{' '}
          {perfil.comidasDia} comidas al día.
        </p>
      )}

      <SelectorDias dia={dia} onDia={setDia} lunes={lunes} letras={LETRAS} />

      <Totales
        diaNombre={DIAS[dia]}
        diaCalc={diaCalc}
        objetivos={objetivos}
        coste={coste}
        precios={p}
        cargando={precios.cargando}
        error={precios.error}
        cadena={estado.cadena}
        onCadena={(cadena) => actualizar({ cadena })}
        resumenPlan={`${plan.descripcion} Dieta ${ESTILOS[perfil.estilo].nombre.toLowerCase()}, ${perfil.comidasDia} comidas al día.`}
        limitado={objetivos.limitado}
        irPerfil={() => ir('perfil')}
      />

      <h2 className="etiqueta">Comidas del {DIAS[dia].toLowerCase()}</h2>
      {diaCalc.comidas.length === 0 && <p className="vacio">No hay recetas para este día. Regenera la semana.</p>}
      {diaCalc.comidas.map((c) => (
        <TarjetaComida
          key={c.momento}
          comida={c}
          precios={p}
          coste={p ? costeLista(p, estado.cadena, c.gramos) : null}
          onCambiar={() => cambiarReceta(c.momento)}
        />
      ))}

      <h2 className="etiqueta">Recomendaciones</h2>
      <Recomendaciones
        diaCalc={diaCalc}
        objetivos={objetivos}
        precios={p}
        cadena={estado.cadena}
        estilo={perfil.estilo}
        pesoKg={perfil.pesoKg}
        rutina={estado.rutinas.find((r) => r.id === estado.semana[dia])?.nombre ?? null}
        cuando={dia === hoyIndice() ? 'Hoy' : `El ${DIAS[dia].toLowerCase()}`}
      />

      <h2 className="etiqueta">Tu semana</h2>
      <Semana
        costeSemana={costeSemana}
        nombreCadena={nombreCadena(p, estado.cadena)}
        irCompra={() => ir('compra')}
        regenerar={() =>
          actualizar((e) => ({
            plan: generarPlan(e.perfil.estilo, e.perfil.comidasDia, 1 + Math.floor(Math.random() * 1e6), calcularObjetivos(e.perfil)),
          }))
        }
      />

      {p && <Ranking precios={p} cadena={estado.cadena} />}
    </>
  );
}

// ---------------------------------------------------------------- Totales del día

function Totales(props: {
  diaNombre: string;
  diaCalc: DiaCalculado;
  objetivos: Objetivos;
  coste: CosteLista | null;
  precios: Precios | null;
  cargando: boolean;
  error: string | null;
  cadena: string;
  onCadena: (c: string) => void;
  resumenPlan: string;
  limitado: boolean;
  irPerfil: () => void;
}) {
  const { diaCalc, objetivos: o, coste, precios: p } = props;
  const t = diaCalc.total;
  const filas = [
    { nombre: 'Proteína', valor: t.proteina, obj: o.proteina },
    { nombre: 'Hidratos', valor: t.hidratos, obj: o.hidratos },
    { nombre: 'Grasa', valor: t.grasa, obj: o.grasa },
  ];
  return (
    <section className="tarjeta" aria-labelledby="cm-totales">
      <div className="fila">
        <h2 className="h2" id="cm-totales">{props.diaNombre}</h2>
        <span className="suave pequeno num">objetivo {entero(o.kcal)} kcal</span>
      </div>
      <div>
        <p className="cm-kcal num">
          <span className="grande">{entero(t.kcal)}</span> <span className="suave">/ {entero(o.kcal)} kcal</span>
        </p>
        <Barra pct={(t.kcal / o.kcal) * 100} etiqueta={`Calorías: ${entero(t.kcal)} de ${entero(o.kcal)}`} />
      </div>
      <div className="rejilla-3">
        {filas.map((f) => (
          <div key={f.nombre} className="cm-macro">
            <span className="suave pequeno">{f.nombre}</span>
            <b className="num">
              {g(f.valor)} <span className="suave cm-de">/ {g(f.obj)}</span>
            </b>
            <Barra pct={f.obj > 0 ? (f.valor / f.obj) * 100 : 0} etiqueta={`${f.nombre}: ${g(f.valor)} de ${g(f.obj)}`} />
          </div>
        ))}
      </div>

      <div className="cm-coste">
        {props.cargando && <p className="suave pequeno">Cargando precios…</p>}
        {!props.cargando && !p && (
          <p className="aviso">
            No se han podido cargar los precios{props.error ? ` (${props.error})` : ''}. El plan funciona igual, pero sin costes.
          </p>
        )}
        {p && coste && (
          <>
            <div className="fila">
              <span>
                Coste del día en <b>{nombreCadena(p, props.cadena)}</b>
              </span>
              <b className="cm-precio num">{euros(coste.total)}</b>
            </div>
            <div className="cm-cadenas" role="group" aria-label="Supermercado">
              {p.cadenas.map((c) => (
                <button key={c.id} type="button" aria-pressed={c.id === props.cadena} onClick={() => props.onCadena(c.id)}>
                  {c.nombre}
                </button>
              ))}
            </div>
            <p className="suave pequeno">
              Parte proporcional de lo que comes ese día, con precios del{' '}
              {new Date(p.generado).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.
              {coste.deOtras.length > 0 &&
                ` ${coste.deOtras.length === 1 ? '1 ingrediente no está' : `${coste.deOtras.length} ingredientes no están`} en ${nombreCadena(p, props.cadena)}: se usa el precio más barato de otra cadena (marcado en cada comida).`}
              {coste.sinPrecio.length > 0 &&
                ` Sin precio en ninguna cadena: ${coste.sinPrecio.map((id) => INGREDIENTES_POR_ID[id]?.nombre ?? id).join(', ')}.`}
            </p>
          </>
        )}
      </div>

      <div className="cm-plan">
        <p className="pequeno suave">{props.resumenPlan}</p>
        {props.limitado && (
          <p className="pequeno suave">Tus calorías se han subido al mínimo de seguridad (no bajan de tu gasto en reposo).</p>
        )}
        <button type="button" className="enlace" onClick={props.irPerfil}>
          Cambiar objetivo o estilo
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Tarjeta de comida

function TarjetaComida({ comida, precios, coste, onCambiar }: {
  comida: ComidaDelDia;
  precios: Precios | null;
  coste: CosteLista | null;
  onCambiar: () => void;
}) {
  const [verPasos, setVerPasos] = useState(false);
  const { receta, macros: m, momento } = comida;
  const baja = m.proteina < PROTEINA_MIN_TOMA;
  const idPasos = `cm-pasos-${momento}`;
  return (
    <article className="tarjeta cm-comida" aria-labelledby={`cm-receta-${momento}`}>
      <div className="fila">
        <span className="cm-momento">{NOMBRE_MOMENTO[momento]}</span>
        <span className="num cm-kcal-comida">
          {entero(m.kcal)} kcal{coste && <span className="suave"> · {euros(coste.total)}</span>}
        </span>
      </div>
      <h3 className="h3" id={`cm-receta-${momento}`}>{receta.nombre}</h3>
      <div className="cm-macros num">
        <span className={baja ? 'chip cm-chip-baja' : 'chip acento'}>
          {g(m.proteina)} proteína
        </span>
        <span className="chip">{g(m.hidratos)} hidratos</span>
        <span className="chip">{g(m.grasa)} grasa</span>
      </div>
      {baja && (
        <p className="pequeno cm-texto-baja">Menos de {PROTEINA_MIN_TOMA} g de proteína en esta toma.</p>
      )}
      <ul className="cm-ingredientes">
        {comida.gramos.map(([id, gr]) => {
          const c = coste?.porIngrediente[id];
          return (
            <li key={id}>
              <span>
                {INGREDIENTES_POR_ID[id]?.nombre ?? id}
                {c?.otraCadena && <small className="suave"> · precio de {nombreCadena(precios, c.cadena)}</small>}
                {precios && coste && !c && <small className="suave"> · sin precio</small>}
              </span>
              <span className="num cm-cantidad">{textoCantidad(id, gr)}</span>
            </li>
          );
        })}
      </ul>
      {comida.factor !== 1 && (
        <p className="pequeno suave">
          Cantidades ajustadas a tus calorías (×{comida.factor.toLocaleString('es-ES', { maximumFractionDigits: 2 })} sobre la receta base).
        </p>
      )}
      <div className="cm-acciones">
        {receta.pasos && (
          <button type="button" className="boton secundario" aria-expanded={verPasos} aria-controls={idPasos} onClick={() => setVerPasos((v) => !v)}>
            {verPasos ? 'Ocultar preparación' : 'Ver preparación'}
          </button>
        )}
        <button type="button" className="boton secundario" onClick={onCambiar} aria-label={`Cambiar receta de ${conArticulo(momento)}`}>
          <Icono nombre="cambiar" tam={18} />
          Cambiar
        </button>
      </div>
      {receta.pasos && verPasos && (
        <p id={idPasos} className="cm-pasos">{receta.pasos}</p>
      )}
    </article>
  );
}

// ---------------------------------------------------------------- Recomendaciones

function Recomendaciones({ diaCalc, objetivos, precios, cadena, estilo, pesoKg, rutina, cuando }: {
  diaCalc: DiaCalculado;
  objetivos: Objetivos;
  precios: Precios | null;
  cadena: string;
  estilo: Parameters<typeof complementoProteina>[3];
  pesoKg: number;
  rutina: string | null;
  /** "Hoy" o "El martes" */
  cuando: string;
}) {
  const t = diaCalc.total;
  const deficit = faltaProteina(diaCalc, objetivos);
  const comp = complementoProteina(precios, cadena, deficit, estilo);
  const bajas = tomasBajasEnProteina(diaCalc);
  const entreno = consejoEntreno(diaCalc, rutina, pesoKg);
  const desvio = objetivos.kcal > 0 ? (t.kcal - objetivos.kcal) / objetivos.kcal : 0;
  const candidatos = estilo === 'vegetariana' ? 'queso batido, claras, skyr y lentejas' : 'queso batido, claras, atún, skyr, pollo y lentejas';

  return (
    <>
      {Math.abs(desvio) > 0.1 && diaCalc.comidas.length > 0 && (
        <Consejo icono="editar" titulo={desvio > 0 ? 'Este día se pasa de calorías' : 'Este día se queda corto de calorías'}>
          Las raciones ya están al {desvio > 0 ? 'mínimo' : 'máximo'} y el día queda en {entero(t.kcal)} kcal frente a{' '}
          {entero(objetivos.kcal)}. Cambia alguna receta por otra más {desvio > 0 ? 'ligera' : 'contundente'}.
        </Consejo>
      )}

      {deficit > 0 && comp ? (
        <Consejo icono="mas" titulo={`Te faltan ${g(deficit)} de proteína`}>
          <p>
            Añade <b>{comp.cantidad} de {comp.nombre.toLowerCase()}</b>: {g(comp.proteina)} de proteína y {entero(comp.kcal)} kcal
            {comp.coste != null && comp.cadena && (
              <>
                {' '}por <b>{euros(comp.coste)}</b> en {nombreCadena(precios, comp.cadena)}
              </>
            )}
            .
          </p>
          <p className="suave pequeno">
            {comp.gProtEuro != null
              ? `Es lo que más proteína da por euro (${entero(comp.gProtEuro)} g/€) entre ${candidatos}${comp.otraCadena ? `; ${nombreCadena(precios, cadena)} no tiene ninguno con precio, así que se toma de otra cadena` : ` en ${nombreCadena(precios, cadena)}`}.`
              : 'Sin precios cargados: se elige el que más proteína aporta por caloría.'}
            {comp.parcial && ` Con esta ración cubres ${g(comp.proteina)}; para el resto, cambia alguna receta por otra con más proteína.`}
          </p>
        </Consejo>
      ) : (
        diaCalc.comidas.length > 0 && (
          <Consejo icono="check" titulo="Proteína del día cubierta">
            {g(t.proteina)} de {g(objetivos.proteina)} ({entero((t.proteina / Math.max(1, objetivos.proteina)) * 100)} % del objetivo).
          </Consejo>
        )
      )}

      {diaCalc.comidas.length > 0 && (
        <Consejo icono="reloj" titulo={bajas.length ? 'Reparte mejor la proteína' : 'Buen reparto de la proteína'}>
          <p>
            La ISSN recomienda tomar entre 20 y 40 g de proteína en cada toma, cada 3–4 horas.
            {bajas.length > 0 && ' Se quedan por debajo:'}
          </p>
          {bajas.length > 0 ? (
            <ul className="cm-lista-tomas">
              {bajas.map((c) => (
                <li key={c.momento}>
                  <span>{NOMBRE_MOMENTO[c.momento]} · {c.receta.nombre}</span>
                  <b className="num">{g(c.macros.proteina)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="suave pequeno">Todas tus tomas {cuando === 'Hoy' ? 'de hoy' : 'de ese día'} llegan al menos a 20 g.</p>
          )}
        </Consejo>
      )}

      {entreno && entreno.comida && (
        <Consejo icono="entreno" titulo={`${cuando} toca ${entreno.rutina}`}>
          <p>
            Tu toma con más hidratos es {conArticulo(entreno.comida.momento)} ({entreno.comida.receta.nombre.toLowerCase()},{' '}
            {g(entreno.comida.macros.hidratos)}): hazla 1–3 horas antes de entrenar o justo después para rendir y recargar glucógeno.
          </p>
          {entreno.postEntreno && (
            <p>
              Después del entreno, procura una toma con 20–40 g de proteína: {conArticulo(entreno.postEntreno.momento)} lleva{' '}
              {g(entreno.postEntreno.macros.proteina)}.
            </p>
          )}
          <p className="suave pequeno num">
            {cuando === 'Hoy' ? 'Hoy sumas' : 'Ese día sumas'} {g(entreno.hidratosDia)} de hidratos ({entreno.hidratosKg.toLocaleString('es-ES', { maximumFractionDigits: 1 })} g por kg de peso).
          </p>
        </Consejo>
      )}
    </>
  );
}

function Consejo({ icono, titulo, children }: { icono: string; titulo: string; children: ReactNode }) {
  return (
    <section className="tarjeta cm-consejo">
      <div className="fila-inicio">
        <span className="cm-icono-consejo"><Icono nombre={icono} tam={18} /></span>
        <h3 className="h3">{titulo}</h3>
      </div>
      <div className="cm-cuerpo-consejo">{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------- Semana

function Semana({ costeSemana, nombreCadena: cadena, irCompra, regenerar }: {
  costeSemana: CosteLista | null;
  nombreCadena: string;
  irCompra: () => void;
  regenerar: () => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [hecho, setHecho] = useState(false);
  return (
    <section className="tarjeta">
      <div className="fila">
        <div>
          <h3 className="h3">Lista de la compra</h3>
          <p className="suave pequeno">
            {costeSemana
              ? `Comida de la semana en ${cadena}: unos ${euros(costeSemana.total)} (parte proporcional)`
              : 'Todo lo que necesitas para los 7 días'}
          </p>
        </div>
      </div>
      <button type="button" className="boton bloque" onClick={irCompra}>
        <Icono nombre="compra" tam={20} />
        Ver lista de la compra
      </button>

      {!confirmar ? (
        <button type="button" className="boton secundario bloque" onClick={() => { setConfirmar(true); setHecho(false); }}>
          <Icono nombre="cambiar" tam={18} />
          Regenerar semana
        </button>
      ) : (
        <div className="caja cm-confirmar" role="group" aria-labelledby="cm-confirmar-texto">
          <p id="cm-confirmar-texto" className="pequeno">
            Se cambiarán las recetas de los 7 días por una combinación nueva ajustada a tus macros. Los cambios que hayas hecho a mano se perderán.
          </p>
          <div className="rejilla-2">
            <button type="button" className="boton secundario cm-cancelar" onClick={() => setConfirmar(false)}>Cancelar</button>
            <button type="button" className="boton" onClick={() => { regenerar(); setConfirmar(false); setHecho(true); }}>
              Regenerar
            </button>
          </div>
        </div>
      )}
      {hecho && <p className="pequeno cm-hecho"><Icono nombre="check" tam={16} /> Semana nueva generada.</p>}
      <p className="solo-lector" aria-live="polite">{hecho ? 'Semana nueva generada.' : ''}</p>
    </section>
  );
}

// ---------------------------------------------------------------- Ranking proteína por euro

function Ranking({ precios, cadena }: { precios: Precios; cadena: string }) {
  const [filtro, setFiltro] = useState<'todas' | 'cadena'>('todas');
  const lista = rankingProteina(precios, filtro === 'cadena' ? cadena : null);
  return (
    <section className="tarjeta" aria-labelledby="cm-ranking">
      <h2 className="h2" id="cm-ranking">Proteína por euro</h2>
      <p className="suave pequeno">Productos de supermercado con más gramos de proteína por cada euro, con precios de hoy.</p>
      <div className="cm-filtro">
      <Segmentos
        etiqueta="Supermercados del ranking"
        valor={filtro}
        onCambio={setFiltro}
        opciones={[
          { id: 'todas', nombre: 'Todos' },
          { id: 'cadena', nombre: `Solo ${nombreCadena(precios, cadena)}` },
        ]}
      />
      </div>
      {lista.length === 0 ? (
        <p className="vacio">No hay productos de {nombreCadena(precios, cadena)} en el ranking.</p>
      ) : (
        <ol className="cm-ranking lista">
          {lista.map((x, i) => (
            <li key={`${x.cadena}-${x.nombre}-${i}`}>
              <span className="cm-puesto num" aria-hidden="true">{i + 1}</span>
              {(() => {
                const contenido = (
                  <>
                    <span className="cm-nombre-producto">
                      {x.nombre}
                      {x.url && <> <Icono nombre="externo" tam={14} /></>}
                    </span>
                    <small className="suave num">
                      {nombreCadena(precios, x.cadena)} · {euros(x.precio)} · {x.prot100.toLocaleString('es-ES')} g de proteína/100 g
                    </small>
                    {x.url && <span className="solo-lector"> (abre la web de {nombreCadena(precios, x.cadena)})</span>}
                  </>
                );
                return x.url ? (
                  <a href={x.url} target="_blank" rel="noopener noreferrer" className="cm-producto">{contenido}</a>
                ) : (
                  <div className="cm-producto">{contenido}</div>
                );
              })()}
              <b className="num cm-gpe">
                {entero(x.gProtEuro)}
                <small> g/€</small>
              </b>
            </li>
          ))}
        </ol>
      )}
      <p className="suave pequeno">
        La nutrición de estos productos viene de Open Food Facts y puede tener errores: compruébala en la etiqueta antes de comprar.
      </p>
    </section>
  );
}
