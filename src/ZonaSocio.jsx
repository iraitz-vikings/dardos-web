import { useEffect, useState } from "react";
import useEstadoRecordado from "./useEstadoRecordado.js";
import { useLang } from "./i18n.jsx";
import SocioPerfil, { sincronizarSuscripcionPush } from "./SocioPerfil.jsx";
import AvisoEstadoPush from "./AvisoEstadoPush.jsx";
import TablonAnuncios from "./TablonAnuncios.jsx";
import JugadoresClub from "./JugadoresClub.jsx";
import GaleriaPrivada from "./GaleriaPrivada.jsx";
import SalaTrofeos from "./SalaTrofeos.jsx";
import EquiposClub from "./EquiposClub.jsx";
import HistorialTorneos from "./HistorialTorneos.jsx";
import HistoricoPrivado from "./HistoricoPrivado.jsx";
import Competiciones from "./Competiciones.jsx";
import CalendarioSocio from "./CalendarioSocio.jsx";
import VikingsCounter from "./VikingsCounter.jsx";
import VikingsTV from "./VikingsTV.jsx";
import AccesoHerramienta from "./JuegoHerramienta.jsx";
import RetarAmistoso from "./RetarAmistoso.jsx";

// "Jugar partidos" de la cuenta del club (tablet del local): los partidos
// pendientes de torneos/ligas/amistosos, o crear un amistoso local que se
// abre al momento para jugarlo aquí.
function JugarPartidosClub() {
  const { t } = useLang();
  const [vista, setVista] = useState("pendientes");
  const [abrirId, setAbrirId] = useState(null);
  return (
    <div>
      <nav className="admin-tabs" style={{ marginBottom: ".6rem" }}>
        <button
          type="button"
          className={`admin-tab ${vista === "pendientes" ? "admin-tab-active" : ""}`}
          onClick={() => { setAbrirId(null); setVista("pendientes"); }}
        >
          Partidos pendientes
        </button>
        <button
          type="button"
          className={`admin-tab ${vista === "amistoso" ? "admin-tab-active" : ""}`}
          onClick={() => setVista("amistoso")}
        >
          Nuevo amistoso
        </button>
      </nav>
      {vista === "amistoso" ? (
        <RetarAmistoso onCreado={(p) => { setAbrirId(p.id); setVista("pendientes"); }} />
      ) : (
        <AccesoHerramienta key={abrirId || "lista"} activa autoAbrir partidaIdDirecta={abrirId || undefined} entidadNombre={t("zona.marcador")} />
      )}
    </div>
  );
}

// Cuenta del club (rol "club", la tablet del local): no es un jugador, así
// que sin "Mi perfil" ni "Mi historial"; a cambio, "Jugar partidos" (el
// marcador de cualquier partido pendiente, sin PIN), que es lo primero que ve.
function useSecciones(esCuentaClub) {
  const { t } = useLang();
  return [
    ...(esCuentaClub ? [{ id: "marcador", etiqueta: t("zona.marcador"), lista: true }] : []),
    { id: "tablon", etiqueta: t("zona.tablon"), lista: true },
    ...(esCuentaClub
      ? []
      : [
          { id: "perfil", etiqueta: t("zona.perfil"), lista: true },
          { id: "historial", etiqueta: t("zona.historial"), lista: true },
        ]),
    { id: "historico-privado", etiqueta: t("zona.historicoPrivado"), lista: true },
    { id: "competiciones", etiqueta: t("zona.competiciones"), lista: true },
    { id: "calendario", etiqueta: t("zona.calendario"), lista: true },
    { id: "vikingscounter", etiqueta: t("zona.vikingsCounter"), lista: true },
    { id: "tv", etiqueta: t("zona.tv"), lista: true },
    { id: "galeria-privada", etiqueta: t("zona.galeriaPrivada"), lista: true },
    { id: "trofeos", etiqueta: t("zona.trofeos"), lista: true },
    { id: "equipos", etiqueta: t("zona.equipos"), lista: true },
    { id: "jugadores", etiqueta: t("zona.jugadores"), lista: true },
  ];
}

