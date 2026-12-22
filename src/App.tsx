import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties, type LazyExoticComponent } from 'react';
import { flushSync } from 'react-dom';
import { Avisos } from './components/Avisos.tsx';
import { BarraTitulo } from './components/BarraTitulo.tsx';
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

/** Cómo se llega a la vista nueva: abriendo una página, volviendo de ella o cambiando de pestaña. */
type Sentido = 'abre' | 'vuelve' | 'pestana';

/**
 * Cambia de vista con View Transitions si el navegador las tiene (y no se pide menos movimiento).
 * El sentido (en <html data-nav>) elige la animación: ver «Transición entre vistas» en styles.css.
 */
function conTransicion(sentido: Sentido, cambio: () => void): boolean {
  if (typeof document.startViewTransition !== 'function' || reducirMovimiento() || document.hidden) {
    cambio();
    return false;
  }
  document.documentElement.dataset.nav = sentido;
  const t = document.startViewTransition(() => flushSync(cambio));
  // Si se toca otra pestaña a medias, el navegador salta a la nueva y rechaza la anterior: es normal.
  t.ready.catch(() => {});
  t.finished.catch(() => {});
  return true;
}

const paginaDe = (estado: unknown): Pagina | null => {
  const p = (estado as { pagina?: unknown } | null)?.pagina;
  return typeof p === 'string' && (PAGINAS as string[]).includes(p) ? (p as Pagina) : null;
};

const pestanaDe = (v: unknown): Pestana | null => PESTANAS.find((p) => p.id === v)?.id ?? null;

