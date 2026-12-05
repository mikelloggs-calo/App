// Archivos de precios por supermercado: formato compacto, combinación y carga en la app.
import { describe, expect, it } from 'vitest';
import { archivoCadena, candidatos, emparejar } from '../../scripts/precios.ts';
import { INGREDIENTES_POR_ID } from '../data/ingredientes.ts';
import type { OpcionProducto } from './compra.ts';
import {
  CargadorPrecios,
  codificarCadena,
  combinarPrecios,
  decodificarCadena,
  leerIndice,
  resumirCarga,
  type IndicePrecios,
  type IngredientesCadena,
  type PedirJson,
  type ProductoCrudo,
} from './precio.ts';

const op = (nombre: string, precio: number, id: string, extra: Partial<OpcionProducto> = {}): OpcionProducto => ({
  nombre,
  marca: null,
  precio,
  eurKg: precio * 2,
  g: 500,
  url: `https://tienda.ejemplo.es/producto/${id}`,
  foto: `https://img.ejemplo.es/fotos/${id}.jpg?w=300`,
  ...extra,
});

const ingMerca: IngredientesCadena = {
  pollo: [op('Pechuga de pollo', 5, '1'), op('Filetes de pollo', 6, '2')],
  leche: [op('Leche semidesnatada', 0.9, '3', { g: null, foto: null })],
};

describe('formato compacto de <cadena>.json', () => {
  it('ida y vuelta sin perder nada (salvo la marca, que la app no usa)', () => {
    const conMarca = { pollo: ingMerca.pollo.map((o) => ({ ...o, marca: 'Hacendado' })), leche: ingMerca.leche };
    expect(decodificarCadena(JSON.parse(JSON.stringify(codificarCadena('mercadona', conMarca))))).toEqual(ingMerca);
  });
  it('quita de cada producto el principio y el final comunes de las URL', () => {
    const a = codificarCadena('mercadona', ingMerca);
    expect(a.u).toEqual(['https://tienda.ejemplo.es/producto/', '']);
    expect(a.f).toEqual(['https://img.ejemplo.es/fotos/', '.jpg?w=300']);
    expect(a.i.pollo[0]).toEqual(['Pechuga de pollo', 5, 10, 500, '1', '1']);
    expect(a.i.leche[0][5]).toBeNull();
    expect(JSON.stringify(a).length).toBeLessThan(JSON.stringify(ingMerca).length * 0.6);
  });
  it('una sola URL no se recorta entera', () => {
    const a = codificarCadena('x', { leche: [ingMerca.leche[0]] });
    expect(a.u).toEqual(['', '']);
    expect(decodificarCadena(a).leche[0].url).toBe(ingMerca.leche[0].url);
  });
  it('solo acepta URL https y descarta filas mal formadas', () => {
    const datos = {
      v: 1,
      id: 'x',
      u: ['', ''],
      f: ['', ''],
      i: {
        pollo: [
          ['Bueno', 2, 4, 500, 'https://ok.es/a', 'javascript:alert(1)'],
          ['Malo', 'gratis', 4, 500, null, null],
          ['Sin precio por kg', 2, 0, 500, null, null],
          'basura',
        ],
        vacio: [],
      },
    };
    const r = decodificarCadena(datos);
    expect(Object.keys(r)).toEqual(['pollo']);
    expect(r.pollo).toHaveLength(1);
    expect(r.pollo[0].url).toBe('https://ok.es/a');
    expect(r.pollo[0].foto).toBeNull();
    expect(() => decodificarCadena({ i: {} })).toThrow();
    expect(() => decodificarCadena(null)).toThrow();
  });
});

const indice: IndicePrecios = leerIndice({
  v: 1,
  generado: '2026-12-05T07:00:00Z',
  fuente: { nombre: 'EasyCompra-datos', url: 'https://github.com/elopositor/EasyCompra-datos', actualizado: '2026-12-05' },
  ingredientes: 42,
  cadenas: [
    { id: 'mercadona', nombre: 'Mercadona', productos: 2900, fresco: true, bytes: 15000, gzip: 6000, encontrados: 40 },
    { id: 'dia', nombre: 'Dia', productos: 760, fresco: false, bytes: 9000, gzip: 3000, encontrados: 29 },
    { id: 'lidl', nombre: 'Lidl', productos: 300, fresco: true, bytes: 3000, gzip: 1400, encontrados: 11 },
    { id: '../secreto', nombre: 'Mala', productos: 1, fresco: true, bytes: 1, gzip: 1, encontrados: 1 },
  ],
});
const ingDia: IngredientesCadena = { pollo: [op('Pollo Dia', 4, '9')], arroz: [op('Arroz Dia', 1, '8')] };

