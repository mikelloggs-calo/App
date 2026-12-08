import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType, type CSSProperties, type LazyExoticComponent } from 'react';
import { flushSync } from 'react-dom';
import { EsqueletoPantalla, Icono } from './components/comunes.tsx';
import { useEstado, usePrecios, type Tema } from './lib/estado.ts';
import BarraSesion from './screens/entreno/BarraSesion.tsx';
import type { Destino, Pagina, Pestana, PropsPantalla } from './screens/tipos.ts';

// Pantallas con carga perezosa: el JS inicial solo lleva la estructura y la barra de sesión.
type Modulo = { default: ComponentType<PropsPantalla> };
const IMPORTS: Record<Destino, () => Promise<Modulo>> = {
  hoy: () => import('./screens/hoy/HoyPantalla.tsx'),
  entreno: () => import('./screens/entreno/EntrenoPantalla.tsx'),
  comidas: () => import('./screens/comidas/ComidasPantalla.tsx'),
  compra: () => import('./screens/compra/CompraPantalla.tsx'),
  menu: () => import('./screens/menu/MenuPantalla.tsx'),
  perfil: () => import('./screens/menu/PerfilPantalla.tsx'),
  rutinas: () => import('./screens/entreno/RutinasPantalla.tsx'),
  progreso: () => import('./screens/progreso/ProgresoPantalla.tsx'),
  copia: () => import('./screens/menu/CopiaPantalla.tsx'),
  ajustes: () => import('./screens/ajustes/AjustesPantalla.tsx'),
  plan: () => import('./screens/entreno/PlanPantalla.tsx'),
};

/**
 * Cargador con memoria. Una vez descargado el módulo devuelve un thenable síncrono:
 * así React.lazy lo resuelve sin suspender y la pantalla se pinta sin pasar por el esqueleto.
 */
function cargador(importar: () => Promise<Modulo>) {
  let modulo: Modulo | undefined;
  let promesa: Promise<Modulo> | undefined;
  const cargar = (): PromiseLike<Modulo> => {
    if (modulo) {
      const listo = modulo;
      // React solo llama a then(resolver, rechazar) e ignora lo que devuelve.
      return { then: (ok: (m: Modulo) => unknown) => void ok(listo) } as unknown as PromiseLike<Modulo>;
    }
    promesa ??= importar().then(
      (m) => (modulo = m),
      (e: unknown) => {
        promesa = undefined; // permite reintentar (p. ej. sin conexión)
        throw e;
      },
    );
    return promesa;
  };
  return { cargar, listo: () => modulo != null };
}

const CARGAS = Object.fromEntries(
  Object.entries(IMPORTS).map(([id, importar]) => [id, cargador(importar)]),
) as Record<Destino, ReturnType<typeof cargador>>;

const PANTALLAS = Object.fromEntries(
  Object.entries(CARGAS).map(([id, c]) => [id, lazy(c.cargar as () => Promise<Modulo>)]),
) as Record<Destino, LazyExoticComponent<ComponentType<PropsPantalla>>>;

const PESTANAS: { id: Pestana; nombre: string; icono: string }[] = [
  { id: 'hoy', nombre: 'Hoy', icono: 'hoy' },
  { id: 'entreno', nombre: 'Entreno', icono: 'entreno' },
  { id: 'comidas', nombre: 'Comidas', icono: 'comidas' },
  { id: 'compra', nombre: 'Compra', icono: 'compra' },
  { id: 'menu', nombre: 'Menú', icono: 'menu' },
];
const PAGINAS: Pagina[] = ['perfil', 'rutinas', 'progreso', 'copia', 'ajustes', 'plan'];

const reducirMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Cambia de vista con View Transitions si el navegador las tiene (y no se pide menos movimiento). */
function conTransicion(cambio: () => void): boolean {
  if (typeof document.startViewTransition !== 'function' || reducirMovimiento() || document.hidden) {
    cambio();
    return false;
  }
  document.startViewTransition(() => flushSync(cambio));
  return true;
}

