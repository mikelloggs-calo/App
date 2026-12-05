import { describe, expect, it } from 'vitest';
import { INGREDIENTES_POR_ID } from '../../data/ingredientes.ts';
import { RECETAS, RECETAS_POR_ID } from '../../data/recetas.ts';
import type { OpcionProducto, Precios } from '../../lib/compra.ts';
import { calcularObjetivos, PERFIL_INICIAL, type Estilo, type Objetivo } from '../../lib/nutricion.ts';
import {
  ajustarPlan,
  calcularDia,
  calcularSemana,
  generarPlan,
  momentosDelDia,
  recetasPermitidas,
} from '../../lib/plan.ts';
import {
  complementoProteina,
  consejoEntreno,
  costeDia,
  costeIngrediente,
  faltaProteina,
  rankingProteina,
  tomasBajasEnProteina,
} from './recomendaciones.ts';

const op = (eurKg: number): OpcionProducto => ({ nombre: 'x', marca: null, precio: eurKg, eurKg, g: 1000, url: null, foto: null });
const precios: Precios = {
  generado: '2026-12-05T10:00:00Z',
  fuente: { nombre: '', url: '', actualizado: '' },
  cadenas: [
    { id: 'a', nombre: 'A', productos: 1, fresco: true },
    { id: 'b', nombre: 'B', productos: 1, fresco: true },
    { id: 'c', nombre: 'C', productos: 1, fresco: true },
  ],
  ingredientes: {
    // queso batido: 80 g prot/kg a 2 €/kg = 40 g/€; claras 110 g/kg a 4 €/kg = 27,5 g/€
    queso_batido: { a: [op(2)] },
    claras: { a: [op(4)], b: [op(3)] },
    pollo: { b: [op(7)], c: [op(5)] },
    lentejas: { c: [op(1)] },
    arroz: { a: [op(1)] },
  },
  proteinaPorEuro: [
    { cadena: 'a', nombre: 'P1', precio: 1, eurKg: 1, prot100: 10, kcal100: 100, gProtEuro: 50, url: null },
    { cadena: 'b', nombre: 'P2', precio: 1, eurKg: 1, prot100: 10, kcal100: 100, gProtEuro: 90, url: null },
    { cadena: 'a', nombre: 'P3', precio: 1, eurKg: 1, prot100: 10, kcal100: 100, gProtEuro: 70, url: null },
  ],
};

describe('recetas ampliadas', () => {
  it('ids únicos e ingredientes conocidos', () => {
    expect(new Set(RECETAS.map((r) => r.id)).size).toBe(RECETAS.length);
    for (const r of RECETAS) for (const [id, g] of r.ingredientes) {
      expect(INGREDIENTES_POR_ID[id], `${r.id}: ${id}`).toBeDefined();
      expect(g).toBeGreaterThan(0);
    }
  });
  it('al menos 5 opciones por momento en cada estilo', () => {
    for (const estilo of ['omnivora', 'mediterranea', 'vegetariana'] as const)
      for (const m of momentosDelDia(4)) expect(recetasPermitidas(m, estilo).length).toBeGreaterThanOrEqual(5);
  });
  it('las recetas "veg" no llevan carne ni pescado', () => {
    const carne = ['pollo', 'pavo', 'ternera', 'salmon', 'merluza', 'atun', 'jamon', 'pavo_fiambre'];
    for (const r of RECETAS.filter((x) => x.etiquetas.includes('veg')))
      for (const [id] of r.ingredientes) expect(carne, r.id).not.toContain(id);
  });
});

describe('plan optimizado por calorías', () => {
  const combinaciones: [Estilo, Objetivo, 3 | 4][] = [
    ['omnivora', 'definicion', 4],
    ['mediterranea', 'recomposicion', 3],
    ['vegetariana', 'volumen', 4],
  ];
  it.each(combinaciones)('%s / %s / %i comidas: válido, cerca de las kcal y mejor en proteína que rotar', (estilo, objetivo, comidasDia) => {
    const o = calcularObjetivos({ ...PERFIL_INICIAL, estilo, objetivo, comidasDia });
    const momentos = momentosDelDia(comidasDia);
    const plan = generarPlan(estilo, comidasDia, 5, o);
    expect(plan).toHaveLength(7);
    for (const dia of plan)
      for (const m of momentos) expect(recetasPermitidas(m, estilo).map((r) => r.id)).toContain(dia[m]);
    const dias = calcularSemana(plan, momentos, o);
    for (const d of dias) expect(Math.abs(d.total.kcal - o.kcal) / o.kcal).toBeLessThan(0.12);
    const errorProteina = (ds: typeof dias) => ds.reduce((a, d) => a + Math.max(0, o.proteina - d.total.proteina), 0);
    const rotativo = calcularSemana(generarPlan(estilo, comidasDia, 0), momentos, o);
    expect(errorProteina(dias)).toBeLessThanOrEqual(errorProteina(rotativo));
  });
  it('es determinista con la misma semilla y varía con otra', () => {
    const o = calcularObjetivos(PERFIL_INICIAL);
    expect(generarPlan('omnivora', 4, 3, o)).toEqual(generarPlan('omnivora', 4, 3, o));
    expect(generarPlan('omnivora', 4, 3, o)).not.toEqual(generarPlan('omnivora', 4, 4, o));
  });
  it('no repite la misma receta en el mismo momento dos días seguidos', () => {
    const o = calcularObjetivos(PERFIL_INICIAL);
    const plan = generarPlan('omnivora', 4, 1, o);
    for (let d = 1; d < 7; d++) for (const m of momentosDelDia(4)) expect(plan[d][m]).not.toBe(plan[d - 1][m]);
  });
});

