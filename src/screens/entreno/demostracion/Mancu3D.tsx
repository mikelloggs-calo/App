import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Icono } from '../../../components/comunes.tsx';
import { Demostracion, useMenosMovimiento } from './Demostracion.tsx';
import { fase, type MusculoFigura, type Variante } from './figura.ts';
import { bits, camara, encuadre, equipo3D, pose3D } from './mancu3d.ts';
import { obtenerMotor } from './motor3d.ts';

/** Segundos de una repetición si la variante no dice otra cosa (igual que en 2D). */
const RITMO = 2.6;
/** Fotogramas por segundo: suficiente para el movimiento y gasta la mitad de batería. */
const FPS = 30;
const NINGUNO: MusculoFigura[] = [];

interface Props {
  variante: Variante;
  nombre: string;
  /** Músculos que se iluminan. */
  activos?: MusculoFigura[];
  /** Versión pequeña para listas (calentamiento). */
  mini?: boolean;
}

/**
 * Mancu en 3D repitiendo el movimiento; se gira arrastrando (o con las flechas). Si el
 * navegador no tiene WebGL2, o lo pierde, queda la animación 2D de siempre.
 */
export function Mancu3D(props: Props) {
  const [con3D, setCon3D] = useState(() => obtenerMotor() !== null);
  const alFallar = useCallback(() => setCon3D(false), []);
  if (!con3D) return <Demostracion {...props} />;
  return <Vista3D {...props} alFallar={alFallar} />;
}

function Vista3D({ variante, nombre, activos = NINGUNO, mini = false, alFallar }: Props & { alFallar: () => void }) {
  const reducir = useMenosMovimiento();
  const [pausa, setPausa] = useState(reducir);
  const lienzo = useRef<HTMLCanvasElement>(null);
  /** Punto del ciclo (0–1); con «reducir movimiento» empieza quieto en la postura final. */
  const u = useRef(reducir ? 0.5 : 0);
  /** Giro que añade quien arrastra, en grados. */
  const giro = useRef(0);
  const arrastre = useRef<{ x: number; giro: number } | null>(null);
  const pedir = useRef<() => void>(() => {});
  const marco = useMemo(() => encuadre(variante, activos), [variante, activos]);
  const mascara = useMemo(() => bits(activos), [activos]);

  useEffect(() => {
    const motor = obtenerMotor();
    const cv = lienzo.current;
    if (!motor || !cv) { alFallar(); return; }
    const quitar = motor.alPerder(alFallar);
    const duracion = (variante.ritmo ?? RITMO) * 1000;
    let visible = true;
    let escala = Math.min(window.devicePixelRatio || 1, mini ? 2 : 1.5);
    let id = 0;
    let ultimo = 0;
    let inicio = performance.now() - u.current * duracion;
    let lentos = 0;

    const dibujar = () => {
      const lado = cv.clientWidth;
      if (!lado) return;
      const px = Math.max(48, Math.round(lado * escala));
      if (cv.width !== px) { cv.width = px; cv.height = px; }
      const s = fase(u.current, variante);
      const pose = pose3D(variante, s);
      const e = { ...marco, giro: marco.giro + giro.current };
      motor.pintar({
        pose, equipo: equipo3D(variante, s, pose), activos: mascara,
        camara: camara(e), objetivo: marco.objetivo, suelo: !variante.sinSuelo,
      }, cv);
    };
    const paso = (t: number) => {
      id = 0;
      if (!visible || document.hidden) return;
      const animando = !pausa;
      if (animando) id = requestAnimationFrame(paso);
      if (animando && t - ultimo < 1000 / FPS - 2) return;
      // Si el teléfono no llega, baja la resolución (hasta un mínimo).
      if (animando && ultimo && t - ultimo > 70) {
        if (++lentos > 12 && escala > 0.75) { escala *= 0.85; lentos = 0; }
      } else lentos = Math.max(0, lentos - 1);
      ultimo = t;
      if (animando) u.current = ((t - inicio) % duracion) / duracion;
      dibujar();
    };
    const pedirFotograma = () => { if (!id) id = requestAnimationFrame(paso); };
    pedir.current = pedirFotograma;
    // La malla llega una vez (del service worker, casi siempre); si no llega, queda el 2D.
    let vivo = true;
    motor.listo.then(() => { if (vivo) pedirFotograma(); }, () => { if (vivo) alFallar(); });
    // Solo se pinta lo que se ve.
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) { inicio = performance.now() - u.current * duracion; pedirFotograma(); }
    });
    io.observe(cv);
    const ro = new ResizeObserver(() => pedirFotograma());
    ro.observe(cv);
    const alVolver = () => { if (!document.hidden) { inicio = performance.now() - u.current * duracion; pedirFotograma(); } };
    document.addEventListener('visibilitychange', alVolver);
    pedirFotograma();
    return () => {
      vivo = false;
      cancelAnimationFrame(id);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', alVolver);
      quitar();
      pedir.current = () => {};
    };
  }, [variante, marco, mascara, pausa, mini, alFallar]);

  const girar = (grados: number) => {
    giro.current = grados;
    pedir.current();
  };
  const alPulsar = (e: PointerEvent<HTMLCanvasElement>) => {
    arrastre.current = { x: e.clientX, giro: giro.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const alMover = (e: PointerEvent<HTMLCanvasElement>) => {
    if (arrastre.current) girar(arrastre.current.giro - (e.clientX - arrastre.current.x) * 0.7);
  };
  const alSoltar = () => { arrastre.current = null; };
  const alTecla = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      girar(giro.current + (e.key === 'ArrowLeft' ? 20 : -20));
    }
  };

  return (
    <div className={`demo demo-3d${mini ? ' demo-mini' : ''}`}>
      <canvas ref={lienzo} className="demo-lienzo" role="img"
        aria-label={mini ? `Mancu haciendo ${nombre}` : `Mancu en 3D haciendo ${nombre}. Arrastra o usa las flechas para girarlo.`}
        tabIndex={mini ? undefined : 0}
        onPointerDown={mini ? undefined : alPulsar} onPointerMove={mini ? undefined : alMover}
        onPointerUp={alSoltar} onPointerCancel={alSoltar} onKeyDown={mini ? undefined : alTecla} />
      <button type="button" className="icono-boton demo-pausa" aria-pressed={pausa}
        aria-label={pausa ? 'Reanudar animación' : 'Pausar animación'} onClick={() => setPausa((p) => !p)}>
        <Icono nombre={pausa ? 'play' : 'pausa'} tam={18} />
      </button>
      {!mini && <span className="demo-pista" aria-hidden="true">Desliza para girar</span>}
    </div>
  );
}
