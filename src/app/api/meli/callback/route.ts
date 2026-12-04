import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/supabase-server";
import { exchangeCode, meliMe, saveConnection } from "@/lib/meli";

export const dynamic = "force-dynamic";

// MercadoLibre redirige aquí tras autorizar. Cambia el code por tokens y guarda
// la conexión del vendedor.
export async function GET(req: NextRequest) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const back = new URL("/portal/mercadolibre", site);
  const finish = (url: URL) => {
    const response = NextResponse.redirect(url);
    response.cookies.set("meli_oauth_state", "", { httpOnly: true, secure: new URL(site).protocol === "https:", sameSite: "lax", path: "/api/meli/callback", maxAge: 0 });
    return response;
  };
  try {
    const user = await getCurrentUser();
    if (!user) return finish(new URL("/ingresar", site));

    const url = new URL(req.url);
    const err = url.searchParams.get("error");
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");

    let expected: { state?: string; userId?: string } = {};
    try { expected = JSON.parse(req.cookies.get("meli_oauth_state")?.value || "{}"); } catch {}
    if (!state || !/^[a-f0-9]{64}$/.test(state) || state !== expected.state || user.id !== expected.userId) {
      back.searchParams.set("error", "Estado inválido (state). Iniciá la conexión nuevamente.");
      return finish(back);
    }

    if (err) {
      back.searchParams.set("error", err);
      return finish(back);
    }
    if (!code) {
      back.searchParams.set("error", "Autorización sin código.");
      return finish(back);
    }


    const tokens = await exchangeCode(code);
    const me = await meliMe(tokens.access_token);
    await saveConnection(user.id, tokens, me.nickname);

    back.searchParams.set("ok", "1");
    return finish(back);
  } catch (e) {
    back.searchParams.set(
      "error",
      e instanceof Error ? e.message : "Error al conectar con MercadoLibre."
    );
    return finish(back);
  }
}
