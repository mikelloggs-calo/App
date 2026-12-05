import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { entero, estadoInicial, exportarCopia, importarCopia, type Estado } from '../../lib/estado.ts';
import type { PropsPantalla } from '../tipos.ts';
import { CabeceraPagina, IconoMenu } from './comun.tsx';
import { CLAVE_BORRADOR } from './formulario.ts';
import { describirCopia, mensajeErrorImportar, nombreArchivoCopia } from './copia.ts';

type Mensaje = { tipo: 'ok' | 'error'; texto: string } | null;

export default function CopiaPantalla({ estado, actualizar, volver }: PropsPantalla) {
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [pendiente, setPendiente] = useState<{ datos: Estado; archivo: string } | null>(null);
  const [borrado, setBorrado] = useState<0 | 1 | 2>(0);
  const refPanel = useRef<HTMLDivElement>(null);
  const refMensaje = useRef<HTMLParagraphElement>(null);
  const puedeCompartir = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';

  useEffect(() => {
    if (pendiente || borrado) refPanel.current?.focus();
  }, [pendiente, borrado]);

  useEffect(() => {
    if (mensaje) refMensaje.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [mensaje]);

  const resumen = describirCopia(estado);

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
    setMensaje({ tipo: 'ok', texto: `Copia creada: ${f.name}. Guárdala en Archivos, iCloud Drive o envíatela por correo.` });
  }

  async function compartir() {
    const f = archivo();
    if (!navigator.canShare?.({ files: [f] })) {
      descargar();
      return;
    }
    try {
      await navigator.share({ files: [f], title: 'Copia de seguridad' });
      setMensaje({ tipo: 'ok', texto: 'Copia compartida. Comprueba que se ha guardado donde elegiste.' });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMensaje({ tipo: 'error', texto: 'No se ha podido compartir. Prueba con «Descargar archivo».' });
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
      const datos = importarCopia(await f.text());
      setPendiente({ datos, archivo: f.name });
    } catch (e) {
      setPendiente(null);
      setMensaje({ tipo: 'error', texto: mensajeErrorImportar(e) });
    }
  }

  function restaurar() {
    if (!pendiente) return;
    actualizar(pendiente.datos);
    setPendiente(null);
    setMensaje({ tipo: 'ok', texto: 'Copia restaurada. Ya tienes tus datos de nuevo.' });
  }

  function borrarTodo() {
    actualizar(estadoInicial());
    try {
      sessionStorage.removeItem(CLAVE_BORRADOR);
    } catch {
      // nada que limpiar
    }
    setBorrado(0);
    setMensaje({ tipo: 'ok', texto: 'Se han borrado todos los datos. La app ha vuelto a su estado inicial.' });
  }

  return (
    <>
      <CabeceraPagina titulo="Copia de seguridad" onAtras={volver} />

      <div className="tarjeta">
        <p className="menu-parrafo">
          Tus datos se guardan <b>solo en este iPhone</b>, dentro de la app. No hay cuenta ni nube: si borras la app, cambias de móvil o
          limpias los datos de Safari, se pierden.
        </p>
        <p className="menu-parrafo suave">Haz una copia de vez en cuando (por ejemplo, cada semana) y guárdala en Archivos o en iCloud Drive.</p>
        <div className="caja">
          <p className="pequeno suave" style={{ margin: 0 }}>Ahora tienes</p>
          <p className="num" style={{ margin: '2px 0 0' }}>
            {resumen.entrenos === 1 ? '1 entreno registrado' : `${entero(resumen.entrenos)} entrenos registrados`}
            {' · '}
            {resumen.rutinas === 1 ? '1 rutina' : `${entero(resumen.rutinas)} rutinas`}
            {' · '}
            {resumen.perfil ? 'perfil completo' : 'perfil sin completar'}
          </p>
        </div>
      </div>

      {mensaje && (
        <p ref={refMensaje} className={`menu-estado ${mensaje.tipo}`} role={mensaje.tipo === 'error' ? 'alert' : 'status'}>{mensaje.texto}</p>
      )}

      <section className="tarjeta" aria-labelledby="copia-exportar">
        <h2 className="h2" id="copia-exportar">Exportar</h2>
        <p className="menu-parrafo suave pequeno">Crea un archivo JSON con todo: perfil, rutinas, historial de entrenos, plan de comidas y lista de la compra.</p>
        <div className="menu-acciones">
          {puedeCompartir && (
            <button type="button" className="boton bloque" onClick={compartir}>
              <IconoMenu nombre="compartir" />
              Compartir o guardar en Archivos
            </button>
          )}
          <button type="button" className={`boton bloque${puedeCompartir ? ' secundario' : ''}`} onClick={descargar}>
            <IconoMenu nombre="descargar" />
            Descargar archivo
          </button>
        </div>
      </section>

      <section className="tarjeta" aria-labelledby="copia-importar">
        <h2 className="h2" id="copia-importar">Importar</h2>
        <p className="menu-parrafo suave pequeno">Recupera tus datos desde una copia hecha con esta app. Sustituye lo que tengas ahora.</p>
        <label className="boton secundario bloque menu-archivo">
          <IconoMenu nombre="subir" />
          Elegir archivo de copia
          <input type="file" accept="application/json,.json" onChange={elegirArchivo} />
        </label>

        {pendiente && (
          <div className="caja menu-confirmar" ref={refPanel} tabIndex={-1} role="alertdialog"
            aria-labelledby="copia-imp-titulo" aria-describedby="copia-imp-texto" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="h3" id="copia-imp-titulo">¿Restaurar esta copia?</p>
            <p id="copia-imp-texto" className="pequeno">
              <b>{pendiente.archivo}</b>: {(() => {
                const r = describirCopia(pendiente.datos);
                return `${r.entrenos === 1 ? '1 entreno' : `${entero(r.entrenos)} entrenos`}, ${r.rutinas === 1 ? '1 rutina' : `${entero(r.rutinas)} rutinas`}${r.ultimo ? `, último entreno el ${r.ultimo}` : ''}.`;
              })()} Tus datos actuales se sustituirán por los de la copia.
            </p>
            <div className="menu-acciones">
              <button type="button" className="boton bloque" onClick={restaurar}>Sí, restaurar</button>
              <button type="button" className="boton secundario bloque" onClick={() => setPendiente(null)}>Cancelar</button>
            </div>
          </div>
        )}
      </section>

      <section className="tarjeta" aria-labelledby="copia-borrar">
        <h2 className="h2" id="copia-borrar">Borrar todos los datos</h2>
        <p className="menu-parrafo suave pequeno">Deja la app como recién instalada. No se puede deshacer: haz antes una copia si quieres conservar algo.</p>
        {borrado === 0 && (
          <button type="button" className="boton secundario bloque" style={{ color: 'var(--peligro)' }} onClick={() => { setPendiente(null); setMensaje(null); setBorrado(1); }}>
            <IconoMenu nombre="papelera" />
            Borrar todos los datos
          </button>
        )}
        {borrado > 0 && (
          <div className="caja menu-confirmar peligro" ref={refPanel} tabIndex={-1} role="alertdialog"
            aria-labelledby="copia-borrar-titulo" aria-describedby="copia-borrar-texto" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="h3" id="copia-borrar-titulo" key={borrado}>
              {borrado === 1 ? '¿Seguro que quieres borrarlo todo?' : 'Última confirmación'}
            </p>
            <p className="pequeno" id="copia-borrar-texto">
              {borrado === 1
                ? `Se borrarán tu perfil, tus rutinas, ${resumen.entrenos === 1 ? '1 entreno registrado' : `${entero(resumen.entrenos)} entrenos registrados`}, el plan de comidas y la lista de la compra.`
                : 'Esta acción no se puede deshacer. ¿Borrar definitivamente todos los datos de este iPhone?'}
            </p>
            <div className="menu-acciones">
              {borrado === 1 ? (
                <button type="button" className="boton rojo bloque" onClick={() => setBorrado(2)}>Sí, quiero borrarlo todo</button>
              ) : (
                <button type="button" className="boton rojo bloque" onClick={borrarTodo}>Borrar definitivamente</button>
              )}
              {borrado === 1 && (
                <button type="button" className="boton secundario bloque" onClick={() => { setBorrado(0); descargar(); }}>
                  Mejor, hacer antes una copia
                </button>
              )}
              <button type="button" className="boton secundario bloque" onClick={() => setBorrado(0)}>Cancelar</button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
