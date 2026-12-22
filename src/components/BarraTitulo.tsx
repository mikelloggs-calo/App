import { useEffect, useState, type RefObject } from 'react';
import { Icono } from './comunes.tsx';

/**
 * Barra compacta que aparece arriba cuando el título grande de la pantalla sale de la vista (como en
 * iOS): sabes dónde estás y, en las páginas, «atrás» queda siempre a mano.
 */
export function BarraTitulo({ principal, clave, atras, onAtras }: {
  principal: RefObject<HTMLElement | null>;
  /** Cambia con cada pantalla. */
  clave: string;
  /** Nombre de la pantalla a la que se vuelve, o null si no hay vuelta. */
  atras: string | null;
  onAtras: () => void;
}) {
  const [titulo, setTitulo] = useState('');
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const main = principal.current;
    setVisible(false);
    if (!main) return;
    const mirar = () => {
      const h1 = main.querySelector<HTMLElement>('h1');
      const fuera = !!h1 && h1.getBoundingClientRect().bottom < main.getBoundingClientRect().top + 14;
      if (fuera) setTitulo(h1.textContent ?? '');
      setVisible(fuera);
    };
    main.addEventListener('scroll', mirar, { passive: true });
    return () => main.removeEventListener('scroll', mirar);
  }, [principal, clave]);

  return (
    <div className="barra-titulo" data-visible={visible ? '' : undefined} inert={!visible}>
      {atras != null && (
        <button type="button" className="icono-boton barra-titulo-atras" aria-label={`Volver a ${atras}`} onClick={onAtras}>
          <Icono nombre="atras" />
        </button>
      )}
      <button type="button" className="barra-titulo-texto" tabIndex={-1} aria-hidden="true"
        onClick={() => principal.current?.scrollTo({ top: 0, behavior: 'smooth' })}>
        {titulo}
      </button>
    </div>
  );
}
