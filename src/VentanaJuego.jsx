import { useEffect } from "react";
import { createPortal } from "react-dom";

// Ventana de juego a pantalla completa: mientras hay una partida abierta
// (marcador de la herramienta, sala de espera o marcador libre), el juego se
// pinta encima de la web, fuera de la página, y la página de debajo queda
// bloqueada. Así un deslizamiento sin querer ya no mueve la página ni
// descoloca el marcador (pedido de Iraitz, 2026-12-21). Va con portal al
// <body> para que ningún contenedor de la página (transform, overflow…)
// afecte al position: fixed. Ver .ventana-juego en styles.css.
export default function VentanaJuego({ children }) {
  useEffect(() => {
    const raiz = document.documentElement;
    raiz.classList.add("ventana-juego-abierta");
    return () => raiz.classList.remove("ventana-juego-abierta");
  }, []);

  return createPortal(
    <div className="ventana-juego" role="dialog" aria-modal="true">
      <div className="ventana-juego-contenido">{children}</div>
    </div>,
    document.body
  );
}
