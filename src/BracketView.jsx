import { createContext, useContext, useEffect, useRef, useState } from "react";
import useResaltadoReciente from "./useResaltadoReciente.js";
import { esPartidoEnDirecto, tieneEstadisticas } from "./DirectoPartida.jsx";
import useTemporizadorPartido from "./useTemporizadorPartido.js";

// Contexto para poder abrir el perfil de un jugador al pulsar su nombre en el
// cuadrante, sin tener que pasar el handler por cada componente intermedio
// (BracketRama, BracketMirror, Caja, final). Vale null cuando no aplica (p.ej.
// visitante sin identificar, o en el panel de admin donde la caja ya es
// clicable para editar). value = { onVerPerfil(jugadorId), jugadoresDeEtiqueta(etiqueta) }.
const PerfilCuadranteContext = createContext(null);

// Muestra el nombre de un lado de un enfrentamiento. Si el contexto de perfil
// está activo y la etiqueta corresponde a participantes conocidos, cada
// nombre es clicable y abre su perfil; si no, es texto plano.
function NombreCuadrante({ etiqueta, textoPorDefecto }) {
  const ctx = useContext(PerfilCuadranteContext);
  const jugadores = ctx && etiqueta ? ctx.jugadoresDeEtiqueta(etiqueta) : null;
  if (!jugadores || jugadores.length === 0) {
    return <>{etiqueta || textoPorDefecto}</>;
  }
  return (
    <>
      {jugadores.map((j, i) => (
        <span key={j.id}>
          {i > 0 && " / "}
          <button
            type="button"
            className="bracket-nombre-perfil"
            onClick={(e) => { e.stopPropagation(); ctx.onVerPerfil(j.id); }}
          >
            {j.nombre}
          </button>
        </span>
      ))}
    </>
  );
}

// Ancho/alto pensados para nombres de pareja largos ("Nombre Apellido /
// Nombre Apellido"): cada lado puede ocupar hasta dos líneas (ver
// .bracket-box-jugador en styles.css) en vez de cortarse con "…".
const BOX_W = 240;
const BOX_H = 74;
const ROUND_GAP = 56;
const UNIT = 90;
const PAD = 16;
const TITLE_H = 30;
const COL_W = BOX_W + ROUND_GAP;

const ZOOM_MIN = 0.3;
const ZOOM_MAX = 1;
const ZOOM_PASO = 0.1;
const ALTURA_MAX_VENTANA = 0.72; // fracción del alto visible de la ventana que puede ocupar el cuadrante

