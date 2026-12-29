// Publica las piezas de calendario.json cuya hora ya llegó, con la API oficial de Instagram.
// Uso: node publicar.mjs            simulacro: muestra qué saldría
//      node publicar.mjs --publicar  publica de verdad
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const API = "https://graph.facebook.com/v27.0";
const REAL = process.argv.includes("--publicar");
const CONFIG = JSON.parse(readFileSync(new URL("config.json", import.meta.url), "utf8"));
const BASE = CONFIG.mediaBaseUrl;
const TOKENS = {
  autos: process.env.IG_AUTOS_ACCESS_TOKEN,
  finanzas: process.env.IG_FINANZAS_ACCESS_TOKEN,
  emprendimiento: process.env.IG_EMPRENDIMIENTO_ACCESS_TOKEN,
  cafe: process.env.IG_CAFE_ACCESS_TOKEN,
};
const ESTADO = new URL("publicados.json", import.meta.url);

const calendario = JSON.parse(readFileSync(new URL("calendario.json", import.meta.url), "utf8"));
const publicados = existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, "utf8")) : {};
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(metodo, ruta, token, datos = {}) {
  const parametros = new URLSearchParams(datos);
  const url = metodo === "GET" ? `${API}/${ruta}?${parametros}` : `${API}/${ruta}`;
  const respuesta = await fetch(url, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}` },
    ...(metodo === "POST" && { body: parametros }),
  });
  const cuerpo = await respuesta.json();
  if (!respuesta.ok) throw new Error(`${metodo} ${ruta}: ${cuerpo.error?.message ?? respuesta.status}`);
  return cuerpo;
}

async function esperarListo(contenedor, token) {
  for (let intento = 0; intento < 40; intento++) {
    const { status_code: estado } = await api("GET", contenedor, token, { fields: "status_code" });
    if (estado === "FINISHED") return;
    if (estado === "ERROR" || estado === "EXPIRED") throw new Error(`Instagram rechazó el archivo (${estado})`);
    await esperar(15_000);
  }
  throw new Error("Instagram tardó demasiado en procesar el archivo");
}

async function publicar(pieza, token) {
  // Con el inicio de sesión unificado, /me no es la cuenta: hay que buscar su id por nombre de usuario.
  const { data: cuentas } = await api("GET", "me/assigned_instagram_accounts", token, { fields: "id,username" });
  const cuenta = cuentas.find((c) => c.username === pieza.usuario);
  if (!cuenta) {
    const vistas = cuentas.map((c) => `@${c.username}`).join(", ") || "ninguna cuenta";
    throw new Error(`el token da acceso a ${vistas}, no a @${pieza.usuario}`);
  }
  // Si una corrida anterior publicó pero no llegó a guardar el estado, no se repite.
  const { data } = await api("GET", `${cuenta.id}/media`, token, { fields: "id,caption", limit: "50" });
  const repetida = data.find((m) => m.caption?.trim() === pieza.descripcion);
  if (repetida) return repetida.id;

  const comun = { caption: pieza.descripcion, ...(pieza.etiquetaIA && { is_ai_generated: "true" }) };
  const urls = pieza.archivos.map((a) => `${BASE}/${a}`);
  let contenedor;
  if (pieza.tipo === "reel") {
    contenedor = await api("POST", `${cuenta.id}/media`, token, { ...comun, media_type: "REELS", video_url: urls[0], share_to_feed: "true" });
  } else {
    const hijos = [];
    for (const url of urls) {
      const hijo = await api("POST", `${cuenta.id}/media`, token, { image_url: url, is_carousel_item: "true" });
      await esperarListo(hijo.id, token);
      hijos.push(hijo.id);
    }
    contenedor = await api("POST", `${cuenta.id}/media`, token, { ...comun, media_type: "CAROUSEL", children: hijos.join(",") });
  }
  await esperarListo(contenedor.id, token);
  return (await api("POST", `${cuenta.id}/media_publish`, token, { creation_id: contenedor.id })).id;
}

const ahora = process.env.AHORA ? new Date(process.env.AHORA) : new Date();
if (REAL && process.env.AHORA) throw new Error("AHORA solo sirve para el simulacro");
if (REAL && !CONFIG.activo) {
  console.log("El publicador está apagado (config.json, activo: false)");
  process.exit(0);
}
// GitHub puede demorar horas una corrida: fuera de 9:00 a 23:00 (Argentina, UTC-3) no sale nada.
const horaArgentina = (ahora.getUTCHours() + 21) % 24;
if (horaArgentina < 9 || horaArgentina >= 23) {
  console.log("Fuera de horario: se publica de 9:00 a 23:00");
  process.exit(0);
}
let fallas = 0;
const cuentasUsadas = new Set();
// Un post por día y por cuenta: si hubo atraso, lo pendiente sigue al día siguiente.
const dia = (fecha) => new Date(new Date(fecha) - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
for (const { id, cuenta } of calendario) {
  const salio = publicados[id]?.fecha;
  if (salio && dia(salio) === dia(ahora)) cuentasUsadas.add(cuenta);
}

for (const pieza of calendario) {
  if (publicados[pieza.id] || new Date(pieza.sale) > ahora) continue;
  // En espera: frena también lo que sigue en esa cuenta, para respetar el orden.
  if (pieza.enEspera) {
    if (!cuentasUsadas.has(pieza.cuenta)) console.log(`EN ESPERA ${pieza.id}`);
    cuentasUsadas.add(pieza.cuenta);
    continue;
  }
  if (pieza.vence && new Date(pieza.vence) <= ahora) {
    console.log(`VENCIDA  ${pieza.id}: no se publica, el dato quedó viejo`);
    continue;
  }
  if (cuentasUsadas.has(pieza.cuenta)) continue;
  cuentasUsadas.add(pieza.cuenta);
  if (!REAL) {
    console.log(`SALDRÍA  ${pieza.id} en @${pieza.usuario}`);
    continue;
  }
  const token = TOKENS[pieza.cuenta];
  if (!token) {
    console.log(`SIN CLAVE ${pieza.id}: @${pieza.usuario} todavía no está conectada`);
    continue;
  }
  try {
    const id = await publicar(pieza, token);
    publicados[pieza.id] = { id, fecha: new Date().toISOString() };
    writeFileSync(ESTADO, JSON.stringify(publicados, null, 2) + "\n");
    console.log(`PUBLICADA ${pieza.id}`);
  } catch (error) {
    fallas++;
    console.error(`FALLÓ    ${pieza.id}: ${error.message}`);
  }
}
if (fallas) process.exitCode = 1;
