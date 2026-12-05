// Casos reales de los catálogos de Mercadona, Dia, Carrefour y Lidl que daban precios o
// envases erróneos, y emparejamientos ingrediente → producto que fallaban.
import { describe, expect, it } from 'vitest';
import { candidatos } from '../../scripts/precios.ts';
import { EXCLUIR_SIEMPRE, INGREDIENTES_POR_ID } from '../data/ingredientes.ts';
import { gramosEnvase, leerTamano, norm, precioPorKg, precioPorKgDetalle, redondearEnvase, type ProductoCrudo } from './precio.ts';

const huevo = { unidad: { nombre: 'huevo', plural: 'huevos', g: 60 } };

describe('leerTamano', () => {
  it('packs de briks y botellas de varios envases', () => {
    expect(leerTamano('Leche semidesnatada Central Lechera Asturiana sin lactosa pack 3 brik de 200 ml.').g).toBe(600);
    expect(leerTamano('Leche semidesnatada Carrefour pack de 6 briks de 200 ml.').g).toBe(1200);
    expect(leerTamano('Leche semidesnatada Carrefour sin lactosa pack de 9 briks de 1 L.').g).toBe(9000);
    expect(leerTamano('Atún claro al natural Classic Carrefour pack de 3 latas de 112 g.').g).toBe(336);
  });
});

describe('precioPorKg', () => {
  it('docena de Mercadona con formato "dc"', () => {
    const p = { name: 'Huevos grandes L', unit_price: 1.8, reference_price: 3.6, reference_format: 'dc' };
    // 3,60 € la docena de 60 g = 0,72 kg
    expect(precioPorKg(p, huevo)).toBeCloseTo(5, 2);
    expect(gramosEnvase(p, huevo)).toBe(360); // media docena
  });
  it('a granel sin tamaño ni precio de referencia: el precio es el del kilo', () => {
    const p: ProductoCrudo = { name: 'Aguacate granel', unit_price: 5.49, reference_price: null, reference_format: null };
    expect(precioPorKgDetalle(p)).toEqual({ eurKg: 5.49, origen: 'granel' });
    expect(gramosEnvase(p)).toBeNull(); // se compra al peso, no por envases
  });
  it('a granel con tamaño en el nombre usa el tamaño', () => {
    const p: ProductoCrudo = { name: 'Banana granel 900 g aprox.', unit_price: 1.04, reference_price: null, reference_format: null };
    expect(precioPorKg(p)).toBeCloseTo(1.156, 2);
  });
  it('sin tamaño, sin referencia y sin "granel" no se inventa', () => {
    expect(precioPorKg({ name: 'Calabacín', unit_price: 1.49, reference_price: null, reference_format: null })).toBeNull();
  });
  it('distingue precio de referencia de tamaño leído en el nombre', () => {
    expect(precioPorKgDetalle({ name: 'Zanahorias', unit_price: 1.2, reference_price: 1.2, reference_format: 'kg' })?.origen).toBe('referencia');
    expect(precioPorKgDetalle({ name: 'Brócoli 500 g', unit_price: 1.34, reference_price: null, reference_format: 'kg' })?.origen).toBe('nombre');
  });
});

describe('gramosEnvase', () => {
  it('quita el ruido de céntimos sin deformar envases reales', () => {
    expect(redondearEnvase(8995.4)).toBe(9000);
    expect(redondearEnvase(559.7)).toBe(560);
    expect(redondearEnvase(720)).toBe(720);
    expect(redondearEnvase(821.4)).toBe(820);
    expect(gramosEnvase({ name: 'Leche semidesnatada Hacendado', unit_price: 8.7, reference_price: 0.967, reference_format: 'L' })).toBe(9000);
  });
  it('huevos: múltiplo exacto de piezas', () => {
    expect(gramosEnvase({ name: 'Huevos medianos M', unit_price: 2.85, reference_price: 2.85, reference_format: 'dc' }, huevo)).toBe(720);
  });
});

