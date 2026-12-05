import { describe, expect, it } from 'vitest';
import { INGREDIENTES_POR_ID } from '../../data/ingredientes.ts';
import { RECETAS, RECETAS_POR_ID } from '../../data/recetas.ts';
import type { OpcionProducto, Precios } from '../../lib/compra.ts';
import {
  ajustarPlan,
  calcularDia,
  generarPlan,
  momentosDelDia,
  recetasPermitidas,
} from '../../lib/plan.ts';
import { costeDia, costeIngrediente } from './costes.ts';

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
    queso_batido: { a: [op(2)] },
    claras: { a: [op(4)], b: [op(3)] },
    pollo: { b: [op(7)], c: [op(5)] },
    lentejas: { c: [op(1)] },
    arroz: { a: [op(1)] },
  },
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

describe('plan semanal', () => {
  it('cada toma tiene una receta permitida para el estilo', () => {
    for (const estilo of ['omnivora', 'mediterranea', 'vegetariana'] as const)
      for (const comidasDia of [3, 4] as const) {
        const plan = generarPlan(estilo, comidasDia, 5);
        expect(plan).toHaveLength(7);
        for (const dia of plan)
          for (const m of momentosDelDia(comidasDia)) expect(recetasPermitidas(m, estilo).map((r) => r.id)).toContain(dia[m]);
      }
  });
  it('es determinista con la misma semilla y varía con otra', () => {
    expect(generarPlan('omnivora', 4, 3)).toEqual(generarPlan('omnivora', 4, 3));
    expect(generarPlan('omnivora', 4, 3)).not.toEqual(generarPlan('omnivora', 4, 4));
  });
  it('no repite la misma receta en el mismo momento dos días seguidos', () => {
    const plan = generarPlan('omnivora', 4, 1);
    for (let d = 1; d < 7; d++) for (const m of momentosDelDia(4)) expect(plan[d][m]).not.toBe(plan[d - 1][m]);
  });
  it('respeta los alimentos a evitar', () => {
    const plan = generarPlan('omnivora', 4, 2, ['huevos', 'atun']);
    for (const dia of plan)
      for (const id of Object.values(dia)) {
        const ings = RECETAS_POR_ID[id!].ingredientes.map(([i]) => i);
        expect(ings).not.toContain('huevos');
        expect(ings).not.toContain('atun');
      }
  });
  it('multiplica las cantidades por las raciones', () => {
    const uno = calcularDia({ comida: 'c-pollo-arroz' }, ['comida'], 1).comidas[0].gramos;
    const dos = calcularDia({ comida: 'c-pollo-arroz' }, ['comida'], 2).comidas[0].gramos;
    uno.forEach(([id, g], i) => expect(dos[i][1], id).toBeGreaterThanOrEqual(g * 2 - 60));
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
    const dia = calcularDia({ comida: 'c-pollo-arroz' }, ['comida'], 1);
    const c = costeDia(precios, 'a', dia);
    expect(c.deOtras.map((x) => x.id)).toEqual(['pollo']);
    expect(c.sinPrecio).toEqual(expect.arrayContaining(['brocoli', 'aceite']));
    const [, gPollo] = dia.comidas[0].gramos.find(([id]) => id === 'pollo')!;
    const [, gArroz] = dia.comidas[0].gramos.find(([id]) => id === 'arroz')!;
    expect(c.total).toBeCloseTo((gPollo * 5) / 1000 + (gArroz * 1) / 1000);
  });
});
