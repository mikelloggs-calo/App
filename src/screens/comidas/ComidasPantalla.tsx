import { memo, useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Cabecera, Esqueleto, Icono, SelectorDias } from '../../components/comunes.tsx';
import { INGREDIENTES_POR_ID } from '../../data/ingredientes.ts';
import type { Momento } from '../../data/recetas.ts';
import { euros, type Precios } from '../../lib/compra.ts';
import { DIAS, hoyIndice, LETRAS } from '../../lib/estado.ts';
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
import { costeLista, costesDelDia, nombreCadena, type CosteLista } from './costes.ts';
import { conArticulo, direccionDia, ICONO_MOMENTO, lunesDe, NOMBRE_MOMENTO, personas, resumenPreferencias } from './textos.ts';

export default function ComidasPantalla({ estado, actualizar, precios, ir }: PropsPantalla) {
  const { perfil, plan, cadena } = estado;
  const [dia, setDia] = useState(hoyIndice);
  // 0 = sin animación (primer render); 1/-1 = el día nuevo entra por la derecha/izquierda.
  const [direccion, setDireccion] = useState<-1 | 0 | 1>(0);
  const lunes = useMemo(() => lunesDe(new Date()), []);
  const momentos = useMemo(() => momentosDelDia(perfil.comidasDia), [perfil.comidasDia]);
  const p = precios.precios;
  const cargando = precios.cargando && !p;

  // Si has cambiado de estilo, de número de comidas o de alimentos a evitar, se sustituyen
  // solo las recetas que ya no encajan.
  const [rehecho, setRehecho] = useState(false);
  useEffect(() => {
    const ajustado = ajustarPlan(plan, perfil.estilo, perfil.comidasDia, perfil.evitar);
    if (!ajustado) return;
    actualizar({ plan: ajustado });
    setRehecho(true);
  }, [plan, perfil, actualizar]);

  const diaCalc = useMemo(() => calcularDia(plan[dia] ?? {}, momentos, perfil.raciones), [plan, dia, momentos, perfil.raciones]);
  const costes = useMemo(() => (p ? costesDelDia(p, cadena, diaCalc) : null), [p, cadena, diaCalc]);
  const costeSemana = useMemo(() => {
    if (!p) return null;
    const semana = calcularSemana(plan, momentos, perfil.raciones);
    return costeLista(p, cadena, semana.flatMap((d) => d.comidas.flatMap((c) => c.gramos)));
  }, [p, cadena, plan, momentos, perfil.raciones]);

  const cambiarDia = useCallback((d: number) => {
    setDireccion(direccionDia(dia, d) || 1);
    setDia(d);
  }, [dia]);

  const cambiarReceta = useCallback(
    (m: Momento) =>
      actualizar((e) => ({
        plan: Array.from({ length: 7 }, (_, i) => {
          const d = { ...(e.plan[i] ?? {}) };
          if (i === dia) d[m] = siguienteReceta(d[m], m, e.perfil.estilo, e.perfil.evitar);
          return d;
        }),
      })),
    [actualizar, dia],
  );
  const regenerar = useCallback(
    () =>
      actualizar((e) => ({
        plan: generarPlan(e.perfil.estilo, e.perfil.comidasDia, 1 + Math.floor(Math.random() * 1e6), e.perfil.evitar),
      })),
    [actualizar],
  );

  const fecha = new Date(lunes);
  fecha.setDate(lunes.getDate() + dia);
  const nombreTienda = nombreCadena(p, cadena);
  const nota = costes && notaCostes(costes.dia, p!, cadena);

  return (
    <>
      <Cabecera ante={`Plan de la semana · para ${personas(perfil.raciones)}`} titulo="Comidas" />

      {!estado.perfilConfigurado && (
        <div className="aviso cm-aviso-perfil">
          <p>Elige tu estilo de cocina, cuántas personas coméis y lo que prefieres evitar para que el plan se adapte a ti.</p>
          <button type="button" className="enlace" onClick={() => ir('perfil')}>
            <Icono nombre="persona" tam={18} />
            Mis preferencias
          </button>
        </div>
      )}

      {rehecho && (
        <p className="aviso cm-sin-margen" role="status">
          Hemos cambiado las recetas que ya no encajaban con tus preferencias.
        </p>
      )}

      {precios.error && !p && (
        <p className="aviso cm-sin-margen">
          No se han podido cargar los precios ({precios.error}). El plan funciona igual, pero sin costes.
        </p>
      )}

      <SelectorDias dia={dia} onDia={cambiarDia} lunes={lunes} letras={LETRAS} />

      <div key={dia} className="cm-dia" data-direccion={direccion}>
        <section className="cm-cabecera-dia" aria-labelledby="cm-dia">
          <div className="cm-titulo-dia">
            <h2 className="h2" id="cm-dia">{DIAS[dia]}</h2>
            <p className="cm-sin-margen suave pequeno">
              {fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}
            </p>
          </div>
          {cargando ? (
            <div className="cm-total-dia" aria-hidden="true">
              <Esqueleto alto={24} ancho={84} radio={6} />
              <Esqueleto alto={12} ancho={64} radio={6} />
            </div>
          ) : (
            costes && (
              <div className="cm-total-dia">
                <b className="num cm-precio">{euros(costes.dia.total)}</b>
                <span className="suave pequeno">en {nombreTienda}</span>
              </div>
            )
          )}
        </section>
        {cargando && <span className="solo-lector" role="status">Cargando los precios del día</span>}
        {nota && <p className="cm-sin-margen suave pequeno cm-nota">{nota}</p>}

        {diaCalc.comidas.length === 0 ? (
          <p className="vacio tarjeta">No hay recetas para este día. Regenera la semana o revisa los alimentos a evitar.</p>
        ) : (
          diaCalc.comidas.map((c) => (
            <TarjetaComida key={c.momento} comida={c} raciones={perfil.raciones} precios={p} cargando={cargando}
              coste={costes?.comidas[c.momento] ?? null} onCambiar={cambiarReceta} />
          ))
        )}
      </div>

      <Semana
        costeSemana={costeSemana}
        cargando={cargando}
        precios={p}
        cadena={cadena}
        onCadena={(c) => actualizar({ cadena: c })}
        preferencias={resumenPreferencias(perfil)}
        irPerfil={() => ir('perfil')}
        irCompra={() => ir('compra')}
        regenerar={regenerar}
      />
    </>
  );
}

