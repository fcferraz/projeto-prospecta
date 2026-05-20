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
  
  // Substituir variáveis base
  let basePrompt = config.customPrompt
    .replace('{nome_empresa}', lead.title || 'sua empresa')
    .replace('{setor}', lead.categoryName || 'o seu setor')
    .replace('{localizacao}', lead.address || 'sua região')
    .replace('{telefone}', lead.phone || '');

  const systemMessage = `
Você é um especialista em cold e-mails B2B e prospecção.
Sua tarefa é escrever um e-mail curto, direto e hiper-personalizado para uma empresa.

INSTRUÇÕES OBRIGATÓRIAS:
1. Retorne a resposta exclusivamente em formato JSON com duas chaves: "subject" (o assunto do e-mail, seja criativo e focado no problema) e "body" (o corpo do e-mail).
2. O corpo do e-mail NÃO deve conter Markdown, deve ser um texto simples, com quebras de linha normais (\\n).
3. Utilize a mensagem "PROMPT BASE" abaixo como o objetivo e a chamada para ação do seu e-mail.
4. Crie um "quebra-gelo" (icebreaker) genial de 1 ou 2 frases no INÍCIO do e-mail, utilizando os dados extraídos do site do cliente (CONTEÚDO DO SITE). Prove que você realmente entrou no site deles e estudou o que eles fazem.
5. Se não houver conteúdo do site, crie um e-mail elogiando o segmento deles na região.

PROMPT BASE (Mantenha o tom e o objetivo desta mensagem):
"""
${basePrompt}
"""

CONTEÚDO DO SITE DA EMPRESA:
"""
${websiteContent ? websiteContent : "Nenhum conteúdo adicional encontrado. Baseie-se apenas no nome e setor."}
"""
`;

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`,
        'HTTP-Referer': window.location.origin,
        'X-Title': 'Prospecta App'
      },
      body: JSON.stringify({
        // Array com os modelos solicitados pelo usuário para roteamento automático de fallback
        models: ["anthropic/claude-4.6-sonnet", "anthropic/claude-3.5-sonnet", "openai/gpt-4o"],
        response_format: { type: "json_object" },
        messages: [
          { role: 'system', content: systemMessage },
          { role: 'user', content: `Gere o e-mail para a empresa: ${lead.title} (${lead.categoryName || 'Sem categoria'})` }
        ]
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('OpenRouter error:', err);
      throw new Error('Falha ao gerar e-mail com a Inteligência Artificial.');
    }

    const data = await response.json();
    const content = data.choices[0].message.content;
    
    // Remove possíveis marcações de bloco de código markdown que a IA possa retornar
    let cleanContent = content.trim();
    if (cleanContent.startsWith('```json')) {
      cleanContent = cleanContent.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
    } else if (cleanContent.startsWith('```')) {
      cleanContent = cleanContent.replace(/^```\n?/, '').replace(/\n?```$/, '').trim();
    }

    const parsed = JSON.parse(cleanContent);

    return {
      subject: parsed.subject || 'Contato Corporativo',
      body: parsed.body || content
    };

  } catch (err: any) {
    console.error('Email Generation Error:', err);
    throw new Error(err.message || 'Erro inesperado na geração do e-mail.');
  }
}
