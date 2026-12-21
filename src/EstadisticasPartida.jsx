import { useState } from "react";
import { fmtProm, fmtPct } from "./CuadroJugador.jsx";
import { ladosDe, legsGanadosDe } from "./ladosPartida.js";
import { promedio3Dardos, sumarEstadisticas501, sumarEstadisticasCricket } from "./dardosLogica.js";

// Estadísticas de un partido jugado con el marcador (pedido de Iraitz,
// 2026-12-21: "después de un partido con la herramienta poder ver las
// estadísticas, completas y por leg"). Recibe una `partida` con la forma de
// una PartidaHerramienta del backend (o la partida libre de Marcadores.jsx,
// que tiene la misma forma): cada leg terminado guarda en
// `legs[i].estadisticas` lo de cada jugador por su id (ver registrarVisita
// en MarcadorPartida.jsx), y aquí se suma por lado — y por jugador, si
// algún lado es una pareja.
//
// Algunos datos (mejor visita y media de los 9 primeros dardos en 501) solo
// existen en legs jugados desde el 2026-12-21: en legs anteriores salen
// como "—" o cuentan solo lo que haya.

function sumar(esCricket, entradas) {
  return esCricket ? sumarEstadisticasCricket(...entradas) : sumarEstadisticas501(...entradas);
}

function entradasDe(legs, ids) {
  return legs.flatMap((leg) => ids.map((id) => leg.estadisticas?.[id]));
}

function media9(s) {
  return s.dardos9 ? fmtProm((s.puntos9 / s.dardos9) * 3) : "—";
}

function porcentajeCierre(s) {
  if (!s.intentosCierre) return "—";
  return `${fmtPct(s.cierresConvertidos, s.intentosCierre)} (${s.cierresConvertidos}/${s.intentosCierre})`;
}

function mprDe(s) {
  return fmtProm(s.visitas ? s.marcas / s.visitas : null);
}

// Filas de estadística: [etiqueta, (sumaDeLaColumna) => valor].
const FILAS_501 = [
  ["Media (3 dardos)", (s) => fmtProm(promedio3Dardos(s.puntos, s.dardos))],
  ["Media 9 primeros", media9],
  ["Dardos", (s) => s.dardos || 0],
  ["Puntos", (s) => s.puntos || 0],
  ["Mejor visita", (s) => s.mejorVisita ?? "—"],
  ["100+", (s) => s.visitas100],
  ["140+", (s) => s.visitas140],
  ["180", (s) => s.visitas180],
  ["Cierre más alto", (s) => s.checkoutMax ?? "—"],
  ["% cierre", porcentajeCierre],
];

const FILAS_CRICKET = [
  ["Marcas/visita", mprDe],
  ["Marcas", (s) => s.marcas || 0],
  ["Visitas", (s) => s.visitas || 0],
  ["Mejor visita (marcas)", (s) => s.mejorVisita ?? "—"],
];

// Leg ganado con menos dardos (501) o visitas (cricket) por un lado.
function mejorLeg(esCricket, legs, ladoIdx, ids) {
  let mejor = null;
  for (const leg of legs) {
    if (leg.ladoGanador !== ladoIdx + 1) continue;
    const s = sumar(esCricket, ids.map((id) => leg.estadisticas?.[id]));
    const valor = esCricket ? s.visitas : s.dardos;
    if (valor && (mejor == null || valor < mejor)) mejor = valor;
  }
  if (mejor == null) return "—";
  return esCricket ? `${mejor} visitas` : `${mejor} dardos`;
}

