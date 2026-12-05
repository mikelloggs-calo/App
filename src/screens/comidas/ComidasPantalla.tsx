import { useEffect, useMemo, useState } from 'react';
import { Cabecera, Icono, SelectorDias } from '../../components/comunes.tsx';
import { INGREDIENTES_POR_ID } from '../../data/ingredientes.ts';
import { MOMENTOS, type Momento } from '../../data/recetas.ts';
import { euros, type Precios } from '../../lib/compra.ts';
import { DIAS, hoyIndice, LETRAS } from '../../lib/estado.ts';
import { ESTILOS, type Perfil } from '../../lib/nutricion.ts';
import {
  ajustarPlan,
  calcularDia,
  calcularSemana,
  generarPlan,
  momentosDelDia,
  siguienteReceta,
  textoCantidad,
  type ComidaDelDia,
} from '../../lib/plan.ts';
import type { PropsPantalla } from '../tipos.ts';
import './comidas.css';
import { costeDia, costeLista, nombreCadena, type CosteLista } from './costes.ts';

const NOMBRE_MOMENTO = Object.fromEntries(MOMENTOS.map((m) => [m.id, m.nombre])) as Record<Momento, string>;
/** "el desayuno", "la comida"… */
const conArticulo = (m: Momento) => (m === 'desayuno' ? 'el ' : 'la ') + NOMBRE_MOMENTO[m].toLowerCase();
const personas = (n: number) => (n === 1 ? '1 persona' : `${n} personas`);

function lunesDeEstaSemana(): Date {
  const hoy = new Date();
  const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  lunes.setDate(lunes.getDate() - hoyIndice(hoy));
  return lunes;
}

/** "Cocina mediterránea · 4 comidas al día · para 2 personas · sin atún y huevos" */
function resumenPreferencias(p: Perfil): string {
  const partes = [`Cocina ${ESTILOS[p.estilo].nombre.toLowerCase()}`, `${p.comidasDia} comidas al día`, `para ${personas(p.raciones)}`];
  if (p.evitar.length) {
    const nombres = p.evitar.map((id) => (INGREDIENTES_POR_ID[id]?.nombre ?? id).toLowerCase());
    const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0];
    partes.push(`sin ${lista}`);
  }
  return partes.join(' · ');
}

export default function ComidasPantalla({ estado, actualizar, precios, ir }: PropsPantalla) {
  const { perfil } = estado;
  const [dia, setDia] = useState(hoyIndice);
  const lunes = useMemo(lunesDeEstaSemana, []);
  const momentos = useMemo(() => momentosDelDia(perfil.comidasDia), [perfil.comidasDia]);
  const p = precios.precios;

  // Si has cambiado de estilo, de número de comidas o de alimentos a evitar, se sustituyen
  // solo las recetas que ya no encajan.
  const [rehecho, setRehecho] = useState(false);
  useEffect(() => {
    const ajustado = ajustarPlan(estado.plan, perfil.estilo, perfil.comidasDia, perfil.evitar);
    if (!ajustado) return;
    actualizar({ plan: ajustado });
    setRehecho(true);
  }, [estado.plan, perfil, actualizar]);

  const diaCalc = useMemo(() => calcularDia(estado.plan[dia] ?? {}, momentos, perfil.raciones), [estado.plan, dia, momentos, perfil.raciones]);
  const coste = useMemo(() => (p ? costeDia(p, estado.cadena, diaCalc) : null), [p, estado.cadena, diaCalc]);
  const costeSemana = useMemo(() => {
    if (!p) return null;
    const semana = calcularSemana(estado.plan, momentos, perfil.raciones);
    return costeLista(p, estado.cadena, semana.flatMap((d) => d.comidas.flatMap((c) => c.gramos)));
  }, [p, estado.cadena, estado.plan, momentos, perfil.raciones]);

  const cambiarReceta = (m: Momento) =>
    actualizar((e) => ({
      plan: Array.from({ length: 7 }, (_, i) => {
        const d = { ...(e.plan[i] ?? {}) };
        if (i === dia) d[m] = siguienteReceta(d[m], m, e.perfil.estilo, e.perfil.evitar);
        return d;
      }),
    }));

  return (
    <>
      <Cabecera ante={`Plan de la semana · ${personas(perfil.raciones)}`} titulo="Comidas" />

      {!estado.perfilConfigurado && (
        <div className="aviso cm-aviso-perfil">
          <p>Elige tu estilo de alimentación, cuántas personas coméis y lo que prefieres evitar para que el plan se adapte a ti.</p>
          <button type="button" className="enlace" onClick={() => ir('perfil')}>
            <Icono nombre="persona" tam={18} />
            Mis preferencias
          </button>
        </div>
      )}

      {rehecho && (
        <p className="aviso" role="status">
          Hemos cambiado las recetas que ya no encajaban con tus preferencias.
        </p>
      )}

      <SelectorDias dia={dia} onDia={setDia} lunes={lunes} letras={LETRAS} />

      <section className="tarjeta" aria-labelledby="cm-dia">
        <div className="fila">
          <h2 className="h2" id="cm-dia">{DIAS[dia]}</h2>
          {p && coste && <b className="cm-precio num">{euros(coste.total)}</b>}
        </div>
        <Coste
          coste={coste}
          precios={p}
          cargando={precios.cargando}
          error={precios.error}
          cadena={estado.cadena}
          onCadena={(cadena) => actualizar({ cadena })}
        />
        <div className="cm-plan">
          <p className="pequeno suave">{resumenPreferencias(perfil)}</p>
          <button type="button" className="enlace" onClick={() => ir('perfil')}>
            Cambiar preferencias
          </button>
        </div>
      </section>

      <h2 className="etiqueta">Comidas del {DIAS[dia].toLowerCase()}</h2>
      {diaCalc.comidas.length === 0 && <p className="vacio">No hay recetas para este día. Regenera la semana o revisa los alimentos a evitar.</p>}
      {diaCalc.comidas.map((c) => (
        <TarjetaComida
          key={c.momento}
          comida={c}
          precios={p}
          coste={p ? costeLista(p, estado.cadena, c.gramos) : null}
          onCambiar={() => cambiarReceta(c.momento)}
        />
      ))}

      <h2 className="etiqueta">Tu semana</h2>
      <Semana
        costeSemana={costeSemana}
        nombreCadena={nombreCadena(p, estado.cadena)}
        irCompra={() => ir('compra')}
        regenerar={() =>
          actualizar((e) => ({
            plan: generarPlan(e.perfil.estilo, e.perfil.comidasDia, 1 + Math.floor(Math.random() * 1e6), e.perfil.evitar),
          }))
        }
      />
    </>
  );
}

