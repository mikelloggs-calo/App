import { describe, expect, it } from 'vitest';
import { leerIndice } from '../../lib/precio.ts';
import { alternarCadena, elegirPrincipal, puedeDesactivar, tamanoDescarga, textoTamano } from './logica.ts';

const todas = ['mercadona', 'dia', 'carrefour', 'lidl', 'aldi'];

describe('supermercados activos', () => {
  it('desactivar uno que no es el principal no cambia el principal', () => {
    expect(alternarCadena({ cadenasActivas: todas, cadena: 'mercadona' }, 'dia')).toEqual({
      cadenasActivas: ['mercadona', 'carrefour', 'lidl', 'aldi'],
    });
  });
  it('desactivar el principal pasa a otro activo', () => {
    expect(alternarCadena({ cadenasActivas: ['dia', 'lidl'], cadena: 'dia' }, 'dia')).toEqual({ cadenasActivas: ['lidl'], cadena: 'lidl' });
  });
  it('siempre queda al menos uno activo', () => {
    const e = { cadenasActivas: ['aldi'], cadena: 'aldi' };
    expect(puedeDesactivar(e, 'aldi')).toBe(false);
    expect(alternarCadena(e, 'aldi')).toBeNull();
    expect(puedeDesactivar(e, 'dia')).toBe(true);
  });
  it('activar mantiene el orden de la lista y no acepta ids desconocidos', () => {
    expect(alternarCadena({ cadenasActivas: ['aldi', 'dia'], cadena: 'dia' }, 'mercadona')).toEqual({
      cadenasActivas: ['mercadona', 'dia', 'aldi'],
    });
    expect(alternarCadena({ cadenasActivas: ['dia'], cadena: 'dia' }, 'alimerka')).toBeNull();
  });
  it('el principal solo se elige entre los activos', () => {
    const e = { cadenasActivas: ['dia', 'lidl'], cadena: 'dia' };
    expect(elegirPrincipal(e, 'lidl')).toEqual({ cadena: 'lidl' });
    expect(elegirPrincipal(e, 'aldi')).toBeNull();
    expect(elegirPrincipal(e, 'dia')).toBeNull();
  });
});

describe('tamaño de la descarga', () => {
  const indice = leerIndice({
    v: 1,
    generado: '',
    fuente: {},
    cadenas: [
      { id: 'mercadona', nombre: 'Mercadona', productos: 1, fresco: true, bytes: 15000, gzip: 6000, encontrados: 1 },
      { id: 'lidl', nombre: 'Lidl', productos: 1, fresco: true, bytes: 3000, gzip: 0, encontrados: 1 },
    ],
  });
  it('suma lo comprimido de las activas (o el tamaño sin comprimir si falta)', () => {
    expect(tamanoDescarga(indice, ['lidl'])).toEqual({ activas: 3000, total: 9000 });
    expect(tamanoDescarga(indice, ['mercadona', 'aldi'])).toEqual({ activas: 6000, total: 9000 });
  });
  it('texto legible', () => {
    expect(textoTamano(850)).toBe('850 B');
    expect(textoTamano(1465)).toBe('1,4 KB');
    expect(textoTamano(17600)).toBe('17 KB');
  });
});
