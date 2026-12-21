import { useLang } from "./i18n.jsx";

// Botones de voz del marcador (ver vozMarcador.js): el locutor (🔊) y el
// dictado (🎙️). El de dictado solo sale si el navegador lo soporta y es el
// turno de este dispositivo; debajo se ve la última frase oída, para que el
// jugador sepa qué ha entendido (y deshaga si no).
export default function ControlesVoz({ locutor, dictado, dictadoActivo, onCambiarDictado, mostrarDictado, ultimaFrase, avisoDictado }) {
  const { t } = useLang();
  if (!locutor.soportado && !dictado.soportado) return null;
  return (
    <div className="controles-voz">
      <div className="controles-voz-botones">
        {locutor.soportado && (
          <button
            type="button"
            className={`admin-tab ${locutor.activo ? "admin-tab-active" : ""}`}
            aria-pressed={locutor.activo}
            onClick={() => (locutor.activo ? locutor.setActivo(false) : locutor.activar(t("voz.activada")))}
          >
            {locutor.activo ? t("voz.locutorOn") : t("voz.locutorOff")}
          </button>
        )}
        {dictado.soportado && mostrarDictado && (
          <button
            type="button"
            className={`admin-tab ${dictadoActivo ? "admin-tab-active" : ""}`}
            aria-pressed={dictadoActivo}
            onClick={() => onCambiarDictado(!dictadoActivo)}
          >
            {dictadoActivo ? (dictado.escuchando ? t("voz.dictadoEscuchando") : t("voz.dictadoOn")) : t("voz.dictadoOff")}
          </button>
        )}
      </div>
      {mostrarDictado && dictadoActivo && (
        <p className="controles-voz-frase">
          {dictado.error === "permiso"
            ? t("voz.sinPermiso")
            : avisoDictado || (ultimaFrase ? `${t("voz.oido")} «${ultimaFrase}»` : t("voz.ayuda"))}
        </p>
      )}
    </div>
  );
}
