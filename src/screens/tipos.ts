// Contrato común de todas las pantallas. Lo mantiene App.tsx: no cambiar sin coordinar.
import type { Actualizar, Estado, EstadoPrecios } from '../lib/estado.ts';

/** Pestañas de la barra inferior. */
export type Pestana = 'hoy' | 'entreno' | 'comidas' | 'compra' | 'menu';
/** Páginas a pantalla completa (con botón "atrás"). */
export type Pagina = 'perfil' | 'rutinas' | 'progreso' | 'copia' | 'ajustes' | 'plan';
export type Destino = Pestana | Pagina;

export interface PropsPantalla {
  estado: Estado;
  actualizar: Actualizar;
  /** Precios del día (public/data/precios/: index.json y un archivo por supermercado activo); puede estar cargando o fallar. */
  precios: EstadoPrecios;
  /** Navega a una pestaña o abre una página. */
  ir: (destino: Destino) => void;
  /** Cierra la página actual (vuelve a la pestaña anterior). */
  volver: () => void;
  /** Nombre de la pestaña a la que vuelve `volver` («Menú», «Hoy»…), para el botón de atrás. */
  atras: string;
}
