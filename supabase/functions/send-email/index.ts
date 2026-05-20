// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Não autenticado" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();
    if (userErr || !user) return json({ error: "Sessão inválida" }, 401);

    const { to, subject, body } = await req.json();
    if (!to || !subject || !body) {
      return json(
        { error: "Campos to, subject e body são obrigatórios" },
        400,
      );
    }

    const { data: settings, error: setErr } = await supabase
      .from("user_settings")
      .select("email_remetente, senha_app_email")
      .eq("user_id", user.id)
      .single();

    if (
      setErr ||
      !settings?.email_remetente ||
      !settings?.senha_app_email
    ) {
      return json(
        {
          error:
            "Configure o e-mail do Gmail e a senha de aplicativo em Configurações.",
        },
        400,
      );
    }

    const password = String(settings.senha_app_email).replace(/\s+/g, "");

    const client = new SMTPClient({
      connection: {
        hostname: "smtp.gmail.com",
        port: 465,
        tls: true,
        auth: {
          username: settings.email_remetente,
          password,
        },
      },
    });

    await client.send({
      from: settings.email_remetente,
      to,
      subject,
      content: body,
      html: body.replace(/\n/g, "<br>"),
    });

    await client.close();

    return json({ success: true });
  } catch (err: any) {
    console.error("Erro ao enviar e-mail:", err);
    return json(
      { error: err?.message || "Erro ao enviar e-mail." },
      500,
    );
  }
});