export default function ZonaSocio({ usuario, salir }) {
  const { t } = useLang();
  const esCuentaClub = usuario?.rol === "club";
  const SECCIONES = useSecciones(esCuentaClub);
  const seccionInicial = esCuentaClub ? "marcador" : "tablon";
  const [seccionGuardada, setSeccion] = useEstadoRecordado("zonaSocio.seccion", seccionInicial);
  // Enlace directo a una sección (?seccion=tv), p. ej. desde el aviso push de
  // "empieza un directo" de VikingsTV: se abre esa sección y se limpia la URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pedida = params.get("seccion");
    if (!pedida) return;
    if (SECCIONES.some((s) => s.id === pedida && s.lista)) setSeccion(pedida);
    params.delete("seccion");
    const resto = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (resto ? `?${resto}` : "") + window.location.hash);
  }, []);
  // Al recargar se vuelve a la sección en la que se estaba (si sigue existiendo).
  const seccion = SECCIONES.some((s) => s.id === seccionGuardada && s.lista) ? seccionGuardada : seccionInicial;
  const [menuAbierto, setMenuAbierto] = useState(false);
  const actual = SECCIONES.find((s) => s.id === seccion);
  // Algunas secciones aprovechan más espacio en tablet/PC (galerías, tablas
  // de equipos/jugadores, calendario y competiciones); el resto es sobre
  // todo texto/formularios y se queda en el ancho estrecho de siempre, más
  // legible.
  const SECCIONES_ANCHAS = ["tv", "galeria-privada", "jugadores", "equipos", "calendario", "competiciones", "marcador"];
  const ancho = SECCIONES_ANCHAS.includes(seccion) ? 1100 : 640;

  function elegirSeccion(s) {
    if (!s.lista) return;
    setSeccion(s.id);
    setMenuAbierto(false);
  }

  // Revisa y, si hace falta, recupera en silencio los avisos push de este
  // dispositivo cada vez que se entra en la zona de socios — no solo al
  // abrir "Mi perfil" (ver notificaciones-se-desactivan-solas-2026-09-22.md):
  // entrar al perfil es bastante menos frecuente que el resto de secciones,
  // así que dejarlo solo ahí se perdía a la mayoría de los socios que
  // navegan sin pasar nunca por su perfil. Se ejecuta una vez por sesión
  // (ZonaSocio no se remonta al cambiar de sección); si falla o el
  // navegador no soporta algo, no hace nada visible — AvisosPush en "Mi
  // perfil" sigue siendo el sitio para verlo y activarlo a mano.
  //
  // El resultado se usa para AvisoEstadoPush: si en este dispositivo las
  // notificaciones están bloqueadas o sin activar, se avisa aquí mismo.
  const [estadoPush, setEstadoPush] = useState(null);
  useEffect(() => {
    // La tablet del club no recibe avisos de partidos: ni se suscribe ni se avisa.
    if (esCuentaClub) return;
    sincronizarSuscripcionPush().then(setEstadoPush).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`admin-form ${seccion === "vikingscounter" ? "zona-socio-vikingscounter" : ""}`}
      style={{ maxWidth: ancho, margin: "0 auto", transition: "max-width .15s ease" }}
    >
      <div className="admin-header" style={{ background: "none", padding: 0, marginBottom: "1rem" }}>
        <span>{t("socios.bienvenida").replace("{nombre}", usuario.nombre)}</span>
        <button className="admin-link-btn" onClick={salir}>{t("socios.salir")}</button>
      </div>

      <div className="socio-menu">
        <button
          type="button"
          className={`socio-menu-actual ${menuAbierto ? "socio-menu-actual-open" : ""}`}
          onClick={() => setMenuAbierto((o) => !o)}
          aria-expanded={menuAbierto}
        >
          <span>{actual?.etiqueta}</span>
          <em className="socio-menu-chevron" aria-hidden="true" />
        </button>

        <nav className={`admin-tabs socio-menu-lista ${menuAbierto ? "socio-menu-lista-open" : ""}`} style={{ marginBottom: "1.2rem" }}>
          {SECCIONES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`admin-tab ${seccion === s.id ? "admin-tab-active" : ""}`}
              disabled={!s.lista}
              onClick={() => elegirSeccion(s)}
              title={s.lista ? "" : t("zona.proximamente")}
            >
              {s.etiqueta}{!s.lista && " 🔒"}
            </button>
          ))}
        </nav>
      </div>

      <AvisoEstadoPush estado={estadoPush} onActivado={() => setEstadoPush((e) => ({ ...e, activo: true }))} />
      {seccion === "marcador" && <JugarPartidosClub />}
      {seccion === "perfil" && <SocioPerfil usuario={usuario} />}
      {seccion === "historial" && <HistorialTorneos />}
      {seccion === "historico-privado" && <HistoricoPrivado />}
      {seccion === "competiciones" && <Competiciones usuario={usuario} />}
      {seccion === "calendario" && <CalendarioSocio />}
      {seccion === "vikingscounter" && <VikingsCounter />}
      {seccion === "tv" && <VikingsTV usuario={usuario} />}
      {seccion === "tablon" && <TablonAnuncios usuario={usuario} />}
      {seccion === "jugadores" && <JugadoresClub />}
      {seccion === "galeria-privada" && <GaleriaPrivada usuario={usuario} />}
      {seccion === "trofeos" && <SalaTrofeos />}
      {seccion === "equipos" && <EquiposClub />}
    </div>
  );
}
