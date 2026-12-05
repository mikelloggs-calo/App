import { describe, expect, it } from 'vitest';
import { estadoInicial } from '../../lib/estado.ts';
import type { Precios } from '../../lib/compra.ts';
import { comidasHoy, duracion, fechaLarga, fechaRelativa, nombrePerfil, proximoEntreno, resumenCompra, semanaEntreno } from './resumen.ts';

// Sábado 5 de diciembre de 2026, 10:00
const SABADO = new Date(2026, 11, 5, 10);

describe('pestaña Hoy', () => {
  it('fecha larga en español con mayúscula', () => {
    expect(fechaLarga(SABADO)).toBe('Sábado, 5 de diciembre');
  });
  it('nombre solo si existe y no está vacío', () => {
    const e = estadoInicial();
    expect(nombrePerfil(e.perfil)).toBeNull();
    expect(nombrePerfil({ ...e.perfil, nombre: '  ' } as typeof e.perfil)).toBeNull();
    expect(nombrePerfil({ ...e.perfil, nombre: 'Ana' } as typeof e.perfil)).toBe('Ana');
  });
  it('estado de los días de la semana', () => {
    const e = estadoInicial();
    // Semana inicial: L empuje, X tirón, V pierna, S completo
    const lunes = new Date(2026, 10, 30, 18).getTime();
    e.historial = [{ id: '1', nombre: 'Empuje', rutinaId: 'empuje', inicio: lunes, fin: lunes + 3_600_000, ejercicios: [] }];
    const s = semanaEntreno(e, SABADO);
    expect(s.dias.map((d) => d.estado)).toEqual(['hecho', 'descanso', 'sin-hacer', 'descanso', 'sin-hacer', 'hoy', 'descanso']);
    expect(s.hechos).toBe(1);
    expect(s.planificados).toBe(4);
  });
  it('próximo entreno tras un descanso', () => {
    const e = estadoInicial();
    expect(proximoEntreno(e, 6)).toMatchObject({ enDias: 1, dia: 0 });
    expect(proximoEntreno({ ...e, semana: [null, null, null, null, null, null, null] }, 2)).toBeNull();
  });
  it('duración y fecha relativa', () => {
    expect(duracion(48 * 60_000)).toBe('48 min');
    expect(duracion(65 * 60_000)).toBe('1 h 05 min');
    expect(fechaRelativa(new Date(2026, 11, 4, 20).getTime(), SABADO)).toBe('Ayer');
    expect(fechaRelativa(new Date(2026, 11, 2, 20).getTime(), SABADO)).toBe('Hace 3 días');
  });
  it('comidas de hoy sin números nutricionales y sin precios no falla', () => {
    const e = estadoInicial();
    const r = comidasHoy(e, 0, null);
    expect(r.comidas.length).toBeGreaterThan(0);
    expect(r.coste).toBeNull();
    for (const c of r.comidas) expect(Object.keys(c)).not.toContain('macros');
  });
  it('compra: sin precios no falla y cuenta pendientes', () => {
    const e = estadoInicial();
    const r = resumenCompra(e, null);
    expect(r.pendientes).toBeGreaterThan(0);
    expect(r.precios).toBeNull();
  });
  it('compra: ahorro comparando solo los productos que tienen las dos cadenas', () => {
    const e = { ...estadoInicial(), cadena: 'a' };
    const op = (precio: number) => [{ nombre: 'x', marca: null, precio, eurKg: precio, g: 1000, url: null, foto: null }];
    const precios: Precios = {
      generado: '', fuente: { nombre: '', url: '', actualizado: '' },
      cadenas: [{ id: 'a', nombre: 'A', productos: 1, fresco: true }, { id: 'b', nombre: 'B', productos: 1, fresco: true }, { id: 'c', nombre: 'C', productos: 1, fresco: true }],
      ingredientes: { arroz: { a: op(3), b: op(1) }, pollo: { a: op(10), b: op(8), c: op(1) } },
    };
    const r = resumenCompra(e, precios);
    expect(r.precios?.cadena).toBe('A');
    // B: (3 − 1) + (10 − 8) = 4 €; C solo tiene pollo: 10 − 1 = 9 € en 1 producto.
    expect(r.precios?.alternativa).toEqual({ nombre: 'C', ahorro: 9, productos: 1 });
    // Si ninguna sale más barata en lo que tienen en común, no se sugiere nada.
    const sinAhorro = { ...precios, ingredientes: { arroz: { a: op(3), b: op(1) }, pollo: { a: op(10), b: op(12) } } };
    expect(resumenCompra(e, sinAhorro).precios?.alternativa).toBeNull();
  });
});