describe('índice y combinación', () => {
  it('descarta cadenas con un id que no sirve como nombre de archivo', () => {
    expect(indice.cadenas.map((c) => c.id)).toEqual(['mercadona', 'dia', 'lidl']);
  });
  it('combina en el objeto Precios de siempre, solo con las cadenas pedidas y cargadas', () => {
    const p = combinarPrecios(indice, { dia: ingDia, mercadona: ingMerca }, ['dia', 'mercadona', 'lidl']);
    expect(p.cadenas).toEqual([
      { id: 'mercadona', nombre: 'Mercadona', productos: 2900, fresco: true },
      { id: 'dia', nombre: 'Dia', productos: 760, fresco: false },
    ]);
    expect(p.generado).toBe(indice.generado);
    expect(p.fuente.nombre).toBe('EasyCompra-datos');
    expect(Object.keys(p.ingredientes.pollo)).toEqual(['mercadona', 'dia']);
    expect(p.ingredientes.arroz).toEqual({ dia: ingDia.arroz });
    const solo = combinarPrecios(indice, { dia: ingDia, mercadona: ingMerca }, ['mercadona']);
    expect(solo.cadenas.map((c) => c.id)).toEqual(['mercadona']);
    expect(solo.ingredientes.arroz).toBeUndefined();
  });
});

/** Servidor falso: guarda cada petición y deja resolverla o fallarla a mano. */
function servidorFalso() {
  const peticiones: { ruta: string; signal: AbortSignal; ok: (d: unknown) => void; ko: (e: Error) => void }[] = [];
  const pedir: PedirJson = (ruta, signal) =>
    new Promise((ok, ko) => {
      peticiones.push({ ruta, signal, ok, ko });
      signal.addEventListener('abort', () => ko(new DOMException('cancelada', 'AbortError')));
    });
  const pendiente = (ruta: string) => peticiones.find((p) => p.ruta === ruta && !p.signal.aborted)!;
  return { peticiones, pedir, pendiente };
}
const tic = () => new Promise((ok) => setTimeout(ok, 0));
const archivo = (ing: IngredientesCadena) => JSON.parse(JSON.stringify(codificarCadena('x', ing)));

describe('CargadorPrecios', () => {
  it('pide el índice y solo las cadenas activas, en paralelo', async () => {
    const s = servidorFalso();
    const c = new CargadorPrecios(s.pedir);
    c.activar(['mercadona', 'dia', 'carrefour']);
    c.iniciar();
    expect(s.peticiones.map((p) => p.ruta)).toEqual(['index.json']);
    s.pendiente('index.json').ok(indice);
    await tic();
    expect(s.peticiones.map((p) => p.ruta)).toEqual(['index.json', 'mercadona.json', 'dia.json']);
  });

  it('cancela lo que se desactiva y no vuelve a pedir lo que ya tiene', async () => {
    const s = servidorFalso();
    const c = new CargadorPrecios(s.pedir);
    c.activar(['mercadona', 'dia']);
    c.iniciar();
    s.pendiente('index.json').ok(indice);
    await tic();
    s.pendiente('mercadona.json').ok(archivo(ingMerca));
    const dia = s.pendiente('dia.json');
    c.activar(['mercadona']);
    expect(dia.signal.aborted).toBe(true);
    await tic();
    expect(Object.keys(c.obtener().datos)).toEqual(['mercadona']);
    // Volver a activar Dia lo pide otra vez; Mercadona no.
    c.activar(['mercadona', 'dia', 'lidl']);
    expect(s.peticiones.filter((p) => p.ruta === 'mercadona.json')).toHaveLength(1);
    expect(s.peticiones.filter((p) => p.ruta === 'dia.json')).toHaveLength(2);
    expect(s.peticiones.filter((p) => p.ruta === 'lidl.json')).toHaveLength(1);
  });

  it('una cadena que falla no rompe las demás, y se reintenta al reactivarla', async () => {
    const s = servidorFalso();
    const c = new CargadorPrecios(s.pedir);
    c.iniciar();
    s.pendiente('index.json').ok(indice);
    await tic();
    s.pendiente('mercadona.json').ok(archivo(ingMerca));
    s.pendiente('dia.json').ko(new Error('HTTP 404'));
    s.pendiente('lidl.json').ok({ roto: true });
    await tic();
    const f = c.obtener();
    expect(Object.keys(f.datos)).toEqual(['mercadona']);
    expect(f.fallos).toEqual({ dia: 'HTTP 404', lidl: 'Archivo de precios no válido' });
    const r = resumirCarga(f, null, false);
    expect(r.precios?.cadenas.map((x) => x.id)).toEqual(['mercadona']);
    expect(r.fallidas).toEqual(['dia', 'lidl']);
    expect(r.error).toBeNull();
    c.activar(['mercadona']);
    c.activar(['mercadona', 'dia']);
    expect(s.peticiones.filter((p) => p.ruta === 'dia.json')).toHaveLength(2);
  });

  it('cerrar cancela lo que está en marcha y al volver a iniciar se retoma', async () => {
    const s = servidorFalso();
    const c = new CargadorPrecios(s.pedir);
    c.activar(['dia']);
    c.iniciar();
    const idx = s.pendiente('index.json');
    c.cerrar();
    expect(idx.signal.aborted).toBe(true);
    await tic();
    expect(c.obtener().errorIndice).toBeNull();
    c.iniciar();
    s.pendiente('index.json').ok(indice);
    await tic();
    expect(s.pendiente('dia.json')).toBeDefined();
  });

  it('avisa a los suscriptores con una foto nueva en cada cambio', async () => {
    const s = servidorFalso();
    const c = new CargadorPrecios(s.pedir);
    const fotos: unknown[] = [];
    const quitar = c.suscribir(() => fotos.push(c.obtener()));
    c.iniciar();
    s.pendiente('index.json').ko(new Error('Sin conexión'));
    await tic();
    expect(c.obtener().errorIndice).toBe('Sin conexión');
    expect(fotos).toHaveLength(1);
    quitar();
  });
});

