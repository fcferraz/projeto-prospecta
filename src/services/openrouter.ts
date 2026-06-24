import { supabase } from './supabase';
import type { GoogleMapsLead } from './apify';

export async function getOpenRouterConfig() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Usuário não autenticado.');

  const { data, error } = await supabase
    .from('user_settings')
    .select('openrouter_api_key, custom_prompt, email_remetente')
    .eq('user_id', user.id)
    .single();

  if (error) {
    throw new Error('Não foi possível carregar as configurações do OpenRouter.');
  }

  if (!data?.openrouter_api_key?.trim()) {
    throw new Error('Chave do OpenRouter não configurada. Acesse Configurações para adicioná-la.');
  }

  return {
    apiKey: data.openrouter_api_key.trim(),
    customPrompt: data.custom_prompt || 'Olá, encontrei sua empresa e gostaria de conversar.',
    remetente: data.email_remetente || ''
  };
}

export async function generatePersonalizedEmail(
  lead: GoogleMapsLead,
  websiteContent: string | null,
  config: { apiKey: string, customPrompt: string }
): Promise<{ subject: string, body: string }> {

  const basePrompt = config.customPrompt
    .replace('{nome_empresa}', lead.title || 'sua empresa')
    .replace('{setor}', lead.categoryName || 'o seu setor')
    .replace('{localizacao}', lead.address || 'sua região')
    .replace('{telefone}', lead.phone || '');

  const systemMessage = [
    'Você é especialista em cold e-mails B2B.',
    'Retorne SOMENTE um JSON válido com duas chaves: "subject" e "body".',
    'O body deve ser texto simples, sem Markdown, com quebras de linha normais.',
    'Use o PROMPT BASE como objetivo e crie um quebra-gelo usando o conteúdo do site.',
    '',
    'PROMPT BASE:',
    basePrompt,
    '',
    'CONTEUDO DO SITE:',
    websiteContent ? websiteContent.slice(0, 1000) : 'Sem conteudo disponivel.',
  ].join('\n');

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.apiKey}`,
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Prospecta App'
    },
    body: JSON.stringify({
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      max_tokens: 800,
      messages: [
        { role: 'system', content: systemMessage },
        { role: 'user', content: `Gere o e-mail para a empresa: ${lead.title} (${lead.categoryName || 'sem categoria'})` }
      ]
    })
  });

  if (!response.ok) {
    const err = await response.text();
    console.error('OpenRouter error:', err);
    throw new Error('Falha ao gerar e-mail com a Inteligência Artificial.');
  }

  const data = await response.json();
  const content: string = data.choices[0].message.content;

  const clean = content
    .trim()
    .replace(/^```json\n?/, '')
    .replace(/^```\n?/, '')
    .replace(/\n?```$/, '')
    .trim();

  try {
    const parsed = JSON.parse(clean);
    return {
      subject: parsed.subject || 'Contato Corporativo',
      body: parsed.body || content
    };
  } catch {
    return {
      subject: 'Contato Corporativo',
      body: content
    };
  }
}
