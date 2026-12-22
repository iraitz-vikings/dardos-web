import { useEffect, useState } from "react";
import { API_URL } from "./config.js";


export default function AdminMaquinas({ token, salir }) {
  const [maquinas, setMaquinas] = useState([]);
  const [nombre, setNombre] = useState("");
  const [creando, setCreando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [editandoId, setEditandoId] = useState(null);
  const [nombreEditado, setNombreEditado] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cargar = () => {
    fetch(`${API_URL}/api/maquinas`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setMaquinas)
      .catch(() => {});
  };

  useEffect(() => {
    cargar();
  }, []);

  async function crear(e) {
    e.preventDefault();
    if (!nombre.trim()) return;
    setCreando(true);
    setMensaje(null);
    try {
      const res = await fetch(`${API_URL}/api/maquinas`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-token": token },
        body: JSON.stringify({ nombre: nombre.trim() }),
      });
      if (res.status === 401) {
        setMensaje({ tipo: "error", texto: "Contraseña incorrecta. Vuelve a entrar." });
        salir();
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMensaje({ tipo: "error", texto: data.error || "No se pudo crear la máquina." });
        return;
      }
      setNombre("");
      cargar();
    } catch {
      setMensaje({ tipo: "error", texto: "Error de conexión." });
    } finally {
      setCreando(false);
    }
  }

  function empezarEdicion(m) {
    setMensaje(null);
    setEditandoId(m.id);
    setNombreEditado(m.nombre);
  }

  async function guardarNombre(e) {
    e.preventDefault();
    const nuevo = nombreEditado.trim();
    if (!nuevo) return;
    setGuardando(true);
    setMensaje(null);
    try {
      const res = await fetch(`${API_URL}/api/maquinas/${editandoId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-admin-token": token },
        body: JSON.stringify({ nombre: nuevo }),
      });
      if (res.status === 401) {
        setMensaje({ tipo: "error", texto: "Contraseña incorrecta. Vuelve a entrar." });
        salir();
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setMensaje({ tipo: "error", texto: data.error || "No se pudo guardar el nombre." });
        return;
      }
      setEditandoId(null);
      cargar();
    } catch {
      setMensaje({ tipo: "error", texto: "Error de conexión." });
    } finally {
      setGuardando(false);
    }
  }

  async function borrar(id) {
    if (!confirm("¿Borrar esta máquina?")) return;
    setMensaje(null);
    const res = await fetch(`${API_URL}/api/maquinas/${id}`, { method: "DELETE", headers: { "x-admin-token": token } });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setMensaje({ tipo: "error", texto: data.error || "No se pudo borrar la máquina." });
      return;
    }
    cargar();
  }

  return (
    <section className="admin-form">
      <h2>Máquinas del club</h2>
      <form onSubmit={crear} className="admin-inline-form">
        <label>
          Nombre de la máquina
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Máquina 1" />
        </label>
        <button type="submit" disabled={creando || !nombre.trim()}>Añadir</button>
      </form>
      {mensaje && <p className={`admin-msg admin-msg-${mensaje.tipo}`}>{mensaje.texto}</p>}

      {maquinas.length === 0 && <p className="chronicle-status">Todavía no hay máquinas dadas de alta.</p>}
      <ul>
        {maquinas.map((m) => (
          <li key={m.id} className="admin-list-item">
            {editandoId === m.id ? (
              <form onSubmit={guardarNombre} className="admin-inline-form" style={{ flex: 1, flexWrap: "wrap" }}>
                <input
                  value={nombreEditado}
                  onChange={(e) => setNombreEditado(e.target.value)}
                  aria-label="Nombre de la máquina"
                  autoFocus
                  style={{ flex: "1 1 10rem", minWidth: 0 }}
                />
                <button type="submit" disabled={guardando || !nombreEditado.trim()}>{guardando ? "Guardando…" : "Guardar"}</button>
                <button type="button" disabled={guardando} onClick={() => setEditandoId(null)}>Cancelar</button>
              </form>
            ) : (
              <>
                <span>{m.nombre}</span>
                <div style={{ display: "flex", gap: ".5rem" }}>
                  <button className="admin-link-btn" disabled={guardando} onClick={() => empezarEdicion(m)}>Editar</button>
                  <button className="admin-link-btn" onClick={() => borrar(m.id)}>Borrar</button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