describe('resumirCarga', () => {
  const base = { indice, errorIndice: null, datos: {}, fallos: {} };
  it('cargando mientras llega el índice; error si falla', () => {
    expect(resumirCarga({ ...base, indice: null }, null, false)).toMatchObject({ cargando: true, precios: null, error: null });
    expect(resumirCarga({ ...base, indice: null, errorIndice: 'HTTP 500' }, null, false)).toMatchObject({ cargando: false, error: 'HTTP 500' });
  });
  it('la primera vez espera a todas las activas; después enseña las cargadas mientras llega otra', () => {
    const foto = { ...base, datos: { mercadona: ingMerca } };
    expect(resumirCarga(foto, ['mercadona', 'dia'], false)).toMatchObject({ cargando: true, precios: null, pendientes: ['dia'] });
    const r = resumirCarga(foto, ['mercadona', 'dia'], true);
    expect(r.cargando).toBe(false);
    expect(r.precios?.cadenas.map((c) => c.id)).toEqual(['mercadona']);
    expect(r.pendientes).toEqual(['dia']);
  });
  it('error claro si fallan todas o si ninguna elegida está publicada hoy', () => {
    const r = resumirCarga({ ...base, fallos: { dia: 'HTTP 404' } }, ['dia'], false);
    expect(r).toMatchObject({ precios: null, cargando: false, fallidas: ['dia'] });
    expect(r.error).toContain('Dia');
    expect(resumirCarga(base, ['aldi'], false).error).toMatch(/no hay precios/);
  });
});

describe('script de precios', () => {
  it('genera un archivo por cadena con su tamaño y nº de ingredientes encontrados', () => {
    const productos: ProductoCrudo[] = [
      { name: 'Leche semidesnatada 1 l', unit_price: 0.9, reference_price: 0.9, reference_format: 'l', brand: 'X', share_url: 'https://t.es/p/1', photo_url: null },
      { name: 'Zanahoria 1 kg', unit_price: 0.89, reference_price: 0.89, reference_format: 'kg', share_url: 'https://t.es/p/2' },
      { name: 'Juego de motricidad fina', unit_price: 9.99 },
    ];
    const ing = emparejar(productos);
    expect(Object.keys(ing).sort()).toEqual(['leche', 'zanahoria']);
    const { json, entrada } = archivoCadena({ id: 'aldi', nombre: 'Aldi', productos: 3, fresco: true }, ing);
    expect(entrada).toMatchObject({ id: 'aldi', productos: 3, encontrados: 2, bytes: json.length });
    expect(entrada.gzip).toBeGreaterThan(0);
    expect(decodificarCadena(JSON.parse(json)).leche[0].nombre).toBe('Leche semidesnatada 1 l');
    expect(json).not.toContain('"X"'); // sin marca
  });
});

