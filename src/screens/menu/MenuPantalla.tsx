import { Cabecera } from '../../components/comunes.tsx';
import { entero, kg } from '../../lib/estado.ts';
import { calcularObjetivos, OBJETIVOS } from '../../lib/nutricion.ts';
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
  const objetivos = perfilConfigurado ? calcularObjetivos(perfil) : null;
  const cadenas = precios.precios?.cadenas?.length
    ? precios.precios.cadenas.map((c) => ({ id: c.id, nombre: c.nombre, productos: c.productos as number | undefined }))
    : CADENAS_POR_DEFECTO.map((c) => ({ ...c, productos: undefined }));
  const fuente = precios.precios?.fuente;
  const actualizado = fechaLarga(fuente?.actualizado);

  const secciones: { destino: Destino; icono: string; titulo: string; detalle: string }[] = [
    { destino: 'perfil', icono: 'persona', titulo: 'Mi perfil', detalle: 'Datos personales y objetivo' },
    { destino: 'rutinas', icono: 'entreno', titulo: 'Rutinas y semana de entreno', detalle: 'Qué entrenas cada día' },
    { destino: 'progreso', icono: 'progreso', titulo: 'Progreso', detalle: 'Historial, marcas y evolución' },
  ];

  return (
    <>
      <Cabecera titulo="Menú" />

      {objetivos ? (
        <button type="button" className="tarjeta acento menu-resumen" onClick={() => ir('perfil')}>
          <span className="fila">
            <span className="menu-resumen-texto">
              <span className="h2">{perfil.nombre ? perfil.nombre : 'Tu perfil'}</span>
              <span className="suave pequeno">
                {perfil.sexo === 'hombre' ? 'Hombre' : 'Mujer'} · {perfil.edad} años · {kg(perfil.pesoKg)} · {OBJETIVOS[perfil.objetivo].nombre}
              </span>
            </span>
            <IconoMenu nombre="derecha" />
          </span>
          <span className="rejilla-2">
            <span className="menu-dato">
              <span className="grande num">{entero(objetivos.kcal)}</span>
              <span className="suave pequeno">kcal al día</span>
            </span>
            <span className="menu-dato">
              <span className="grande num">{entero(objetivos.proteina)} g</span>
              <span className="suave pequeno">de proteína al día</span>
            </span>
          </span>
          <span className="solo-lector">Editar perfil</span>
        </button>
      ) : (
        <div className="tarjeta acento">
          <p className="h2" style={{ margin: 0 }}>Completa tu perfil</p>
          <p className="suave" style={{ margin: 0, lineHeight: 1.45 }}>
            Con tu edad, altura, peso, actividad y objetivo calculamos tus calorías y tu proteína diarias, y ajustamos el plan de comidas.
          </p>
          <button type="button" className="boton blanco bloque" onClick={() => ir('perfil')}>
            <IconoMenu nombre="persona" />
            Completar mi perfil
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
                  <b>Nutrición.</b> Los valores de los ingredientes son genéricos, de las tablas BEDCA y USDA. En el ranking de proteína por euro se usan los datos de cada producto de Open Food Facts.
                </p>
                <p>
                  <b>Cálculos.</b> El gasto en reposo se calcula con la ecuación de Mifflin-St Jeor; la proteína sigue la postura de la ISSN (2017) para personas que entrenan.
                </p>
                <p className="aviso" style={{ margin: 0 }}>
                  Esta app da orientaciones generales y no sustituye el consejo de un profesional sanitario o de un dietista-nutricionista. Si tienes alguna enfermedad, estás embarazada o tomas medicación, consulta antes de cambiar tu dieta o tu entrenamiento.
                </p>
              </div>
            </details>
          </li>
        </ul>
      </section>
    </>
  );
}
