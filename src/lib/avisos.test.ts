import { expect, it, vi } from 'vitest';
import { avisar, avisoActual, quitarAviso, suscribirAvisos } from './avisos.ts';

it('el aviso nuevo sustituye al anterior, y el temporizador del viejo no quita el nuevo', () => {
  const oye = vi.fn();
  const baja = suscribirAvisos(oye);
  const deshacer = vi.fn();
  avisar('Uno');
  const viejo = avisoActual()!.id;
  avisar('Dos', deshacer);
  quitarAviso(viejo);
  expect(avisoActual()?.texto).toBe('Dos');
  avisoActual()?.deshacer?.();
  expect(deshacer).toHaveBeenCalledOnce();
  quitarAviso();
  expect(avisoActual()).toBeNull();
  expect(oye).toHaveBeenCalledTimes(3);
  baja();
  avisar('Tres');
  expect(oye).toHaveBeenCalledTimes(3);
  quitarAviso();
});
