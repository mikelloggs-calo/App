// Estilos globales primero: las hojas de cada pantalla (cargadas después) pueden sobrescribirlos.
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { registrarPWA } from './pwa.ts';

// Aplica el tema guardado antes del primer pintado para evitar un destello del tema equivocado.
try {
  const tema = (JSON.parse(localStorage.getItem('app-entreno-compra-v1') ?? 'null') as { tema?: unknown } | null)?.tema;
  if (tema === 'claro' || tema === 'oscuro') document.documentElement.dataset.tema = tema;
} catch {
  // Estado ilegible: se queda el tema del sistema.
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
registrarPWA();