/** Explica de dónde salen los precios que no son de la cadena elegida y qué no tiene precio. */
function notaCostes(c: CosteLista, p: Precios, cadena: string): string | null {
  const partes: string[] = [];
  if (c.deOtras.length)
    partes.push(
      `${c.deOtras.length === 1 ? '1 ingrediente no está' : `${c.deOtras.length} ingredientes no están`} en ${nombreCadena(p, cadena)}: se cuenta con el precio más barato de otra tienda.`,
    );
  if (c.sinPrecio.length) partes.push(`Sin precio: ${c.sinPrecio.map((id) => (INGREDIENTES_POR_ID[id]?.nombre ?? id).toLowerCase()).join(', ')}.`);
  return partes.length ? partes.join(' ') : null;
}

// ---------------------------------------------------------------- Tarjeta de comida

const TarjetaComida = memo(function TarjetaComida({ comida, raciones, precios, cargando, coste, onCambiar }: {
  comida: ComidaDelDia;
  raciones: number;
  precios: Precios | null;
  cargando: boolean;
  coste: CosteLista | null;
  onCambiar: (m: Momento) => void;
}) {
  const { receta, momento } = comida;
  const [verPasos, setVerPasos] = useState(false);
  // Al cambiar de receta: se cierra la preparación y el contenido entra con un fundido.
  const [recetaPrevia, setRecetaPrevia] = useState(receta.id);
  const [cambiada, setCambiada] = useState(false);
  if (receta.id !== recetaPrevia) {
    setRecetaPrevia(receta.id);
    setVerPasos(false);
    setCambiada(true);
  }
  const idTitulo = useId();
  const idPasos = useId();

  return (
    <article className="tarjeta cm-comida" data-momento={momento} aria-labelledby={idTitulo}>
      <div className="cm-comida-cabecera">
        <span className="cm-momento">
          <span className="cm-momento-icono" aria-hidden="true"><Icono nombre={ICONO_MOMENTO[momento]} tam={18} /></span>
          {NOMBRE_MOMENTO[momento]}
        </span>
        {cargando ? (
          <Esqueleto alto={16} ancho={52} radio={5} />
        ) : (
          coste && <span className="num cm-coste-comida" aria-label={`Coste: ${euros(coste.total)}`}>{euros(coste.total)}</span>
        )}
      </div>

      <div key={receta.id} className={cambiada ? 'cm-receta cm-receta-nueva' : 'cm-receta'}>
        <h3 className="cm-nombre-receta" id={idTitulo}>{receta.nombre}</h3>
        <p className="cm-sin-margen suave pequeno">Cantidades para {personas(raciones)}</p>
        <ul className="cm-ingredientes">
          {comida.gramos.map(([id, gr]) => {
            const c = coste?.porIngrediente[id];
            return (
              <li key={id}>
                <span className="cm-ingrediente">
                  {INGREDIENTES_POR_ID[id]?.nombre ?? id}
                  {c?.otraCadena && <small className="cm-marca">precio de {nombreCadena(precios, c.cadena)}</small>}
                  {precios && coste && !c && <small className="cm-marca">sin precio</small>}
                </span>
                <span className="num cm-cantidad">{textoCantidad(id, gr)}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="cm-acciones">
        {receta.pasos && (
          <button type="button" className="boton secundario" aria-expanded={verPasos} aria-controls={idPasos}
            onClick={() => setVerPasos((v) => !v)}>
            Preparación
            <span className="cm-chevron" aria-hidden="true"><Icono nombre="abajo" tam={18} /></span>
          </button>
        )}
        <button type="button" className="boton secundario" onClick={() => onCambiar(momento)}
          aria-label={`Cambiar receta de ${conArticulo(momento)}`}>
          <Icono nombre="cambiar" tam={18} />
          Cambiar
        </button>
      </div>
      {receta.pasos && (
        <div id={idPasos} className="cm-desplegable" data-abierto={verPasos} inert={!verPasos}>
          <div className="cm-desplegable-dentro">
            <p className="cm-pasos">{receta.pasos}</p>
          </div>
        </div>
      )}
    </article>
  );
});

// ---------------------------------------------------------------- Semana

function Semana({ costeSemana, cargando, precios, cadena, onCadena, preferencias, irPerfil, irCompra, regenerar }: {
  costeSemana: CosteLista | null;
  cargando: boolean;
  precios: Precios | null;
  cadena: string;
  onCadena: (c: string) => void;
  preferencias: string;
  irPerfil: () => void;
  irCompra: () => void;
  regenerar: () => void;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [hecho, setHecho] = useState(false);
  return (
    <section className="tarjeta cm-semana" aria-labelledby="cm-semana">
      <div className="cm-semana-cabecera">
        <h2 className="h2" id="cm-semana">Tu semana</h2>
        {cargando ? (
          <Esqueleto alto={22} ancho={88} radio={6} />
        ) : (
          costeSemana && <b className="num cm-precio">{euros(costeSemana.total)}</b>
        )}
      </div>
      <p className="cm-sin-margen suave pequeno cm-parrafo">
        {cargando
          ? 'Calculando lo que cuesta la semana…'
          : costeSemana
            ? `Lo que se usa en los 7 días con precios de ${nombreCadena(precios, cadena)} (parte proporcional de cada envase).`
            : 'Todo lo que necesitas para los 7 días está en la lista de la compra.'}
      </p>

      {precios && precios.cadenas.length > 1 && (
        <div className="cm-cadenas" role="group" aria-label="Supermercado para los costes">
          {precios.cadenas.map((c) => (
            <button key={c.id} type="button" className="pulsable" aria-pressed={c.id === cadena} onClick={() => onCadena(c.id)}>
              {c.nombre}
            </button>
          ))}
        </div>
      )}

      <div className="cm-plan">
        <p className="cm-sin-margen pequeno cm-parrafo">{preferencias}</p>
        <button type="button" className="enlace" onClick={irPerfil}>Cambiar preferencias</button>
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
        <div className="cm-confirmar" role="group" aria-labelledby="cm-confirmar-texto">
          <p id="cm-confirmar-texto" className="pequeno">
            Se cambiarán las recetas de los 7 días por una combinación nueva. Los cambios que hayas hecho a mano se perderán.
          </p>
          <div className="rejilla-2">
            <button type="button" className="boton secundario" onClick={() => setConfirmar(false)}>Cancelar</button>
            <button type="button" className="boton" onClick={() => { regenerar(); setConfirmar(false); setHecho(true); }}>
              Regenerar
            </button>
          </div>
        </div>
      )}
      {hecho && <p className="cm-sin-margen pequeno cm-hecho"><Icono nombre="check" tam={16} /> Semana nueva generada.</p>}
      <p className="solo-lector" aria-live="polite">{hecho ? 'Semana nueva generada.' : ''}</p>
    </section>
  );
}
