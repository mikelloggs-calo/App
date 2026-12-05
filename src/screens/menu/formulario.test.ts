import { describe, expect, it } from 'vitest';
import { PERFIL_INICIAL } from '../../lib/nutricion.ts';
import { estadoInicial } from '../../lib/estado.ts';
import { describirCopia, mensajeErrorImportar, nombreArchivoCopia } from './copia.ts';
import { alternarEvitar, borradorAPerfil, cambiaPlan, hayCambios, leerBorrador, limitarRaciones, momentosSinRecetas, perfilABorrador } from './formulario.ts';

describe('formulario de preferencias', () => {
  it('el perfil inicial vuelve igual', () => {
    expect(borradorAPerfil(perfilABorrador(PERFIL_INICIAL))).toEqual(PERFIL_INICIAL);
  });

  it('guarda el nombre sin espacios y solo si hay', () => {
    expect(borradorAPerfil({ ...perfilABorrador(PERFIL_INICIAL), nombre: '  Ana ' }).nombre).toBe('Ana');
    expect(borradorAPerfil({ ...perfilABorrador(PERFIL_INICIAL), nombre: '   ' })).not.toHaveProperty('nombre');
  });

  it('limita las raciones y alterna los alimentos a evitar', () => {
    expect(limitarRaciones(0)).toBe(1);
    expect(limitarRaciones(20)).toBe(6);
    expect(alternarEvitar(['atun'], 'atun')).toEqual([]);
    expect(alternarEvitar([], 'atun')).toEqual(['atun']);
  });

  it('detecta cambios sin guardar y cuándo hay que rehacer el plan', () => {
    const b = perfilABorrador(PERFIL_INICIAL);
    expect(hayCambios(b, PERFIL_INICIAL)).toBe(false);
    expect(hayCambios({ ...b, raciones: 2 }, PERFIL_INICIAL)).toBe(true);
    expect(hayCambios({ ...b, nombre: 'Luis' }, PERFIL_INICIAL)).toBe(true);
    expect(cambiaPlan(PERFIL_INICIAL, { ...PERFIL_INICIAL, raciones: 3 })).toBe(false);
    expect(cambiaPlan(PERFIL_INICIAL, { ...PERFIL_INICIAL, evitar: ['huevos'] })).toBe(true);
  });

  it('lee borradores antiguos sin datos corporales', () => {
    expect(leerBorrador({ pesoKg: 80 })).toBeNull();
    const b = leerBorrador({ raciones: 2, evitar: [], pesoKg: 80 });
    expect(b).not.toHaveProperty('pesoKg');
    expect(b?.raciones).toBe(2);
  });

  it('avisa si un momento se queda sin recetas', () => {
    expect(momentosSinRecetas('omnivora', 4, [])).toEqual([]);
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
