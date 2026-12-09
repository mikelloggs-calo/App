// Cómo se hace cada ejercicio: pasos cortos y errores frecuentes. Los errores son por patrón de
// movimiento (comparten técnica) y algunos ejercicios añaden o sustituyen los suyos.
import { MOVIMIENTOS, type Patron } from './movimientos.ts';

export interface Tecnica {
  pasos: string[];
  errores: string[];
}

const ERRORES: Record<Patron, string[]> = {
  'empuje-horizontal': [
    'Abrir los codos a 90° del cuerpo: déjalos a unos 45°.',
    'Despegar los hombros del banco o del respaldo al empujar.',
    'Rebotar el peso en el pecho en lugar de controlarlo.',
  ],
  'empuje-inclinado': [
    'Inclinar demasiado el respaldo: con 30° basta para notar la parte alta del pecho.',
    'Arquear la espalda para mover más peso.',
    'Bajar sin control o a medio recorrido.',
  ],
  aperturas: [
    'Estirar del todo los codos: mantenlos un poco flexionados todo el rato.',
    'Abrir más de lo cómodo para el hombro.',
    'Convertirlo en un press doblando y estirando los brazos.',
  ],
  'empuje-vertical': [
    'Arquear la zona lumbar para subir el peso.',
    'Echar la cabeza hacia delante en lugar de dejar pasar la barra.',
    'Bajar solo a medias.',
  ],
  'elevacion-lateral': [
    'Dar impulso con el cuerpo.',
    'Subir por encima de los hombros o encogerlos hacia las orejas.',
    'Bajar de golpe: la bajada también cuenta.',
  ],
  'deltoide-posterior': [
    'Juntar las escápulas y tirar con la espalda en vez de con la parte trasera del hombro.',
    'Usar tanto peso que el movimiento se vuelve un balanceo.',
    'Estirar o doblar los codos durante el recorrido.',
  ],
  'tiron-vertical': [
    'Tirar con los brazos sin bajar antes los hombros.',
    'Echarse muy atrás o dar tirones.',
    'Llevar la barra detrás de la nuca.',
  ],
  'tiron-horizontal': [
    'Redondear la espalda al tirar.',
    'Dar tirones con el tronco para mover el peso.',
    'Encoger los hombros hacia las orejas en lugar de llevarlos atrás.',
  ],
  pullover: [
    'Doblar los codos y convertirlo en un tríceps.',
    'Arquear la zona lumbar al bajar los brazos.',
    'Subir los brazos más allá de donde notas la espalda.',
  ],
  'curl-biceps': [
    'Balancear el cuerpo para subir el peso.',
    'Adelantar los codos al subir.',
    'Bajar de golpe sin estirar el brazo del todo.',
  ],
  'extension-triceps': [
    'Mover los codos: deben quedarse quietos.',
    'Usar los hombros o el cuerpo para empujar.',
    'Recortar el recorrido al estirar.',
  ],
  sentadilla: [
    'Levantar los talones del suelo.',
    'Dejar que las rodillas se vayan hacia dentro.',
    'Redondear la espalda abajo del todo.',
  ],
  'unilateral-pierna': [
    'Dejar que la rodilla delantera se vaya hacia dentro.',
    'Empujar con la pierna de atrás en vez de con la de delante.',
    'Dar pasos demasiado cortos o demasiado largos: busca una postura estable.',
  ],
  'extension-rodilla': [
    'Dar patadas con impulso.',
    'Levantar la cadera del asiento.',
    'Bajar de golpe al soltar.',
  ],
  bisagra: [
    'Redondear la espalda: la espalda se mantiene recta todo el tiempo.',
    'Doblar mucho las rodillas y convertirlo en una sentadilla.',
    'Separar el peso de las piernas.',
  ],
  'flexion-rodilla': [
    'Levantar la cadera del banco al subir.',
    'Dar tirones en lugar de un movimiento controlado.',
    'Bajar de golpe sin estirar la pierna.',
  ],
  'empuje-cadera': [
    'Arquear la zona lumbar arriba en lugar de apretar el glúteo.',
    'Empujar con las puntas de los pies: apoya el talón.',
    'Bajar solo a medias.',
  ],
  abduccion: [
    'Inclinar el tronco o balancearte para abrir.',
    'Soltar el peso de golpe al cerrar.',
    'Usar un recorrido mayor del cómodo.',
  ],
  aduccion: [
    'Abrir más de lo cómodo al principio.',
    'Soltar el peso de golpe.',
    'Ayudarte con el tronco.',
  ],
  gemelo: [
    'Rebotar abajo sin pausa.',
    'Doblar las rodillas para ayudarte.',
    'Subir a medias: ponte de puntillas del todo.',
  ],
  'core-estabilidad': [
    'Dejar caer la cadera o subirla demasiado.',
    'Aguantar la respiración: respira con calma.',
    'Mirar al frente forzando el cuello.',
  ],
  'core-flexion': [
    'Tirar del cuello con las manos o los brazos.',
    'Usar impulso en lugar del abdomen.',
    'Arquear la zona lumbar.',
  ],
};

