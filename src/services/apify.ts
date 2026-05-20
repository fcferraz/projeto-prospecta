import { supabase } from './supabase';

export type LeadSource = 'google_maps' | 'leads_finder';

export type GoogleMapsLead = {
  title: string;
  categoryName?: string;
  address?: string;
  city?: string;
  state?: string;
  countryCode?: string;
  website?: string;
  phone?: string;
  phoneUnformatted?: string;
  emails?: string[];
  totalScore?: number;
  reviewsCount?: number;
  url?: string;
  placeId?: string;
  _source?: LeadSource;
};

export type ScrapeParams = {
  segmento: string;
  localizacao: string;
  quantidade: number;
  language?: string;
};

const GOOGLE_MAPS_ACTOR_ID = 'compass~crawler-google-places';
const LEADS_FINDER_ACTOR_ID = 'code_crafter~leads-finder';

async function getApifyToken(): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Usuário não autenticado.');

  const { data, error } = await supabase
    .from('user_settings')
    .select('apify_api_key')
    .eq('user_id', user.id)
    .single();

  if (error) {
    throw new Error('Não foi possível carregar suas configurações.');
  }

  const token = data?.apify_api_key?.trim();
  if (!token) {
    throw new Error('Chave da Apify não configurada. Acesse Configurações para adicioná-la.');
  }

  return token;
}

export async function scrapeGoogleMaps(
  params: ScrapeParams,
  maxCount?: number,
): Promise<GoogleMapsLead[]> {
  const token = await getApifyToken();

  const input = {
    searchStringsArray: [params.segmento],
    locationQuery: params.localizacao,
    maxCrawledPlacesPerSearch: maxCount ?? params.quantidade,
    language: params.language || 'pt-BR',
    skipClosedPlaces: true,
    scrapeContacts: true,
  };

  const url = `https://api.apify.com/v2/acts/${GOOGLE_MAPS_ACTOR_ID}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Apify retornou ${response.status}: ${text.slice(0, 200)}`);
  }

  const items = await response.json();
  if (!Array.isArray(items)) return [];
  return (items as GoogleMapsLead[]).map((item) => ({ ...item, _source: 'google_maps' as const }));
}

export async function scrapeLeadsFinder(params: ScrapeParams): Promise<GoogleMapsLead[]> {
  const token = await getApifyToken();

  const input = {
    company_keywords: [params.segmento],
    contact_location: [params.localizacao],
    contact_city: [params.localizacao],
    fetch_count: params.quantidade,
    email_status: ['validated'],
  };

  const url = `https://api.apify.com/v2/acts/${LEADS_FINDER_ACTOR_ID}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}`;

  console.log('[LeadsFinder] Input enviado:', input);

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Apify (Leads Finder) retornou ${response.status}: ${text.slice(0, 300)}`);
  }

  const items = await response.json();
  console.log('[LeadsFinder] Resposta bruta:', items);
  if (!Array.isArray(items)) return [];
  return (items as any[]).map(mapLeadsFinderItem);
}

function mapLeadsFinderItem(item: any): GoogleMapsLead {
  const email: string | undefined = item.email || item.personal_email || undefined;
  const addressParts = [
    item.company_street_address,
    item.company_city,
    item.company_state,
    item.company_country,
  ].filter(Boolean);
  const address = item.company_full_address || (addressParts.length > 0 ? addressParts.join(', ') : undefined);

  return {
    title: item.company_name || item.full_name || '',
    categoryName: item.industry || undefined,
    address,
    city: item.company_city || undefined,
    state: item.company_state || undefined,
    countryCode: item.company_country || undefined,
    website: item.company_website || item.company_domain || undefined,
    phone: item.company_phone || item.mobile_number || undefined,
    emails: email ? [email] : undefined,
    _source: 'leads_finder',
  };
}