// Calcula automáticamente el zoom que hace caber el cuadrante entero (ancho y
// alto) dentro del contenedor visible, para que un cuadrante grande se vea
// entero de un vistazo en vez de tener que hacer scroll para verlo completo.
// El usuario puede acercar/alejar manualmente después con los botones — en
// ese momento se deja de reajustar solo hasta que pulse "Ajustar" otra vez.
function useZoomAjustado(ancho, alto) {
  const contenedorRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [ajustando, setAjustando] = useState(true);

  useEffect(() => {
    if (!ajustando) return;
    function ajustar() {
      if (!contenedorRef.current || !ancho || !alto) return;
      const anchoDisponible = contenedorRef.current.clientWidth || ancho;
      const altoDisponible = window.innerHeight * ALTURA_MAX_VENTANA;
      const escala = Math.min(ZOOM_MAX, anchoDisponible / ancho, altoDisponible / alto);
      setZoom(Math.max(ZOOM_MIN, escala));
    }
    ajustar();
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, [ancho, alto, ajustando]);

  return {
    contenedorRef,
    zoom,
    acercar: () => { setAjustando(false); setZoom((z) => Math.min(ZOOM_MAX, +(z + ZOOM_PASO).toFixed(2))); },
    alejar: () => { setAjustando(false); setZoom((z) => Math.max(ZOOM_MIN, +(z - ZOOM_PASO).toFixed(2))); },
    ajustar: () => setAjustando(true),
  };
}

function ZoomControles({ zoom, onAcercar, onAlejar, onAjustar }) {
  return (
    <div className="bracket-zoom-controles">
      <button type="button" onClick={onAlejar} disabled={zoom <= ZOOM_MIN} aria-label="Alejar">−</button>
      <span className="bracket-zoom-nivel">{Math.round(zoom * 100)}%</span>
      <button type="button" onClick={onAcercar} disabled={zoom >= ZOOM_MAX} aria-label="Acercar">+</button>
      <button type="button" onClick={onAjustar} className="bracket-zoom-ajustar">Ajustar</button>
    </div>
  );
}

const RAMA_ETIQUETA = { ganadores: "Cuadro de ganadores", perdedores: "Cuadro de perdedores" };

// Calcula la posición (x, y) de cada partido dentro de una rama, usando los enlaces
// "siguientePartidoGanadorId" ya generados para saber qué caja alimenta a cuál.
// `signo` decide hacia qué lado crece la rama: +1 hacia la derecha (ganadores),
// -1 hacia la izquierda (perdedores) — así ambas ramas pueden compartir un mismo
// origen (columna 0, el sorteo inicial) en el layout combinado de BracketMirror.
function calcularLayout(partidos, signo = 1, lado = "ganadores") {
  const porRonda = {};
  for (const p of partidos) {
    if (!porRonda[p.ronda]) porRonda[p.ronda] = [];
    porRonda[p.ronda].push(p);
  }
  const rondas = Object.keys(porRonda).map(Number).sort((a, b) => a - b);
  for (const r of rondas) porRonda[r].sort((a, b) => a.posicion - b.posicion);

  const yPorId = {};
  const posiciones = [];
  const anteriores = [];

  rondas.forEach((ronda, colIndex) => {
    const matches = porRonda[ronda];
    const columna = signo > 0 ? colIndex : -(colIndex + 1);
    matches.forEach((p, i) => {
      let y;
      if (colIndex === 0) {
        y = i * UNIT + UNIT / 2;
      } else {
        const padres = anteriores.filter((q) => q.siguientePartidoGanadorId === p.id);
        if (padres.length > 0) {
          y = padres.reduce((s, q) => s + yPorId[q.id], 0) / padres.length;
        } else {
          y = i * UNIT + UNIT / 2;
        }
      }
      yPorId[p.id] = y;
      posiciones.push({ x: columna * COL_W, y, ronda, lado, partido: p });
    });
    anteriores.push(...matches);
  });

  return posiciones;
}

function coincide(nombre, busqueda) {
  return !!nombre && !!busqueda && nombre.toLowerCase().includes(busqueda.toLowerCase());
}

// Un mismo nombre aparece en la caja de cada ronda que ha ido jugando (va
// "arrastrándose" de ronda en ronda mientras avanza). Para que la búsqueda no
// resalte todas esas apariciones a la vez, esto calcula la ronda más
// avanzada en la que aparece cada nombre exacto — la Gran Final cuenta
// siempre como la más avanzada de todas, sea cual sea su número de ronda.
function construirUltimaAparicion(partidos) {
  const mapa = {};
  for (const p of partidos) {
    const orden = p.rama === "final" ? Infinity : p.ronda;
    for (const nombre of [p.jugador1, p.jugador2]) {
      if (!nombre) continue;
      if (mapa[nombre] === undefined || orden > mapa[nombre]) mapa[nombre] = orden;
    }
  }
  return mapa;
}

function esUltimaAparicion(nombre, partido, ultimaAparicion) {
  if (!nombre) return false;
  const orden = partido.rama === "final" ? Infinity : partido.ronda;
  return ultimaAparicion[nombre] === orden;
}

// `onClick`, si se pasa, hace la caja clicable (usado en el panel de admin
// para abrir la ventanita de edición del enfrentamiento); en las vistas
// públicas se omite y la caja se queda de solo lectura, como siempre.
// `bloqueado` marca un enfrentamiento cuya ronda anterior todavía no ha
// terminado, con un candado en la caja a modo de aviso.
function Caja({ x, y, partido, busqueda, ultimaAparicion, onClick: onClickAdmin, onVerDirecto, bloqueado, temporizadorActivo, temporizadorMinutos }) {
  const decidido = !!partido.ganador;
  // Vistas públicas: si el partido se está jugando con la herramienta, la
  // caja lleva "EN DIRECTO" y abre el marcador en directo (DirectoPartida.jsx).
  const enDirecto = !onClickAdmin && !!onVerDirecto && esPartidoEnDirecto(partido);
  // Ya terminado con la herramienta: la caja abre sus estadísticas (misma
  // ventanita, ver DirectoPartida.jsx).
  const conEstadisticas = !onClickAdmin && !!onVerDirecto && tieneEstadisticas(partido);
  const onClick = onClickAdmin || (enDirecto || conEstadisticas ? onVerDirecto : undefined);
  const reciente = useResaltadoReciente(partido.enCurso, partido.actualizadoEn);
  // Temporizador de partidos (ver TorneoClub.temporizadorActivo/Minutos):
  // parpadea en el mismo tono que "en curso" al quedar <=1 min, y en rojo al
  // agotarse — ver useTemporizadorPartido.js y styles.css. Solo se pasa
  // temporizadorActivo/temporizadorMinutos desde el admin (AdminTorneosClub.jsx);
  // en las vistas públicas no se pasan y aquí simplemente no hace nada.
  const temporizador = useTemporizadorPartido(partido, temporizadorActivo, temporizadorMinutos);
  const coincideJ1 = coincide(partido.jugador1, busqueda) && esUltimaAparicion(partido.jugador1, partido, ultimaAparicion);
  const coincideJ2 = coincide(partido.jugador2, busqueda) && esUltimaAparicion(partido.jugador2, partido, ultimaAparicion);
  const encontrado = coincideJ1 || coincideJ2;
  return (
    <foreignObject x={x} y={y - BOX_H / 2} width={BOX_W} height={BOX_H}>
      <div
        className={`bracket-box ${decidido ? "bracket-box-decidido" : ""} ${partido.enCurso ? "bracket-box-en-curso" : ""} ${reciente ? "bracket-box-reciente" : ""} ${
          temporizador?.estado === "urgente" ? "bracket-box-temporizador-urgente" : ""
        } ${temporizador?.estado === "agotado" ? "bracket-box-temporizador-agotado" : ""} ${encontrado ? "bracket-box-encontrado" : ""} ${onClick ? "bracket-box-clickable" : ""} ${bloqueado ? "bracket-box-bloqueado" : ""}`}
        onClick={onClick ? () => onClick(partido) : undefined}
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(partido); } } : undefined}
      >
        <div className="bracket-box-ronda">
          {enDirecto && <span className="directo-etiqueta"><span className="directo-punto" aria-hidden="true" /> EN DIRECTO · </span>}
          {conEstadisticas && <span title="Ver estadísticas">📊 </span>}
          {bloqueado && "🔒 "}
          {partido.ronda}{partido.maquina ? ` · ${partido.maquina}` : ""}
        </div>
        <div className={`bracket-box-jugador ${partido.ganador && partido.ganador === partido.jugador1 ? "bracket-box-ganador" : ""} ${coincideJ1 ? "bracket-box-jugador-encontrado" : ""}`}>
          <NombreCuadrante etiqueta={partido.jugador1} textoPorDefecto={partido.ganador ? "BYE" : "?"} />
        </div>
        <div className={`bracket-box-jugador ${partido.ganador && partido.ganador === partido.jugador2 ? "bracket-box-ganador" : ""} ${coincideJ2 ? "bracket-box-jugador-encontrado" : ""}`}>
          <NombreCuadrante etiqueta={partido.jugador2} textoPorDefecto={partido.ganador ? "BYE" : "?"} />
        </div>
      </div>
    </foreignObject>
  );
}