/** Pasos de cada ejercicio, en el orden de la biblioteca. */
const PASOS: Record<string, string[]> = {
  'press-banca': [
    'Túmbate con los ojos bajo la barra y los pies firmes en el suelo.',
    'Agarra la barra un poco más ancho que los hombros y junta las escápulas.',
    'Baja la barra controlada hasta rozar la parte baja del pecho.',
    'Empuja hacia arriba hasta estirar los brazos sin bloquear de golpe.',
  ],
  'press-inclinado-manc': [
    'Pon el respaldo a unos 30° y siéntate con las mancuernas sobre los muslos.',
    'Túmbate y lleva las mancuernas a los lados del pecho.',
    'Empuja hacia arriba juntándolas un poco al final.',
    'Baja despacio hasta notar el pecho estirado.',
  ],
  'press-mancuernas': [
    'Túmbate en el banco con una mancuerna en cada mano a la altura del pecho.',
    'Junta las escápulas y apoya bien los pies.',
    'Empuja hacia arriba hasta estirar los brazos.',
    'Baja despacio hasta que los codos queden un poco por debajo del banco.',
  ],
  aperturas: [
    'Túmbate con las mancuernas arriba y las palmas mirándose.',
    'Con los codos un poco doblados, abre los brazos en arco.',
    'Baja hasta notar el pecho estirado sin forzar el hombro.',
    'Cierra el arco hasta juntar las mancuernas sobre el pecho.',
  ],
  'press-pecho-maquina': [
    'Ajusta el asiento para que las asas queden a la altura del pecho.',
    'Apoya la espalda en el respaldo y junta las escápulas.',
    'Empuja hasta casi estirar los brazos.',
    'Vuelve despacio sin dejar que el peso toque.',
  ],
  'press-inclinado-maquina': [
    'Ajusta el asiento para que las asas queden a la altura de la parte alta del pecho.',
    'Apoya bien la espalda y los pies.',
    'Empuja hacia arriba y adelante hasta casi estirar los brazos.',
    'Vuelve despacio controlando el peso.',
  ],
  'mariposa-maquina': [
    'Ajusta el asiento para que los brazos queden a la altura del pecho.',
    'Agarra las asas con los codos un poco doblados.',
    'Junta los brazos delante del pecho apretando.',
    'Abre despacio hasta notar el pecho estirado.',
  ],
  'cruce-poleas': [
    'Pon las poleas altas y da un paso adelante con un pie delante del otro.',
    'Inclina un poco el tronco con los codos ligeramente doblados.',
    'Junta las manos delante de ti, hacia abajo, en arco.',
    'Vuelve despacio hasta notar el pecho estirado.',
  ],
  fondos: [
    'Sujétate en las paralelas con los brazos estirados.',
    'Baja doblando los codos hacia atrás, con el tronco un poco inclinado.',
    'Para cuando los hombros queden a la altura de los codos o antes si molesta.',
    'Empuja hasta estirar los brazos.',
  ],
  flexiones: [
    'Apoya las manos algo más abiertas que los hombros y estira el cuerpo en línea.',
    'Baja el pecho hacia el suelo con los codos a unos 45°.',
    'Empuja hasta estirar los brazos sin dejar caer la cadera.',
    'Si cuesta, apoya las rodillas o las manos en un banco.',
  ],
  'press-declinado-manc': [
    'Túmbate en el banco declinado con los pies sujetos.',
    'Lleva las mancuernas a los lados de la parte baja del pecho.',
    'Empuja hacia arriba hasta estirar los brazos.',
    'Baja despacio controlando el peso.',
  ],
  'aperturas-polea-baja': [
    'Pon las poleas abajo y colócate en medio.',
    'Con los codos un poco doblados, sube las manos en arco hacia delante.',
    'Júntalas a la altura del pecho.',
    'Baja despacio por el mismo camino.',
  ],
  dominadas: [
    'Cuélgate de la barra con las manos algo más abiertas que los hombros.',
    'Baja los hombros, alejándolos de las orejas.',
    'Sube llevando el pecho hacia la barra.',
    'Baja controlado hasta estirar los brazos.',
  ],
  jalon: [
    'Ajusta el rodillo para sujetar bien los muslos.',
    'Agarra la barra ancha y baja primero los hombros.',
    'Tira de la barra hasta la parte alta del pecho, con el pecho hacia fuera.',
    'Sube despacio hasta estirar los brazos.',
  ],
  'jalon-maquina': [
    'Siéntate con los muslos sujetos y agarra las asas.',
    'Baja los hombros antes de tirar.',
    'Lleva los codos hacia abajo y atrás.',
    'Vuelve despacio hasta estirar los brazos.',
  ],
  'remo-sentado-maquina': [
    'Ajusta el asiento para que las asas queden a la altura del pecho.',
    'Apoya el pecho en el respaldo si lo tiene.',
    'Tira llevando los codos hacia atrás y juntando las escápulas.',
    'Vuelve despacio hasta estirar los brazos.',
  ],
  'remo-barra': [
    'Con la barra en las manos, inclina el tronco con la espalda recta y las rodillas algo dobladas.',
    'Deja la barra colgando bajo los hombros.',
    'Tira de la barra hacia el ombligo llevando los codos atrás.',
    'Baja controlado sin perder la postura.',
  ],
  'remo-mancuerna': [
    'Apoya una mano y una rodilla en el banco con la espalda recta.',
    'Deja la mancuerna colgando con el brazo estirado.',
    'Tira hacia la cadera llevando el codo atrás.',
    'Baja despacio hasta estirar el brazo.',
  ],
  'remo-polea': [
    'Siéntate con los pies apoyados y las rodillas algo dobladas.',
    'Con la espalda recta, agarra el asa con los brazos estirados.',
    'Tira hacia el abdomen juntando las escápulas.',
    'Vuelve despacio sin redondear la espalda.',
  ],
  'jalon-agarre-estrecho': [
    'Pon el agarre estrecho y sujeta bien los muslos.',
    'Baja los hombros antes de tirar.',
    'Tira hasta la parte alta del pecho llevando los codos pegados.',
    'Sube despacio hasta estirar los brazos.',
  ],
  'pullover-polea': [
    'Ponte frente a la polea alta con una barra o cuerda y da un paso atrás.',
    'Inclina un poco el tronco con los brazos casi estirados.',
    'Baja las manos en arco hasta los muslos.',
    'Vuelve despacio hasta notar la espalda estirada.',
  ],
  'remo-pecho-apoyado': [
    'Pon el banco inclinado y apoya el pecho en el respaldo.',
    'Deja las mancuernas colgando con los brazos estirados.',
    'Tira llevando los codos atrás y juntando las escápulas.',
    'Baja despacio hasta estirar los brazos.',
  ],
  'dominadas-asistidas': [
    'Elige el contrapeso: cuanto más peso, más ayuda.',
    'Apoya las rodillas o los pies en la plataforma y agarra las asas.',
    'Baja los hombros y sube llevando el pecho hacia las asas.',
    'Baja controlado hasta estirar los brazos.',
  ],
  'face-pull': [
    'Pon la polea a la altura de la cara con una cuerda.',
    'Agarra la cuerda y da un paso atrás con los brazos estirados.',
    'Tira hacia la cara separando las manos y llevando los codos altos.',
    'Vuelve despacio hasta estirar los brazos.',
  ],
  'peso-muerto': [
    'Ponte con la barra sobre la mitad del pie y los pies al ancho de la cadera.',
    'Agarra la barra, baja la cadera y estira la espalda.',
    'Empuja el suelo y sube con la barra pegada a las piernas.',
    'Baja llevando la cadera atrás, con la espalda recta.',
  ],
  'press-militar': [
    'De pie, con la barra apoyada en la parte alta del pecho y los codos un poco adelante.',
    'Aprieta el abdomen y los glúteos.',
    'Empuja la barra hacia arriba, apartando un poco la cabeza al pasar.',
    'Baja controlado hasta la parte alta del pecho.',
  ],
  'press-hombro-manc': [
    'Siéntate con el respaldo recto y las mancuernas a la altura de los hombros.',
    'Empuja hacia arriba hasta casi estirar los brazos.',
    'Baja despacio hasta la altura de las orejas.',
  ],
  'elevaciones-laterales': [
    'De pie, con una mancuerna en cada mano a los lados.',
    'Con los codos un poco doblados, sube los brazos hacia los lados.',
    'Para a la altura de los hombros.',
    'Baja despacio.',
  ],
  pajaros: [
    'Inclina el tronco hacia delante con la espalda recta o túmbate boca abajo en un banco inclinado.',
    'Deja las mancuernas colgando con los codos un poco doblados.',
    'Abre los brazos hacia los lados hasta la altura de los hombros.',
    'Baja despacio.',
  ],
  'press-hombro-maquina': [
    'Ajusta el asiento para que las asas queden a la altura de los hombros.',
    'Apoya bien la espalda.',
    'Empuja hacia arriba hasta casi estirar los brazos.',
    'Baja despacio controlando el peso.',
  ],
  'elevacion-lateral-maquina': [
    'Ajusta el asiento para que los hombros queden alineados con el eje de la máquina.',
    'Apoya los brazos en las almohadillas.',
    'Sube los brazos hacia los lados hasta la altura de los hombros.',
    'Baja despacio.',
  ],
  'vuelos-posteriores-maquina': [
    'Siéntate mirando al respaldo, con el pecho apoyado.',
    'Agarra las asas con los brazos delante a la altura de los hombros.',
    'Abre los brazos hacia atrás en arco.',
    'Vuelve despacio.',
  ],
  'elevacion-lateral-polea': [
    'Pon la polea abajo y colócate de lado, agarrando el asa con la mano más lejana.',
    'Con el codo un poco doblado, sube el brazo hacia el lado.',
    'Para a la altura del hombro.',
    'Baja despacio y cambia de brazo.',
  ],
  'pajaros-polea': [
    'Pon las poleas a la altura de los hombros y cruza los cables: cada mano agarra el del lado contrario.',
    'Con los brazos casi estirados delante, ábrelos hacia los lados.',
    'Para cuando las manos queden en línea con los hombros.',
    'Vuelve despacio.',
  ],
  'curl-barra': [
    'De pie, con la barra agarrada al ancho de los hombros y palmas hacia delante.',
    'Pega los codos al cuerpo.',
    'Sube la barra doblando los codos.',
    'Baja despacio hasta estirar los brazos.',
  ],
  'curl-mancuernas': [
    'De pie o sentado, con una mancuerna en cada mano y palmas hacia delante.',
    'Pega los codos al cuerpo.',
    'Sube las mancuernas doblando los codos.',
    'Baja despacio hasta estirar los brazos.',
  ],
  'curl-martillo': [
    'De pie, con las mancuernas a los lados y las palmas mirándose.',
    'Pega los codos al cuerpo.',
    'Sube sin girar las muñecas.',
    'Baja despacio.',
  ],
  'curl-biceps-maquina': [
    'Ajusta el asiento para que los codos queden alineados con el eje.',
    'Apoya los brazos en el cojín y agarra las asas.',
    'Sube doblando los codos.',
    'Baja despacio hasta estirar los brazos.',
  ],
  'curl-biceps-polea': [
    'Ponte frente a la polea baja con una barra o cuerda.',
    'Pega los codos al cuerpo.',
    'Sube doblando los codos.',
    'Baja despacio hasta estirar los brazos.',
  ],
  'curl-predicador': [
    'Siéntate con la parte de atrás de los brazos apoyada en el banco Scott.',
    'Agarra la barra con las palmas hacia arriba.',
    'Sube doblando los codos sin despegar los brazos.',
    'Baja despacio sin bloquear del todo abajo.',
  ],
  'extension-polea': [
    'Ponte frente a la polea alta con una barra corta.',
    'Pega los codos al cuerpo.',
    'Empuja hacia abajo hasta estirar los brazos.',
    'Sube despacio hasta que los antebrazos queden horizontales.',
  ],
  'press-frances': [
    'Túmbate con la barra arriba y los brazos estirados.',
    'Sin mover los codos, baja la barra hacia la frente.',
    'Estira los brazos para volver arriba.',
  ],
  'jalon-triceps-cuerda': [
    'Ponte frente a la polea alta con la cuerda.',
    'Pega los codos al cuerpo.',
    'Empuja hacia abajo separando las manos al final.',
    'Sube despacio.',
  ],
  'extension-triceps-manc': [
    'Sentado o de pie, sujeta una mancuerna con las dos manos sobre la cabeza.',
    'Sin mover los codos, baja la mancuerna detrás de la cabeza.',
    'Estira los brazos para volver arriba.',
  ],
  'fondos-maquina': [
    'Ajusta el asiento y agarra las asas a los lados.',
    'Empuja hacia abajo hasta estirar los brazos.',
    'Vuelve despacio hasta que los codos queden a unos 90°.',
  ],
  'patada-triceps': [
    'Apoya una mano y una rodilla en el banco con la espalda recta.',
    'Pega el codo al costado con el brazo paralelo al suelo.',
    'Estira el brazo hacia atrás.',
    'Vuelve despacio sin mover el codo.',
  ],
  sentadilla: [
    'Apoya la barra en la parte alta de la espalda y separa los pies al ancho de los hombros.',
    'Baja llevando la cadera atrás y las rodillas en la dirección de los pies.',
    'Baja hasta donde mantengas la espalda recta.',
    'Sube empujando el suelo con todo el pie.',
  ],
  'sentadilla-frontal': [
    'Apoya la barra delante de los hombros con los codos altos.',
    'Separa los pies al ancho de los hombros.',
    'Baja con el tronco erguido.',
    'Sube empujando el suelo sin dejar caer los codos.',
  ],
  'sentadilla-hack': [
    'Apoya la espalda en el respaldo y los hombros bajo las almohadillas.',
    'Pon los pies en el centro de la plataforma.',
    'Baja doblando las rodillas de forma controlada.',
    'Sube empujando la plataforma sin bloquear las rodillas de golpe.',
  ],
  'sentadilla-goblet': [
    'Sujeta una mancuerna vertical pegada al pecho.',
    'Separa los pies algo más que la cadera.',
    'Baja con el tronco erguido y los codos entre las rodillas.',
    'Sube empujando el suelo.',
  ],
  'subida-cajon': [
    'Ponte frente a un cajón o banco con una mancuerna en cada mano.',
    'Apoya un pie entero encima.',
    'Sube empujando con esa pierna hasta quedarte de pie.',
    'Baja despacio y repite; luego cambia de pierna.',
  ],
  prensa: [
    'Siéntate con la espalda bien apoyada y los pies al ancho de la cadera en la plataforma.',
    'Quita los seguros y baja doblando las rodillas.',
    'Baja hasta donde la zona lumbar siga apoyada.',
    'Empuja sin bloquear las rodillas de golpe.',
  ],
  'prensa-horizontal': [
    'Siéntate con la espalda apoyada y los pies en la plataforma.',
    'Empuja hasta casi estirar las piernas.',
    'Vuelve despacio doblando las rodillas.',
  ],
  'sentadilla-split-manc': [
    'Con una mancuerna en cada mano, da un paso largo adelante.',
    'Baja la rodilla de atrás hacia el suelo.',
    'Sube empujando con la pierna de delante.',
    'Haz todas las repeticiones y cambia de pierna.',
  ],
  zancadas: [
    'De pie, con una mancuerna en cada mano.',
    'Da un paso largo adelante y baja hasta que las dos rodillas estén dobladas.',
    'Empuja con la pierna de delante para volver.',
    'Alterna las piernas.',
  ],
  'sentadilla-bulgara': [
    'Apoya el empeine del pie de atrás en un banco.',
    'Con una mancuerna en cada mano, baja con la pierna de delante.',
    'Baja hasta que el muslo de delante quede casi horizontal.',
    'Sube empujando con la pierna de delante; luego cambia.',
  ],
  'extension-cuadriceps': [
    'Ajusta el respaldo para que la rodilla quede alineada con el eje.',
    'Pon el rodillo sobre los tobillos.',
    'Estira las piernas hasta arriba.',
    'Baja despacio.',
  ],
  'peso-muerto-rumano': [
    'De pie con la barra en las manos y las rodillas un poco dobladas.',
    'Lleva la cadera atrás bajando la barra pegada a las piernas.',
    'Baja hasta notar la parte de atrás del muslo, con la espalda recta.',
    'Sube empujando la cadera adelante.',
  ],
  'peso-muerto-rumano-manc': [
    'De pie con una mancuerna en cada mano delante de los muslos.',
    'Lleva la cadera atrás con las rodillas un poco dobladas.',
    'Baja las mancuernas pegadas a las piernas hasta notar el femoral.',
    'Sube empujando la cadera adelante.',
  ],
  'peso-muerto-piernas-estiradas': [
    'De pie con la barra en las manos y las piernas casi estiradas.',
    'Baja la barra pegada a las piernas llevando la cadera atrás.',
    'Para cuando notes tensión en el femoral, con la espalda recta.',
    'Sube despacio.',
  ],
  'curl-femoral': [
    'Túmbate boca abajo con el rodillo justo encima de los talones.',
    'Agarra las asas y pega la cadera al banco.',
    'Dobla las rodillas llevando los talones hacia el glúteo.',
    'Baja despacio.',
  ],
  'curl-femoral-sentado': [
    'Siéntate con la rodilla alineada con el eje y el rodillo bajo los tobillos.',
    'Baja la sujeción sobre los muslos.',
    'Dobla las rodillas llevando los talones hacia abajo y atrás.',
    'Vuelve despacio.',
  ],
  'buenos-dias': [
    'Apoya una barra ligera en la parte alta de la espalda.',
    'Con las rodillas un poco dobladas, inclina el tronco llevando la cadera atrás.',
    'Baja hasta notar el femoral, con la espalda recta.',
    'Sube empujando la cadera adelante.',
  ],
  hiperextensiones: [
    'Ajusta el apoyo para que quede justo bajo la cadera.',
    'Cruza los brazos sobre el pecho.',
    'Baja el tronco con la espalda recta.',
    'Sube hasta quedar en línea con las piernas, sin pasarte.',
  ],
  'hip-thrust': [
    'Apoya la parte alta de la espalda en un banco y la barra sobre la cadera (mejor con almohadilla).',
    'Pies apoyados al ancho de la cadera.',
    'Sube la cadera apretando el glúteo hasta quedar en línea.',
    'Baja despacio.',
  ],
  'hip-thrust-maquina': [
    'Apoya la espalda en el respaldo y el cinturón o almohadilla sobre la cadera.',
    'Apoya los pies firmes.',
    'Sube la cadera apretando el glúteo.',
    'Baja despacio.',
  ],
  'abduccion-cadera-maquina': [
    'Siéntate con la espalda apoyada y las almohadillas por fuera de las rodillas.',
    'Abre las piernas hacia fuera.',
    'Vuelve despacio sin que el peso toque.',
  ],
  'puente-gluteo': [
    'Túmbate boca arriba con las rodillas dobladas y los pies apoyados.',
    'Sube la cadera apretando el glúteo.',
    'Para cuando hombros, cadera y rodillas queden en línea.',
    'Baja despacio.',
  ],
  'patada-gluteo-polea': [
    'Pon la tobillera en la polea baja y sujétate a la máquina.',
    'Con el tronco un poco inclinado, lleva la pierna hacia atrás.',
    'Aprieta el glúteo arriba sin arquear la espalda.',
    'Vuelve despacio y cambia de pierna.',
  ],
  'abduccion-polea': [
    'Pon la tobillera en la polea baja, en la pierna más lejana a la máquina.',
    'Sujétate y lleva la pierna hacia fuera.',
    'Vuelve despacio y cambia de pierna.',
  ],
  'aduccion-cadera-maquina': [
    'Siéntate con las almohadillas por dentro de las rodillas.',
    'Cierra las piernas.',
    'Abre despacio hasta un punto cómodo.',
  ],
  'aduccion-polea': [
    'Pon la tobillera en la polea baja, en la pierna más cercana a la máquina.',
    'Sujétate y cruza la pierna por delante de la otra.',
    'Vuelve despacio y cambia de pierna.',
  ],
  'sentadilla-sumo': [
    'Separa mucho los pies con las puntas hacia fuera.',
    'Sujeta una mancuerna con las dos manos entre las piernas.',
    'Baja con el tronco erguido y las rodillas hacia fuera.',
    'Sube empujando el suelo.',
  ],
  gemelos: [
    'De pie, con las puntas de los pies en un escalón.',
    'Baja los talones hasta notar el gemelo estirado.',
    'Sube de puntillas todo lo que puedas.',
    'Baja despacio.',
  ],
  'extension-gemelos-maquina': [
    'Ponte con los hombros bajo las almohadillas y las puntas en el escalón.',
    'Baja los talones despacio.',
    'Sube de puntillas todo lo que puedas.',
  ],
  'gemelos-sentado': [
    'Siéntate con las puntas en el apoyo y la almohadilla sobre los muslos.',
    'Baja los talones despacio.',
    'Sube de puntillas todo lo que puedas.',
  ],
  'gemelos-prensa': [
    'Siéntate en la prensa con solo las puntas de los pies en el borde de la plataforma.',
    'Con las piernas casi estiradas, deja que la plataforma baje los dedos.',
    'Empuja con las puntas.',
    'Vuelve despacio. No quites los seguros si no los necesitas.',
  ],
  plancha: [
    'Apoya los antebrazos con los codos bajo los hombros.',
    'Estira las piernas y apoya las puntas de los pies.',
    'Mantén el cuerpo en línea apretando abdomen y glúteos.',
    'Aguanta los segundos marcados respirando con calma.',
  ],
  rueda: [
    'De rodillas, con la rueda en el suelo bajo los hombros.',
    'Rueda hacia delante despacio con el abdomen apretado.',
    'Llega hasta donde no se arquee la espalda.',
    'Vuelve tirando con el abdomen.',
  ],
  'elevacion-piernas': [
    'Cuélgate de la barra con los brazos estirados.',
    'Sube las piernas sin balancearte.',
    'Si cuesta, sube las rodillas dobladas.',
    'Baja despacio.',
  ],
  'plancha-lateral': [
    'Túmbate de lado y apoya el antebrazo con el codo bajo el hombro.',
    'Sube la cadera hasta que el cuerpo quede en línea.',
    'Aguanta los segundos marcados y cambia de lado.',
  ],
  'crunch-polea': [
    'De rodillas frente a la polea alta, sujeta la cuerda junto a la cabeza.',
    'Enrolla el tronco hacia el suelo con el abdomen.',
    'Vuelve despacio sin mover la cadera.',
  ],
  'crunch-maquina': [
    'Ajusta el asiento y agarra las asas.',
    'Enrolla el tronco hacia delante con el abdomen.',
    'Vuelve despacio.',
  ],
  'press-pallof': [
    'Ponte de lado a la polea a la altura del pecho, con el asa en las dos manos.',
    'Separa un poco los pies y aprieta el abdomen.',
    'Estira los brazos al frente sin dejar que el cable te gire.',
    'Vuelve despacio y cambia de lado.',
  ],
  'bicho-muerto': [
    'Túmbate boca arriba con los brazos hacia el techo y las rodillas dobladas en el aire.',
    'Pega la zona lumbar al suelo.',
    'Estira un brazo hacia atrás y la pierna contraria hacia delante.',
    'Vuelve y alterna.',
  ],
};

