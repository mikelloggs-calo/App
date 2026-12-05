import type { CSSProperties, ReactNode } from 'react';
import { Cabecera, Icono } from '../../components/comunes.tsx';
import { INGREDIENTES_POR_ID } from '../../data/ingredientes.ts';
import type { Destino, PropsPantalla } from '../tipos.ts';
import { ContenidoFila, IconoMenu, type Tono } from './comun.tsx';
import { detalleAjustes, detallePerfil, detalleProgreso, detalleRutinas, plural } from './formulario.ts';

const URL_FUENTE = 'https://github.com/elopositor/EasyCompra-datos';

function fechaLarga(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

interface Entrada {
  destino: Destino;
  icono: string;
  tono: Tono;
  titulo: string;
  detalle: string;
}

/** Grupo de filas con título, como los de los ajustes de iOS. */
function Grupo({ id, titulo, i, children }: { id: string; titulo: string; i: number; children: ReactNode }) {
  return (
    <section className="menu-grupo" aria-labelledby={id} style={{ '--i': i } as CSSProperties}>
      <h2 className="menu-grupo-titulo" id={id}>{titulo}</h2>
      <ul className="menu-lista">{children}</ul>
    </section>
  );
}

function FilaEnlace({ e, ir }: { e: Entrada; ir: (d: Destino) => void }) {
  return (
    <li>
      <button type="button" className="menu-fila" onClick={() => ir(e.destino)}>
        <ContenidoFila icono={e.icono} tono={e.tono} titulo={e.titulo} detalle={e.detalle} />
      </button>
    </li>
  );
}

export default function MenuPantalla({ estado, precios, ir }: PropsPantalla) {
  const { perfil, perfilConfigurado } = estado;
  const evitados = (perfil.evitar ?? []).filter((id) => id in INGREDIENTES_POR_ID).length;
  const fuente = precios.precios?.fuente;
  const actualizado = fechaLarga(fuente?.actualizado);
  const inicial = perfil.nombre?.trim().charAt(0).toLocaleUpperCase('es-ES');

  const entreno: Entrada[] = [
    { destino: 'rutinas', icono: 'entreno', tono: 'aviso', titulo: 'Rutinas y semana', detalle: detalleRutinas(estado.rutinas.length, estado.semana) },
    { destino: 'progreso', icono: 'progreso', tono: 'exito', titulo: 'Panel de progreso', detalle: detalleProgreso(estado.historial.length) },
  ];
  const app: Entrada[] = [
    { destino: 'ajustes', icono: 'ajustes', tono: 'neutro', titulo: 'Ajustes', detalle: detalleAjustes(estado.tema, estado.cadenasActivas) },
    { destino: 'copia', icono: 'escudo', tono: 'acento', titulo: 'Copia de seguridad', detalle: 'Exportar, importar o borrar tus datos' },
  ];

  return (
    <>
      <Cabecera titulo="Menú" />

      <div className="menu-grupos aparecer-escalonado">
        {perfilConfigurado ? (
          <section className="menu-grupo" aria-label="Mis preferencias" style={{ '--i': 0 } as CSSProperties}>
            <button type="button" className="menu-perfil" onClick={() => ir('perfil')}>
              <span className="menu-avatar" aria-hidden="true">{inicial || <Icono nombre="persona" tam={26} />}</span>
              <span className="menu-fila-texto">
                <span className="menu-perfil-titulo">Mis preferencias</span>
                <span className="menu-fila-detalle">{detallePerfil(perfil)}</span>
                <span className="menu-fila-detalle">
                  {evitados === 0 ? 'Sin alimentos a evitar' : plural(evitados, 'alimento a evitar', 'alimentos a evitar')}
                </span>
              </span>
              <span className="menu-chevron" aria-hidden="true"><Icono nombre="adelante" tam={18} grosor={2.25} /></span>
            </button>
          </section>
        ) : (
          <section className="menu-grupo" aria-labelledby="menu-empezar" style={{ '--i': 0 } as CSSProperties}>
            <div className="menu-empezar">
              <span className="menu-avatar" aria-hidden="true"><Icono nombre="persona" tam={26} /></span>
              <h2 className="h2" id="menu-empezar">Cuéntanos cómo comes</h2>
              <p className="menu-parrafo">
                Tu estilo de alimentación, cuántas comidas haces, para cuántas personas cocinas y qué prefieres evitar. Con eso preparamos un
                plan de comidas variado y la lista de la compra.
              </p>
              <button type="button" className="boton bloque pulsable" onClick={() => ir('perfil')}>
                Elegir mis preferencias
              </button>
            </div>
          </section>
        )}

        <Grupo id="menu-g-entreno" titulo="Entreno" i={1}>
          {entreno.map((e) => <FilaEnlace key={e.destino} e={e} ir={ir} />)}
        </Grupo>

        <Grupo id="menu-g-app" titulo="App y datos" i={2}>
          {app.map((e) => <FilaEnlace key={e.destino} e={e} ir={ir} />)}
        </Grupo>

        <Grupo id="menu-g-info" titulo="Información" i={3}>
          <li>
            <details className="menu-desplegable">
              <summary className="menu-fila">
                <ContenidoFila icono="info" tono="neutro" titulo="Acerca de" detalle="Privacidad, precios y recetas" />
              </summary>
              <div className="menu-acerca aparecer">
                <div className="menu-acerca-bloque">
                  <IconoMenu nombre="escudo" tam={18} />
                  <p>
                    <b>Tus datos son tuyos.</b> Todo lo que introduces se guarda solo en este iPhone. No hay cuentas, ni servidor, ni
                    publicidad. Haz de vez en cuando una copia de seguridad para no perderlo.
                  </p>
                </div>
                <div className="menu-acerca-bloque">
                  <IconoMenu nombre="tienda" tam={18} />
                  <p>
                    <b>Precios.</b> Los de Mercadona, Dia, Carrefour y Lidl proceden de{' '}
                    <a href={fuente?.url || URL_FUENTE} target="_blank" rel="noreferrer noopener">EasyCompra-datos</a>; los de Aldi se leen
                    de su propia web{actualizado ? `. Actualizados el ${actualizado}` : ''}. Son datos públicos recopilados para uso
                    personal: pueden cambiar o no coincidir con tu tienda.
                  </p>
                </div>
                <div className="menu-acerca-bloque">
                  <IconoMenu nombre="comidas" tam={18} />
                  <p>
                    <b>Sin cuentas de calorías.</b> A propósito, la app no cuenta calorías ni nutrientes ni te pide datos del cuerpo. Se
                    centra en planificar comidas variadas, organizar la semana y hacer la compra. Las recetas son ideas sencillas de cocina
                    casera: si tienes alergias o intolerancias, revisa siempre las etiquetas.
                  </p>
                </div>
                <p className="menu-amable">
                  Si la relación con la comida te preocupa o te genera malestar, no estás solo ni sola: habla con tu médico de cabecera o
                  con un profesional especializado. Pedir ayuda es un buen paso.
                </p>
              </div>
            </details>
          </li>
        </Grupo>
      </div>
    </>
  );
}