describe('ajustarPlan', () => {
  it('no cambia un plan válido', () => {
    expect(ajustarPlan(generarPlan('omnivora', 4), 'omnivora', 4)).toBeNull();
  });
  it('quita la carne al pasar a vegetariano y rellena la merienda', () => {
    const ajustado = ajustarPlan(generarPlan('omnivora', 3), 'vegetariana', 4)!;
    expect(ajustado).toHaveLength(7);
    for (const dia of ajustado)
      for (const m of momentosDelDia(4)) expect(RECETAS_POR_ID[dia[m]!].etiquetas).toContain('veg');
  });
  it('completa un plan vacío', () => {
    const ajustado = ajustarPlan([], 'mediterranea', 3)!;
    expect(ajustado).toHaveLength(7);
    expect(ajustado.every((d) => d.desayuno && d.comida && d.cena)).toBe(true);
  });
});

describe('costes del día', () => {
  it('usa la cadena elegida y, si falta, la más barata de las demás', () => {
    expect(costeIngrediente(precios, 'a', 'claras', 500)).toEqual({ coste: 2, cadena: 'a', otraCadena: false });
    expect(costeIngrediente(precios, 'a', 'pollo', 200)).toEqual({ coste: 1, cadena: 'c', otraCadena: true });
    expect(costeIngrediente(precios, 'a', 'salmon', 200)).toBeNull();
  });
  it('suma el día e indica qué viene de otra cadena o no tiene precio', () => {
    const o = calcularObjetivos(PERFIL_INICIAL);
    const dia = calcularDia({ comida: 'c-pollo-arroz' }, ['comida'], o);
    const c = costeDia(precios, 'a', dia);
    expect(c.deOtras.map((x) => x.id)).toEqual(['pollo']);
    expect(c.sinPrecio).toEqual(expect.arrayContaining(['brocoli', 'aceite']));
    const [, gPollo] = dia.comidas[0].gramos.find(([id]) => id === 'pollo')!;
    const [, gArroz] = dia.comidas[0].gramos.find(([id]) => id === 'arroz')!;
    expect(c.total).toBeCloseTo((gPollo * 5) / 1000 + (gArroz * 1) / 1000);
  });
});

describe('recomendaciones', () => {
  it('complemento: el de más proteína por euro en la cadena elegida', () => {
    const c = complementoProteina(precios, 'a', 30, 'omnivora')!;
    expect(c.id).toBe('queso_batido');
    expect(c.otraCadena).toBe(false);
    expect(c.gProtEuro).toBeCloseTo(40);
    // 30 g / 8 g por 100 g = 375 g
    expect(c.gramos).toBe(375);
    expect(c.coste).toBeCloseTo(0.75);
    expect(c.proteina).toBeCloseTo(30);
  });
  it('complemento: si la cadena no tiene ninguno, busca en las demás', () => {
    const sinNada = { ...precios, cadenas: [...precios.cadenas, { id: 'd', nombre: 'D', productos: 1, fresco: true }] };
    const c = complementoProteina(sinNada, 'd', 20, 'omnivora')!;
    // lentejas en C: 80 g/kg a 1 €/kg = 80 g/€
    expect(c.id).toBe('lentejas');
    expect(c.cadena).toBe('c');
    expect(c.otraCadena).toBe(true);
  });
  it('complemento: respeta el estilo vegetariano y limita la ración', () => {
    const c = complementoProteina(precios, 'c', 100, 'vegetariana')!;
    expect(c.id).toBe('lentejas');
    expect(c.gramos).toBe(400);
    expect(c.parcial).toBe(true);
    expect(complementoProteina(precios, 'b', 30, 'vegetariana')!.id).toBe('claras');
  });
  it('complemento sin precios: el de más proteína por caloría, sin coste', () => {
    const c = complementoProteina(null, 'a', 20, 'omnivora')!;
    expect(c.id).toBe('atun');
    expect(c.coste).toBeNull();
    expect(complementoProteina(null, 'a', 0, 'omnivora')).toBeNull();
  });
  it('solo avisa de proteína si falta más de un 10 %', () => {
    const o = { ...calcularObjetivos(PERFIL_INICIAL), proteina: 100 };
    const dia = (p: number) => ({ comidas: [], factor: 1, total: { kcal: 0, proteina: p, hidratos: 0, grasa: 0 } });
    expect(faltaProteina(dia(91), o)).toBe(0);
    expect(faltaProteina(dia(80), o)).toBe(20);
  });
  it('marca las tomas con menos de 20 g de proteína', () => {
    const o = calcularObjetivos(PERFIL_INICIAL);
    const dia = calcularDia({ desayuno: 'd-queso-batido', merienda: 'm-fruta-nueces' }, ['desayuno', 'merienda'], o);
    expect(tomasBajasEnProteina(dia).map((c) => c.momento)).toEqual(['merienda']);
  });
  it('consejo de entreno solo si hay rutina, con la toma de más hidratos', () => {
    const o = calcularObjetivos(PERFIL_INICIAL);
    const dia = calcularDia({ desayuno: 'd-avena', comida: 'c-pollo-arroz', cena: 'n-tortilla' }, momentosDelDia(3), o);
    expect(consejoEntreno(dia, null, 78)).toBeNull();
    const c = consejoEntreno(dia, 'Empuje', 78)!;
    const max = Math.max(...dia.comidas.map((x) => x.macros.hidratos));
    expect(c.comida!.macros.hidratos).toBe(max);
    expect(c.hidratosKg).toBeCloseTo(dia.total.hidratos / 78);
  });
  it('ranking ordenado y filtrable por cadena', () => {
    expect(rankingProteina(precios, null).map((p) => p.nombre)).toEqual(['P2', 'P3', 'P1']);
    expect(rankingProteina(precios, 'a', 1).map((p) => p.nombre)).toEqual(['P3']);
  });
});
