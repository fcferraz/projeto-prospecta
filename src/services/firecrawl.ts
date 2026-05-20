import { supabase } from './supabase';

export async function getFirecrawlToken(): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Usuário não autenticado.');

  const { data, error } = await supabase
    .from('user_settings')
    .select('firecrawl_api_key')
    .eq('user_id', user.id)
    .single();

  if (error) {
    throw new Error('Não foi possível carregar suas configurações do Firecrawl.');
  }

  const token = data?.firecrawl_api_key?.trim();
  if (!token) {
    throw new Error('Chave do Firecrawl não configurada. Acesse Configurações para adicioná-la.');
  }

  return token;
}

export async function extractEmailWithFirecrawl(url: string, token: string): Promise<string | null> {
  try {
    const response = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        url,
        formats: ['markdown']
      })
    });

    if (!response.ok) {
      console.error(`Firecrawl error for ${url}:`, await response.text());
      return null;
    }

    const data = await response.json();
    if (data.success && data.data && data.data.markdown) {
      const markdown = data.data.markdown;
      const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
      const matches = markdown.match(emailRegex);
      
      if (matches) {
        // Filtra imagens ou e-mails falsos comuns
        const validEmails = matches.filter((email: string) => {
          const lower = email.toLowerCase();
          return !lower.includes('sentry') && 
                 !lower.includes('example') &&
                 !lower.endsWith('.png') &&
                 !lower.endsWith('.jpg') &&
                 !lower.endsWith('.jpeg') &&
                 !lower.endsWith('.webp') &&
                 !lower.endsWith('.gif');
        });
        
        if (validEmails.length > 0) {
          return validEmails[0].toLowerCase();
        }
      }
    }
    return null;
  } catch (error) {
    console.error(`Error scraping ${url} with Firecrawl:`, error);
    return null;
  }
}

export async function scrapeWebsiteContent(url: string, token: string): Promise<string | null> {
  try {
    const response = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        url,
        formats: ['markdown']
      })
    });

    if (!response.ok) {
      console.error(`Firecrawl error for ${url}:`, await response.text());
      return null;
    }

    const data = await response.json();
    if (data.success && data.data && data.data.markdown) {
      // Retorna até 3000 caracteres do conteúdo para economizar tokens na IA, 
      // priorizando o início que geralmente tem a proposta de valor.
      return data.data.markdown.slice(0, 3000);
    }
    return null;
  } catch (error) {
    console.error(`Error scraping ${url} content with Firecrawl:`, error);
    return null;
  }
}
