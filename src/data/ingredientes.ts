// Ingredientes genéricos que usan las recetas.
//
// - `n`: valores nutricionales aproximados por 100 g (kcal, proteína, hidratos, grasa),
//   tomados de tablas de composición de alimentos de uso común (BEDCA / USDA).
//   Son orientativos: cada marca varía.
// - `buscar` / `excluir`: expresiones regulares (sin tildes, en minúsculas) con las que
//   scripts/precios.ts localiza el producto equivalente en cada supermercado.
// - `unidad`: para ingredientes que se cuentan por piezas (huevos) o se venden por docena.

export type Seccion =
  | 'Fruta y verdura'
  | 'Carne y pescado'
  | 'Lácteos y huevos'
  | 'Despensa'
  | 'Congelados'
  | 'Panadería';

export interface Ingrediente {
  id: string;
  nombre: string;
  seccion: Seccion;
  /** kcal, proteína (g), hidratos (g), grasa (g) por 100 g */
  n: [number, number, number, number];
  unidad?: { nombre: string; plural: string; g: number };
  /** Se vende por volumen: los "gramos" son mililitros (1 g ≈ 1 ml) y el precio, por litro. */
  liquido?: boolean;
  buscar: string;
  excluir?: string;
}

export const INGREDIENTES: Ingrediente[] = [
  // ---- Carne y pescado ----
  { id: 'pollo', nombre: 'Pechuga de pollo', seccion: 'Carne y pescado', n: [110, 23, 0, 1.5],
    buscar: '^(filetes? (de )?)?pechugas? (entera |fileteada |de pollo entera )?(de )?pollo',
    excluir: 'empanad|asad|cocid|loncha|fiambre|nugget|marinad|rellen|cordon|kebab|hamburg|brocheta|salchich|croquet|tiras|caldo|sandwich|pizza|ensalada|plato|curry|al ajillo|adobad|tikka|teriyaki|bbq|barbacoa|mostaza|limon|finas hierbas|especiad' },
  { id: 'pavo', nombre: 'Pechuga de pavo fresca', seccion: 'Carne y pescado', n: [105, 24, 0, 1],
    buscar: '^(filetes? (de )?|solomillos? (de )?)?(pechuga de )?pavo',
    excluir: 'contramuslo|muslo|loncha|fiambre|cocid|asad|braseado|finas|ahumad|picad|hamburg|salchich|empanad|marinad|adobad|jamon|chopped|tacos|taquitos|mortadela|nugget|croquet|al horno|sandwich|bacon|pate|rellen|kebab|brocheta|especiad|bbq|barbacoa' },
  { id: 'ternera', nombre: 'Filetes de vacuno (añojo)', seccion: 'Carne y pescado', n: [130, 21, 0, 5],
    buscar: '^(filetes? (finos? )?(de )?(primera (de )?)?(vacuno|ternera|anojo)|escalopin(es)? de (vacuno|ternera|anojo)|(ternera|anojo) (en )?filetes)',
    excluir: 'empanad|rellen|hamburg|picad|marinad|adobad|guisad|cocid|asad|estofad|albondig|salsa|plato' },
  { id: 'salmon', nombre: 'Salmón', seccion: 'Carne y pescado', n: [200, 20, 0, 13],
    buscar: '^(lomos? (de )?|filetes? (de )?|rodajas? (de )?|supremas? (de )?)?salmon( noruego| atlantico| fresco| entero| media pieza| sin piel)?\\b',
    excluir: 'al natural|aceite|cocinad|en polvo|ahumad|marinad|tartar|sushi|sesamo|paté|pate|untable|hamburg|salchich|croquet|empanad|rellen|caviar|huevas|con salsa|en salsa|gato|perro|bocadito|lata|surimi|pizza|ensalada|plato|nugget|varitas|al horno con|teriyaki|eneldo|pimienta|especiad' },
  { id: 'merluza', nombre: 'Merluza', seccion: 'Congelados', n: [80, 17, 0, 1.5],
    buscar: '^(filetes? (de )?|lomos? (de )?|rodajas? (de )?|colas? (de )?|medallon(es)? (de )?)?merluza',
    excluir: 'rebozad|empanad|varitas|en salsa|con salsa|gulas|surimi|croquet|hamburg|burger|al horno con|plato|nugget|palitos|a la romana|bocadito|gato|perro|pastel|frit|con pimiento|al huevo|elaborado|langostino' },
  { id: 'atun', nombre: 'Atún al natural (lata)', seccion: 'Despensa', n: [110, 25, 0, 1],
    buscar: '^(atun|bonito)( claro| del norte| listado| aleta amarilla)? (al natural|en agua|natural)',
    excluir: 'gato|perro|ensalada|pate|untable|huevas|aceite' },
  { id: 'jamon', nombre: 'Jamón serrano', seccion: 'Carne y pescado', n: [241, 30, 0, 13],
    buscar: '^jamon (serrano|curado).*(loncha|cortado|tacos|taquitos|virutas|sobre)|^(tacos|taquitos|virutas|lonchas) de jamon (serrano|curado)',
    excluir: 'iberic|bellota|cebo|croquet|pizza|sandwich|bocadillo|hueso|paleta|caldo|pate|untable|loncheado.*iberic' },
  { id: 'pavo_fiambre', nombre: 'Pavo en lonchas', seccion: 'Carne y pescado', n: [100, 19, 1.5, 2],
    buscar: '^(fiambre de )?pechuga (de )?pavo.*(loncha|finas|fiambre|extrafin)|^(lonchas|finas lonchas) de pechuga de pavo|^fiambre de pechuga de pavo',
    excluir: 'chorizo|longaniza|salami|hamburg|salchich|empanad|nugget|croquet|sandwich|pizza|bacon|queso|chopped|mortadela|gato|perro' },

  // ---- Lácteos y huevos ----
  { id: 'huevos', nombre: 'Huevos', seccion: 'Lácteos y huevos', n: [145, 12.5, 0.7, 10],
    unidad: { nombre: 'huevo', plural: 'huevos', g: 60 },
    buscar: '^huevos?\\b',
    excluir: 'codorniz|chocolate|pascua|kinder|liquid|claras|yema|cocid|rellen|pasteurizad|polvo|surprise|sorpresa|duro|hilado|flan|batidor|pato|oca|avestruz' },
  { id: 'claras', nombre: 'Claras de huevo', seccion: 'Lácteos y huevos', n: [50, 11, 0.7, 0.2],
    buscar: '^claras? (de huevo|liquidas?|pasteurizadas?)|^clara de huevo',
    excluir: 'polvo|yema' },
  { id: 'leche', nombre: 'Leche semidesnatada', seccion: 'Lácteos y huevos', n: [46, 3.2, 4.7, 1.6], liquido: true,
    buscar: '^leche (de vaca )?(uht )?(fresca )?semi ?desnatada',
    excluir: 'sin lactosa.*calcio|chocolate|cacao|batido|fresa|vainilla|condensada|polvo|evaporada|infantil|crecimiento|cabra|oveja|avena|soja|almendra|arroz|proteina|cafe' },
  { id: 'queso_batido', nombre: 'Queso fresco batido 0 %', seccion: 'Lácteos y huevos', n: [46, 8, 3.5, 0.2],
    buscar: '^queso fresco batido|^queso batido',
    excluir: 'fresa|frutas|melocoton|vainilla|arandano|mango|frambuesa|frutos rojos|limon|cereza|pina' },
  { id: 'skyr', nombre: 'Skyr natural', seccion: 'Lácteos y huevos', n: [63, 11, 4, 0.2],
    buscar: '^(yogur |postre lacteo )?(tipo )?skyr( natural)?|skyr natural',
    excluir: 'fresa|frutas|melocoton|vainilla|arandano|mango|frambuesa|frutos rojos|limon|cereza|pina|bebible|liquido|coco|platano' },
  { id: 'yogur_griego', nombre: 'Yogur griego natural', seccion: 'Lácteos y huevos', n: [125, 4, 4.5, 10],
    buscar: '^yogur (estilo )?griego natural',
    excluir: 'azucar|edulcorad|fresa|frutas|miel|nueces|vainilla|stracciatella|limon|coco|cereza|frambuesa|arandano|mango|bebible|proteina' },
  { id: 'tofu', nombre: 'Tofu', seccion: 'Lácteos y huevos', n: [120, 13, 1.5, 7],
    buscar: '^tofu',
    excluir: 'ahumado.*salsa|postre|bebida' },

  // ---- Despensa ----
  { id: 'avena', nombre: 'Copos de avena', seccion: 'Despensa', n: [370, 13, 60, 7],
    buscar: '^copos (finos |gruesos |suaves |integrales )?de avena|^avena (en copos|integral|fina|suave)',
    excluir: 'weetabix|oatibix|bebida|chocolate|cacao|miel|frutas|galleta|barrita|crunchy|granola|muesli|gel|champu|crema|jabon|leche|pudding|porridge|tortitas|instant|sobres|vasito' },
  { id: 'arroz', nombre: 'Arroz', seccion: 'Despensa', n: [350, 7, 78, 0.6],
    buscar: '^arroz (redondo|largo|extra|vaporizado|basmati|integral|bomba|jazmin|thai|categoria extra|grano largo|blanco)',
    excluir: 'vasito|microondas|cocido|precocinad|listo|bebida|leche|tortitas|hinchado|inflado|con leche|paella preparada|salvaje mezcla|con verduras|tres delicias|perro|gato|sushi|harina|risotto con|setas|ajo|tomate|pollo|curry' },
  { id: 'pasta', nombre: 'Pasta integral', seccion: 'Despensa', n: [350, 13, 65, 2.5],
    buscar: '^(macarron(es)?|espaguetis?|spaghetti|tallarines|penne|pasta|fusilli|tiburones|plumas|hélices|helices|caracolas|lazos)( de)?( trigo)? integral|^(pasta|macarron(es)?|espaguetis?|spaghetti|tallarines|penne|fusilli|plumas|helices) .*integral',
    excluir: 'tomate|espinaca|vegetal|rellen|fresca.*rellen|ensalada|plato|salsa|lasaña|lasana|canelon|tortellini|ravioli|gnocchi|legumbre|lenteja|garbanzo|guisante' },
  { id: 'quinoa', nombre: 'Quinoa', seccion: 'Despensa', n: [370, 14, 64, 6],
    buscar: '^quinoa|^quinua',
    excluir: 'vasito|microondas|cocid|lista|ensalada|tortitas|hinchad|inflad|copos|harina|snack|barrita|con verduras|plato' },
  { id: 'pan', nombre: 'Pan integral de molde', seccion: 'Panadería', n: [250, 10, 41, 4],
    buscar: '^pan (de )?molde .*integral|^pan integral .*(molde|rebanado)|^pan (de )?molde (100 ?% )?integral',
    excluir: 'sin corteza.*brioche|brioche|tostado|biscote|picos|perrito|hamburguesa|sin gluten|bocadillo|rallado' },
  { id: 'tortilla_trigo', nombre: 'Tortillas de trigo integrales', seccion: 'Panadería', n: [300, 9, 47, 7],
    buscar: '^tortillas? (de )?(trigo )?integral|^tortillas? de trigo.*integral|^wraps? integral',
    excluir: 'chips|nachos|maiz|patata|tortilla de patata|espinaca|tomate|sin gluten' },
  { id: 'lentejas', nombre: 'Lentejas cocidas', seccion: 'Despensa', n: [100, 8, 14, 0.5],
    buscar: '^lentejas? (pardinas? |castellanas? |rojas? )?(cocidas?|cocinadas?|al natural|en conserva)',
    excluir: 'jardinera|riojana|chorizo|verduras|estofad|guisad|plato|ensalada|hummus|pasta' },
  { id: 'garbanzos', nombre: 'Garbanzos cocidos', seccion: 'Despensa', n: [130, 7.5, 17, 2.5],
    buscar: '^garbanzos? (pedrosillanos? |castellanos? |lechosos? )?(cocidos?|cocinados?|al natural|en conserva)|^garbanzos? \\(\\d+ ?ml',
    excluir: 'espinacas|chorizo|bacalao|verduras|estofad|guisad|plato|ensalada|hummus|pasta|snack|tostad|fritos' },
  { id: 'tomate_triturado', nombre: 'Tomate triturado', seccion: 'Despensa', n: [30, 1.4, 5, 0.2],
    buscar: '^tomate triturado',
    excluir: 'albahaca|ajo|cebolla|oregano|picante' },
  { id: 'aceite', nombre: 'Aceite de oliva virgen extra', seccion: 'Despensa', n: [884, 0, 0, 100], liquido: true,
    buscar: '^aceite (de oliva )?virgen extra|^aceite de oliva virgen extra',
    excluir: 'spray|aroma|ajo|guindilla|trufa|limon|albahaca|romero|oregano|picual.*gourmet|pack|garrafa 5' },
  { id: 'nueces', nombre: 'Nueces peladas', seccion: 'Despensa', n: [650, 15, 7, 65],
    buscar: '^(nuez|nueces)\\b.*pelad|^nueces (en )?mitades',
    excluir: 'macadamia|pecan|brasil|india|anacardo|chocolate|miel|caramel|cubierta|surtido|coctel|mix|con cascara|crema|pan|galleta|tarta|moscada' },
  { id: 'crema_cacahuete', nombre: 'Crema de cacahuete', seccion: 'Despensa', n: [600, 25, 15, 50],
    buscar: '^crema (100 ?% )?de cacahuete',
    excluir: 'chocolate|cacao|bombon|barrita|galleta|helado|tarta|relleno|miel' },

  // ---- Fruta y verdura ----
  { id: 'platano', nombre: 'Plátanos', seccion: 'Fruta y verdura', n: [90, 1.1, 21, 0.3],
    buscar: '^platanos?( de canarias| canarias| maduros?| ecologicos?| igp| macho)?\\b|^bananas?\\b',
    excluir: 'chocolate|recubiert|freir|desecad|bebida|batido|yogur|petit|chips|deshidratad|seco|zumo|smoothie|bolsita|pure|papilla|mermelada|helado|gominola|macho|frito|champu|gel' },
  { id: 'manzana', nombre: 'Manzanas', seccion: 'Fruta y verdura', n: [52, 0.3, 12, 0.2],
    buscar: '^manzanas? (golden|royal gala|gala|fuji|pink lady|granny|reineta|roja|verde|red delicious|ecologica|pink|starking|cripps)',
    excluir: 'zumo|compota|pure|chips|deshidratad|seca|tarta|bebida|mermelada|vinagre|sidra|gel|champu|smoothie|bolsita|yogur|asada' },
  { id: 'frutos_rojos', nombre: 'Frutos rojos congelados', seccion: 'Congelados', n: [50, 1, 9, 0.3],
    buscar: '(frutos (rojos|del bosque)|frutas del bosque).*congelad|congelad.*(frutos rojos|frutos del bosque|frutas del bosque)|^frutos rojos|^frutos del bosque|^mezcla de frutos rojos',
    excluir: 'yogur|helado|zumo|mermelada|bebida|infusion|te |tarta|bizcocho|smoothie|sirope|muesli|granola|barrita|deshidratad|liofiliz|chocolate|kefir|postre|batido|bolsita|galleta|cereal' },
  { id: 'aguacate', nombre: 'Aguacates', seccion: 'Fruta y verdura', n: [160, 2, 3, 15],
    buscar: '^aguacates?( hass| maduro| listo| ecologico| bolsa| malla| tropical| extra)?\\b',
    excluir: 'guacamole|aceite|crema|pure|salsa|chips|congelad|tostada' },
  { id: 'brocoli', nombre: 'Brócoli', seccion: 'Fruta y verdura', n: [34, 2.8, 4, 0.4],
    buscar: '^brocoli|^brocolis|^bimi',
    excluir: 'polvo|smoothie|coliflor|zanahoria|crema|pure|mezcla|salteado|gratinad|tortitas|hamburg|nugget|bolitas|arroz de|quiche|pizza|empanad|rebozad' },
  { id: 'espinacas', nombre: 'Espinacas', seccion: 'Fruta y verdura', n: [23, 2.9, 1.4, 0.4],
    buscar: '^espinacas?( baby| frescas?| hojas?| en hojas| troceadas| congeladas| ultracongeladas| en porciones| bolsa)?\\b',
    excluir: 'polvo|deshidratad|ajillo|garbanzos|crema|bechamel|tortilla|pizza|empanad|croquet|pasta|ravioli|canelon|hamburg|nugget|mezcla|ensalada|con queso|a la crema|salteado|quiche|pure' },
  { id: 'tomate', nombre: 'Tomates', seccion: 'Fruta y verdura', n: [20, 0.9, 3.5, 0.2],
    buscar: '^tomates? (pera|canario|ensalada|rama|en rama|maduro|raf|kumato|cherry|redondo|liso|de ensalada|para ensalada|corazon de buey|rosa|daniela|bola|monterosa|barbaro)',
    excluir: 'triturad|frito|seco|zumo|salsa|ketchup|gazpacho|concentrad|pelado|tamizad|rallad|pure|chips|deshidratad|confitad|mermelada|semillas|crema|sopa' },
  { id: 'pimiento', nombre: 'Pimientos', seccion: 'Fruta y verdura', n: [25, 1, 4.5, 0.3],
    buscar: '^pimientos? (rojos?|verdes?|amarillos?|italianos?|tricolor|asar|california|lamuyo|de freir|surtidos?)',
    excluir: 'trozos|asados|piquillo|rellen|morron|tiras|conserva|lata|bote|pimenton|en aceite|salsa|crema|chips|padron|choricero|guindilla|molido|cayena|escabeche' },
  { id: 'calabacin', nombre: 'Calabacín', seccion: 'Fruta y verdura', n: [17, 1.2, 2.5, 0.3],
    buscar: '^calabacin(es)?( verde| blanco| ecologico| espiralizado| troceado| en rodajas| congelado)?\\b',
    excluir: 'crema|pure|tortilla|lasaña|lasana|rellen|hamburg|gratinad|pizza|sopa|chips|tortitas' },
  { id: 'cebolla', nombre: 'Cebollas', seccion: 'Fruta y verdura', n: [40, 1.1, 8, 0.1],
    buscar: '^cebollas?( dulces?| blancas?| moradas?| rojas?| amarillas?| de figueres| tiernas?| malla| bolsa| ecologicas?| grano de oro)?\\b',
    excluir: 'granulad|molid|aperitivo|frita|crujiente|caramelizada|confitada|polvo|deshidratad|en vinagre|encurtid|aros|cebolleta|cebollino|sopa|crema|tortilla|salsa|chips|pizza|ajo y cebolla|mermelada' },
  { id: 'zanahoria', nombre: 'Zanahorias', seccion: 'Fruta y verdura', n: [41, 0.9, 8, 0.2],
    buscar: '^zanahorias?( baby| ecologicas?| ralladas?| bolsa| malla| en tiras| troceadas| mini| enteras)?\\b',
    excluir: 'zumo|crema|pure|tarta|bizcocho|mezcla|coliflor|guisantes|menestra|salteado|chips|batido|smoothie|cake' },
  { id: 'patata', nombre: 'Patatas', seccion: 'Fruta y verdura', n: [80, 2, 17, 0.1],
    buscar: '^patatas?( (nuevas?|lavadas?|para freir|para cocer|para guisar|para horno|freir|cocer|guisar|horno|asar|agria|agrias|monalisa|kennebec|spunta|rojas?|blancas?|gallegas?|baby|selectas?|malla|bolsa|ecologicas?|de galicia|de cocina|de calidad|seleccion|primor|ruby|nicola|granel))*( \\(?\\d|$| malla| bolsa| de| \\d)',
    excluir: 'fritas|chips|prefrit|congelad|gajo|deluxe|bravas|asadas|tortilla|pure|copos|snack|rejilla|lisa|onduladas|campesinas|panadera|horno con|al horno|aliñad|guarnicion|cocidas|ensalada|crema|tostad|caseras|sabor|con|paja|rodajas|dados|baston|gratinad' },
  { id: 'judias_verdes', nombre: 'Judías verdes', seccion: 'Fruta y verdura', n: [30, 1.8, 4, 0.2],
    buscar: '^judias? (finas?|anchas?)\\b|^judias? verdes?( planas?| redondas?| finas?| troceadas?| enteras?| extrafinas?| bobi| boby| helda| congeladas?| ultracongeladas?)?\\b',
    excluir: 'con patatas|menestra|salteado|mezcla|tomate|jamon|plato|crema|ensalada' },
  { id: 'champinones', nombre: 'Champiñones', seccion: 'Fruta y verdura', n: [22, 3, 0.5, 0.3],
    buscar: '^champinon(es)?( laminados?| enteros?| frescos?| blancos?| portobello| marron(es)?| pequeños| bandeja| ecologicos?)?\\b',
    excluir: 'conserva|lata|bote|ajillo|crema|rellen|salsa|pizza|empanad|mezcla|setas variadas|sopa|al ajillo|con jamon|vinagre|encurtid|pate|croquet|hamburg|cocinad|salteado' },
  { id: 'lechuga', nombre: 'Lechuga / ensalada', seccion: 'Fruta y verdura', n: [17, 1.3, 2, 0.2],
    buscar: '^(lechugas?|cogollos?|ensalada (mezcla|variada|gourmet|tierna|iceberg|mezclum|brotes)|mezclum|brotes tiernos|canonigos|rucula|lechuga iceberg)',
    excluir: 'con pollo|con atun|cesar|pasta|patata|preparada.*salsa|queso|kit|salsa|aliño|aceite|vinagre|semillas|picatostes|surimi|marisco|bol|quinoa|garbanzos|lentejas|wrap|bocadillo|sandwich' },
];

export const INGREDIENTES_POR_ID: Record<string, Ingrediente> = Object.fromEntries(
  INGREDIENTES.map((i) => [i.id, i]),
);

/** Palabras que descartan un producto para cualquier ingrediente (comida de mascotas, droguería…). */
export const EXCLUIR_SIEMPRE =
  '\\b(perro|perros|gato|gatos|mascota|cachorro|felino|canino)\\b|champu|\\bgel\\b|jabon|desodorante|colonia|crema corporal|crema facial|mascarilla|ambientador|detergente|suavizante|limpiador|papilla|potito|infantil|bebe\\b|maquillaje|locion|exfoliante|balsamo|vela\\b';
