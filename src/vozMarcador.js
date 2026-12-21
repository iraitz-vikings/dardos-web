import { useEffect, useRef, useState } from "react";
import { resultadoDesdeNumero } from "./dardosLogica.js";

// Voz en el marcador (pedido de Iraitz, 2026-12-21: "¿podríamos ponerle voz
// a la herramienta?" → "las dos cosas"):
// - Locutor: la tablet canta en voz alta la puntuación de cada visita, a
//   quién le toca (y lo que le queda si ya puede cerrar), el bust y el
//   "game shot".
// - Dictado: el jugador dice sus dardos ("triple veinte", "doble 16",
//   "bull", "fuera"…) o, en modo "puntuación total", el total de la visita
//   ("ciento cuarenta"), y se apuntan solos. También "deshacer" y
//   "siguiente".
//
// Las dos cosas usan solo lo que trae el navegador (Web Speech API): nada de
// servicios externos ni de coste. El locutor funciona en casi todos; el
// dictado solo en Chrome/Edge/Android (en Safari/iPhone y Firefox, según la
// versión, no existe o falla) — si no hay soporte, el botón no aparece.
// El dictado entiende cifras en cualquier idioma (Chrome suele devolver
// "triple 20" con dígitos) y, escritos con letras, los números en
// castellano; los multiplicadores en castellano, euskera, francés e inglés.

const LOCALES = { es: "es-ES", eu: "eu-ES", fr: "fr-FR" };
const CLAVE_LOCUTOR = "marcador.locutor";

const sintesis = typeof window !== "undefined" ? window.speechSynthesis : null;
const Reconocimiento = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

// Hasta cuándo ignorar lo que oiga el micrófono: mientras habla el locutor
// (y un poco después) el dictado se oiría a sí mismo ("sesenta" → 60).
let silencioHasta = 0;

function vozPara(lang) {
  const voces = sintesis?.getVoices?.() || [];
  const locale = LOCALES[lang] || LOCALES.es;
  return (
    voces.find((v) => v.lang === locale) ||
    voces.find((v) => v.lang?.toLowerCase().startsWith(lang)) ||
    // Casi ningún dispositivo trae voz en euskera: mejor una voz en
    // castellano que la inglesa por defecto.
    voces.find((v) => v.lang?.toLowerCase().startsWith("es")) ||
    null
  );
}

export const locutorSoportado = !!sintesis;

export function decir(texto, lang) {
  if (!sintesis || !texto) return;
  const u = new SpeechSynthesisUtterance(texto);
  const voz = vozPara(lang);
  if (voz) u.voice = voz;
  u.lang = voz?.lang || LOCALES[lang] || LOCALES.es;
  u.rate = 1.05;
  silencioHasta = Date.now() + 4000;
  u.onend = () => { silencioHasta = Date.now() + 600; };
  sintesis.speak(u);
}

// Locutor activado o no: se recuerda en el dispositivo (localStorage), que
// la tablet del bar no tenga que volver a activarlo en cada partida.
export function useLocutor(lang) {
  const [activo, setActivoInterno] = useState(() => {
    try { return localStorage.getItem(CLAVE_LOCUTOR) === "1"; } catch { return false; }
  });
  const activoRef = useRef(activo);
  activoRef.current = activo;

  // Algunas plataformas cargan las voces tarde; basta con pedirlas una vez.
  useEffect(() => { sintesis?.getVoices?.(); }, []);

  function setActivo(nuevo) {
    setActivoInterno(nuevo);
    try { localStorage.setItem(CLAVE_LOCUTOR, nuevo ? "1" : "0"); } catch { /* sin almacenamiento */ }
    if (!nuevo) sintesis?.cancel();
  }

  return {
    soportado: locutorSoportado,
    activo,
    setActivo,
    // Al activarlo se dice algo en el mismo toque: iOS solo deja hablar
    // tras un gesto del usuario, y así queda desbloqueado para el resto.
    activar(textoPrueba) {
      setActivo(true);
      decir(textoPrueba, lang);
    },
    decir(texto) {
      if (activoRef.current) decir(texto, lang);
    },
  };
}

// --- Interpretar lo dictado ------------------------------------------------

function normalizar(texto) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d)\s*[x×]\s*/g, "$1 ") // "3x20"
    .replace(/\b([tdsTDS])(\d{1,2})\b/g, "$1 $2") // "t20" → "t 20"
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const UNIDADES_ES = {
  cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18,
  diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24,
  veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
};
const DECENAS_ES = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
const CENTENAS_ES = { cien: 100, ciento: 100 };

// Valor de una palabra suelta: una cifra o un número escrito en castellano.
function valorPalabra(p) {
  if (/^\d+$/.test(p)) return Number(p);
  if (p in UNIDADES_ES) return UNIDADES_ES[p];
  if (p in DECENAS_ES) return DECENAS_ES[p];
  if (p in CENTENAS_ES) return CENTENAS_ES[p];
  return null;
}

