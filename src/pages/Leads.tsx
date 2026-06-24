import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Mail,
  Globe,
  Phone,
  Star,
  Search,
  ExternalLink,
  Trash2,
  Send,
  CheckCircle2,
  Loader2,
  MapPin,
  Inbox,
  RefreshCw,
  Download,
  Sparkles,
  Copy,
  X,
  Check,
} from 'lucide-react';
import {
  listLeads,
  markLeadEmailSent,
  deleteLead,
  getLeadsSummary,
  type Lead,
  type LeadFilter,
  type LeadsSummary,
} from '../services/leads';
import { getFirecrawlToken, scrapeWebsiteContent } from '../services/firecrawl';
import { getOpenRouterConfig, generatePersonalizedEmail } from '../services/openrouter';

const PAGE_SIZE = 25;

const FILTER_LABELS: Record<LeadFilter, string> = {
  all: 'Todos',
  with_email: 'Com e-mail',
  without_email: 'Sem e-mail',
  sent: 'E-mail enviado',
  not_sent: 'Não enviados',
};

// ── Modal de e-mail gerado ────────────────────────────────────
type EmailModal = {
  lead: Lead;
  subject: string;
  body: string;
};

function EmailPreviewModal({
  modal,
  onClose,
  onMarkSent,
}: {
  modal: EmailModal;
  onClose: () => void;
  onMarkSent: (lead: Lead) => void;
}) {
  const [copiedSubject, setCopiedSubject] = useState(false);
  const [copiedBody, setCopiedBody] = useState(false);
  const [marked, setMarked] = useState(false);

  async function copy(text: string, which: 'subject' | 'body') {
    await navigator.clipboard.writeText(text);
    if (which === 'subject') {
      setCopiedSubject(true);
      setTimeout(() => setCopiedSubject(false), 2000);
    } else {
      setCopiedBody(true);
      setTimeout(() => setCopiedBody(false), 2000);
    }
  }

  async function handleMarkSent() {
    onMarkSent(modal.lead);
    setMarked(true);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div>
            <h3 style={{ marginBottom: '0.2rem' }}>E-mail gerado por IA</h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Para: <strong>{modal.lead.nome_empresa}</strong>
              {modal.lead.email && <> — {modal.lead.email}</>}
            </p>
          </div>
          <button className="modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Assunto */}
        <div className="modal-field">
          <div className="modal-field-header">
            <label>Assunto</label>
            <button className="copy-btn" onClick={() => copy(modal.subject, 'subject')}>
              {copiedSubject ? <Check size={13} /> : <Copy size={13} />}
              {copiedSubject ? 'Copiado!' : 'Copiar'}
            </button>
          </div>
          <div className="modal-field-value">{modal.subject}</div>
        </div>

        {/* Corpo */}
        <div className="modal-field">
          <div className="modal-field-header">
            <label>Corpo do e-mail</label>
            <button className="copy-btn" onClick={() => copy(modal.body, 'body')}>
              {copiedBody ? <Check size={13} /> : <Copy size={13} />}
              {copiedBody ? 'Copiado!' : 'Copiar'}
            </button>
          </div>
          <div className="modal-field-value modal-body-value">
            {modal.body.split('\n').map((line, i) => (
              <span key={i}>{line}<br /></span>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer">
          {modal.lead.email && (
            <a
              href={`mailto:${modal.lead.email}?subject=${encodeURIComponent(modal.subject)}&body=${encodeURIComponent(modal.body)}`}
              className="btn btn-secondary btn-sm"
            >
              <Mail size={14} /> Abrir no e-mail
            </a>
          )}
          <button
            className={`btn btn-sm ${marked ? 'btn-secondary' : 'btn-primary'}`}
            onClick={handleMarkSent}
            disabled={marked}
          >
            {marked ? <><Check size={14} /> Marcado como enviado</> : <><CheckCircle2 size={14} /> Marcar como enviado</>}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Componente principal ──────────────────────────────────────
export function Leads() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [filter, setFilter] = useState<LeadFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<LeadsSummary | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [emailModal, setEmailModal] = useState<EmailModal | null>(null);

  const fetchSummary = useCallback(() => {
    getLeadsSummary()
      .then(setSummary)
      .catch(() => {});
  }, []);

  const fetchLeads = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const { leads, total } = await listLeads({
          search,
          filter,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        });
        setLeads(leads);
        setTotal(total);
      } catch (e: any) {
        setError(e.message || 'Erro ao carregar leads.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [search, filter, page],
  );

  useEffect(() => { fetchLeads(); }, [fetchLeads]);
  useEffect(() => { fetchSummary(); }, [fetchSummary]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(0);
    setSearch(searchInput);
  };

  const handleFilterChange = (next: LeadFilter) => {
    setPage(0);
    setFilter(next);
  };

  const handleToggleSent = async (lead: Lead) => {
    setBusyId(lead.id);
    try {
      await markLeadEmailSent(lead.id, !lead.email_enviado);
      setLeads((prev) =>
        prev.map((l) =>
          l.id === lead.id
            ? { ...l, email_enviado: !lead.email_enviado, email_enviado_em: !lead.email_enviado ? new Date().toISOString() : null }
            : l,
        ),
      );
      fetchSummary();
    } catch (e: any) {
      setError(e.message || 'Erro ao atualizar status.');
    } finally {
      setBusyId(null);
    }
  };

  // ── Gera e-mail com IA e abre modal ──────────────────────────
  const handleGenerateEmail = async (lead: Lead) => {
    setGeneratingId(lead.id);
    setError(null);
    try {
      const config = await getOpenRouterConfig();

      // Tenta enriquecer com Firecrawl se tiver site
      let websiteContent: string | null = null;
      if (lead.website) {
        try {
          const fcToken = await getFirecrawlToken();
          websiteContent = await scrapeWebsiteContent(lead.website, fcToken);
        } catch {
          // Firecrawl falhou — continua sem conteúdo do site
        }
      }

      // Monta objeto no formato que o openrouter.ts espera
      const leadForAI = {
        title: lead.nome_empresa,
        categoryName: lead.categoria ?? undefined,
        address: lead.endereco ?? undefined,
        city: lead.cidade ?? undefined,
        phone: lead.telefone ?? undefined,
        website: lead.website ?? undefined,
        emails: lead.email ? [lead.email] : undefined,
      };

      const { subject, body } = await generatePersonalizedEmail(leadForAI, websiteContent, config);

      setEmailModal({ lead, subject, body });
    } catch (e: any) {
      setError(e.message || 'Erro ao gerar e-mail com IA.');
    } finally {
      setGeneratingId(null);
    }
  };

  const handleModalMarkSent = (lead: Lead) => {
    if (!lead.email_enviado) {
      handleToggleSent(lead);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setError(null);
    try {
      const { leads: allLeads } = await listLeads({ search, filter, limit: 10000, offset: 0 });
      if (allLeads.length === 0) {
        setError('Nenhum lead para exportar com os filtros atuais.');
        return;
      }
      const headers = ['Empresa','Categoria','Endereço','Cidade','Estado','País','Telefone','E-mail','Website','Avaliação','Nº de avaliações','Google Maps','E-mail enviado','E-mail enviado em','Criado em'];
      const escape = (v: unknown) => {
        if (v === null || v === undefined) return '';
        const s = String(v).replace(/"/g, '""');
        return /[",;\n\r]/.test(s) ? `"${s}"` : s;
      };
      const rows = allLeads.map((l) =>
        [l.nome_empresa,l.categoria,l.endereco,l.cidade,l.estado,l.pais,l.telefone,l.email,l.website,l.avaliacao,l.num_avaliacoes,l.google_maps_url,l.email_enviado ? 'sim' : 'não',l.email_enviado_em ? new Date(l.email_enviado_em).toLocaleString('pt-BR') : '',new Date(l.created_at).toLocaleString('pt-BR')].map(escape).join(';'),
      );
      const csv = '﻿' + [headers.join(';'), ...rows].join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `leads-prospecta-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(e.message || 'Erro ao exportar CSV.');
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async (lead: Lead) => {
    if (!window.confirm(`Deletar o lead "${lead.nome_empresa}"?`)) return;
    setBusyId(lead.id);
    try {
      await deleteLead(lead.id);
      setLeads((prev) => prev.filter((l) => l.id !== lead.id));
      setTotal((t) => Math.max(0, t - 1));
      fetchSummary();
    } catch (e: any) {
      setError(e.message || 'Erro ao deletar lead.');
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const fromIdx = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const toIdx = Math.min(total, (page + 1) * PAGE_SIZE);

  const summaryCards = useMemo(
    () => [
      { label: 'Total de leads', value: summary?.total, icon: Users },
      { label: 'Com e-mail', value: summary?.comEmail, icon: Mail },
      { label: 'Com site', value: summary?.comSite, icon: Globe },
      { label: 'E-mails enviados', value: summary?.enviados, icon: Send },
    ],
    [summary],
  );

  return (
    <div className="leads-page">
      {/* Modal */}
      {emailModal && (
        <EmailPreviewModal
          modal={emailModal}
          onClose={() => setEmailModal(null)}
          onMarkSent={handleModalMarkSent}
        />
      )}

      {/* Summary cards */}
      <div className="leads-summary">
        {summaryCards.map(({ label, value, icon: Icon }) => (
          <div key={label} className="card stat-card">
            <div className="stat-header">
              <Icon size={18} className="stat-icon" />
              <span className="stat-title">{label}</span>
            </div>
            <div className="stat-value">
              <h2>{value === undefined ? '—' : value.toLocaleString('pt-BR')}</h2>
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="leads-toolbar">
          <div>
            <h3>Leads coletados</h3>
            <p style={{ marginTop: '0.25rem', fontSize: '0.875rem' }}>
              {total > 0 ? `Mostrando ${fromIdx}–${toIdx} de ${total.toLocaleString('pt-BR')}` : 'Nenhum lead encontrado para os filtros atuais.'}
            </p>
          </div>
          <div className="leads-toolbar-actions">
            <form onSubmit={handleSearchSubmit} className="leads-search">
              <Search size={16} className="input-icon" />
              <input
                type="text"
                placeholder="Buscar por empresa, cidade, categoria…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </form>
            <button type="button" className="icon-btn" onClick={() => fetchLeads({ silent: true })} title="Atualizar" disabled={refreshing}>
              {refreshing ? <Loader2 size={18} className="spinner" /> : <RefreshCw size={18} />}
            </button>
            <button type="button" className="btn-export" onClick={handleExportCsv} disabled={exporting || loading}>
              {exporting ? <Loader2 size={16} className="spinner" /> : <Download size={16} />}
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        <div className="leads-filters">
          {(Object.keys(FILTER_LABELS) as LeadFilter[]).map((key) => (
            <button key={key} type="button" className={`filter-chip ${filter === key ? 'active' : ''}`} onClick={() => handleFilterChange(key)}>
              {FILTER_LABELS[key]}
            </button>
          ))}
        </div>

        {error && <div className="alert error" style={{ marginBottom: '1.25rem' }}>{error}</div>}

        {loading ? (
          <div className="flex-center" style={{ padding: '3rem', flexDirection: 'column', gap: '0.75rem' }}>
            <Loader2 className="spinner" size={28} style={{ color: 'var(--accent-primary)' }} />
            <p>Carregando leads…</p>
          </div>
        ) : leads.length === 0 ? (
          <div className="flex-center" style={{ padding: '3rem', flexDirection: 'column', gap: '0.75rem' }}>
            <Inbox size={28} style={{ color: 'var(--text-muted)' }} />
            <p>Nenhum lead para mostrar. Faça uma nova raspagem na aba <strong>Busca</strong>.</p>
          </div>
        ) : (
          <>
            <div className="leads-table-wrapper">
              <table className="leads-table">
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Categoria</th>
                    <th>Localização</th>
                    <th>Contato</th>
                    <th>Avaliação</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => {
                    const busy = busyId === lead.id;
                    const generating = generatingId === lead.id;
                    return (
                      <tr key={lead.id}>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                            <strong>{lead.nome_empresa}</strong>
                            {lead.endereco && (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{lead.endereco}</span>
                            )}
                          </div>
                        </td>
                        <td>{lead.categoria || '—'}</td>
                        <td>
                          {lead.cidade || lead.estado ? (
                            <span className="cell-with-icon">
                              <MapPin size={14} />
                              {[lead.cidade, lead.estado].filter(Boolean).join(' / ')}
                            </span>
                          ) : '—'}
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            {lead.email && <span className="cell-with-icon"><Mail size={13} /> {lead.email}</span>}
                            {lead.telefone && <span className="cell-with-icon"><Phone size={13} /> {lead.telefone}</span>}
                            {lead.website && (
                              <a href={lead.website} target="_blank" rel="noopener noreferrer" className="cell-link">
                                <Globe size={13} /> Site
                              </a>
                            )}
                            {!lead.email && !lead.telefone && !lead.website && '—'}
                          </div>
                        </td>
                        <td>
                          {lead.avaliacao ? (
                            <span className="cell-with-icon">
                              <Star size={14} style={{ color: '#F59E0B' }} /> {lead.avaliacao.toFixed(1)}
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>({lead.num_avaliacoes || 0})</span>
                            </span>
                          ) : '—'}
                        </td>
                        <td>
                          {lead.email_enviado ? (
                            <span className="status-badge status-sent"><CheckCircle2 size={13} /> Enviado</span>
                          ) : (
                            <span className="status-badge status-pending">Pendente</span>
                          )}
                        </td>
                        <td>
                          <div className="row-actions">
                            {/* Botão Gerar e-mail com IA */}
                            <button
                              type="button"
                              className="row-action row-action-ai"
                              title="Gerar e-mail com IA"
                              disabled={generating || busy}
                              onClick={() => handleGenerateEmail(lead)}
                            >
                              {generating ? <Loader2 size={15} className="spinner" /> : <Sparkles size={15} />}
                            </button>
                            <button
                              type="button"
                              className={`row-action ${lead.email_enviado ? 'row-action-success' : ''}`}
                              title={lead.email_enviado ? 'Marcar como não enviado' : 'Marcar como enviado'}
                              disabled={busy}
                              onClick={() => handleToggleSent(lead)}
                            >
                              {busy ? <Loader2 size={15} className="spinner" /> : <CheckCircle2 size={15} />}
                            </button>
                            {lead.google_maps_url && (
                              <a href={lead.google_maps_url} target="_blank" rel="noopener noreferrer" className="row-action" title="Abrir no Google Maps">
                                <ExternalLink size={15} />
                              </a>
                            )}
                            <button type="button" className="row-action row-action-danger" title="Deletar lead" disabled={busy} onClick={() => handleDelete(lead)}>
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="leads-pagination">
                <button type="button" className="pagination-btn" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Anterior</button>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Página {page + 1} de {totalPages}</span>
                <button type="button" className="pagination-btn" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>Próxima</button>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        .leads-page { display: flex; flex-direction: column; gap: 1.5rem; }
        .leads-summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5rem; }
        @media (max-width: 900px) { .leads-summary { grid-template-columns: repeat(2, 1fr); } }
        .leads-toolbar { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem; }
        .leads-toolbar-actions { display: flex; align-items: center; gap: 0.75rem; }
        .leads-search { position: relative; display: flex; align-items: center; min-width: 280px; }
        .leads-search .input-icon { position: absolute; left: 0.85rem; }
        .leads-search input { width: 100%; padding-left: 2.5rem; padding-top: 0.6rem; padding-bottom: 0.6rem; }
        .leads-filters { display: flex; gap: 0.5rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
        .filter-chip { padding: 0.5rem 1rem; background: transparent; color: var(--text-muted); border-radius: var(--radius-full); font-size: 0.8125rem; font-weight: 500; border: 1px solid rgba(0,0,0,0.08); transition: all 0.2s ease; }
        .filter-chip:hover { color: var(--text-main); background: rgba(74, 58, 255, 0.04); }
        .filter-chip.active { background: var(--accent-primary); color: white; border-color: var(--accent-primary); box-shadow: 0 2px 8px rgba(74, 58, 255, 0.25); }
        .status-badge { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.25rem 0.625rem; border-radius: var(--radius-full); font-size: 0.75rem; font-weight: 500; }
        .status-sent { background: #ECFDF5; color: #059669; }
        .status-pending { background: rgba(130,140,154,0.12); color: var(--text-muted); }
        .row-actions { display: flex; justify-content: flex-end; gap: 0.25rem; }
        .row-action { width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--radius-md); background: transparent; color: var(--text-muted); text-decoration: none; transition: all 0.15s ease; }
        .row-action:hover:not(:disabled) { background: rgba(74,58,255,0.08); color: var(--accent-primary); }
        .row-action:disabled { opacity: 0.35; cursor: not-allowed; }
        .row-action-ai:hover:not(:disabled) { background: rgba(139,92,246,0.1); color: #7C3AED; }
        .row-action-success { color: #059669; }
        .row-action-success:hover:not(:disabled) { background: #ECFDF5; color: #047857; }
        .row-action-danger:hover:not(:disabled) { background: #FEF2F2; color: #DC2626; }
        .leads-pagination { display: flex; justify-content: space-between; align-items: center; margin-top: 1.25rem; gap: 1rem; }
        .pagination-btn { padding: 0.5rem 1.25rem; background: var(--bg-card); color: var(--text-main); border: 1px solid rgba(0,0,0,0.08); border-radius: var(--radius-md); font-weight: 500; font-size: 0.875rem; }
        .pagination-btn:hover:not(:disabled) { border-color: var(--accent-primary); color: var(--accent-primary); }
        .pagination-btn:disabled { opacity: 0.4; cursor: not-allowed; }
        .btn-export { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.6rem 1.1rem; background: var(--accent-primary); color: white; border-radius: var(--radius-md); font-weight: 500; font-size: 0.875rem; box-shadow: 0 2px 8px rgba(74,58,255,0.25); transition: all 0.2s ease; white-space: nowrap; }
        .btn-export:hover:not(:disabled) { background: var(--accent-primary-hover); transform: translateY(-1px); }
        .btn-export:disabled { opacity: 0.6; cursor: not-allowed; }
        .cell-with-icon { display: flex; align-items: center; gap: 0.35rem; font-size: 0.8125rem; }
        .cell-link { display: flex; align-items: center; gap: 0.35rem; font-size: 0.8125rem; color: var(--accent-primary); text-decoration: none; }
        .cell-link:hover { text-decoration: underline; }
        .flex-center { display: flex; align-items: center; justify-content: center; }

        /* Modal */
        .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); backdrop-filter: blur(4px); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 1rem; }
        .modal-box { background: var(--bg-card); border-radius: var(--radius-xl); width: 100%; max-width: 600px; max-height: 90vh; overflow-y: auto; box-shadow: var(--shadow-lg); display: flex; flex-direction: column; }
        .modal-header { display: flex; justify-content: space-between; align-items: flex-start; padding: 1.5rem 1.5rem 1rem; border-bottom: 1px solid rgba(0,0,0,0.06); }
        .modal-close { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-md); color: var(--text-muted); transition: all 0.15s; flex-shrink: 0; }
        .modal-close:hover { background: var(--bg-input); color: var(--text-main); }
        .modal-field { padding: 1rem 1.5rem; border-bottom: 1px solid rgba(0,0,0,0.05); }
        .modal-field-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
        .modal-field-header label { font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); }
        .modal-field-value { font-size: 0.9rem; color: var(--text-main); line-height: 1.6; background: var(--bg-input); padding: 0.75rem 1rem; border-radius: var(--radius-md); }
        .modal-body-value { white-space: pre-wrap; min-height: 120px; }
        .copy-btn { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.3rem 0.6rem; font-size: 0.75rem; font-weight: 500; color: var(--accent-primary); background: var(--accent-primary-light); border-radius: var(--radius-sm); transition: all 0.15s; }
        .copy-btn:hover { background: rgba(74,58,255,0.15); }
        .modal-footer { display: flex; justify-content: flex-end; gap: 0.75rem; padding: 1rem 1.5rem; }
      `}</style>
    </div>
  );
}
