import React, { useState, useEffect } from 'react';
import { Key, Bot, Save, Loader2, Info, Mail } from 'lucide-react';
import { supabase } from '../services/supabase';

export function Settings() {
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [settings, setSettings] = useState({
    apify_api_key: '',
    firecrawl_api_key: '',
    openrouter_api_key: '',
    email_remetente: '',
    senha_app_email: '',
    custom_prompt: 'Olá, me chamo {meu_nome} e falo da {minha_empresa}. Encontrei sua empresa {nome_empresa} e percebi que vocês atuam no setor de {setor}. Gostaria de agendar uma breve reunião para apresentar como podemos ajudar.'
  });

  useEffect(() => {
    async function loadSettings() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from('user_settings')
          .select('*')
          .eq('user_id', user.id)
          .single();

        if (error && error.code !== 'PGRST116') {
          throw error;
        }

        if (data) {
          setSettings({
            apify_api_key: data.apify_api_key || '',
            firecrawl_api_key: data.firecrawl_api_key || '',
            openrouter_api_key: data.openrouter_api_key || '',
            email_remetente: data.email_remetente || '',
            senha_app_email: data.senha_app_email || '',
            custom_prompt: data.custom_prompt || settings.custom_prompt
          });
        }
      } catch (error) {
        console.error('Erro ao carregar configurações:', error);
      } finally {
        setFetching(false);
      }
    }

    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Usuário não autenticado');

      const { error } = await supabase
        .from('user_settings')
        .upsert({
          user_id: user.id,
          apify_api_key: settings.apify_api_key,
          firecrawl_api_key: settings.firecrawl_api_key,
          openrouter_api_key: settings.openrouter_api_key,
          email_remetente: settings.email_remetente,
          senha_app_email: settings.senha_app_email,
          custom_prompt: settings.custom_prompt,
          updated_at: new Date()
        }, { onConflict: 'user_id' });

      if (error) throw error;

      setMessage({ text: 'Configurações salvas com sucesso!', type: 'success' });
    } catch (error: any) {
      setMessage({ text: error.message || 'Erro ao salvar configurações.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="card big-card flex-center" style={{ minHeight: '400px' }}>
        <Loader2 className="spinner" size={24} style={{ color: 'var(--accent-primary)' }} />
        <span style={{ marginLeft: '1rem', color: 'var(--text-muted)' }}>Carregando configurações...</span>
      </div>
    );
  }

  return (
    <div className="settings-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="card big-card">
        <div className="card-header">
          <h3>Configurações do Sistema</h3>
          <p style={{ marginTop: '0.25rem' }}>Gerencie suas chaves de API e prompts de inteligência artificial.</p>
        </div>

        {message && (
          <div className={`alert ${message.type}`} style={{ marginBottom: '1.5rem' }}>
            {message.text}
          </div>
        )}

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          
          {/* Sessão API Keys */}
          <div className="settings-section">
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <Key size={18} className="text-muted" /> Chaves de Integração (APIs)
            </h4>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem' }}>
              <div className="input-group">
                <label>Apify API Key</label>
                <div className="input-wrapper">
                  <input
                    type="password"
                    value={settings.apify_api_key}
                    onChange={(e) => setSettings({...settings, apify_api_key: e.target.value})}
                    placeholder="apify_api_..."
                  />
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Necessário para raspagem de leads no Google Maps e Apify.
                </span>
              </div>

              <div className="input-group">
                <label>Firecrawl API Key</label>
                <div className="input-wrapper">
                  <input
                    type="password"
                    value={settings.firecrawl_api_key}
                    onChange={(e) => setSettings({...settings, firecrawl_api_key: e.target.value})}
                    placeholder="fc-..."
                  />
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Usada para enriquecer leads visitando o site da empresa e extraindo e-mail e dados extras.
                </span>
              </div>

              <div className="input-group">
                <label>OpenRouter API Key</label>
                <div className="input-wrapper">
                  <input
                    type="password"
                    value={settings.openrouter_api_key}
                    onChange={(e) => setSettings({...settings, openrouter_api_key: e.target.value})}
                    placeholder="sk-or-..."
                  />
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Usado para conectar aos modelos Anthropic (principal) e OpenAI (fallback).
                </span>
              </div>
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)' }} />

          {/* Sessão E-mail */}
          <div className="settings-section">
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <Mail size={18} className="text-muted" /> Configurações de Envio (Gmail)
            </h4>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
              <div className="input-group">
                <label>E-mail do Remetente (Gmail)</label>
                <div className="input-wrapper">
                  <input 
                    type="email" 
                    value={settings.email_remetente}
                    onChange={(e) => setSettings({...settings, email_remetente: e.target.value})}
                    placeholder="seu.email@gmail.com"
                  />
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  A conta do Gmail pela qual os e-mails serão enviados.
                </span>
              </div>

              <div className="input-group">
                <label>Senha de Aplicativo</label>
                <div className="input-wrapper">
                  <input 
                    type="password" 
                    value={settings.senha_app_email}
                    onChange={(e) => setSettings({...settings, senha_app_email: e.target.value})}
                    placeholder="xxxx xxxx xxxx xxxx"
                  />
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Senha de App gerada nas configurações de segurança da sua conta Google.
                </span>
              </div>
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)' }} />

          {/* Sessão Prompt */}
          <div className="settings-section">
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <Bot size={18} className="text-muted" /> Prompt Base de Abordagem (Cold E-mail)
            </h4>
            
            <div className="input-group">
              <label>Corpo da Mensagem (Prompt)</label>
              <textarea 
                value={settings.custom_prompt}
                onChange={(e) => setSettings({...settings, custom_prompt: e.target.value})}
                rows={5}
                style={{ resize: 'vertical' }}
              />
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem', display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                <Info size={14} style={{ marginTop: '0.1rem', flexShrink: 0 }} />
                <p>
                  A IA usará este texto base para personalizar as abordagens. Você pode usar variáveis dinâmicas que serão substituídas com os dados do lead: <br/>
                  <strong>{`{nome_empresa}`}</strong>, <strong>{`{setor}`}</strong>, <strong>{`{localizacao}`}</strong>, <strong>{`{telefone}`}</strong>.
                </p>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
            <button type="submit" className="btn-primary" style={{ width: 'auto' }} disabled={loading}>
              {loading ? (
                <span className="flex-center"><Loader2 className="spinner" size={18} /> Salvando...</span>
              ) : (
                <span className="flex-center"><Save size={18} /> Salvar Configurações</span>
              )}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
