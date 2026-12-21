import { useEffect, useState } from "react";
import AvisoPrivacidad from "./AvisoPrivacidad.jsx";
import Nav from "./Nav.jsx";
import Footer from "./Footer.jsx";
import { useLang } from "./i18n.jsx";
import ZonaSocio from "./ZonaSocio.jsx";
import { vigilarSesionSocio, EVENTO_SESION_CADUCADA } from "./socioSesion.js";
import { API_URL } from "./config.js";


// Se engancha en cuanto se carga esta página (una sola vez, ver
// socioSesion.js) para que cualquier fetch con el token de socio que
// reciba un 401 dispare el aviso de sesión caducada más abajo.
vigilarSesionSocio();

export default function Socios() {
  const { t } = useLang();
  const [usuario, setUsuario] = useState(() => {
    const guardado = localStorage.getItem("socioUsuario");
    return guardado ? JSON.parse(guardado) : null;
  });
  const [modo, setModo] = useState("login"); // login | registro
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codigoInvitacion, setCodigoInvitacion] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  // Si cualquier petición autenticada de la zona de socios recibe un 401
  // (sesión caducada o invalidada), se cierra la sesión y se avisa aquí en
  // vez de dejar que cada sección se quede en silencio con una lista vacía.
  useEffect(() => {
    function alCaducar() {
      salir();
      setMensaje({ tipo: "error", texto: t("socios.sesionCaducada") });
    }
    window.addEventListener(EVENTO_SESION_CADUCADA, alCaducar);
    return () => window.removeEventListener(EVENTO_SESION_CADUCADA, alCaducar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Al cargar la página, si hay una sesión guardada se refresca contra el
  // servidor en vez de fiarse solo del usuario cacheado en localStorage: si
  // el socio ya tenía sesión abierta (el token dura 30 días) y un admin le
  // resetea la contraseña, sin esto se quedaría con debeCambiarPassword en
  // falso hasta que volviera a hacer login por su cuenta. Si el token ya no
  // es válido, el 401 lo captura vigilarSesionSocio() y cierra la sesión.
  useEffect(() => {
    const token = localStorage.getItem("socioToken");
    if (!token) return;
    fetch(`${API_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((fresco) => {
        if (!fresco) return;
        localStorage.setItem("socioUsuario", JSON.stringify(fresco));
        setUsuario(fresco);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function limpiarFormulario() {
    setNombre("");
    setEmail("");
    setPassword("");
    setCodigoInvitacion("");
  }

  async function iniciarSesion(e) {
    e.preventDefault();
    setEnviando(true);
    setMensaje(null);
    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMensaje({ tipo: "error", texto: data.error || t("socios.errorGenerico") });
        return;
      }
      localStorage.setItem("socioToken", data.token);
      localStorage.setItem("socioUsuario", JSON.stringify(data.usuario));
      setUsuario(data.usuario);
      limpiarFormulario();
    } catch {
      setMensaje({ tipo: "error", texto: t("socios.errorConexion") });
    } finally {
      setEnviando(false);
    }
  }

  async function registrarse(e) {
    e.preventDefault();
    setEnviando(true);
    setMensaje(null);
    try {
      const res = await fetch(`${API_URL}/api/auth/registro`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre, email, password, codigoInvitacion }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMensaje({ tipo: "error", texto: data.error || t("socios.errorGenerico") });
        return;
      }
      setMensaje({ tipo: "ok", texto: t("socios.registroOk") });
      limpiarFormulario();
      setModo("login");
    } catch {
      setMensaje({ tipo: "error", texto: t("socios.errorConexion") });
    } finally {
      setEnviando(false);
    }
  }

  function salir() {
    localStorage.removeItem("socioToken");
    localStorage.removeItem("socioUsuario");
    // La sesión del marcador de la cuenta del club cuelga de esta: se cierra
    // con ella (ver cuentaClubLogueada en JuegoHerramienta.jsx).
    try {
      sessionStorage.removeItem("herramientaPartidasToken");
      sessionStorage.removeItem("herramientaPartidasJugador");
    } catch { /* almacenamiento no disponible */ }
    setUsuario(null);
  }

  return (
    <>
      <Nav />
      <main>
        <section className="gallery gallery-page">
          <p className="eyebrow">{t("socios.eyebrow")}</p>
          <h2 className="chronicle-title">{t("socios.title")}</h2>

          {usuario ? (
            usuario.debeCambiarPassword ? (
              <CambioPasswordObligatorio
                onCambiado={(nuevoUsuario) => {
                  localStorage.setItem("socioUsuario", JSON.stringify(nuevoUsuario));
                  setUsuario(nuevoUsuario);
                }}
                salir={salir}
              />
            ) : (
              <ZonaSocio usuario={usuario} salir={salir} />
            )
          ) : (
            <div className="admin-form" style={{ maxWidth: 420, margin: "0 auto" }}>
              <div className="admin-tabs" style={{ marginBottom: "1.2rem" }}>
                <button
                  type="button"
                  className={`admin-tab ${modo === "login" ? "admin-tab-active" : ""}`}
                  onClick={() => { setModo("login"); setMensaje(null); }}
                >
                  {t("socios.tabEntrar")}
                </button>
                <button
                  type="button"
                  className={`admin-tab ${modo === "registro" ? "admin-tab-active" : ""}`}
                  onClick={() => { setModo("registro"); setMensaje(null); }}
                >
                  {t("socios.tabRegistro")}
                </button>
              </div>

              {modo === "login" ? (
                <form onSubmit={iniciarSesion}>
                  <label>
                    Email
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </label>
                  <label>
                    {t("socios.password")}
                    <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  </label>
                  <button type="submit" disabled={enviando}>{enviando ? t("socios.entrando") : t("socios.tabEntrar")}</button>
                </form>
              ) : (
                <form onSubmit={registrarse}>
                  <label>
                    {t("socios.nombre")}
                    <input value={nombre} onChange={(e) => setNombre(e.target.value)} required />
                  </label>
                  <label>
                    Email
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </label>
                  <label>
                    {t("socios.password")}
                    <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
                  </label>
                  <label>
                    {t("socios.codigoInvitacion")}
                    <input value={codigoInvitacion} onChange={(e) => setCodigoInvitacion(e.target.value)} required />
                  </label>
                  <AvisoPrivacidad tipo="registro" />
                  <button type="submit" disabled={enviando}>{enviando ? t("socios.creando") : t("socios.tabRegistro")}</button>
                </form>
              )}

              {mensaje && <p className={`admin-msg admin-msg-${mensaje.tipo}`}>{mensaje.texto}</p>}
            </div>
          )}
        </section>
      </main>
      <Footer simple />
    </>
  );
}

function CambioPasswordObligatorio({ onCambiado, salir }) {
  const [passwordActual, setPasswordActual] = useState("");
  const [passwordNueva, setPasswordNueva] = useState("");
  const [passwordRepetida, setPasswordRepetida] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  async function guardar(e) {
    e.preventDefault();
    if (passwordNueva !== passwordRepetida) {
      setMensaje({ tipo: "error", texto: "Las dos contraseñas nuevas no coinciden." });
      return;
    }
    setEnviando(true);
    setMensaje(null);
    try {
      const token = localStorage.getItem("socioToken");
      const res = await fetch(`${API_URL}/api/auth/cambiar-password`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ passwordActual, passwordNueva }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMensaje({ tipo: "error", texto: data.error || "No se pudo cambiar la contraseña." });
        return;
      }
      const usuarioGuardado = JSON.parse(localStorage.getItem("socioUsuario"));
      onCambiado({ ...usuarioGuardado, debeCambiarPassword: false });
    } catch {
      setMensaje({ tipo: "error", texto: "Error de conexión." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="admin-form" style={{ maxWidth: 420, margin: "0 auto" }}>
      <h2>Cambia tu contraseña</h2>
      <p className="admin-hint-bloque">
        Se te ha asignado una contraseña provisional. Por seguridad, tienes que cambiarla antes de continuar.
      </p>
      <form onSubmit={guardar}>
        <label>
          Contraseña provisional (la que te han dado)
          <input type="password" value={passwordActual} onChange={(e) => setPasswordActual(e.target.value)} required />
        </label>
        <label>
          Contraseña nueva
          <input type="password" value={passwordNueva} onChange={(e) => setPasswordNueva(e.target.value)} required minLength={6} />
        </label>
        <label>
          Repite la contraseña nueva
          <input type="password" value={passwordRepetida} onChange={(e) => setPasswordRepetida(e.target.value)} required minLength={6} />
        </label>
        <button type="submit" disabled={enviando}>{enviando ? "Guardando…" : "Cambiar contraseña"}</button>
        {mensaje && <p className={`admin-msg admin-msg-${mensaje.tipo}`}>{mensaje.texto}</p>}
      </form>
      <button type="button" className="admin-link-btn" onClick={salir} style={{ marginTop: ".8rem" }}>Salir</button>
    </div>
  );
}
