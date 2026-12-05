// Stub provisional (Diseño base): lo sustituye el agente de Datos.
import { Cabecera, Icono } from '../../components/comunes.tsx';
import type { PropsPantalla } from '../tipos.ts';

export default function AjustesPantalla({ volver }: PropsPantalla) {
  return (
    <>
      <button type="button" className="enlace" onClick={volver} style={{ alignSelf: 'flex-start' }}>
        <Icono nombre="atras" /> Volver
      </button>
      <Cabecera titulo="Ajustes" />
      <p className="vacio">Pronto podrás elegir aquí el tema y los supermercados.</p>
    </>
  );
}