describe('Aldi: emparejamientos revisados', () => {
  const aldi = (name: string, unit_price: number, reference_price: number | null, categoria: string): ProductoCrudo => ({
    name,
    unit_price,
    reference_price,
    reference_format: reference_price ? 'kg' : null,
    categoria,
  });
  const nombres = (id: string, ps: ProductoCrudo[]) => candidatos(ps, INGREDIENTES_POR_ID[id]).map((o) => o.nombre);

  it('la pechuga de pollo o pavo de charcutería no es carne fresca', () => {
    const ps = [
      aldi('Pechuga de pollo 150 g', 2.09, 13.93, 'Charcutería > Pollo, pavo y jamón cocido | Marcas > La Tabla'),
      aldi('Pechuga de pavo maxi pieza 900 g', 2.99, 3.32, 'Charcutería > Pollo, pavo y jamón cocido'),
      aldi('Solomillo de pavo 750 g aprox.', 5.89, 7.85, 'Carne fresca > Pollo y pavo'),
    ];
    expect(nombres('pollo', ps)).toEqual([]);
    expect(nombres('pavo', ps)).toEqual(['Solomillo de pavo 750 g aprox.']);
  });
  it('cebolla y pimiento: frescos, no la cebolla picada ni las tiras congeladas', () => {
    const ps = [
      aldi('Cebolla picada 450 g', 0.85, 1.89, 'Congelados > Frutas y verduras congeladas'),
      aldi('Pimiento rojo y verde 450 g', 1.15, 2.56, 'Congelados > Frutas y verduras congeladas'),
      aldi('Pimiento dulce verde', 1.89, 1.89, 'Fruta y verdura > Verduras y hortalizas'),
    ];
    expect(nombres('cebolla', ps)).toEqual([]);
    expect(nombres('pimiento', ps)).toEqual(['Pimiento dulce verde']);
    // En otras cadenas, sin categoría, el nombre basta.
    expect(nombres('cebolla', [{ name: 'Cebolla troceada Hacendado ultracongelada', unit_price: 1, reference_price: 2, reference_format: 'kg' }])).toEqual([]);
  });
  it('las espinacas congeladas siguen valiendo (el ingrediente las admite)', () => {
    expect(nombres('espinacas', [aldi('Espinacas 1 kg', 1.89, null, 'Congelados > Frutas y verduras congeladas')])).toEqual(['Espinacas 1 kg']);
  });
  it('encuentra los que faltaban con otro nombre', () => {
    expect(nombres('yogur_griego', [
      aldi('Yogur natural al estilo griego 1 kg', 1.79, null, 'Lácteos'),
      aldi('Yogur al estilo griego natural pack de 6 x 125 g', 1.39, 1.85, 'Lácteos'),
      aldi('Yogur estilo griego ligero pack de 6x125 g', 1.39, 1.85, 'Lácteos'),
    ])).toEqual(['Yogur natural al estilo griego 1 kg', 'Yogur al estilo griego natural pack de 6 x 125 g']);
    expect(nombres('crema_cacahuete', [aldi('Crema 100% cacahuete suave 500 g', 2.99, 5.98, 'Desayuno')])).toHaveLength(1);
    expect(nombres('nueces', [aldi('Nueces naturales 200 g', 2.35, 11.75, 'Aperitivos'), aldi('Nueces pecanas naturales 200 g', 3.75, 18.75, 'Aperitivos')])).toEqual(['Nueces naturales 200 g']);
    expect(nombres('frutos_rojos', [aldi('Frutas del bosque 750 g', 4.99, 6.65, 'Congelados'), aldi('Infusión de frutas del bosque pack de 25 bolsitas', 1.69, null, 'Infusiones')])).toEqual(['Frutas del bosque 750 g']);
  });
  it('el arroz en tarrina (ya cocido) no es arroz', () => {
    expect(nombres('arroz', [aldi('Arroz integral en tarrina pack de 2 x 125 g', 1.09, 4.36, 'Despensa'), aldi('Arroz basmati 1 kg', 1.89, 1.89, 'Despensa')])).toEqual(['Arroz basmati 1 kg']);
  });
  it('sin reclamos de dieta "0 %" (pero "100 %" sí vale)', () => {
    const ps = [
      aldi('Queso fresco batido desnatado 0% 500 g', 0.98, 1.96, 'Lácteos'),
      aldi('Queso fresco batido desnatado 0 % MG 500 g', 0.98, 1.96, 'Lácteos'),
      aldi('Queso fresco batido 00% 500 g', 0.98, 1.96, 'Lácteos'),
      aldi('Queso batido natural 500 g', 1.1, 2.2, 'Lácteos'),
    ];
    expect(nombres('queso_batido', ps)).toEqual(['Queso batido natural 500 g']);
    expect(nombres('crema_cacahuete', [aldi('Crema de cacahuete 100% Hacendado 500 g', 2.65, 5.3, 'Despensa')])).toHaveLength(1);
  });
});