describe('emparejamiento ingrediente → producto', () => {
  const casa = (id: string, nombre: string) => {
    const ing = INGREDIENTES_POR_ID[id];
    const n = norm(nombre);
    return new RegExp(ing.buscar).test(n) && !new RegExp(EXCLUIR_SIEMPRE).test(n) && !(ing.excluir && new RegExp(ing.excluir).test(n));
  };
  it('descarta falsos positivos', () => {
    expect(casa('platano', 'Banana recubierta de chocolate con leche Dia Naturmundo 125 g')).toBe(false);
    expect(casa('platano', 'Plátano de freir a granel 1 Kg aprox')).toBe(false);
    expect(casa('platano', 'Plátano desecado Carrefour 90 g.')).toBe(false);
    expect(casa('salmon', 'Salmón al natural Hacendado')).toBe(false);
    expect(casa('salmon', 'Salmón con aceite de oliva Carrefour 105 g.')).toBe(false);
    expect(casa('salmon', 'Salmón cocinado a baja temperatura especias thai Mowi 220 g')).toBe(false);
    expect(casa('pavo', 'Filetes de pavo contramuslo')).toBe(false);
    expect(casa('pavo_fiambre', 'Chorizo de pavo extra Hacendado lonchas')).toBe(false);
    expect(casa('pavo_fiambre', 'Jamón de pavo Hacendado finas lonchas')).toBe(false);
    expect(casa('huevos', 'Huevo cocido campero Carrefour El Mercado 6 ud.')).toBe(false);
    expect(casa('brocoli', 'Brócoli En Polvo 200 G, Salud Viva')).toBe(false);
    expect(casa('brocoli', 'Brócoli, espinacas, plátano y piña BeSmoothie La Cuerva 300 g')).toBe(false);
    expect(casa('espinacas', 'Espinacas al ajillo Findus 450 g.')).toBe(false);
    expect(casa('cebolla', 'Cebolla granulada Carrefour Classic 30 g.')).toBe(false);
    expect(casa('pasta', 'Pasta espirales integrales de tomate y espinacas Gallo 400 g.')).toBe(false);
    expect(casa('avena', 'Avena suave integral Weetabix Oatibix 500 g.')).toBe(false);
    expect(casa('pimiento', 'Pimiento rojo en trozos Cidacos pack de 3 unidades de 60 g.')).toBe(false);
  });
  it('encuentra productos que antes se escapaban', () => {
    expect(casa('pasta', 'Macarrón rayado integral Hacendado')).toBe(true);
    expect(casa('merluza', 'Medallón de merluza argentina (475 g)')).toBe(true);
    expect(casa('judias_verdes', 'Judía fina flow pack  250 g')).toBe(true);
    expect(casa('manzana', 'Manzana Granny granel')).toBe(true);
    expect(casa('patata', 'Patata granel')).toBe(true);
    expect(casa('tomate', 'Tomate Monterosa bandeja 500 g')).toBe(true);
    expect(casa('garbanzos', 'Garbanzos (580 ml)')).toBe(true);
    expect(casa('pavo_fiambre', 'Pechuga de pavo Hacendado finas lonchas')).toBe(true);
  });
  it('no descarta un precio de referencia real por estar muy por debajo de la mediana', () => {
    const p = (name: string, unit_price: number, reference_price: number): ProductoCrudo => ({ name, unit_price, reference_price, reference_format: 'kg' });
    const ops = candidatos(
      [p('Zanahorias', 1.2, 1.2), p('Zanahoria en tiras Hacendado', 1.3, 5.53), p('Zanahoria rallada lavada', 1, 6.67), p('Zanahorias baby', 2, 6.5)],
      INGREDIENTES_POR_ID.zanahoria,
    );
    expect(ops[0].nombre).toBe('Zanahorias');
  });
});
