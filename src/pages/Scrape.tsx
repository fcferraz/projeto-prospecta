import React, { useState } from 'react';
import { Search, MapPin, Briefcase, Hash, Loader2, Globe, Phone, Mail, Star, ExternalLink, Info, Send, Check } from 'lucide-react';
import { scrapeGoogleMaps, scrapeLeadsFinder, type GoogleMapsLead } from '../services/apify';
import { createScrapeJob, finalizeScrapeJob, saveLeads, type ScrapeJob } from '../services/leads';
import { getFirecrawlToken, extractEmailWithFirecrawl, scrapeWebsiteContent } from '../services/firecrawl';
import { getOpenRouterConfig, generatePersonalizedEmail } from '../services/openrouter';
import { sendEmailViaGmail } from '../services/email';

export function Scrape() {
  const [segmento, setSegmento] = useState('');
  const [localizacao, setLocalizacao] = useState('');
  const [quantidade, setQuantidade] = useState(20);
  const [loading, setLoading] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [fallbackActive, setFallbackActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fallbackError, setFallbackError] = useState<string | null>(null);
  const [leads, setLeads] = useState<GoogleMapsLead[]>([]);
  const [lastSearch, setLastSearch] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [fallbackCount, setFallbackCount] = useState<number>(0);

  // Email Modal State
  const [selectedLeadForEmail, setSelectedLeadForEmail] = useState<GoogleMapsLead | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [generatingEmail, setGeneratingEmail] = useState(false);
  const [emailData, setEmailData] = useState<{subject: string, body: string, remetente: string, loadingText: string}>({
    subject: '', body: '', remetente: '', loadingText: ''
  });
  const [sendingGmail, setSendingGmail] = useState(false);
  const [gmailSent, setGmailSent] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);

  const handleSendViaGmail = async () => {
    if (!selectedLeadForEmail?.emails?.[0]) return;
    setSendingGmail(true);
    setGmailError(null);
    setGmailSent(false);
    try {
      await sendEmailViaGmail({
        to: selectedLeadForEmail.emails[0],
        subject: emailData.subject,
        body: emailData.body,
      });
      setGmailSent(true);
    } catch (err: any) {
      setGmailError(err?.message || 'Erro ao enviar e-mail pelo Gmail.');
    } finally {
      setSendingGmail(false);
    }
  };

  const handleOpenEmailModal = async (lead: GoogleMapsLead) => {
    setSelectedLeadForEmail(lead);
    setEmailModalOpen(true);
    setGeneratingEmail(true);
    setGmailSent(false);
    setGmailError(null);
    setEmailData({ subject: '', body: '', remetente: '', loadingText: '1/2 Analisando o site da empresa...' });

    try {
      const orConfig = await getOpenRouterConfig();
      setEmailData(prev => ({ ...prev, remetente: orConfig.remetente }));

      let websiteContent: string | null = null;
      if (lead.website) {
        try {
          const fcToken = await getFirecrawlToken();
          websiteContent = await scrapeWebsiteContent(lead.website, fcToken);
        } catch (err) {
          console.warn("Aviso: Firecrawl token ausente ou falha ao raspar site.", err);
        }
      }

      setEmailData(prev => ({ ...prev, loadingText: '2/2 Escrevendo o e-mail personalizado...' }));

      const emailResult = await generatePersonalizedEmail(lead, websiteContent, orConfig);

      setEmailData(prev => ({
        ...prev,
        subject: emailResult.subject,
        body: emailResult.body
      }));

    } catch (err: any) {
      alert(err.message || "Erro ao gerar e-mail.");
      setEmailModalOpen(false);
    } finally {
      setGeneratingEmail(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFallbackError(null);
    setLoading(true);
    setEnriching(false);
    setFallbackActive(false);
    setFallbackCount(0);
    setLeads([]);
    setSavedCount(null);

    const params = {
      segmento: segmento.trim(),
      localizacao: localizacao.trim(),
      quantidade,
    };

    let job: ScrapeJob;
    try {
      job = await createScrapeJob(params);
    } catch (err: any) {
      setError(`Erro ao registrar a raspagem: ${err.message}`);
      setLoading(false);
      return;
    }

    try {
      // Over-fetch no Google Maps: pede mais lugares do que o usuário pediu,
      // porque o filtro por e-mail (mesmo com Firecrawl) reduz a lista final.
      // Mantemos um teto absoluto pra evitar custo desnecessário.
      const OVER_FETCH_FACTOR = 4;
      const OVER_FETCH_CAP = 100;
      const initialFetch = Math.min(params.quantidade * OVER_FETCH_FACTOR, OVER_FETCH_CAP);
      console.log(`[GoogleMaps] Pedindo ${initialFetch} lugares para entregar ${params.quantidade} com e-mail.`);

      const results = await scrapeGoogleMaps(params, initialFetch);
      console.log(`[GoogleMaps] Retornou ${results.length} lugares brutos.`);

      // Enriquecimento com Firecrawl (somente em quem não tem e-mail mas tem site)
      let fcToken: string | null = null;
      try {
        fcToken = await getFirecrawlToken();
      } catch (e) {
        console.warn('Firecrawl token não configurado. Pulando enriquecimento.');
      }

      if (fcToken) {
        const toEnrich = results.filter(r =>
          (!r.emails || r.emails.length === 0) && r.website
        );

        if (toEnrich.length > 0) {
          setEnriching(true);
          const enrichPromises = toEnrich.map(async (lead) => {
            const email = await extractEmailWithFirecrawl(lead.website!, fcToken as string);
            if (email) {
              lead.emails = [email];
            }
          });

          await Promise.allSettled(enrichPromises);
          setEnriching(false);
        }
      }

      // Filtra apenas empresas que efetivamente possuem um e-mail válido
      // e corta no quantidade pedida (caso o over-fetch tenha trazido demais).
      const withEmail: GoogleMapsLead[] = results.filter(r => r.emails && r.emails.length > 0);
      const finalLeads: GoogleMapsLead[] = withEmail.slice(0, params.quantidade);
      console.log(`[Pipeline] ${withEmail.length} com e-mail após Firecrawl; usando ${finalLeads.length} do Google Maps.`);

      // Fallback: se mesmo com over-fetch o Google Maps não trouxe e-mails suficientes,
      // aciona o ator code_crafter/leads-finder para completar a diferença.
      const missing = params.quantidade - finalLeads.length;
      if (missing > 0) {
        setFallbackActive(true);
        console.log(`[Fallback] Faltam ${missing} leads. Acionando code_crafter/leads-finder...`);
        try {
          // Pede com margem (2x) porque dedupe contra o que veio do Maps pode descartar alguns.
          const fallbackFetch = Math.max(missing * 2, missing + 2);
          const extras = await scrapeLeadsFinder({ ...params, quantidade: fallbackFetch });
          console.log(`[Fallback] Leads Finder retornou ${extras.length} itens brutos.`, extras);

          const seenEmails = new Set(
            finalLeads.map(l => l.emails?.[0]?.toLowerCase()).filter(Boolean) as string[]
          );
          const usable: GoogleMapsLead[] = [];
          for (const extra of extras) {
            const email = extra.emails?.[0]?.toLowerCase();
            if (!email || seenEmails.has(email)) continue;
            seenEmails.add(email);
            usable.push(extra);
            if (usable.length >= missing) break;
          }
          finalLeads.push(...usable);
          setFallbackCount(usable.length);

          if (extras.length === 0) {
            setFallbackError('Fallback (Leads Finder) não retornou nenhum resultado para esta busca.');
          } else if (usable.length === 0) {
            setFallbackError(`Fallback retornou ${extras.length} itens, mas nenhum com e-mail novo aproveitável.`);
          }
        } catch (fallbackErr: any) {
          const msg = fallbackErr?.message || String(fallbackErr);
          console.error('[Fallback] Leads Finder falhou:', msg);
          setFallbackError(`Fallback (Leads Finder) falhou: ${msg}`);
        } finally {
          setFallbackActive(false);
        }
      }

      // Se ainda assim ficou abaixo do pedido, sinaliza pro usuário.
      if (finalLeads.length < params.quantidade) {
        setFallbackError((prev) => {
          const base = `Só conseguimos ${finalLeads.length} leads com e-mail dos ${params.quantidade} pedidos para "${params.segmento}" em "${params.localizacao}".`;
          return prev ? `${base} ${prev}` : base;
        });
      }

      setLeads([...finalLeads]);
      setLastSearch(`${params.segmento} em ${params.localizacao}`);

      const inserted = await saveLeads(job.id, finalLeads);
      await finalizeScrapeJob(job.id, 'success', finalLeads.length);
      setSavedCount(inserted);
    } catch (err: any) {
      setError(err.message || 'Erro ao executar a raspagem.');
      try {
        await finalizeScrapeJob(job.id, 'error', 0, err.message);
      } catch {
        // ignora — já temos um erro principal pra mostrar
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="scrape-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Nova Raspagem — Google Maps</h3>
            <p style={{ marginTop: '0.25rem', fontSize: '0.875rem' }}>
              Encontre empresas de um segmento específico em uma região usando o ator <strong>compass/crawler-google-places</strong> da Apify.
            </p>
          </div>
        </div>

        {error && (
          <div className="alert error" style={{ marginBottom: '1.5rem' }}>
            {error}
          </div>
        )}

        {fallbackError && (
          <div className="alert" style={{ marginBottom: '1.5rem', backgroundColor: '#FEF3C7', color: '#92400E', padding: '0.75rem 1rem', borderRadius: '0.5rem', border: '1px solid #FCD34D' }}>
            <strong>Aviso:</strong> {fallbackError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="scrape-form">
          <div className="scrape-grid">
            <div className="input-group">
              <label>Segmento / Tipo de Empresa</label>
              <div className="input-wrapper">
                <Briefcase size={18} className="input-icon" />
                <input
                  type="text"
                  value={segmento}
                  onChange={(e) => setSegmento(e.target.value)}
                  placeholder="Ex.: Clínicas odontológicas"
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="input-group">
              <label>Região / Localização</label>
              <div className="input-wrapper">
                <MapPin size={18} className="input-icon" />
                <input
                  type="text"
                  value={localizacao}
                  onChange={(e) => setLocalizacao(e.target.value)}
                  placeholder="Ex.: São Paulo, Brasil"
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="input-group">
              <label>Quantidade de Leads</label>
              <div className="input-wrapper">
                <Hash size={18} className="input-icon" />
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={quantidade}
                  onChange={(e) => setQuantidade(Number(e.target.value))}
                  required
                  disabled={loading}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
            <button type="submit" className="btn-primary" style={{ width: 'auto' }} disabled={loading || !segmento || !localizacao}>
              {loading ? (
                <span className="flex-center">
                  <Loader2 className="spinner" size={18} />{' '}
                  {fallbackActive ? 'Buscando fallback...' : enriching ? 'Enriquecendo...' : 'Raspando...'}
                </span>
              ) : (
                <span className="flex-center"><Search size={18} /> Iniciar Raspagem</span>
              )}
            </button>
          </div>
        </form>
      </div>

      {loading && (
        <div className="card flex-center" style={{ padding: '3rem', flexDirection: 'column', gap: '1rem' }}>
          <Loader2 className="spinner" size={32} style={{ color: 'var(--accent-primary)' }} />
          <div style={{ textAlign: 'center' }}>
            <p style={{ color: 'var(--text-main)', fontWeight: 500 }}>
              {fallbackActive
                ? 'Completando lista via Leads Finder (code_crafter)...'
                : enriching
                  ? 'Buscando e-mails nos sites usando Firecrawl...'
                  : 'Buscando empresas no Google Maps...'}
            </p>
            <p style={{ fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Isso pode levar de 30 segundos a alguns minutos dependendo do volume.
            </p>
          </div>
        </div>
      )}

      {!loading && leads.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Resultados ({leads.length})</h3>
              {lastSearch && (
                <p style={{ marginTop: '0.25rem', fontSize: '0.875rem' }}>
                  Busca: <strong>{lastSearch}</strong>
                  {savedCount !== null && (
                    <> — <span style={{ color: '#059669', fontWeight: 500 }}>{savedCount} novo(s) salvo(s)</span> ({leads.length - savedCount} já existiam)</>
                  )}
                  {fallbackCount > 0 && (
                    <> — <span style={{ color: 'var(--accent-primary)', fontWeight: 500 }}>{fallbackCount} via fallback (Leads Finder)</span></>
                  )}
                </p>
              )}
            </div>
          </div>

          <div className="leads-table-wrapper">
            <table className="leads-table">
              <thead>
                <tr>
                  <th>Empresa</th>
                  <th>Categoria</th>
                  <th>Endereço</th>
                  <th>Telefone</th>
                  <th>E-mail</th>
                  <th>Site</th>
                  <th>Avaliação</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead, idx) => (
                  <tr key={lead.placeId || idx}>
                    <td><strong>{lead.title}</strong></td>
                    <td>{lead.categoryName || '—'}</td>
                    <td>{lead.address || '—'}</td>
                    <td>
                      {lead.phone ? (
                        <span className="cell-with-icon"><Phone size={14} /> {lead.phone}</span>
                      ) : '—'}
                    </td>
                    <td>
                      {lead.emails && lead.emails.length > 0 ? (
                        <span className="cell-with-icon"><Mail size={14} /> {lead.emails[0]}</span>
                      ) : '—'}
                    </td>
                    <td>
                      {lead.website ? (
                        <a href={lead.website} target="_blank" rel="noopener noreferrer" className="cell-link">
                          <Globe size={14} /> Site
                        </a>
                      ) : '—'}
                    </td>
                    <td>
                      {lead.totalScore ? (
                        <span className="cell-with-icon">
                          <Star size={14} style={{ color: '#F59E0B' }} /> {lead.totalScore.toFixed(1)}
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                            ({lead.reviewsCount || 0})
                          </span>
                        </span>
                      ) : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        {lead.url && (
                          <a href={lead.url} target="_blank" rel="noopener noreferrer" className="cell-link" title="Ver no Maps">
                            <ExternalLink size={14} />
                          </a>
                        )}
                        {lead.emails && lead.emails.length > 0 && (
                          <button 
                            onClick={() => handleOpenEmailModal(lead)}
                            className="btn-primary"
                            style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', width: 'auto', display: 'flex', gap: '0.25rem', alignItems: 'center' }}
                            title="Gerar E-mail Personalizado"
                          >
                            <Mail size={12} /> Enviar e-mail
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && leads.length === 0 && lastSearch && !error && (
        <div className="card flex-center" style={{ padding: '2rem', flexDirection: 'column', gap: '0.75rem' }}>
          <Info size={24} style={{ color: 'var(--text-muted)' }} />
          <p>Nenhum resultado encontrado para <strong>{lastSearch}</strong>.</p>
        </div>
      )}

      {/* Email Modal */}
      {emailModalOpen && selectedLeadForEmail && (
        <div className="modal-overlay" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
          backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="card big-card" style={{ width: '90%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button 
              onClick={() => setEmailModalOpen(false)}
              style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.5rem' }}
            >
              &times;
            </button>
            <h3 style={{ marginBottom: '1.5rem' }}>Enviar E-mail</h3>

            {generatingEmail ? (
              <div className="flex-center" style={{ flexDirection: 'column', gap: '1rem', padding: '3rem 0' }}>
                <Loader2 className="spinner" size={32} style={{ color: 'var(--accent-primary)' }} />
                <p style={{ color: 'var(--text-main)', fontWeight: 500 }}>{emailData.loadingText}</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="input-group">
                  <label>De (Seu E-mail)</label>
                  <input type="text" value={emailData.remetente} readOnly className="input-wrapper" style={{ opacity: 0.7 }} />
                </div>
                <div className="input-group">
                  <label>Para</label>
                  <input type="text" value={selectedLeadForEmail.emails?.[0] || ''} readOnly className="input-wrapper" style={{ opacity: 0.7 }} />
                </div>
                <div className="input-group">
                  <label>Assunto</label>
                  <input 
                    type="text" 
                    value={emailData.subject} 
                    onChange={e => setEmailData({...emailData, subject: e.target.value})}
                    className="input-wrapper" 
                  />
                </div>
                <div className="input-group">
                  <label>Mensagem</label>
                  <textarea 
                    value={emailData.body}
                    onChange={e => setEmailData({...emailData, body: e.target.value})}
                    rows={10}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-main)', resize: 'vertical' }}
                  />
                </div>

                {gmailError && (
                  <div className="alert error" style={{ marginTop: '0.5rem' }}>
                    {gmailError}
                  </div>
                )}
                {gmailSent && (
                  <div className="alert" style={{ marginTop: '0.5rem', backgroundColor: '#D1FAE5', color: '#065F46', padding: '0.75rem 1rem', borderRadius: '0.5rem', border: '1px solid #6EE7B7', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Check size={16} /> E-mail enviado com sucesso para {selectedLeadForEmail.emails?.[0]}.
                  </div>
                )}

                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', marginTop: '1rem', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(`Assunto: ${emailData.subject}\n\n${emailData.body}`);
                      alert('E-mail copiado para a área de transferência!');
                    }}
                    className="btn-secondary"
                    style={{ width: 'auto' }}
                    disabled={sendingGmail}
                  >
                    Copiar
                  </button>
                  <a
                    href={`mailto:${selectedLeadForEmail.emails?.[0] || ''}?subject=${encodeURIComponent(emailData.subject)}&body=${encodeURIComponent(emailData.body)}`}
                    className="btn-secondary"
                    style={{ width: 'auto', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: sendingGmail ? 'none' : 'auto', opacity: sendingGmail ? 0.6 : 1 }}
                  >
                    Abrir no E-mail
                  </a>
                  <button
                    onClick={handleSendViaGmail}
                    disabled={sendingGmail || gmailSent || !emailData.subject || !emailData.body}
                    className="btn-primary"
                    style={{ width: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                  >
                    {sendingGmail ? (
                      <><Loader2 className="spinner" size={16} /> Enviando...</>
                    ) : gmailSent ? (
                      <><Check size={16} /> Enviado</>
                    ) : (
                      <><Send size={16} /> Enviar Gmail</>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
