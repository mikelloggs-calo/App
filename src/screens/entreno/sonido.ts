// Aviso de fin de descanso: pitido corto con WebAudio y vibración si el dispositivo la tiene.
// iOS solo deja sonar el audio si el contexto se ha creado/reanudado tras un toque del usuario:
// por eso se llama a prepararAudio() al marcar una serie.

let ctx: AudioContext | null = null;

export function prepararAudio(): void {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  } catch {
    ctx = null;
  }
}

export function avisarFinDescanso(): void {
  try {
    prepararAudio();
    if (ctx) {
      const t = ctx.currentTime;
      for (const [inicio, freq] of [[0, 880], [0.18, 1175]] as const) {
        const osc = ctx.createOscillator();
        const vol = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        vol.gain.setValueAtTime(0.0001, t + inicio);
        vol.gain.exponentialRampToValueAtTime(0.25, t + inicio + 0.01);
        vol.gain.exponentialRampToValueAtTime(0.0001, t + inicio + 0.15);
        osc.connect(vol).connect(ctx.destination);
        osc.start(t + inicio);
        osc.stop(t + inicio + 0.16);
      }
    }
  } catch {
    // Sin audio: no pasa nada.
  }
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate([150, 80, 150]);
  } catch {
    // Sin vibración.
  }
}

/**
 * Vibración corta de confirmación (al marcar una serie, un récord…). iOS Safari no la tiene: no hace nada.
 */
export function vibrar(patron: number | number[] = 12): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    navigator.vibrate(patron);
  } catch {
    // Sin vibración.
  }
}
