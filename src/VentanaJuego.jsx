import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLang } from "./i18n.jsx";

// Ventana de juego a pantalla completa: mientras hay una partida abierta
// (marcador de la herramienta, sala de espera o marcador libre), el juego se
// pinta encima de la web, fuera de la página, y la página de debajo queda
// bloqueada. Así un deslizamiento sin querer ya no mueve la página ni
// descoloca el marcador (pedido de Iraitz, 2026-12-21). Va con portal al
// <body> para que ningún contenedor de la página (transform, overflow…)
// afecte al position: fixed. Ver .ventana-juego en styles.css.
//
// Botón de pantalla completa "de verdad" (API Fullscreen: oculta las barras
// del navegador). Solo sale donde el navegador lo permite: Android, tablets
// y ordenador; el iPhone no deja ponerla fuera de los vídeos, así que allí
// no aparece. Se pide sobre <html> (no sobre la ventana) para que el vídeo
// de las cámaras pueda seguir ampliándose a su vez. Al cerrar la partida se
// sale de la pantalla completa.

function elementoEnPantallaCompleta() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}
function pantallaCompletaDisponible() {
  return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
}
function pedirPantallaCompleta() {
  const raiz = document.documentElement;
  const pedir = raiz.requestFullscreen || raiz.webkitRequestFullscreen;
  try {
    const r = pedir?.call(raiz, { navigationUI: "hide" });
    r?.catch?.(() => {});
  } catch { /* el navegador no la deja: se sigue con la ventana normal */ }
}
function salirDePantallaCompleta() {
  if (!elementoEnPantallaCompleta()) return;
  const salir = document.exitFullscreen || document.webkitExitFullscreen;
  try {
    const r = salir?.call(document);
    r?.catch?.(() => {});
  } catch { /* ya no estaba en pantalla completa */ }
}

export default function VentanaJuego({ children }) {
  const { t } = useLang();
  const [disponible] = useState(pantallaCompletaDisponible);
  const [enPantallaCompleta, setEnPantallaCompleta] = useState(() => !!elementoEnPantallaCompleta());

  useEffect(() => {
    const raiz = document.documentElement;
    raiz.classList.add("ventana-juego-abierta");
    const alCambiar = () => setEnPantallaCompleta(!!elementoEnPantallaCompleta());
    document.addEventListener("fullscreenchange", alCambiar);
    document.addEventListener("webkitfullscreenchange", alCambiar);
    return () => {
      raiz.classList.remove("ventana-juego-abierta");
      document.removeEventListener("fullscreenchange", alCambiar);
      document.removeEventListener("webkitfullscreenchange", alCambiar);
      salirDePantallaCompleta();
    };
  }, []);

  const etiqueta = enPantallaCompleta ? t("marcador.salirPantallaCompleta") : t("marcador.pantallaCompleta");

  return createPortal(
    <div className="ventana-juego" role="dialog" aria-modal="true">
      {disponible && (
        <button
          type="button"
          className="ventana-juego-pantalla-completa"
          onClick={enPantallaCompleta ? salirDePantallaCompleta : pedirPantallaCompleta}
          aria-label={etiqueta}
          title={etiqueta}
        >
          <span aria-hidden="true">{enPantallaCompleta ? "⤡" : "⛶"}</span>
        </button>
      )}
      <div className="ventana-juego-contenido">{children}</div>
    </div>,
    document.body
  );
}