/** Aplica el tema en <html> y ajusta la barra del navegador (theme-color) al fondo efectivo. */
function useTema(tema: Tema) {
  useEffect(() => {
    const raiz = document.documentElement;
    if (tema === 'sistema') delete raiz.dataset.tema;
    else raiz.dataset.tema = tema;
    const pintar = () => {
      const fondo = getComputedStyle(raiz).getPropertyValue('--fondo').trim();
      let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        document.head.append(meta);
      }
      if (fondo) meta.content = fondo;
      const esquema = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      if (esquema) esquema.content = tema === 'sistema' ? 'light dark' : tema === 'oscuro' ? 'dark' : 'light';
    };
    pintar();
    const consulta = matchMedia('(prefers-color-scheme: dark)');
    consulta.addEventListener('change', pintar);
    return () => consulta.removeEventListener('change', pintar);
  }, [tema]);
}

export default function App() {
  const [estado, actualizar] = useEstado();
  const precios = usePrecios(estado.cadenasActivas);
  useTema(estado.tema);
  // Se puede abrir directamente una sección con #nombre (útil para pruebas): #perfil, #compra…
  const [inicial] = useState(() => location.hash.slice(1));
  const [pestana, setPestana] = useState<Pestana>(
    PESTANAS.some((p) => p.id === inicial) ? (inicial as Pestana) : 'hoy',
  );
  const [pagina, setPagina] = useState<Pagina | null>(
    (PAGINAS as string[]).includes(inicial) ? (inicial as Pagina) : null,
  );
  // Respaldo sin View Transitions: animación CSS al montar una vista nueva (no en la primera carga).
  const [entra, setEntra] = useState(false);

  const cambiar = useCallback((cambio: () => void) => {
    const animada = conTransicion(cambio);
    if (!animada && !reducirMovimiento()) setEntra(true);
  }, []);

  const destino: Destino = pagina ?? pestana;
  const destinoActual = useRef(destino);
  useEffect(() => {
    destinoActual.current = destino;
  }, [destino]);

  const ir = useCallback((d: Destino) => {
    // Volver a tocar la pestaña en la que ya estás sube al principio (como en iOS).
    if (d === destinoActual.current) {
      document.querySelector('.contenido')?.scrollTo({ top: 0, behavior: reducirMovimiento() ? 'auto' : 'smooth' });
      return;
    }
    // La vista nueva se monta de cero (key), así que empieza arriba sin tocar el scroll.
    const hacer = () =>
      cambiar(() => {
        if ((PAGINAS as string[]).includes(d)) setPagina(d as Pagina);
        else {
          setPagina(null);
          setPestana(d as Pestana);
        }
      });
    if (CARGAS[d].listo()) return hacer();
    // Espera un instante a que llegue la pantalla para animar hacia ella y no hacia el esqueleto.
    let hecho = false;
    const una = () => {
      if (hecho) return;
      hecho = true;
      hacer();
    };
    CARGAS[d].cargar().then(una, una);
    setTimeout(una, 250);
  }, [cambiar]);
  const volver = useCallback(() => cambiar(() => setPagina(null)), [cambiar]);

  // Precarga del resto de pantallas en un momento libre, para que cambiar de pestaña sea inmediato.
  useEffect(() => {
    const precargar = () => Object.values(CARGAS).forEach((c) => void Promise.resolve(c.cargar()).catch(() => {}));
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(precargar, { timeout: 3000 });
      return () => cancelIdleCallback(id);
    }
    const t = setTimeout(precargar, 1500);
    return () => clearTimeout(t);
  }, []);

  const props: PropsPantalla = { estado, actualizar, precios, ir, volver };
  const Vista = PANTALLAS[destino];
  const activa = PESTANAS.findIndex((p) => p.id === pestana);

  return (
    <div className="app">
      <main className={entra ? 'contenido entra' : 'contenido'} key={destino}>
        <Suspense fallback={<EsqueletoPantalla />}>
          <Vista {...props} />
        </Suspense>
      </main>
      <BarraSesion {...props} pestana={pagina ? null : pestana} />
      <nav className="nav" aria-label="Secciones" style={{ '--activa': activa } as CSSProperties}>
        <span className="nav-indicador" aria-hidden="true" data-oculto={pagina ? '' : undefined} />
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