function Tabla({ columnas, filas }) {
  return (
    <div className="estadisticas-partida-scroll">
      <table className="estadisticas-partida-tabla">
        <thead>
          <tr>
            <th />
            {columnas.map((c, i) => (
              <th key={i} className={c.ganador ? "estadisticas-partida-ganador" : ""}>
                {c.titulo}
                {c.ganador && " 🏆"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map(([etiqueta, valores]) => (
            <tr key={etiqueta}>
              <th scope="row">{etiqueta}</th>
              {valores.map((v, i) => (
                <td key={i}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function filasDe(esCricket, columnas, legs) {
  const sumas = columnas.map((c) => sumar(esCricket, entradasDe(legs, c.ids)));
  return (esCricket ? FILAS_CRICKET : FILAS_501).map(([etiqueta, fn]) => [etiqueta, sumas.map(fn)]);
}

export default function EstadisticasPartida({ partida }) {
  const [vista, setVista] = useState("total");
  const esCricket = partida.juego === "cricket";
  const lados = ladosDe(partida);
  const legs = partida.legs || [];
  const legsGanados = legsGanadosDe(partida);
  const legsParaGanar = Math.floor(partida.alMejorDe / 2) + 1;
  const columnasLados = lados.map((l, i) => ({
    titulo: l.etiqueta,
    ids: l.jugadoresId || [],
    ganador: partida.finalizada && legsGanados[i] >= legsParaGanar,
  }));
  // Parejas: además del total del lado, lo de cada integrante por separado.
  const hayParejas = lados.some((l) => (l.jugadoresId || []).length > 1);
  const columnasJugadores = lados.flatMap((l) =>
    (l.jugadoresId || []).map((id, k) => ({ titulo: l.nombres?.[k] || l.etiqueta, ids: [id] }))
  );

  if (legs.length === 0) return <p className="chronicle-status">Todavía no se ha terminado ningún leg.</p>;

  const legVista = vista === "total" ? null : legs[vista];

  return (
    <div className="estadisticas-partida">
      <h3 className="estadisticas-partida-titulo">Estadísticas</h3>
      <div className="live-tournament-toggle estadisticas-partida-pestanas">
        <button type="button" className={vista === "total" ? "active" : ""} onClick={() => setVista("total")}>
          Partido
        </button>
        {legs.map((leg, i) => (
          <button key={i} type="button" className={vista === i ? "active" : ""} onClick={() => setVista(i)}>
            Leg {leg.numero ?? i + 1}
          </button>
        ))}
      </div>

      {legVista == null ? (
        <>
          <Tabla
            columnas={columnasLados}
            filas={[
              ["Legs ganados", legsGanados.map((n) => n ?? 0)],
              ...filasDe(esCricket, columnasLados, legs),
              [esCricket ? "Leg más rápido" : "Mejor leg", columnasLados.map((c, i) => mejorLeg(esCricket, legs, i, c.ids))],
            ]}
          />

          {hayParejas && (
            <>
              <p className="estadisticas-partida-subtitulo">Por jugador</p>
              <Tabla columnas={columnasJugadores} filas={filasDe(esCricket, columnasJugadores, legs)} />
            </>
          )}

          <p className="estadisticas-partida-subtitulo">Leg a leg · {esCricket ? "marcas/visita" : "media"} de cada uno</p>
          <div className="estadisticas-partida-scroll">
            <table className="estadisticas-partida-tabla estadisticas-partida-legs">
              <thead>
                <tr>
                  <th>Leg</th>
                  <th>Gana</th>
                  {columnasLados.map((c, i) => (
                    <th key={i}>{c.titulo}</th>
                  ))}
                  <th>{esCricket ? "Visitas" : "Dardos"}</th>
                  {!esCricket && <th>Cierre</th>}
                </tr>
              </thead>
              <tbody>
                {legs.map((leg, i) => {
                  const ganadorIdx = (leg.ladoGanador || 1) - 1;
                  const sumas = columnasLados.map((c) => sumar(esCricket, c.ids.map((id) => leg.estadisticas?.[id])));
                  const delGanador = sumas[ganadorIdx] || {};
                  return (
                    <tr key={i} className="estadisticas-partida-fila-leg" onClick={() => setVista(i)} title="Ver el detalle de este leg">
                      <th scope="row">{leg.numero ?? i + 1}</th>
                      <td>{lados[ganadorIdx]?.etiqueta ?? "—"}</td>
                      {sumas.map((s, k) => (
                        <td key={k}>{esCricket ? mprDe(s) : fmtProm(promedio3Dardos(s.puntos, s.dardos))}</td>
                      ))}
                      <td>{(esCricket ? delGanador.visitas : delGanador.dardos) || "—"}</td>
                      {!esCricket && <td>{delGanador.checkoutMax ?? "—"}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <p className="estadisticas-partida-subtitulo">
            Leg {legVista.numero ?? vista + 1} · gana {lados[(legVista.ladoGanador || 1) - 1]?.etiqueta ?? "—"}
          </p>
          <Tabla
            columnas={columnasLados.map((c, i) => ({ ...c, ganador: legVista.ladoGanador === i + 1 }))}
            filas={filasDe(esCricket, columnasLados, [legVista])}
          />
          {hayParejas && (
            <>
              <p className="estadisticas-partida-subtitulo">Por jugador</p>
              <Tabla columnas={columnasJugadores} filas={filasDe(esCricket, columnasJugadores, [legVista])} />
            </>
          )}
        </>
      )}
    </div>
  );
}
