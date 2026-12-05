import { describe, expect, it } from 'vitest';
import { calcularObjetivos, PERFIL_INICIAL, progresoHaciaPeso, repartoPct } from '../../lib/nutricion.ts';
import { estadoInicial } from '../../lib/estado.ts';
import { describirCopia, mensajeErrorImportar, nombreArchivoCopia } from './copia.ts';
import { hayCambios, leerDecimal, perfilABorrador, validarBorrador } from './formulario.ts';

describe('formulario de perfil', () => {
  it('lee decimales con coma o punto', () => {
    expect(leerDecimal('72,5')).toBe(72.5);
    expect(leerDecimal(' 72.5 ')).toBe(72.5);
    expect(leerDecimal('80')).toBe(80);
    expect(leerDecimal('')).toBeNull();
    expect(leerDecimal('abc')).toBeNull();
    expect(leerDecimal('1,2,3')).toBeNull();
    expect(leerDecimal('-5')).toBeNull();
  });

  it('el perfil inicial es válido y vuelve igual', () => {
    const { perfil, errores } = validarBorrador(perfilABorrador(PERFIL_INICIAL));
    expect(errores).toEqual({});
    expect(perfil).toEqual(PERFIL_INICIAL);
  });

  it('valida los rangos con mensajes claros', () => {
    const b = { ...perfilABorrador(PERFIL_INICIAL), edad: '12', altura: '250', peso: '30', pesoObjetivo: 'x' };
    const { perfil, errores } = validarBorrador(b);
    expect(perfil).toBeNull();
    expect(errores.edad).toMatch(/14 y 90/);
    expect(errores.altura).toMatch(/120 y 230/);
    expect(errores.peso).toMatch(/35 y 250/);
    expect(errores.pesoObjetivo).toBeTruthy();
    expect(validarBorrador({ ...b, edad: '', altura: '178', peso: '78', pesoObjetivo: '' }).errores.edad).toMatch(/edad/);
    expect(validarBorrador({ ...b, edad: '30,5', altura: '178', peso: '78', pesoObjetivo: '' }).errores.edad).toMatch(/decimales/);
  });

  it('admite coma en el peso y guarda los opcionales', () => {
    const b = { ...perfilABorrador(PERFIL_INICIAL), peso: '72,46', nombre: '  Ana ', pesoObjetivo: '68,5' };
    const { perfil } = validarBorrador(b);
    expect(perfil?.pesoKg).toBe(72.5);
    expect(perfil?.nombre).toBe('Ana');
    expect(perfil?.pesoObjetivoKg).toBe(68.5);
  });

  it('detecta cambios sin guardar', () => {
    const b = perfilABorrador(PERFIL_INICIAL);
    expect(hayCambios(b, PERFIL_INICIAL)).toBe(false);
    expect(hayCambios({ ...b, peso: '78,0' }, PERFIL_INICIAL)).toBe(false);
    expect(hayCambios({ ...b, peso: '79' }, PERFIL_INICIAL)).toBe(true);
    expect(hayCambios({ ...b, objetivo: 'volumen' }, PERFIL_INICIAL)).toBe(true);
    expect(hayCambios({ ...b, nombre: 'Luis' }, PERFIL_INICIAL)).toBe(true);
  });
});

describe('resultados del perfil', () => {
  it('el reparto en % suma unos 100', () => {
    const r = repartoPct(calcularObjetivos(PERFIL_INICIAL));
    expect(Math.abs(r.proteina + r.hidratos + r.grasa - 100)).toBeLessThanOrEqual(2);
  });

  it('estima el tiempo hasta el peso objetivo', () => {
    expect(progresoHaciaPeso(80, undefined, -0.5)).toBeNull();
    expect(progresoHaciaPeso(80, 80.2, -0.5)).toEqual({ tipo: 'alcanzado' });
    expect(progresoHaciaPeso(80, 75, -0.5)).toEqual({ tipo: 'semanas', semanas: 10 });
    expect(progresoHaciaPeso(80, 85, -0.5)).toEqual({ tipo: 'sentido_contrario' });
    expect(progresoHaciaPeso(80, 85, 0)).toEqual({ tipo: 'sin_cambio' });
  });
});


describe('copia de seguridad', () => {
  it('nombre de archivo con la fecha', () => {
    expect(nombreArchivoCopia(new Date(2026, 0, 5))).toBe('copia-entreno-2026-01-05.json');
  });
  it('describe el contenido', () => {
    const e = estadoInicial();
    const r = describirCopia({ ...e, historial: [{ id: 'a', nombre: 'X', rutinaId: null, inicio: Date.UTC(2026, 10, 3, 12), ejercicios: [] }] });
    expect(r.entrenos).toBe(1);
    expect(r.rutinas).toBe(e.rutinas.length);
    expect(r.perfil).toBe(false);
    expect(r.ultimo).toMatch(/noviembre/);
  });
  it('mensajes de error claros', () => {
    expect(mensajeErrorImportar(new SyntaxError('x'))).toMatch(/JSON/);
    expect(mensajeErrorImportar(new Error('No es una copia de esta app'))).toMatch(/no es una copia de esta app/);
  });
});