// Línea de conexión entre un partido y el siguiente que alimenta (su
// "siguientePartidoGanadorId"). `origen`/`destino` deben venir ya con las
// mismas coordenadas finales que se le pasan a <Caja> (x = borde izquierdo,
// y = centro vertical), para que la línea encaje exactamente con las cajas.
// Funciona en cualquier dirección: si el destino queda a la izquierda del
// origen (rama de perdedores, que crece hacia la izquierda) sale por el
// borde izquierdo de la caja en vez del derecho, que es lo que pasaba antes
// siempre que la rama solo crecía hacia la derecha.
function Linea({ origen, destino, activa }) {
  const haciaIzquierda = destino.x < origen.x;
  const x1 = haciaIzquierda ? origen.x : origen.x + BOX_W;
  const x2 = haciaIzquierda ? destino.x + BOX_W : destino.x;
  const y1 = origen.y;
  const y2 = destino.y;
  const midX = (x1 + x2) / 2;
  return (
    <polyline
      className={`bracket-linea ${activa ? "bracket-linea-activa" : ""}`}
      points={`${x1},${y1} ${midX},${y1} ${midX},${y2} ${x2},${y2}`}
      fill="none"
    />
  );
}

function BracketRama({ titulo, partidos, busqueda, ultimaAparicion, onClickPartido, onVerDirecto, partidosBloqueados, temporizadorActivo, temporizadorMinutos }) {
  const posiciones = calcularLayout(partidos, 1, "ganadores");
  if (posiciones.length === 0) return null;
  const idPosicion = Object.fromEntries(posiciones.map((p) => [p.partido.id, p]));
  const alturaTotal = Math.max(...posiciones.map((p) => p.y)) + UNIT / 2 + PAD * 2;
  const anchoTotal = Math.max(...posiciones.map((p) => p.x + BOX_W)) + PAD * 2;
  const { contenedorRef, zoom, acercar, alejar, ajustar } = useZoomAjustado(anchoTotal, alturaTotal);

  return (
    <div className="bracket-rama-visual">
      <div className="bracket-rama-header">
        <p className="bracket-rama-titulo">{titulo}</p>
        <ZoomControles zoom={zoom} onAcercar={acercar} onAlejar={alejar} onAjustar={ajustar} />
      </div>
      <div className="bracket-scroll" ref={contenedorRef}>
        <div style={{ width: anchoTotal * zoom, height: alturaTotal * zoom }}>
          <svg
            width={anchoTotal}
            height={alturaTotal}
            className="bracket-svg"
            style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }}
          >
            {posiciones.map(({ x, y, partido }) => {
              if (!partido.siguientePartidoGanadorId) return null;
              const destino = idPosicion[partido.siguientePartidoGanadorId];
              if (!destino) return null;
              return (
                <Linea
                  key={partido.id}
                  origen={{ x: x + PAD, y: y + PAD }}
                  destino={{ x: destino.x + PAD, y: destino.y + PAD }}
                  activa={!!partido.ganador}
                />
              );
            })}
            {posiciones.map(({ x, y, partido }) => (
              <Caja
                key={partido.id}
                x={x + PAD}
                y={y + PAD}
                partido={partido}
                busqueda={busqueda}
                ultimaAparicion={ultimaAparicion}
                onClick={onClickPartido}
                onVerDirecto={onVerDirecto}
                bloqueado={partidosBloqueados?.has(partido.id)}
                temporizadorActivo={temporizadorActivo}
                temporizadorMinutos={temporizadorMinutos}
              />
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}

// Vista combinada de ganadores + perdedores en un único lienzo, partiendo de
// una columna central compartida (la ronda 1 de ganadores, el sorteo inicial):
// el cuadro de ganadores crece hacia la derecha y el de perdedores hacia la
// izquierda, como un cuadro doble "en espejo".
function BracketMirror({ ganadores, perdedores, busqueda, ultimaAparicion, onClickPartido, onVerDirecto, partidosBloqueados, temporizadorActivo, temporizadorMinutos }) {
  const posGanadores = calcularLayout(ganadores, 1, "ganadores");
  const posPerdedoresRaw = calcularLayout(perdedores, -1, "perdedores");
  if (posGanadores.length === 0 && posPerdedoresRaw.length === 0) return null;

  // Centra verticalmente el cuadro de perdedores a la altura de la ronda 2 de
  // ganadores (o de la ronda 1 si ganadores no llega a tener una segunda),
  // en vez de dejarlo siempre arrancando arriba del todo como el de
  // ganadores — así no queda descolgado hacia arriba cuando tiene menos
  // partidos por ronda que el cuadro de ganadores.
  let posPerdedores = posPerdedoresRaw;
  if (posPerdedoresRaw.length > 0 && posGanadores.length > 0) {
    const segundaRondaGanadores = posGanadores.filter((p) => p.x === COL_W);
    const referencia = segundaRondaGanadores.length > 0 ? segundaRondaGanadores : posGanadores.filter((p) => p.x === 0);
    const objetivoY = referencia.reduce((s, p) => s + p.y, 0) / referencia.length;
    const centroPerdedores = (Math.min(...posPerdedoresRaw.map((p) => p.y)) + Math.max(...posPerdedoresRaw.map((p) => p.y))) / 2;
    const offsetY = objetivoY - centroPerdedores;
    posPerdedores = posPerdedoresRaw.map((p) => ({ ...p, y: p.y + offsetY }));
  }

  const todas = [...posPerdedores, ...posGanadores];
  const minX = Math.min(...todas.map((p) => p.x));
  const minY = Math.min(...todas.map((p) => p.y));
  const posiciones = todas.map((p) => ({ ...p, x: p.x - minX, y: p.y - minY }));
  const idPosicion = Object.fromEntries(posiciones.map((p) => [p.partido.id, p]));

  const anchoTotal = Math.max(...posiciones.map((p) => p.x + BOX_W)) + PAD * 2;
  const alturaTotal = Math.max(...posiciones.map((p) => p.y)) + UNIT / 2 + PAD * 2 + TITLE_H;

  function rangoLado(lado) {
    const items = posiciones.filter((p) => p.lado === lado);
    if (items.length === 0) return null;
    return {
      x1: Math.min(...items.map((p) => p.x)) + PAD,
      x2: Math.max(...items.map((p) => p.x + BOX_W)) + PAD,
    };
  }
  const rangoGanadores = rangoLado("ganadores");
  const rangoPerdedores = rangoLado("perdedores");
  const { contenedorRef, zoom, acercar, alejar, ajustar } = useZoomAjustado(anchoTotal, alturaTotal);

  return (
    <div className="bracket-rama-visual">
      <div className="bracket-rama-header">
        <span />
        <ZoomControles zoom={zoom} onAcercar={acercar} onAlejar={alejar} onAjustar={ajustar} />
      </div>
      <div className="bracket-scroll" ref={contenedorRef}>
        <div style={{ width: anchoTotal * zoom, height: alturaTotal * zoom }}>
          <svg
            width={anchoTotal}
            height={alturaTotal}
            className="bracket-svg"
            style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }}
          >
            {rangoPerdedores && (
              <foreignObject x={rangoPerdedores.x1} y={0} width={rangoPerdedores.x2 - rangoPerdedores.x1} height={TITLE_H}>
                <p className="bracket-rama-titulo" style={{ textAlign: "center", margin: 0 }}>{RAMA_ETIQUETA.perdedores}</p>
              </foreignObject>
            )}
            {rangoGanadores && (
              <foreignObject x={rangoGanadores.x1} y={0} width={rangoGanadores.x2 - rangoGanadores.x1} height={TITLE_H}>
                <p className="bracket-rama-titulo" style={{ textAlign: "center", margin: 0 }}>{RAMA_ETIQUETA.ganadores}</p>
              </foreignObject>
            )}
            {posiciones.map(({ x, y, partido }) => {
              if (!partido.siguientePartidoGanadorId) return null;
              const destino = idPosicion[partido.siguientePartidoGanadorId];
              if (!destino) return null;
              return (
                <Linea
                  key={partido.id}
                  origen={{ x: x + PAD, y: y + PAD + TITLE_H }}
                  destino={{ x: destino.x + PAD, y: destino.y + PAD + TITLE_H }}
                  activa={!!partido.ganador}
                />
              );
            })}
            {posiciones.map(({ x, y, partido }) => (
              <Caja
                key={partido.id}
                x={x + PAD}
                y={y + PAD + TITLE_H}
                partido={partido}
                busqueda={busqueda}
                ultimaAparicion={ultimaAparicion}
                onClick={onClickPartido}
                onVerDirecto={onVerDirecto}
                bloqueado={partidosBloqueados?.has(partido.id)}
                temporizadorActivo={temporizadorActivo}
                temporizadorMinutos={temporizadorMinutos}
              />
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}

// `onClickPartido`, si se pasa, hace clicable cada enfrentamiento del
// cuadrante (cajas del cuadro y la gran final) — lo usa el panel de admin
// para abrir la ventanita de edición al clicar; las vistas públicas no lo
// pasan y el cuadrante se queda de solo lectura. `partidosBloqueados` es un
// Set opcional de ids de partidos cuya ronda anterior no ha terminado, para
// marcarlos con un candado.
export default function BracketView({ cuadrante, busqueda, onClickPartido, onVerDirecto, onVerPerfil, partidosBloqueados, temporizadorActivo, temporizadorMinutos }) {
  const ganadores = cuadrante.partidos.filter((p) => p.rama === "ganadores");
  const perdedores = cuadrante.partidos.filter((p) => p.rama === "perdedores");
  const finales = cuadrante.partidos.filter((p) => p.rama === "final").sort((a, b) => a.posicion - b.posicion);
  const ultimaAparicion = construirUltimaAparicion(cuadrante.partidos);

  // Perfil al pulsar un nombre: solo si nos han pasado onVerPerfil (visitante
  // identificado). Resuelve la etiqueta de un lado a sus jugadores usando los
  // participantes del cuadrante (cada uno con su jugador1/jugador2).
  const perfilCtx = onVerPerfil
    ? {
        onVerPerfil,
        jugadoresDeEtiqueta: (etiqueta) => {
          const p = (cuadrante.participantes || []).find((x) => x.etiqueta === etiqueta);
          if (!p) return null;
          return [p.jugador1, p.jugador2].filter((j) => j && j.id);
        },
      }
    : null;

  return (
    <PerfilCuadranteContext.Provider value={perfilCtx}>
    <div className="bracket-visual">
      {perdedores.length > 0 ? (
        <BracketMirror
          ganadores={ganadores}
          perdedores={perdedores}
          busqueda={busqueda}
          ultimaAparicion={ultimaAparicion}
          onClickPartido={onClickPartido}
          onVerDirecto={onVerDirecto}
          partidosBloqueados={partidosBloqueados}
          temporizadorActivo={temporizadorActivo}
          temporizadorMinutos={temporizadorMinutos}
        />
      ) : (
        <BracketRama
          titulo={RAMA_ETIQUETA.ganadores}
          partidos={ganadores}
          busqueda={busqueda}
          ultimaAparicion={ultimaAparicion}
          onClickPartido={onClickPartido}
          onVerDirecto={onVerDirecto}
          partidosBloqueados={partidosBloqueados}
          temporizadorActivo={temporizadorActivo}
          temporizadorMinutos={temporizadorMinutos}
        />
      )}
      {finales.length > 0 && (
        <div className="bracket-rama-visual">
          <p className="bracket-rama-titulo">Gran final</p>
          {finales.map((final, i) => {
            const coincideJ1 = coincide(final.jugador1, busqueda) && esUltimaAparicion(final.jugador1, final, ultimaAparicion);
            const coincideJ2 = coincide(final.jugador2, busqueda) && esUltimaAparicion(final.jugador2, final, ultimaAparicion);
            const bloqueado = partidosBloqueados?.has(final.id);
            const enDirecto = !onClickPartido && !!onVerDirecto && esPartidoEnDirecto(final);
            const conEstadisticas = !onClickPartido && !!onVerDirecto && tieneEstadisticas(final);
            const onClickFinal = onClickPartido || (enDirecto || conEstadisticas ? onVerDirecto : null);
            return (
              <div
                key={final.id}
                className={`bracket-final-box ${coincideJ1 || coincideJ2 ? "bracket-box-encontrado" : ""} ${onClickFinal ? "bracket-final-box-clickable" : ""} ${bloqueado ? "bracket-box-bloqueado" : ""}`}
                onClick={onClickFinal ? () => onClickFinal(final) : undefined}
                role={onClickFinal ? "button" : undefined}
                tabIndex={onClickFinal ? 0 : undefined}
                onKeyDown={onClickFinal ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClickFinal(final); } } : undefined}
              >
                {enDirecto && <span className="directo-etiqueta"><span className="directo-punto" aria-hidden="true" /> EN DIRECTO</span>}
                {conEstadisticas && <span className="bracket-final-desempate">📊 Ver estadísticas</span>}
                {i === 1 && <span className="bracket-final-desempate">Partido decisivo</span>}
                {bloqueado && <span className="bracket-final-desempate">🔒</span>}
                <span className={final.ganador && final.ganador === final.jugador1 ? "bracket-box-ganador" : ""}>
                  <NombreCuadrante etiqueta={final.jugador1} textoPorDefecto="?" />
                </span>
                <span className="bracket-vs">vs</span>
                <span className={final.ganador && final.ganador === final.jugador2 ? "bracket-box-ganador" : ""}>
                  <NombreCuadrante etiqueta={final.jugador2} textoPorDefecto="?" />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
    </PerfilCuadranteContext.Provider>
  );
}
