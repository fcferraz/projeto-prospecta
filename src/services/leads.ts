import { supabase } from './supabase';
import type { GoogleMapsLead, ScrapeParams } from './apify';

export type ScrapeJob = {
  id: string;
  user_id: string;
  source: string;
  segmento: string;
  localizacao: string;
  quantidade_solicitada: number;
  quantidade_retornada: number;
  status: 'success' | 'error' | 'running';
  error_message: string | null;
  created_at: string;
};

export type Lead = {
  id: string;
  user_id: string;
  scrape_job_id: string | null;
  source: string;
  nome_empresa: string;
  categoria: string | null;
  endereco: string | null;
  cidade: string | null;
  estado: string | null;
  pais: string | null;
  telefone: string | null;
  email: string | null;
  website: string | null;
  avaliacao: number | null;
  num_avaliacoes: number | null;
  google_maps_url: string | null;
  place_id: string | null;
  email_enviado: boolean;
  email_enviado_em: string | null;
  created_at: string;
};

export type LeadFilter = 'all' | 'with_email' | 'without_email' | 'sent' | 'not_sent';

export type ListLeadsParams = {
  search?: string;
  filter?: LeadFilter;
  limit?: number;
  offset?: number;
};

export type ListLeadsResult = {
  leads: Lead[];
  total: number;
};

export async function listLeads(params: ListLeadsParams = {}): Promise<ListLeadsResult> {
  const user_id = await getUserId();
  const { search, filter = 'all', limit = 50, offset = 0 } = params;

  let query = supabase
    .from('leads')
    .select('*', { count: 'exact' })
    .eq('user_id', user_id)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    query = query.or(
      `nome_empresa.ilike.${term},cidade.ilike.${term},categoria.ilike.${term},email.ilike.${term}`,
    );
  }

  if (filter === 'with_email') query = query.not('email', 'is', null);
  if (filter === 'without_email') query = query.is('email', null);
  if (filter === 'sent') query = query.eq('email_enviado', true);
  if (filter === 'not_sent') query = query.eq('email_enviado', false);

  const { data, error, count } = await query;
  if (error) throw error;

  return {
    leads: (data ?? []) as Lead[],
    total: count ?? 0,
  };
}

export async function markLeadEmailSent(leadId: string, sent: boolean): Promise<void> {
  const { error } = await supabase
    .from('leads')
    .update({
      email_enviado: sent,
      email_enviado_em: sent ? new Date().toISOString() : null,
    })
    .eq('id', leadId);
  if (error) throw error;
}

export async function deleteLead(leadId: string): Promise<void> {
  const { error } = await supabase.from('leads').delete().eq('id', leadId);
  if (error) throw error;
}

export type LeadsSummary = {
  total: number;
  comEmail: number;
  comSite: number;
  enviados: number;
};

export async function getLeadsSummary(): Promise<LeadsSummary> {
  const user_id = await getUserId();

  const [totalRes, comEmailRes, comSiteRes, enviadosRes] = await Promise.all([
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('user_id', user_id),
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('user_id', user_id).not('email', 'is', null),
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('user_id', user_id).not('website', 'is', null),
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('user_id', user_id).eq('email_enviado', true),
  ]);

  if (totalRes.error) throw totalRes.error;
  if (comEmailRes.error) throw comEmailRes.error;
  if (comSiteRes.error) throw comSiteRes.error;
  if (enviadosRes.error) throw enviadosRes.error;

  return {
    total: totalRes.count ?? 0,
    comEmail: comEmailRes.count ?? 0,
    comSite: comSiteRes.count ?? 0,
    enviados: enviadosRes.count ?? 0,
  };
}

async function getUserId(): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Usuário não autenticado.');
  return user.id;
}

export async function createScrapeJob(params: ScrapeParams): Promise<ScrapeJob> {
  const user_id = await getUserId();

  const { data, error } = await supabase
    .from('scrape_jobs')
    .insert({
      user_id,
      source: 'google_maps',
      segmento: params.segmento,
      localizacao: params.localizacao,
      quantidade_solicitada: params.quantidade,
      quantidade_retornada: 0,
      status: 'running',
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as ScrapeJob;
}

export async function finalizeScrapeJob(
  jobId: string,
  status: 'success' | 'error',
  quantidadeRetornada: number,
  errorMessage?: string,
): Promise<void> {
  const { error } = await supabase
    .from('scrape_jobs')
    .update({
      status,
      quantidade_retornada: quantidadeRetornada,
      error_message: errorMessage ?? null,
    })
    .eq('id', jobId);

  if (error) throw error;
}

export async function saveLeads(jobId: string, leads: GoogleMapsLead[]): Promise<number> {
  if (leads.length === 0) return 0;

  const user_id = await getUserId();

  const rows = leads.map((lead) => ({
    user_id,
    scrape_job_id: jobId,
    source: lead._source ?? 'google_maps',
    nome_empresa: lead.title,
    categoria: lead.categoryName ?? null,
    endereco: lead.address ?? null,
    cidade: lead.city ?? null,
    estado: lead.state ?? null,
    pais: lead.countryCode ?? null,
    telefone: lead.phone ?? lead.phoneUnformatted ?? null,
    email: lead.emails && lead.emails.length > 0 ? lead.emails[0] : null,
    website: lead.website ?? null,
    avaliacao: lead.totalScore ?? null,
    num_avaliacoes: lead.reviewsCount ?? null,
    google_maps_url: lead.url ?? null,
    place_id: lead.placeId ?? null,
    raw_data: lead as any,
  }));

  // Busca quais place_id já existem para este usuário para evitar duplicatas
  const placeIds = leads.map(l => l.placeId).filter(Boolean) as string[];
  const emailsToCheck = rows.map(r => r.email).filter((e): e is string => !!e);

  let existingPlaceIds = new Set<string>();
  let existingEmails = new Set<string>();

  if (placeIds.length > 0) {
    const { data: existing, error: existingError } = await supabase
      .from('leads')
      .select('place_id')
      .eq('user_id', user_id)
      .in('place_id', placeIds);

    if (existingError) {
      console.error("Erro ao checar duplicatas (place_id):", existingError);
    } else {
      existingPlaceIds = new Set((existing || []).map(r => r.place_id));
    }
  }

  if (emailsToCheck.length > 0) {
    const { data: existing, error: existingError } = await supabase
      .from('leads')
      .select('email')
      .eq('user_id', user_id)
      .in('email', emailsToCheck);

    if (existingError) {
      console.error("Erro ao checar duplicatas (email):", existingError);
    } else {
      existingEmails = new Set((existing || []).map(r => r.email).filter(Boolean));
    }
  }

  const uniqueRowsMap = new Map();
  for (const r of rows) {
    if (r.place_id) {
      if (!existingPlaceIds.has(r.place_id) && !uniqueRowsMap.has(`pid:${r.place_id}`)) {
        uniqueRowsMap.set(`pid:${r.place_id}`, r);
      }
    } else if (r.email) {
      if (!existingEmails.has(r.email) && !uniqueRowsMap.has(`email:${r.email}`)) {
        uniqueRowsMap.set(`email:${r.email}`, r);
      }
    } else {
      uniqueRowsMap.set(Math.random().toString(), r);
    }
  }

  const newRows = Array.from(uniqueRowsMap.values());

  if (newRows.length === 0) return 0;

  const { data, error } = await supabase
    .from('leads')
    .insert(newRows)
    .select('id');

  if (error) {
    console.error("Erro ao inserir leads:", error);
    throw error;
  }
  return data?.length ?? 0;
}
