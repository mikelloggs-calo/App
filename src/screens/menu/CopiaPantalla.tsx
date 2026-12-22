import { useEffect, useRef, useState, type ChangeEvent, type Ref } from 'react';
import { entero, estadoInicial, exportarCopia, importarCopia, type Estado } from '../../lib/estado.ts';
import type { PropsPantalla } from '../tipos.ts';
import { CabeceraPagina } from '../../components/comunes.tsx';
import { comportamientoScroll, IconoFila, IconoMenu } from './comun.tsx';
import { CLAVE_BORRADOR } from './formulario.ts';
import { describirCopia, mensajeErrorImportar, nombreArchivoCopia, leerArchivoCopia } from './copia.ts';

type Zona = 'exportar' | 'importar' | 'borrar';
type Mensaje = { tipo: 'ok' | 'error'; texto: string; zona: Zona; n: number } | null;

/** Aviso de resultado con icono animado; `key` cambia en cada aviso para repetir la animación. */
function Resultado({ mensaje, refMensaje }: { mensaje: NonNullable<Mensaje>; refMensaje: Ref<HTMLDivElement> }) {
  const ok = mensaje.tipo === 'ok';
  return (
    <div key={mensaje.n} ref={refMensaje} className={`menu-estado ${mensaje.tipo}`} role={ok ? 'status' : 'alert'}>
      <span className="menu-estado-icono" aria-hidden="true">
        <IconoMenu nombre={ok ? 'check' : 'aviso'} tam={16} grosor={ok ? 3 : 2.5} />
      </span>
      <p>{mensaje.texto}</p>
    </div>
  );
}