/** Aplica el tema en <html> y ajusta la barra del navegador (theme-color) al fondo efectivo. */
function useTema(tema: Tema) {
  useEffect(() => {
    const raiz = document.documentElement;
    if (tema === 'sistema') delete raiz.dataset.tema;
    else raiz.dataset.tema = tema;
    const pintar = () => {
      const fondo = getComputedStyle(raiz).getPropertyValue('--fondo').trim();
      // index.html trae uno por esquema de color; con un tema elegido a mano, los dos van al mismo.
      if (fondo) document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => (m.content = fondo));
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
    // Al recargar dentro de una página, «atrás» sigue llevando a la pestaña desde la que se abrió.
    pestanaDe(inicial) ?? (inicial ? null : pestanaDe((history.state as { pestana?: unknown } | null)?.pestana)) ?? 'hoy',
  );
  const [pagina, setPagina] = useState<Pagina | null>(
    // Al recargar con una página abierta, sigue abierta.
    (PAGINAS as string[]).includes(inicial) ? (inicial as Pagina) : inicial ? null : paginaDe(history.state),
  );
  // Respaldo sin View Transitions: animación CSS al montar una vista nueva (no en la primera carga).
  const [entra, setEntra] = useState(false);

  const principal = useRef<HTMLElement>(null);
  /** Scroll de cada pantalla, para encontrarla como la dejaste. */
  const scrolls = useRef<Record<string, number>>({});
  const destino: Destino = pagina ?? pestana;
  // Empezar o terminar un entreno cambia la pantalla aunque la pestaña sea la misma.
  const clave = `${destino}:${destino === 'entreno' ? estado.sesion?.id ?? '' : ''}`;
  const actual = useRef({ destino, clave, pestana });
  useLayoutEffect(() => {
    const main = principal.current;
    const mismaPestana = actual.current.destino === destino && actual.current.clave !== clave;
    actual.current = { destino, clave, pestana };
    if (!main) return;
    if (mismaPestana) {
      main.scrollTop = 0;
      if (!reducirMovimiento()) main.animate?.([{ opacity: 0, transform: 'translateY(10px)' }, {}], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      return;
    }
    const y = scrolls.current[clave] ?? 0;
    if (!y) return;
    main.scrollTop = y;
    // Lo que se calcula en segundo plano (el historial) puede tardar un instante en tener su altura.
    const id = requestAnimationFrame(() => {
      if (main.scrollTop < y) main.scrollTop = y;
    });
    return () => cancelAnimationFrame(id);
  }, [destino, clave]);

  const cambiar = useCallback((sentido: Sentido, cambio: () => void, animar = true) => {
    const { clave: c } = actual.current;
    // Una página siempre se abre por arriba; las pestañas recuerdan dónde estaban.
    if (principal.current && !(PAGINAS as string[]).includes(actual.current.destino)) scrolls.current[c] = principal.current.scrollTop;
    if (!animar) return cambio();
    const animada = conTransicion(sentido, cambio);
    if (!animada && !reducirMovimiento()) setEntra(true);
  }, []);

  // Las páginas son entradas del historial del navegador: «atrás» (botón o gesto del borde) las cierra
  // en lugar de salir de la app.
  const pestanaPendiente = useRef<Pestana | null>(null);
  useEffect(() => {
    const alVolver = (e: PopStateEvent) => {
      const p = paginaDe(e.state);
      const t = pestanaPendiente.current;
      pestanaPendiente.current = null;
      // En iOS el gesto del borde ya anima la pantalla: no la animamos dos veces.
      const yaAnimada = (e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true;
      cambiar(p ? 'abre' : t ? 'pestana' : 'vuelve', () => {
        setPagina(p);
        if (t) setPestana(t);
      }, !yaAnimada);
    };
    addEventListener('popstate', alVolver);
    return () => removeEventListener('popstate', alVolver);
  }, [cambiar]);

  const ir = useCallback((d: Destino) => {
    const { destino: ahora } = actual.current;
    // Volver a tocar la pestaña en la que ya estás sube al principio (como en iOS).
    if (d === ahora) {
      principal.current?.scrollTo({ top: 0, behavior: reducirMovimiento() ? 'auto' : 'smooth' });
      return;
    }
    const esPagina = (PAGINAS as string[]).includes(d);
    const hacer = () => {
      if (esPagina) {
        const entrada = { pagina: d, pestana: actual.current.pestana };
        if (paginaDe(history.state)) history.replaceState(entrada, '');
        else history.pushState(entrada, '');
        cambiar('abre', () => setPagina(d as Pagina));
      } else if (paginaDe(history.state)) {
        pestanaPendiente.current = d as Pestana;
        history.back();
      } else {
        cambiar('pestana', () => {
          setPagina(null);
          setPestana(d as Pestana);
        });
      }
    };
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
  const volver = useCallback(() => {
    if (paginaDe(history.state)) history.back();
    else cambiar('vuelve', () => setPagina(null));
  }, [cambiar]);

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

  const atras = PESTANAS.find((p) => p.id === pestana)!.nombre;
  const props: PropsPantalla = { estado, actualizar, precios, ir, volver, atras };
  const Vista = PANTALLAS[destino];
  const activa = PESTANAS.findIndex((p) => p.id === pestana);

  return (
    <div className="app">
      <main ref={principal} className={entra ? 'contenido entra' : 'contenido'} key={destino}>
        <Suspense fallback={<EsqueletoPantalla />}>
          <Vista {...props} />
        </Suspense>
      </main>
      <BarraTitulo principal={principal} clave={clave} atras={pagina ? atras : null} onAtras={volver} />
      <Avisos />
      <BarraSesion {...props} pestana={pagina ? null : pestana} />
      <nav className="nav" aria-label="Secciones" style={{ '--activa': activa } as CSSProperties}>
        <span className="nav-indicador" aria-hidden="true" />
        {PESTANAS.map((p) => (
          <button key={p.id} type="button" aria-current={pestana === p.id ? (pagina ? 'true' : 'page') : undefined} onClick={() => ir(p.id)}>
            <Icono nombre={p.icono} tam={24} />
            {p.nombre}
          </button>
        ))}
      </nav>
    </div>
  );
}