const MULTIPLICADOR = {
  triple: 3, treble: 3, t: 3, hirukoitza: 3, hirukoitz: 3, hirukoitzean: 3, triplea: 3,
  doble: 2, double: 2, d: 2, bikoitza: 2, bikoitz: 2, bikoitzean: 2, doblea: 2,
  simple: 1, sencillo: 1, single: 1, s: 1, sinplea: 1, sinple: 1,
};
const FALLO = new Set(["fallo", "fuera", "nada", "miss", "kanpo", "kanpoan", "hutsa", "huts", "hutsegitea", "rate", "dehors", "zero"]);
const BULL = new Set(["bull", "bullseye", "diana", "centro", "bul", "bol", "erdia", "centre"]);
const BULL_EXTERIOR = new Set(["exterior", "verde", "outer", "medio", "kanpokoa", "exterieur"]);

// Comandos que valen en cualquier modo.
const DESHACER = new Set(["deshacer", "borrar", "deshaz", "atras", "desegin", "ezabatu", "annuler", "undo"]);
const SIGUIENTE = new Set(["siguiente", "terminar", "hurrengoa", "amaitu", "suivant", "next"]);

export function interpretarComando(texto) {
  const palabras = normalizar(texto).split(" ");
  if (palabras.some((p) => DESHACER.has(p))) return "deshacer";
  if (palabras.some((p) => SIGUIENTE.has(p))) return "siguiente";
  return null;
}

// Uno o varios dardos dichos de una vez ("triple veinte, diecinueve,
// fuera") → lista de resultados con el mismo formato que Diana/TecladoNumeros.
// Lo que no se entienda se ignora; si no se entiende nada, lista vacía.
export function interpretarDardos(texto) {
  const palabras = normalizar(texto).split(" ").filter(Boolean);
  const dardos = [];
  let mult = 1;
  let exterior = false;
  for (const p of palabras) {
    if (p in MULTIPLICADOR) { mult = MULTIPLICADOR[p]; continue; }
    if (BULL_EXTERIOR.has(p)) { exterior = true; continue; }
    if (BULL.has(p)) {
      dardos.push(resultadoDesdeNumero(exterior ? "bull25" : "bull50", 1));
      mult = 1; exterior = false;
      continue;
    }
    if (FALLO.has(p) || p === "cero" || p === "0") {
      dardos.push(resultadoDesdeNumero("fallo", 1));
      mult = 1; exterior = false;
      continue;
    }
    const n = valorPalabra(p);
    if (n === null) continue;
    if (n >= 1 && n <= 20) dardos.push(resultadoDesdeNumero(n, mult));
    else if (n === 25) dardos.push(resultadoDesdeNumero(mult === 2 ? "bull50" : "bull25", 1));
    else if (n === 50) dardos.push(resultadoDesdeNumero("bull50", 1));
    // Chrome a veces junta "triple 20" en "60": un número que solo puede
    // salir de un triple o un doble se toma como tal.
    else if (n <= 40 && n % 2 === 0) dardos.push(resultadoDesdeNumero(n / 2, 2));
    else if (n <= 60 && n % 3 === 0) dardos.push(resultadoDesdeNumero(n / 3, 3));
    mult = 1; exterior = false;
  }
  return dardos.slice(0, 3);
}

// Total de una visita (0–180) dicho con cifras o en castellano ("ciento
// cuarenta y uno"). null si no hay ningún número.
export function interpretarTotal(texto) {
  const palabras = normalizar(texto).split(" ").filter(Boolean);
  if (palabras.some((p) => FALLO.has(p))) return 0;
  let total = null;
  for (const p of palabras) {
    if (p === "y" || p === "eta" || p === "et") continue;
    const n = valorPalabra(p);
    if (n === null) continue;
    total = (total ?? 0) + n;
  }
  return total;
}

// --- Reconocimiento de voz ----------------------------------------------

export const dictadoSoportado = !!Reconocimiento;

// Escucha de forma continua mientras `activo`; cada frase reconocida se pasa
// a `onFrase` (siempre la versión más reciente del callback). Chrome corta
// la escucha tras un rato de silencio: se vuelve a arrancar sola.
export function useDictado({ lang, activo, onFrase }) {
  const onFraseRef = useRef(onFrase);
  onFraseRef.current = onFrase;
  const [escuchando, setEscuchando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!activo || !Reconocimiento) return undefined;
    let parado = false;
    const rec = new Reconocimiento();
    rec.lang = LOCALES[lang] || LOCALES.es;
    rec.continuous = true;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => { setEscuchando(true); setError(""); };
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (!e.results[i].isFinal) continue;
        if (Date.now() < silencioHasta || sintesis?.speaking) continue;
        const frase = e.results[i][0].transcript;
        if (frase.trim()) onFraseRef.current(frase);
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        parado = true;
        setError("permiso");
      }
    };
    rec.onend = () => {
      setEscuchando(false);
      if (!parado) {
        try { rec.start(); } catch { /* ya estaba arrancando */ }
      }
    };
    try { rec.start(); } catch { /* ignorado */ }
    return () => {
      parado = true;
      try { rec.abort(); } catch { /* ignorado */ }
      setEscuchando(false);
    };
  }, [activo, lang]);

  return { soportado: dictadoSoportado, escuchando, error };
}
