// Cálculos de la pestaña Compra (sin React, para poder probarlos).
import { INGREDIENTES_POR_ID, type Seccion } from '../../data/ingredientes.ts';
import {
  cestaOptima,
  euros,
  listaCompra,
  masBarato,
  resumenPorCadena,
  type LineaCompra,
  type OpcionProducto,
  type Precios,
  type ResumenCadena,
} from '../../lib/compra.ts';
import type { Estado } from '../../lib/estado.ts';
import { calcularSemana, ingredientesSemana, momentosDelDia } from '../../lib/plan.ts';

/** Orden de las secciones, más o menos el del recorrido por el súper. */
export const ORDEN_SECCIONES: (Seccion | 'Otros')[] = [
  'Fruta y verdura',
  'Carne y pescado',
  'Lácteos y huevos',
  'Panadería',
  'Despensa',
  'Congelados',
  'Otros',
];

/** Gramos de cada ingrediente que pide el plan de la semana. */
export function necesidadesSemana(estado: Pick<Estado, 'perfil' | 'plan'>): Record<string, number> {
  return ingredientesSemana(
    calcularSemana(estado.plan, momentosDelDia(estado.perfil.comidasDia), estado.perfil.raciones ?? 1),
  );
}

/** La cadena guardada, o la primera disponible si ya no está en los precios. */
export function cadenaActiva(precios: Precios | null, cadena: string): string {
  if (!precios?.cadenas.length) return cadena;
  return precios.cadenas.some((c) => c.id === cadena) ? cadena : precios.cadenas[0].id;
}

export function agruparPorSeccion(lineas: LineaCompra[]): { seccion: Seccion | 'Otros'; lineas: LineaCompra[] }[] {
  return ORDEN_SECCIONES.map((seccion) => ({ seccion, lineas: lineas.filter((l) => l.seccion === seccion) })).filter(
    (g) => g.lineas.length,
  );
}

export interface ResumenSemana {
  total: number;
  pendiente: number;
  conPrecio: number;
  sinPrecio: string[];
  comprados: number;
  productos: number;
}

/** Total de la semana en la cadena elegida y lo que falta por comprar (sin lo ya marcado). */
export function resumenSemana(lineas: LineaCompra[], marcados: Record<string, boolean>): ResumenSemana {
  const r: ResumenSemana = { total: 0, pendiente: 0, conPrecio: 0, sinPrecio: [], comprados: 0, productos: lineas.length };
  for (const l of lineas) {
    const marcado = !!marcados[l.id];
    if (marcado) r.comprados++;
    if (l.coste == null) {
      r.sinPrecio.push(l.nombre);
      continue;
    }
    r.conPrecio++;
    r.total += l.coste;
    if (!marcado) r.pendiente += l.coste;
  }
  return r;
}

export interface Comparativa {
  cadenas: ResumenCadena[];
  optima: ReturnType<typeof cestaOptima>;
  /**
   * Ahorro de la cesta óptima frente a la cadena elegida, contando solo los productos que
   * la cadena elegida tiene (para no comparar cestas distintas). Null si no hay con qué comparar.
   */
  ahorro: { importe: number; productos: number; tiendas: string[] } | null;
}

export function comparativa(precios: Precios, cadena: string, necesidades: Record<string, number>): Comparativa {
  const ids = precios.cadenas.map((c) => c.id);
  const cadenas = resumenPorCadena(precios, necesidades);
  const optima = cestaOptima(precios, necesidades, ids);

  // Misma cesta en las dos: lo que se encuentra en la cadena elegida.
  const propias = listaCompra(precios, cadena, necesidades).filter((l) => l.coste != null);
  let ahorro: Comparativa['ahorro'] = null;
  if (propias.length) {
    const comun = Object.fromEntries(propias.map((l) => [l.id, l.gramos]));
    const totalPropio = propias.reduce((a, l) => a + (l.coste ?? 0), 0);
    const opt = cestaOptima(precios, comun, ids);
    ahorro = { importe: Math.max(0, totalPropio - opt.total), productos: propias.length, tiendas: opt.reparto.map((r) => r.nombre) };
  }
  return { cadenas, optima, ahorro };
}

