import { readFileSync } from 'node:fs';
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
import { costeDia, costeIngrediente, costesDelDia, nombreCadena } from './costes.ts';
import { conArticulo, direccionDia, enumerar, ICONO_MOMENTO, lunesDe, personas, resumenPreferencias } from './textos.ts';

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

describe('costes por comida', () => {
  it('el total del día es la suma de las comidas', () => {
    const dia = calcularDia({ desayuno: 'd-tostadas-pavo', comida: 'c-pollo-arroz' }, ['desayuno', 'comida'], 2);
    const c = costesDelDia(precios, 'a', dia);
    const suma = Object.values(c.comidas).reduce((a, x) => a + (x?.total ?? 0), 0);
    expect(c.dia.total).toBeCloseTo(suma);
    expect(dia.comidas).toHaveLength(2);
    expect(Object.keys(c.comidas)).toEqual(['desayuno', 'comida']);
  });
  it('nombre de la cadena o el id si no hay precios', () => {
    expect(nombreCadena(precios, 'b')).toBe('B');
    expect(nombreCadena(null, 'mercadona')).toBe('mercadona');
  });
});

describe('textos de la pantalla', () => {
  it('personas y artículos', () => {
    expect(personas(1)).toBe('1 persona');
    expect(personas(3)).toBe('3 personas');
    expect(conArticulo('desayuno')).toBe('el desayuno');
    expect(conArticulo('cena')).toBe('la cena');
    expect(enumerar(['a', 'b', 'c'])).toBe('a, b y c');
    expect(enumerar(['a'])).toBe('a');
    expect(enumerar([])).toBe('');
  });
  it('resumen de preferencias sin datos nutricionales', () => {
    const t = resumenPreferencias({ estilo: 'mediterranea', comidasDia: 4, raciones: 2, evitar: ['atun', 'huevos'] });
    expect(t).toBe('Cocina mediterránea · 4 comidas al día · para 2 personas · sin atún al natural (lata) y huevos');
  });
  it('cada momento tiene icono', () => {
    for (const m of momentosDelDia(4)) expect(ICONO_MOMENTO[m]).toBeTruthy();
  });
  it('dirección del deslizamiento al cambiar de día', () => {
    expect(direccionDia(1, 3)).toBe(1);
    expect(direccionDia(3, 1)).toBe(-1);
    expect(direccionDia(2, 2)).toBe(0);
  });
  it('lunes de la semana (también en domingo)', () => {
    expect(lunesDe(new Date(2026, 11, 5, 18)).getDate()).toBe(30); // sábado 5 → lunes 30 nov
    expect(lunesDe(new Date(2026, 11, 6)).getDate()).toBe(30); // domingo
    expect(lunesDe(new Date(2026, 11, 7, 9)).getDate()).toBe(7); // lunes
    expect(lunesDe(new Date(2026, 11, 7, 9)).getHours()).toBe(0);
  });
});

describe('sin conteo de calorías ni lenguaje de dieta', () => {
  const fuentes = ['ComidasPantalla.tsx', 'textos.ts', 'costes.ts'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8'));
  it('la pantalla no habla de calorías, nutrientes, peso ni dieta', () => {
    const prohibido = /kcal|calor[ií]|prote[ií]n|macro|carbohidrat|grasas?\b|az[uú]car|light|\b0 %|dieta|quemar|culpa|compensar|permitid|prohibid|peso corporal/i;
    for (const f of fuentes) expect(f).not.toMatch(prohibido);
  });
});
