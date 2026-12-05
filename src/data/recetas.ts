// Recetas base. Las cantidades son para una ración "estándar"; el plan las escala
// para cuadrar con tus calorías del día.
// Etiquetas: veg = vegetariana (sin carne ni pescado), med = encaja en dieta mediterránea.

export type Momento = 'desayuno' | 'comida' | 'merienda' | 'cena';

export const MOMENTOS: { id: Momento; nombre: string }[] = [
  { id: 'desayuno', nombre: 'Desayuno' },
  { id: 'comida', nombre: 'Comida' },
  { id: 'merienda', nombre: 'Merienda' },
  { id: 'cena', nombre: 'Cena' },
];

export interface Receta {
  id: string;
  nombre: string;
  momento: Momento;
  etiquetas: ('veg' | 'med')[];
  /** [id de ingrediente, gramos] */
  ingredientes: [string, number][];
  pasos?: string;
}

const r = (
  id: string,
  momento: Momento,
  nombre: string,
  etiquetas: ('veg' | 'med')[],
  ingredientes: [string, number][],
  pasos?: string,
): Receta => ({ id, momento, nombre, etiquetas, ingredientes, pasos });

export const RECETAS: Receta[] = [
  // ---- Desayunos ----
  r('d-avena', 'desayuno', 'Avena con leche, plátano y nueces', ['veg', 'med'],
    [['avena', 60], ['leche', 250], ['platano', 120], ['nueces', 15]],
    'Calienta la avena con la leche 3 minutos y añade el plátano en rodajas y las nueces.'),
  r('d-tostadas-aguacate', 'desayuno', 'Tostadas con aguacate y huevos', ['veg', 'med'],
    [['pan', 80], ['aguacate', 50], ['huevos', 120], ['tomate', 50]],
    'Tuesta el pan, unta el aguacate con tomate y pon encima los huevos a la plancha o revueltos.'),
  r('d-queso-batido', 'desayuno', 'Queso batido con avena y frutos rojos', ['veg', 'med'],
    [['queso_batido', 250], ['avena', 40], ['frutos_rojos', 100]],
    'Mezcla el queso batido con la avena y los frutos rojos descongelados.'),
  r('d-tortitas', 'desayuno', 'Tortitas de avena y claras', ['veg'],
    [['avena', 50], ['claras', 150], ['platano', 100]],
    'Tritura avena, claras y medio plátano; haz las tortitas en la sartén y sirve con el resto del plátano.'),
  r('d-tostadas-pavo', 'desayuno', 'Tostadas con pavo y tomate', [],
    [['pan', 80], ['pavo_fiambre', 60], ['tomate', 60], ['aceite', 5]],
    'Tostadas con tomate rallado, un hilo de aceite y lonchas de pavo.'),
  r('d-skyr', 'desayuno', 'Skyr con manzana y nueces', ['veg', 'med'],
    [['skyr', 250], ['manzana', 150], ['nueces', 15]]),

  // ---- Comidas ----
  r('c-pollo-arroz', 'comida', 'Pollo con arroz y brócoli', [],
    [['pollo', 150], ['arroz', 80], ['brocoli', 150], ['aceite', 10]],
    'Cuece el arroz, haz el pollo a la plancha y el brócoli al vapor o salteado.'),
  r('c-lentejas', 'comida', 'Lentejas estofadas con verduras', ['veg', 'med'],
    [['lentejas', 300], ['patata', 100], ['zanahoria', 60], ['cebolla', 40], ['pimiento', 50], ['aceite', 10]],
    'Sofríe cebolla, pimiento y zanahoria; añade la patata en dados, agua y las lentejas escurridas 15 minutos.'),
  r('c-pasta-atun', 'comida', 'Pasta integral con atún y tomate', ['med'],
    [['pasta', 90], ['atun', 80], ['tomate_triturado', 150], ['aceite', 10]],
    'Cuece la pasta y mézclala con el tomate sofrito y el atún escurrido.'),
  r('c-ternera-patata', 'comida', 'Ternera a la plancha con patata y judías', [],
    [['ternera', 150], ['patata', 200], ['judias_verdes', 150], ['aceite', 10]],
    'Cuece patata y judías verdes; haz los filetes a la plancha.'),
  r('c-salmon-quinoa', 'comida', 'Salmón con quinoa y espinacas', ['med'],
    [['salmon', 150], ['quinoa', 70], ['espinacas', 100], ['aceite', 5]],
    'Cuece la quinoa 12 minutos, saltea las espinacas y haz el salmón a la plancha.'),
  r('c-garbanzos', 'comida', 'Garbanzos con espinacas y huevo', ['veg', 'med'],
    [['garbanzos', 250], ['espinacas', 150], ['huevos', 60], ['tomate_triturado', 80], ['aceite', 10]],
    'Saltea las espinacas con el tomate, añade los garbanzos y sirve con huevo cocido.'),
  r('c-arroz-pavo', 'comida', 'Arroz salteado con pavo y verduras', [],
    [['pavo', 150], ['arroz', 80], ['pimiento', 80], ['calabacin', 100], ['aceite', 10]],
    'Saltea el pavo en tiras con las verduras y mézclalo con el arroz cocido.'),
  r('c-tofu', 'comida', 'Tofu salteado con arroz y brócoli', ['veg'],
    [['tofu', 200], ['arroz', 80], ['brocoli', 150], ['aceite', 10]],
    'Dora el tofu en dados y saltéalo con el brócoli; sirve con el arroz.'),
  r('c-merluza', 'comida', 'Merluza con patatas y ensalada', ['med'],
    [['merluza', 200], ['patata', 250], ['lechuga', 80], ['aceite', 10]],
    'Merluza al horno sobre patatas en rodajas (25 minutos a 200 °C) y ensalada.'),
  r('c-wrap-pollo', 'comida', 'Wraps de pollo con aguacate', [],
    [['tortilla_trigo', 120], ['pollo', 130], ['lechuga', 50], ['tomate', 80], ['aguacate', 40]]),

  // ---- Meriendas ----
  r('m-queso-platano', 'merienda', 'Queso batido con plátano', ['veg', 'med'],
    [['queso_batido', 250], ['platano', 100]]),
  r('m-cacahuete', 'merienda', 'Tostada con crema de cacahuete y plátano', ['veg'],
    [['pan', 40], ['crema_cacahuete', 20], ['platano', 100]]),
  r('m-skyr', 'merienda', 'Skyr con frutos rojos', ['veg', 'med'],
    [['skyr', 200], ['frutos_rojos', 100]]),
  r('m-fruta-nueces', 'merienda', 'Manzana y nueces', ['veg', 'med'],
    [['manzana', 150], ['nueces', 20]]),
  r('m-bocadillo-jamon', 'merienda', 'Tostada con jamón y tomate', ['med'],
    [['pan', 60], ['jamon', 40], ['tomate', 40]]),
  r('m-huevos-fruta', 'merienda', 'Huevos cocidos y manzana', ['veg', 'med'],
    [['huevos', 120], ['manzana', 150]]),

  // ---- Cenas ----
  r('n-tortilla', 'cena', 'Tortilla francesa con ensalada', ['veg', 'med'],
    [['huevos', 180], ['lechuga', 100], ['tomate', 100], ['pan', 40], ['aceite', 10]]),
  r('n-salmon-patata', 'cena', 'Salmón al horno con patata', ['med'],
    [['salmon', 150], ['patata', 200], ['lechuga', 80], ['aceite', 5]],
    'Hornea patata en rodajas 20 minutos, añade el salmón y hornea 12 minutos más.'),
  r('n-pavo-verduras', 'cena', 'Pavo con verduras salteadas y arroz', [],
    [['pavo', 150], ['calabacin', 150], ['pimiento', 100], ['cebolla', 50], ['arroz', 50], ['aceite', 10]]),
  r('n-revuelto', 'cena', 'Revuelto de champiñones y espinacas', ['veg', 'med'],
    [['huevos', 120], ['claras', 100], ['champinones', 150], ['espinacas', 100], ['pan', 40], ['aceite', 5]]),
  r('n-merluza-verduras', 'cena', 'Merluza con verduras al papillote', ['med'],
    [['merluza', 200], ['calabacin', 150], ['zanahoria', 80], ['patata', 150], ['aceite', 10]]),
  r('n-crema-pollo', 'cena', 'Crema de calabacín y pollo a la plancha', [],
    [['calabacin', 300], ['cebolla', 50], ['patata', 100], ['pollo', 130], ['pan', 40], ['aceite', 10]],
    'Cuece calabacín, cebolla y patata y tritúralo; acompaña con el pollo a la plancha.'),
  r('n-ensalada-garbanzos', 'cena', 'Ensalada de garbanzos y atún', ['med'],
    [['garbanzos', 200], ['atun', 80], ['tomate', 100], ['pimiento', 50], ['cebolla', 30], ['aceite', 10]]),
  r('n-tofu-quinoa', 'cena', 'Tofu con verduras y quinoa', ['veg'],
    [['tofu', 150], ['quinoa', 60], ['pimiento', 100], ['calabacin', 100], ['aceite', 10]]),
];

export const RECETAS_POR_ID: Record<string, Receta> = Object.fromEntries(RECETAS.map((x) => [x.id, x]));
