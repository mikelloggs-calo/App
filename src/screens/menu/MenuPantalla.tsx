import { Cabecera } from '../../components/comunes.tsx';
import { INGREDIENTES_POR_ID } from '../../data/ingredientes.ts';
import { entero } from '../../lib/estado.ts';
import { ESTILOS } from '../../lib/nutricion.ts';
import type { Destino, PropsPantalla } from '../tipos.ts';
import { IconoMenu } from './comun.tsx';

const CADENAS_POR_DEFECTO = [
  { id: 'mercadona', nombre: 'Mercadona' },
  { id: 'dia', nombre: 'Dia' },
  { id: 'carrefour', nombre: 'Carrefour' },
  { id: 'lidl', nombre: 'Lidl' },
];

function fechaLarga(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function MenuPantalla({ estado, actualizar, precios, ir }: PropsPantalla) {
  const { perfil, perfilConfigurado } = estado;
  const evitados = (perfil.evitar ?? []).filter((id) => id in INGREDIENTES_POR_ID).length;
  const raciones = perfil.raciones ?? 1;
  const cadenas = precios.precios?.cadenas?.length
    ? precios.precios.cadenas.map((c) => ({ id: c.id, nombre: c.nombre, productos: c.productos as number | undefined }))
    : CADENAS_POR_DEFECTO.map((c) => ({ ...c, productos: undefined }));
  const fuente = precios.precios?.fuente;
  const actualizado = fechaLarga(fuente?.actualizado);

  const secciones: { destino: Destino; icono: string; titulo: string; detalle: string }[] = [
    { destino: 'perfil', icono: 'persona', titulo: 'Mis preferencias', detalle: 'Estilo, comidas, personas y alimentos a evitar' },
    { destino: 'rutinas', icono: 'entreno', titulo: 'Rutinas y semana de entreno', detalle: 'Qué entrenas cada día' },
    { destino: 'progreso', icono: 'progreso', titulo: 'Progreso', detalle: 'Historial, marcas y evolución' },
  ];

  return (
    <>
      <Cabecera titulo="Menú" />

      {perfilConfigurado ? (
        <button type="button" className="tarjeta acento menu-resumen" onClick={() => ir('perfil')}>
          <span className="fila">
            <span className="menu-resumen-texto">
              <span className="h2">{perfil.nombre ? `Hola, ${perfil.nombre}` : 'Tus preferencias'}</span>
              <span className="suave pequeno">Con esto se preparan tu plan de comidas y tu compra</span>
            </span>
            <IconoMenu nombre="derecha" />
          </span>
          <span className="rejilla-2">
            <span className="menu-dato">
              <span className="menu-dato-valor">{ESTILOS[perfil.estilo]?.nombre ?? perfil.estilo}</span>
              <span className="suave pequeno">alimentación</span>
            </span>
            <span className="menu-dato">
              <span className="menu-dato-valor num">{perfil.comidasDia} comidas</span>
              <span className="suave pequeno">al día</span>
            </span>
            <span className="menu-dato">
              <span className="menu-dato-valor num">{raciones} {raciones === 1 ? 'persona' : 'personas'}</span>
              <span className="suave pequeno">en casa</span>
            </span>
            <span className="menu-dato">
              <span className="menu-dato-valor num">{evitados === 0 ? 'Ninguno' : evitados}</span>
              <span className="suave pequeno">{evitados === 1 ? 'alimento evitado' : 'alimentos evitados'}</span>
            </span>
          </span>
          <span className="solo-lector">Editar preferencias</span>
        </button>
      ) : (
        <div className="tarjeta acento">
          <p className="h2" style={{ margin: 0 }}>Cuéntanos cómo comes</p>
          <p className="suave" style={{ margin: 0, lineHeight: 1.45 }}>
            Elige tu estilo de alimentación, cuántas comidas haces, para cuántas personas cocinas y qué prefieres evitar. Con eso
            preparamos un plan de comidas variado y la lista de la compra.
          </p>
          <button type="button" className="boton blanco bloque" onClick={() => ir('perfil')}>
            <IconoMenu nombre="persona" />
            Elegir mis preferencias
          </button>
        </div>
      )}

      <section className="tarjeta menu-lista" aria-label="Ajustes">
        <ul className="lista">
          {secciones.map((s) => (
            <li key={s.destino}>
              <button type="button" className="menu-fila" onClick={() => ir(s.destino)}>
                <span className="menu-icono"><IconoMenu nombre={s.icono} /></span>
                <span className="menu-fila-texto">
                  <b>{s.titulo}</b>
                  <span>{s.detalle}</span>
                </span>
                <IconoMenu nombre="derecha" />
              </button>
            </li>
          ))}

          <li>
            <div className="menu-fila menu-fila-estatica" id="menu-super">
              <span className="menu-icono"><IconoMenu nombre="tienda" /></span>
              <span className="menu-fila-texto">
                <b>Supermercado preferido</b>
                <span>Precios de la lista de la compra y del plan</span>
              </span>
            </div>
            <div className="rejilla-2 menu-cadenas" role="group" aria-labelledby="menu-super">
              {cadenas.map((c) => (
                <button key={c.id} type="button" className="menu-cadena" aria-pressed={estado.cadena === c.id}
                  onClick={() => actualizar({ cadena: c.id })}>
                  <b>{c.nombre}</b>
                  {c.productos != null && <span className="num">{entero(c.productos)} productos</span>}
                </button>
              ))}
            </div>
            {precios.cargando && <p className="suave pequeno menu-nota">Cargando precios…</p>}
            {!precios.cargando && !precios.precios && (
              <p className="suave pequeno menu-nota">No se han podido cargar los precios ahora; tu elección se guarda igualmente.</p>
            )}
          </li>

          <li>
            <button type="button" className="menu-fila" onClick={() => ir('copia')}>
              <span className="menu-icono"><IconoMenu nombre="escudo" /></span>
              <span className="menu-fila-texto">
                <b>Copia de seguridad</b>
                <span>Exportar, importar o borrar tus datos</span>
              </span>
              <IconoMenu nombre="derecha" />
            </button>
          </li>

          <li>
            <details className="menu-desplegable">
              <summary className="menu-fila">
                <span className="menu-icono"><IconoMenu nombre="info" /></span>
                <span className="menu-fila-texto">
                  <b>Fuentes y avisos</b>
                  <span>De dónde salen los datos</span>
                </span>
                <span className="menu-giro"><IconoMenu nombre="abajo" /></span>
              </summary>
              <div className="menu-fuentes">
                <p>
                  <b>Precios.</b> Proceden de{' '}
                  {fuente?.url ? (
                    <a href={fuente.url} target="_blank" rel="noreferrer">{fuente.nombre || 'EasyCompra-datos'}</a>
                  ) : (
                    'EasyCompra-datos'
                  )}
                  {actualizado ? `, actualizados el ${actualizado}` : ''}. Son datos de las webs de los supermercados, recopilados para uso personal: pueden cambiar o no coincidir con tu tienda.
                </p>
                <p>
                  <b>Sin cuentas de calorías.</b> A propósito, esta app no cuenta calorías ni nutrientes ni te pide datos del cuerpo.
                  Se centra en planificar comidas variadas, en organizar la semana y en hacer la compra con precios reales.
                </p>
                <p>
                  <b>Recetas.</b> Son ideas sencillas de cocina casera. Si tienes alergias o intolerancias, revisa siempre las etiquetas de los productos.
                </p>
                <p className="menu-amable">
                  Si la relación con la comida te preocupa o te genera malestar, no estás solo ni sola: habla con tu médico de cabecera o con un
                  profesional especializado. Pedir ayuda es un buen paso.
                </p>
              </div>
            </details>
          </li>
        </ul>
      </section>
    </>
  );
}