export default function CopiaPantalla({ estado, actualizar, volver, atras }: PropsPantalla) {
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [pendiente, setPendiente] = useState<{ datos: Estado; archivo: string } | null>(null);
  const [borrado, setBorrado] = useState<0 | 1 | 2>(0);
  const refPanel = useRef<HTMLDivElement>(null);
  const refMensaje = useRef<HTMLDivElement>(null);
  const contador = useRef(0);
  const puedeCompartir = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';

  useEffect(() => {
    if (pendiente || borrado) refPanel.current?.focus();
  }, [pendiente, borrado]);

  useEffect(() => {
    if (mensaje) refMensaje.current?.scrollIntoView({ block: 'nearest', behavior: comportamientoScroll() });
  }, [mensaje]);

  const resumen = describirCopia(estado);

  function avisar(zona: Zona, tipo: 'ok' | 'error', texto: string) {
    contador.current += 1;
    setMensaje({ zona, tipo, texto, n: contador.current });
  }
  const aviso = (zona: Zona) => mensaje?.zona === zona && <Resultado mensaje={mensaje} refMensaje={refMensaje} />;

  function archivo(): File {
    const texto = exportarCopia(estado);
    return new File([texto], nombreArchivoCopia(), { type: 'application/json' });
  }

  function descargar() {
    const f = archivo();
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    avisar('exportar', 'ok', `Copia creada: ${f.name}. Guárdala en Archivos, iCloud Drive o envíatela por correo.`);
  }

  async function compartir() {
    const f = archivo();
    if (!navigator.canShare?.({ files: [f] })) {
      descargar();
      return;
    }
    try {
      await navigator.share({ files: [f], title: 'Copia de seguridad' });
      avisar('exportar', 'ok', 'Copia compartida. Comprueba que se ha guardado donde elegiste.');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') avisar('exportar', 'error', 'No se ha podido compartir. Prueba con «Descargar archivo».');
    }
  }

  async function elegirArchivo(ev: ChangeEvent<HTMLInputElement>) {
    const input = ev.target;
    const f = input.files?.[0];
    input.value = ''; // permite volver a elegir el mismo archivo
    if (!f) return;
    setMensaje(null);
    setBorrado(0);
    try {
      const datos = importarCopia(await leerArchivoCopia(f));
      setPendiente({ datos, archivo: f.name });
    } catch (e) {
      setPendiente(null);
      avisar('importar', 'error', mensajeErrorImportar(e));
    }
  }

  function restaurar() {
    if (!pendiente) return;
    actualizar(pendiente.datos);
    setPendiente(null);
    avisar('importar', 'ok', 'Copia restaurada. Ya tienes tus datos de nuevo.');
  }

  function borrarTodo() {
    actualizar(estadoInicial());
    try {
      sessionStorage.removeItem(CLAVE_BORRADOR);
    } catch {
      // nada que limpiar
    }
    setBorrado(0);
    avisar('borrar', 'ok', 'Se han borrado todos los datos. La app ha vuelto a su estado inicial.');
  }

  const cifras = [
    { valor: entero(resumen.entrenos), texto: resumen.entrenos === 1 ? 'entreno' : 'entrenos' },
    { valor: entero(resumen.rutinas), texto: resumen.rutinas === 1 ? 'rutina' : 'rutinas' },
    { valor: resumen.perfil ? 'Sí' : 'No', texto: 'ajustes' },
  ];

  return (
    <>
      <CabeceraPagina titulo="Copia de seguridad" atras={atras} onAtras={volver} />

      <section className="tarjeta copia-portada" aria-labelledby="copia-donde">
        <div className="copia-portada-cabeza">
          <IconoFila nombre="escudo" tono="acento" />
          <h2 className="h3" id="copia-donde">Tus datos están solo en este iPhone</h2>
        </div>
        <p className="menu-parrafo">
          No hay cuenta ni nube: si borras la app, cambias de móvil o limpias los datos de Safari, se pierden. Haz una copia de vez en
          cuando (por ejemplo, cada semana) y guárdala en Archivos o en iCloud Drive.
        </p>
        <dl className="copia-cifras" aria-label="Lo que tienes ahora">
          {cifras.map((c) => (
            <div key={c.texto}>
              <dt>{c.texto}</dt>
              <dd className="num">{c.valor}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="tarjeta" aria-labelledby="copia-exportar">
        <h2 className="h2" id="copia-exportar">Exportar</h2>
        <p className="menu-parrafo suave pequeno">Crea un archivo con todo: preferencias, rutinas, historial de entrenos, plan de comidas y lista de la compra.</p>
        <div className="menu-acciones">
          {puedeCompartir && (
            <button type="button" className="boton bloque pulsable" onClick={compartir}>
              <IconoMenu nombre="compartir" />
              Compartir o guardar en Archivos
            </button>
          )}
          <button type="button" className={`boton bloque pulsable${puedeCompartir ? ' secundario' : ''}`} onClick={descargar}>
            <IconoMenu nombre="descargar" />
            Descargar archivo
          </button>
        </div>
        {aviso('exportar')}
      </section>

      <section className="tarjeta" aria-labelledby="copia-importar">
        <h2 className="h2" id="copia-importar">Importar</h2>
        <p className="menu-parrafo suave pequeno">Recupera tus datos desde una copia hecha con esta app. Sustituye lo que tengas ahora.</p>
        <label className="boton secundario bloque menu-archivo pulsable">
          <IconoMenu nombre="subir" />
          Elegir archivo de copia
          <input type="file" accept="application/json,.json" onChange={elegirArchivo} />
        </label>

        {pendiente && (
          <div className="menu-confirmar aparecer" ref={refPanel} tabIndex={-1} role="alertdialog"
            aria-labelledby="copia-imp-titulo" aria-describedby="copia-imp-texto">
            <p className="h3" id="copia-imp-titulo">¿Restaurar esta copia?</p>
            <p id="copia-imp-texto" className="pequeno">
              <b className="copia-archivo">{pendiente.archivo}</b>: {(() => {
                const r = describirCopia(pendiente.datos);
                return `${r.entrenos === 1 ? '1 entreno' : `${entero(r.entrenos)} entrenos`}, ${r.rutinas === 1 ? '1 rutina' : `${entero(r.rutinas)} rutinas`}${r.ultimo ? `, último entreno el ${r.ultimo}` : ''}.`;
              })()} Tus datos actuales se sustituirán por los de la copia.
            </p>
            <div className="menu-acciones">
              <button type="button" className="boton bloque pulsable" onClick={restaurar}>Sí, restaurar</button>
              <button type="button" className="boton secundario bloque pulsable" onClick={() => setPendiente(null)}>Cancelar</button>
            </div>
          </div>
        )}
        {aviso('importar')}
      </section>

      <section className="tarjeta copia-peligro" aria-labelledby="copia-borrar">
        <h2 className="h2" id="copia-borrar">Borrar todos los datos</h2>
        <p className="menu-parrafo suave pequeno">Deja la app como recién instalada. No se puede deshacer: haz antes una copia si quieres conservar algo.</p>
        {borrado === 0 && (
          <button type="button" className="boton bloque boton-peligro-suave pulsable" onClick={() => { setPendiente(null); setMensaje(null); setBorrado(1); }}>
            <IconoMenu nombre="papelera" />
            Borrar todos los datos
          </button>
        )}
        {borrado > 0 && (
          <div className="menu-confirmar peligro aparecer" key={borrado} ref={refPanel} tabIndex={-1} role="alertdialog"
            aria-labelledby="copia-borrar-titulo" aria-describedby="copia-borrar-texto">
            <p className="h3" id="copia-borrar-titulo">
              {borrado === 1 ? '¿Seguro que quieres borrarlo todo?' : 'Última confirmación'}
            </p>
            <p className="pequeno" id="copia-borrar-texto">
              {borrado === 1
                ? `Se borrarán tus preferencias, tus rutinas, ${resumen.entrenos === 0 ? '' : resumen.entrenos === 1 ? '1 entreno registrado, ' : `${entero(resumen.entrenos)} entrenos registrados, `}el plan de comidas y la lista de la compra.`
                : 'Esta acción no se puede deshacer. ¿Borrar definitivamente todos los datos de este iPhone?'}
            </p>
            <div className="menu-acciones">
              {borrado === 1 ? (
                <button type="button" className="boton bloque boton-peligro-suave pulsable" onClick={() => setBorrado(2)}>Sí, quiero borrarlo todo</button>
              ) : (
                <button type="button" className="boton bloque boton-peligro pulsable" onClick={borrarTodo}>Borrar definitivamente</button>
              )}
              {borrado === 1 && (
                <button type="button" className="boton secundario bloque pulsable" onClick={() => { setBorrado(0); descargar(); }}>
                  Mejor, hacer antes una copia
                </button>
              )}
              <button type="button" className="boton secundario bloque pulsable" onClick={() => setBorrado(0)}>Cancelar</button>
            </div>
          </div>
        )}
        {aviso('borrar')}
      </section>
    </>
  );
}