/** Errores propios que sustituyen a los del patrón. */
const ERRORES_PROPIOS: Record<string, string[]> = {
  fondos: [
    'Bajar más de lo cómodo para el hombro.',
    'Encoger los hombros hacia las orejas.',
    'Balancear las piernas para subir.',
  ],
  'peso-muerto': [
    'Redondear la espalda al levantar.',
    'Separar la barra de las piernas.',
    'Subir primero la cadera y luego la espalda.',
  ],
  'face-pull': [
    'Tirar hacia el pecho en lugar de hacia la cara.',
    'Echarse atrás para mover más peso.',
    'Dejar caer los codos.',
  ],
  'press-pallof': [
    'Dejar que el cable te gire el tronco.',
    'Encoger los hombros.',
    'Aguantar la respiración.',
  ],
  'bicho-muerto': [
    'Despegar la zona lumbar del suelo.',
    'Ir deprisa: cuanto más lento, mejor.',
    'Bajar brazo y pierna del mismo lado.',
  ],
  'patada-triceps': [
    'Dejar caer el codo.',
    'Balancear el brazo en lugar de estirarlo.',
    'Redondear la espalda.',
  ],
  'gemelos-prensa': [
    'Doblar las rodillas para empujar.',
    'Apoyar demasiado pie en la plataforma.',
    'Rebotar abajo sin pausa.',
  ],
  zancadas: [
    'Dejar que la rodilla delantera se vaya hacia dentro.',
    'Dar pasos demasiado cortos.',
    'Inclinar mucho el tronco adelante.',
  ],
  'sentadilla-sumo': [
    'Dejar que las rodillas se vayan hacia dentro.',
    'Inclinar el tronco hacia delante.',
    'Abrir los pies más de lo cómodo.',
  ],
};

/** Técnica de un ejercicio de la biblioteca; `undefined` para ejercicios propios. */
export function tecnicaDe(id: string): Tecnica | undefined {
  const pasos = PASOS[id];
  const mov = MOVIMIENTOS[id];
  if (!pasos || !mov) return undefined;
  return { pasos, errores: ERRORES_PROPIOS[id] ?? ERRORES[mov.patron] };
}

/** Enlace a una búsqueda de vídeos del ejercicio en YouTube. */
export function enlaceVideos(nombre: string): string {
  const limpio = nombre.replace(/\(segundos en reps\)/g, '').replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${limpio} técnica`);
}
