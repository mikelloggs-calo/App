import { useCallback, useState } from 'react';
import { Icono } from './components/comunes.tsx';
import { useEstado, usePrecios } from './lib/estado.ts';
import ComidasPantalla from './screens/comidas/ComidasPantalla.tsx';
import CompraPantalla from './screens/compra/CompraPantalla.tsx';
import BarraSesion from './screens/entreno/BarraSesion.tsx';
import EntrenoPantalla from './screens/entreno/EntrenoPantalla.tsx';
import RutinasPantalla from './screens/entreno/RutinasPantalla.tsx';
import HoyPantalla from './screens/hoy/HoyPantalla.tsx';
import CopiaPantalla from './screens/menu/CopiaPantalla.tsx';
import MenuPantalla from './screens/menu/MenuPantalla.tsx';
import PerfilPantalla from './screens/menu/PerfilPantalla.tsx';
import ProgresoPantalla from './screens/progreso/ProgresoPantalla.tsx';
import type { Destino, Pagina, Pestana, PropsPantalla } from './screens/tipos.ts';

const PESTANAS: { id: Pestana; nombre: string; icono: string }[] = [
  { id: 'hoy', nombre: 'Hoy', icono: 'hoy' },
  { id: 'entreno', nombre: 'Entreno', icono: 'entreno' },
  { id: 'comidas', nombre: 'Comidas', icono: 'comidas' },
  { id: 'compra', nombre: 'Compra', icono: 'compra' },
  { id: 'menu', nombre: 'Menú', icono: 'menu' },
];
const PAGINAS: Pagina[] = ['perfil', 'rutinas', 'progreso', 'copia'];

export default function App() {
  const [estado, actualizar] = useEstado();
  const precios = usePrecios();
  // Se puede abrir directamente una sección con #nombre (útil para pruebas): #perfil, #compra…
  const inicial = location.hash.slice(1);
  const [pestana, setPestana] = useState<Pestana>(
    PESTANAS.some((p) => p.id === inicial) ? (inicial as Pestana) : 'hoy',
  );
  const [pagina, setPagina] = useState<Pagina | null>(
    (PAGINAS as string[]).includes(inicial) ? (inicial as Pagina) : null,
  );

  const ir = useCallback((d: Destino) => {
    if ((PAGINAS as string[]).includes(d)) setPagina(d as Pagina);
    else {
      setPagina(null);
      setPestana(d as Pestana);
    }
    document.querySelector('.contenido')?.scrollTo(0, 0);
  }, []);
  const volver = useCallback(() => setPagina(null), []);
  const props: PropsPantalla = { estado, actualizar, precios, ir, volver };

  let vista;
  if (pagina === 'perfil') vista = <PerfilPantalla {...props} />;
  else if (pagina === 'rutinas') vista = <RutinasPantalla {...props} />;
  else if (pagina === 'progreso') vista = <ProgresoPantalla {...props} />;
  else if (pagina === 'copia') vista = <CopiaPantalla {...props} />;
  else if (pestana === 'hoy') vista = <HoyPantalla {...props} />;
  else if (pestana === 'entreno') vista = <EntrenoPantalla {...props} />;
  else if (pestana === 'comidas') vista = <ComidasPantalla {...props} />;
  else if (pestana === 'compra') vista = <CompraPantalla {...props} />;
  else vista = <MenuPantalla {...props} />;

  return (
    <div className="app">
      <main className="contenido" key={pagina ?? pestana}>{vista}</main>
      <BarraSesion {...props} pestana={pagina ? null : pestana} />
      <nav className="nav" aria-label="Secciones">
        {PESTANAS.map((p) => (
          <button key={p.id} type="button" aria-current={!pagina && pestana === p.id ? 'page' : undefined} onClick={() => ir(p.id)}>
            <Icono nombre={p.icono} tam={24} />
            {p.nombre}
          </button>
        ))}
      </nav>
    </div>
  );
}
