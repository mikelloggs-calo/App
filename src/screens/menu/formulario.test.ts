import { describe, expect, it } from 'vitest';
import { PERFIL_INICIAL } from '../../lib/nutricion.ts';
import { estadoInicial } from '../../lib/estado.ts';
import { describirCopia, mensajeErrorImportar, nombreArchivoCopia } from './copia.ts';
import {
  alternarEvitar, borradorAPerfil, cambiaPlan, detalleAjustes, detallePerfil, detalleProgreso, detalleRutinas, hayCambios,
  ingredientesPorSeccion, leerBorrador, limitarRaciones, momentosSinRecetas, perfilABorrador, plural, textoMarcados,
} from './formulario.ts';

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
    // Evitar todos los ingredientes deja todos los momentos sin recetas
    const todos = ingredientesPorSeccion().flatMap((g) => g.ingredientes.map((i) => i.id));
    expect(momentosSinRecetas('omnivora', 3, todos)).toHaveLength(3);
  });

  it('deshacer un cambio deja el borrador sin cambios', () => {
    const b = perfilABorrador(PERFIL_INICIAL);
    const editado = { ...b, evitar: alternarEvitar(b.evitar, 'atun') };
    expect(hayCambios(editado, PERFIL_INICIAL)).toBe(true);
    expect(hayCambios({ ...editado, evitar: alternarEvitar(editado.evitar, 'atun') }, PERFIL_INICIAL)).toBe(false);
  });
});

describe('textos del menú', () => {
  it('plural', () => {
    expect(plural(1, 'rutina', 'rutinas')).toBe('1 rutina');
    expect(plural(0, 'rutina', 'rutinas')).toBe('0 rutinas');
  });

  it('detalle de ajustes con tema y supermercados', () => {
    expect(detalleAjustes('oscuro', ['mercadona', 'dia', 'aldi'])).toBe('Oscuro · 3 supermercados');
    expect(detalleAjustes('claro', ['lidl'])).toBe('Claro · 1 supermercado');
    expect(detalleAjustes('sistema', ['dia', 'dia'])).toBe('Automático · 1 supermercado');
  });

  it('resumen de preferencias sin números del cuerpo', () => {
    const t = detallePerfil({ ...PERFIL_INICIAL, estilo: 'vegetariana', comidasDia: 3, raciones: 2, evitar: ['atun'] });
    expect(t).toEqual(['Vegetariana · 3 comidas al día', '2 personas · 1 alimento a evitar']);
    expect(t.join(' ')).not.toMatch(/kcal|calor|peso|prote|dieta/i);
    expect(detallePerfil({ ...PERFIL_INICIAL, raciones: 1 }, 0)[1]).toBe('1 persona · nada que evitar');
  });

  it('detalle de rutinas y progreso', () => {
    expect(detalleRutinas(4, ['a', null, 'b', null, 'c', 'd', null])).toBe('4 rutinas · 4 días de entreno');
    expect(detalleRutinas(1, [null, null, 'a', null, null, null, null])).toBe('1 rutina · 1 día de entreno');
    expect(detalleRutinas(0, Array(7).fill(null))).toBe('0 rutinas · sin días de entreno');
    expect(detalleProgreso(0)).toBe('Marcas, volumen y comparativas');
    expect(detalleProgreso(12)).toBe('12 entrenos registrados');
  });

  it('contador de alimentos marcados', () => {
    expect(textoMarcados(0)).toBe('Ninguno marcado');
    expect(textoMarcados(1)).toBe('1 marcado');
    expect(textoMarcados(5)).toBe('5 marcados');
  });

  it('agrupa los ingredientes por sección del súper, ordenados', () => {
    const grupos = ingredientesPorSeccion([
      { id: 'b', nombre: 'Berenjena', seccion: 'Fruta y verdura' },
      { id: 'a', nombre: 'Arroz', seccion: 'Despensa' },
      { id: 'c', nombre: 'Acelga', seccion: 'Fruta y verdura' },
    ] as Parameters<typeof ingredientesPorSeccion>[0]);
    expect(grupos.map((g) => g.seccion)).toEqual(['Fruta y verdura', 'Despensa']);
    expect(grupos[0].ingredientes.map((i) => i.nombre)).toEqual(['Acelga', 'Berenjena']);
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