/** Dónde comprar lo que no tiene la cadena elegida. */
export function alternativaFuera(precios: Precios, linea: LineaCompra, cadena: string) {
  if (linea.coste != null) return null;
  return masBarato(precios, linea.id, linea.gramos, cadena);
}

const esLiquido = (id: string) => !!INGREDIENTES_POR_ID[id]?.liquido;

/** "560 g", "1,5 kg", "1 L", "200 ml" */
export function textoEnvase(g: number, liquido = false): string {
  const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });
  if (g >= 1000) return `${fmt(g / 1000)} ${liquido ? 'L' : 'kg'}`;
  return `${Math.round(g)} ${liquido ? 'ml' : 'g'}`;
}

/** "7,70 €/kg" o "0,83 €/L" */
export function textoPorKg(op: OpcionProducto, id: string): string {
  return `${euros(op.eurKg)}/${esLiquido(id) ? 'L' : 'kg'}`;
}

/** Descripción corta del producto: envase y precios. */
export function detalleProducto(op: OpcionProducto, id: string): string {
  const partes = [op.g ? `${textoEnvase(op.g, esLiquido(id))} · ${euros(op.precio)}` : 'A granel', textoPorKg(op, id)];
  return partes.join(' · ');
}

/** "2 × 4,31 €" o "≈ 1,2 kg a granel" */
export function textoEnvases(l: LineaCompra): string | null {
  if (!l.producto) return null;
  if (l.envases != null) return `${l.envases} ${l.envases === 1 ? 'unidad' : 'unidades'} × ${euros(l.producto.precio)}`;
  return `Al peso: ${textoEnvase(l.gramos, esLiquido(l.id))} × ${textoPorKg(l.producto, l.id)}`;
}

/** "4 de diciembre de 2026, 15:34" (hora local) o el texto tal cual si no es una fecha. */
export function fechaPrecios(iso: string, conHora = true): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const dia = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  if (!conHora) return dia;
  const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return `${dia}, ${hora}`;
}

/** Id para un artículo extra que no choque con los ids de ingredientes. */
export function idExtra(ahora = Date.now(), azar = Math.random()): string {
  return `extra-${ahora.toString(36)}${Math.floor(azar * 1e6).toString(36)}`;
}

/** Estado tras "Nueva compra": todo desmarcado y fuera los extras ya comprados. */
export function nuevaCompra(estado: Pick<Estado, 'marcados' | 'extras'>): Pick<Estado, 'marcados' | 'extras'> {
  return { marcados: {}, extras: estado.extras.filter((x) => !estado.marcados[x.id]) };
}

/** Estado tras "Quitar marcados": se borran los extras marcados (y sus marcas). */
export function quitarExtrasMarcados(estado: Pick<Estado, 'marcados' | 'extras'>): Pick<Estado, 'marcados' | 'extras'> {
  const marcados = { ...estado.marcados };
  const extras = estado.extras.filter((x) => {
    if (!marcados[x.id]) return true;
    delete marcados[x.id];
    return false;
  });
  return { marcados, extras };
}

/** Hay con qué comparar: dos o más supermercados con precios cargados. */
export const hayComparativa = (precios: Precios | null): boolean => (precios?.cadenas.length ?? 0) > 1;

/**
 * Las líneas sin marcar primero y las marcadas al final, sin cambiar el orden dentro de cada grupo.
 * Devuelve el mismo array si ya estaba en ese orden (para no re-renderizar en balde).
 */
export function marcadosAlFinal<T extends { id: string }>(lineas: T[], marcados: Record<string, boolean>): T[] {
  const pendientes: T[] = [];
  const hechos: T[] = [];
  for (const l of lineas) (marcados[l.id] ? hechos : pendientes).push(l);
  if (!hechos.length || !pendientes.length) return lineas;
  const orden = pendientes.concat(hechos);
  return orden.every((l, i) => l === lineas[i]) ? lineas : orden;
}

/** Proporción (0–1) de productos ya en el carro. */
export const progresoCarro = (r: Pick<ResumenSemana, 'comprados' | 'productos'>): number =>
  r.productos ? Math.min(1, r.comprados / r.productos) : 0;