// ---------------------------------------------------------------- Coste del día

function Coste(props: {
  coste: CosteLista | null;
  precios: Precios | null;
  cargando: boolean;
  error: string | null;
  cadena: string;
  onCadena: (c: string) => void;
}) {
  const { coste, precios: p } = props;
  if (props.cargando) return <p className="suave pequeno">Cargando precios…</p>;
  if (!p)
    return (
      <p className="aviso">
        No se han podido cargar los precios{props.error ? ` (${props.error})` : ''}. El plan funciona igual, pero sin costes.
      </p>
    );
  if (!coste) return null;
  return (
    <div className="cm-coste">
      <p>
        Coste del día en <b>{nombreCadena(p, props.cadena)}</b>
      </p>
      <div className="cm-cadenas" role="group" aria-label="Supermercado">
        {p.cadenas.map((c) => (
          <button key={c.id} type="button" aria-pressed={c.id === props.cadena} onClick={() => props.onCadena(c.id)}>
            {c.nombre}
          </button>
        ))}
      </div>
      <p className="suave pequeno">
        Parte proporcional de lo que se usa ese día, con precios del{' '}
        {new Date(p.generado).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.
        {coste.deOtras.length > 0 &&
          ` ${coste.deOtras.length === 1 ? '1 ingrediente no está' : `${coste.deOtras.length} ingredientes no están`} en ${nombreCadena(p, props.cadena)}: se usa el precio más barato de otra cadena (marcado en cada comida).`}
        {coste.sinPrecio.length > 0 &&
          ` Sin precio en ninguna cadena: ${coste.sinPrecio.map((id) => INGREDIENTES_POR_ID[id]?.nombre ?? id).join(', ')}.`}
      </p>
    </div>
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
  const { receta, momento } = comida;
  const idPasos = `cm-pasos-${momento}`;
  return (
    <article className="tarjeta cm-comida" aria-labelledby={`cm-receta-${momento}`}>
      <div className="fila">
        <span className="cm-momento">{NOMBRE_MOMENTO[momento]}</span>
        {coste && <span className="num cm-coste-comida">{euros(coste.total)}</span>}
      </div>
      <h3 className="h3" id={`cm-receta-${momento}`}>{receta.nombre}</h3>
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
            Se cambiarán las recetas de los 7 días por una combinación nueva. Los cambios que hayas hecho a mano se perderán.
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
