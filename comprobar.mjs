// Comprueba que cada clave sea de su cuenta y compara lo publicado con el calendario. Solo lee: no publica nada ni muestra las claves.
import { readFileSync } from "node:fs";

const calendario = JSON.parse(readFileSync(new URL("calendario.json", import.meta.url), "utf8"));
const usuarios = new Map(calendario.map((p) => [p.cuenta, p.usuario]));
let fallas = 0;

for (const [cuenta, usuario] of usuarios) {
  const token = process.env[`IG_${cuenta.toUpperCase()}_ACCESS_TOKEN`];
  try {
    if (!token) throw new Error("falta la clave");
    const leer = async (ruta) => {
      const respuesta = await fetch(`https://graph.facebook.com/v27.0/${ruta}`, { headers: { Authorization: `Bearer ${token}` } });
      const cuerpo = await respuesta.json();
      if (!respuesta.ok) throw new Error(cuerpo.error?.message ?? respuesta.status);
      return cuerpo;
    };
    const { data } = await leer("me/assigned_instagram_accounts?fields=id,username");
    const propia = data.find((c) => c.username === usuario);
    if (!propia) throw new Error(`la clave es de ${data.map((c) => `@${c.username}`).join(", ") || "ninguna cuenta"}`);
    const permisos = (await leer("me/permissions")).data.filter((p) => p.status === "granted").map((p) => p.permission);
    if (!permisos.includes("instagram_content_publish")) throw new Error("falta el permiso para publicar");
    console.log(`BIEN  @${usuario}`);
    const { data: posts } = await leer(`${propia.id}/media?fields=caption,media_type,permalink,timestamp,children{id}&limit=5`);
    for (const p of posts) {
      const pieza = calendario.find((c) => c.cuenta === cuenta && c.descripcion.trim() === (p.caption ?? "").trim());
      const partes = p.children?.data.length ?? 1;
      const bien = pieza && partes === pieza.archivos.length;
      console.log(`  ${bien ? "igual al calendario" : "NO COINCIDE"}  ${p.timestamp}  ${pieza?.id ?? "sin pieza"}  ${partes} archivos  ${p.permalink}`);
    }
  } catch (error) {
    fallas++;
    console.error(`MAL   @${usuario}: ${error.message}`);
  }
}
if (fallas) process.exitCode = 1;
