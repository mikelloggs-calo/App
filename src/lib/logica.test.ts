import { describe, expect, it } from 'vitest';
import { INGREDIENTES } from '../data/ingredientes.ts';
import { RECETAS } from '../data/recetas.ts';
import { RUTINAS_INICIALES } from '../data/ejercicios.ts';
import { cestaOptima, listaCompra, type Precios } from './compra.ts';
import { estadisticas, marcarSerie, nuevaSesion, progresoEjercicio, unoRM, type Sesion } from './entreno.ts';
import { calcularObjetivos, gastoReposo, PERFIL_INICIAL } from './nutricion.ts';
import { calcularSemana, generarPlan, ingredientesSemana, momentosDelDia, recetasPermitidas, siguienteReceta } from './plan.ts';
import { leerTamano, precioPorKg } from './precio.ts';

describe('nutrición', () => {
  it('Mifflin-St Jeor', () => {
    // 10·80 + 6,25·180 − 5·30 + 5 = 1780
    expect(gastoReposo({ sexo: 'hombre', edad: 30, alturaCm: 180, pesoKg: 80 })).toBe(1780);
    expect(gastoReposo({ sexo: 'mujer', edad: 30, alturaCm: 165, pesoKg: 60 })).toBeCloseTo(1320.25);
  });
  it('los macros suman las calorías objetivo', () => {
    const o = calcularObjetivos(PERFIL_INICIAL);
    const kcal = o.proteina * 4 + o.grasa * 9 + o.hidratos * 4;
    expect(Math.abs(kcal - o.kcal)).toBeLessThan(15);
    expect(o.proteina).toBe(Math.round(2.0 * PERFIL_INICIAL.pesoKg));
  });
  it('nunca baja del gasto en reposo', () => {
    const o = calcularObjetivos({ ...PERFIL_INICIAL, sexo: 'mujer', pesoKg: 45, alturaCm: 150, edad: 60, actividad: 'sedentaria', objetivo: 'definicion' });
    expect(o.kcal).toBeGreaterThanOrEqual(1200);
    expect(o.limitado).toBe(true);
  });
});

describe('plan de comidas', () => {
  it('todas las recetas usan ingredientes conocidos', () => {
    const ids = new Set(INGREDIENTES.map((i) => i.id));
    for (const r of RECETAS) for (const [id] of r.ingredientes) expect(ids.has(id), `${r.id}: ${id}`).toBe(true);
  });
  it('hay recetas para cada estilo y momento', () => {
    for (const estilo of ['omnivora', 'mediterranea', 'vegetariana'] as const)
      for (const m of momentosDelDia(4)) expect(recetasPermitidas(m, estilo).length).toBeGreaterThanOrEqual(3);
  });
  it('el plan vegetariano no lleva carne ni pescado', () => {
    const plan = generarPlan('vegetariana', 4);
    const objetivo = calcularObjetivos(PERFIL_INICIAL);
    const necesidades = ingredientesSemana(calcularSemana(plan, momentosDelDia(4), objetivo));
    for (const id of ['pollo', 'pavo', 'ternera', 'salmon', 'merluza', 'atun', 'jamon', 'pavo_fiambre']) expect(necesidades[id]).toBeUndefined();
  });
  it('escala las raciones hacia las calorías objetivo', () => {
    const objetivo = calcularObjetivos(PERFIL_INICIAL);
    const dias = calcularSemana(generarPlan('omnivora', 4), momentosDelDia(4), objetivo);
    for (const d of dias) expect(Math.abs(d.total.kcal - objetivo.kcal) / objetivo.kcal).toBeLessThan(0.12);
  });
  it('cambiar receta rota dentro de las permitidas', () => {
    const sig = siguienteReceta('c-lentejas', 'comida', 'vegetariana');
    expect(recetasPermitidas('comida', 'vegetariana').map((r) => r.id)).toContain(sig);
    expect(sig).not.toBe('c-lentejas');
  });
});

describe('precios', () => {
  it('lee tamaños de envase', () => {
    expect(leerTamano('Yogur natural Dia Láctea 6 x 125 g')).toEqual({ g: 750 });
    expect(leerTamano('Salmón media pieza 1,5 kg aprox').g).toBe(1500);
    expect(leerTamano('Patata malla 5 kg (5kg)').g).toBe(5000);
    expect(leerTamano('Patata lavada 5 kg + 1 kg').g).toBe(6000);
    expect(leerTamano('Pimiento tricolor Carrefour 3 ud 600 g').g).toBe(600);
    expect(leerTamano('Huevos frescos M Carrefour El Mercado 24 ud.').uds).toBe(24);
  });
  it('calcula el precio por kg', () => {
    expect(precioPorKg({ name: 'Arroz', unit_price: 1.15, reference_price: 1.15, reference_format: 'KILO' })).toBe(1.15);
    expect(precioPorKg({ name: 'Brócoli 500 g', unit_price: 1.34, reference_price: null, reference_format: 'kg' })).toBeCloseTo(2.68);
    // 12 huevos de 60 g = 0,72 kg
    expect(precioPorKg({ name: 'Huevos', unit_price: 5.25, reference_price: 2.625, reference_format: 'dz' }, { unidad: { nombre: 'huevo', plural: 'huevos', g: 60 } })).toBeCloseTo(3.646, 2);
  });
  it('lista de la compra por envases y cesta óptima', () => {
    const op = (precio: number, eurKg: number, g: number) => ({ nombre: 'x', marca: null, precio, eurKg, g, url: null, foto: null });
    const precios: Precios = {
      generado: '', fuente: { nombre: '', url: '', actualizado: '' },
      cadenas: [{ id: 'a', nombre: 'A', productos: 1, fresco: true }, { id: 'b', nombre: 'B', productos: 1, fresco: true }],
      ingredientes: { arroz: { a: [op(1, 1, 1000)], b: [op(0.9, 0.9, 1000)] }, pollo: { a: [op(5, 10, 500)] } },
      proteinaPorEuro: [],
    };
    const lista = listaCompra(precios, 'a', { arroz: 1200, pollo: 450 });
    expect(lista.find((l) => l.id === 'arroz')).toMatchObject({ envases: 2, coste: 2 });
    expect(lista.find((l) => l.id === 'pollo')).toMatchObject({ envases: 1, coste: 5 });
    const optima = cestaOptima(precios, { arroz: 1200, pollo: 450 }, ['a', 'b']);
    expect(optima.total).toBeCloseTo(6.8);
  });
});

describe('entreno', () => {
  it('1RM de Epley', () => {
    expect(unoRM(100, 1)).toBe(100);
    expect(unoRM(100, 5)).toBeCloseTo(116.67, 1);
  });
  it('propone los pesos de la última sesión y detecta récords', () => {
    const rutina = RUTINAS_INICIALES[0];
    const s1 = nuevaSesion(rutina, [], 1000);
    s1.ejercicios[0].series = [{ kg: 60, reps: 8, hecha: true }];
    const historial: Sesion[] = [s1];
    let s2 = nuevaSesion(rutina, historial, 2000);
    expect(s2.ejercicios[0].series[0]).toMatchObject({ kg: 60, reps: 8, hecha: false });
    s2.ejercicios[0].series[0].kg = 65;
    s2 = marcarSerie(s2, 0, 0, historial);
    expect(s2.ejercicios[0].series[0]).toMatchObject({ hecha: true, record: true });
    expect(estadisticas(s2).volumen).toBe(520);
    expect(progresoEjercicio([...historial, s2], 'press-banca').map((p) => Math.round(p.rm))).toEqual([76, 82]);
  });
});
