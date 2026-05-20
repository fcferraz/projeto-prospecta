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

const PAGE_SIZE = 25;

const FILTER_LABELS: Record<LeadFilter, string> = {
  all: 'Todos',
  with_email: 'Com e-mail',
  without_email: 'Sem e-mail',
  sent: 'E-mail enviado',
  not_sent: 'Não enviados',
};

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
  const [exporting, setExporting] = useState(false);

  const fetchSummary = useCallback(() => {
    getLeadsSummary()
      .then(setSummary)
      .catch(() => {/* não bloqueia a UI */});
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

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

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
            ? {
                ...l,
                email_enviado: !lead.email_enviado,
                email_enviado_em: !lead.email_enviado ? new Date().toISOString() : null,
              }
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

  const handleSendEmail = async (lead: Lead) => {
    if (!lead.email) return;
    const subject = encodeURIComponent(`Olá, ${lead.nome_empresa}!`);
    const body = encodeURIComponent(
      `Olá,\n\nVi que vocês atuam${lead.categoria ? ` com ${lead.categoria}` : ''}${
        lead.cidade ? ` em ${lead.cidade}` : ''
      } e gostaria de apresentar uma proposta.\n\nAtenciosamente,`,
    );
    window.location.href = `mailto:${lead.email}?subject=${subject}&body=${body}`;

    if (!lead.email_enviado) {
      setTimeout(() => handleToggleSent(lead), 500);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setError(null);
    try {
      const { leads: allLeads } = await listLeads({
        search,
        filter,
        limit: 10000,
        offset: 0,
      });

      if (allLeads.length === 0) {
        setError('Nenhum lead para exportar com os filtros atuais.');
        return;
      }

      const headers = [
        'Empresa',
        'Categoria',
        'Endereço',
        'Cidade',
        'Estado',
        'País',
        'Telefone',
        'E-mail',
        'Website',
        'Avaliação',
        'Nº de avaliações',
        'Google Maps',
        'E-mail enviado',
        'E-mail enviado em',
        'Criado em',
      ];

      const escape = (v: unknown) => {
        if (v === null || v === undefined) return '';
        const s = String(v).replace(/"/g, '""');
        return /[",;\n\r]/.test(s) ? `"${s}"` : s;
      };

      const rows = allLeads.map((l) =>
        [
          l.nome_empresa,
          l.categoria,
          l.endereco,
          l.cidade,
          l.estado,
          l.pais,
          l.telefone,
          l.email,
          l.website,
          l.avaliacao,
          l.num_avaliacoes,
          l.google_maps_url,
          l.email_enviado ? 'sim' : 'não',
          l.email_enviado_em ? new Date(l.email_enviado_em).toLocaleString('pt-BR') : '',
          new Date(l.created_at).toLocaleString('pt-BR'),
        ]
          .map(escape)
          .join(';'),
      );

      const csv = '﻿' + [headers.join(';'), ...rows].join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);

      const stamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `leads-prospecta-${stamp}.csv`;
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
    const confirmed = window.confirm(`Deletar o lead "${lead.nome_empresa}"?`);
    if (!confirmed) return;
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
              {total > 0
                ? `Mostrando ${fromIdx}–${toIdx} de ${total.toLocaleString('pt-BR')}`
                : 'Nenhum lead encontrado para os filtros atuais.'}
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

            <button
              type="button"
              className="icon-btn"
              onClick={() => fetchLeads({ silent: true })}
              title="Atualizar"
              disabled={refreshing}
            >
              {refreshing ? <Loader2 size={18} className="spinner" /> : <RefreshCw size={18} />}
            </button>

            <button
              type="button"
              className="btn-export"
              onClick={handleExportCsv}
              disabled={exporting || loading}
              title="Exportar leads filtrados para CSV"
            >
              {exporting ? (
                <Loader2 size={16} className="spinner" />
              ) : (
                <Download size={16} />
              )}
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>

        <div className="leads-filters">
          {(Object.keys(FILTER_LABELS) as LeadFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              className={`filter-chip ${filter === key ? 'active' : ''}`}
              onClick={() => handleFilterChange(key)}
            >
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
                    return (
                      <tr key={lead.id}>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                            <strong>{lead.nome_empresa}</strong>
                            {lead.endereco && (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                                {lead.endereco}
                              </span>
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
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            {lead.email && (
                              <span className="cell-with-icon">
                                <Mail size={13} /> {lead.email}
                              </span>
                            )}
                            {lead.telefone && (
                              <span className="cell-with-icon">
                                <Phone size={13} /> {lead.telefone}
                              </span>
                            )}
                            {lead.website && (
                              <a
                                href={lead.website}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cell-link"
                              >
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
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                                ({lead.num_avaliacoes || 0})
                              </span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          {lead.email_enviado ? (
                            <span className="status-badge status-sent">
                              <CheckCircle2 size={13} /> Enviado
                            </span>
                          ) : (
                            <span className="status-badge status-pending">Pendente</span>
                          )}
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="row-action"
                              title={lead.email ? 'Enviar e-mail' : 'Sem e-mail cadastrado'}
                              disabled={!lead.email || busy}
                              onClick={() => handleSendEmail(lead)}
                            >
                              <Send size={15} />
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
                              <a
                                href={lead.google_maps_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="row-action"
                                title="Abrir no Google Maps"
                              >
                                <ExternalLink size={15} />
                              </a>
                            )}
                            <button
                              type="button"
                              className="row-action row-action-danger"
                              title="Deletar lead"
                              disabled={busy}
                              onClick={() => handleDelete(lead)}
                            >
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
                <button
                  type="button"
                  className="pagination-btn"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Anterior
                </button>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                  Página {page + 1} de {totalPages}
                </span>
                <button
                  type="button"
                  className="pagination-btn"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        .leads-page {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }

        .leads-summary {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 1.5rem;
        }

        @media (max-width: 900px) {
          .leads-summary {
            grid-template-columns: repeat(2, 1fr);
          }
        }

        .leads-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: 1.25rem;
        }

        .leads-toolbar-actions {
          display: flex;
          align-items: center;
          gap: 0.75rem;
        }

        .leads-search {
          position: relative;
          display: flex;
          align-items: center;
          min-width: 280px;
        }

        .leads-search .input-icon {
          position: absolute;
          left: 0.85rem;
        }

        .leads-search input {
          width: 100%;
          padding-left: 2.5rem;
          padding-top: 0.6rem;
          padding-bottom: 0.6rem;
        }

        .leads-filters {
          display: flex;
          gap: 0.5rem;
          margin-bottom: 1.25rem;
          flex-wrap: wrap;
        }

        .filter-chip {
          padding: 0.5rem 1rem;
          background: transparent;
          color: var(--text-muted);
          border-radius: var(--radius-full);
          font-size: 0.8125rem;
          font-weight: 500;
          border: 1px solid var(--border-color);
          transition: all 0.2s ease;
        }

        .filter-chip:hover {
          color: var(--text-main);
          background: rgba(74, 58, 255, 0.04);
        }

        .filter-chip.active {
          background: var(--accent-primary);
          color: white;
          border-color: var(--accent-primary);
          box-shadow: 0 2px 8px rgba(74, 58, 255, 0.25);
        }

        .status-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.3rem;
          padding: 0.25rem 0.625rem;
          border-radius: var(--radius-full);
          font-size: 0.75rem;
          font-weight: 500;
        }

        .status-sent {
          background: #ECFDF5;
          color: #059669;
        }

        .status-pending {
          background: rgba(130, 140, 154, 0.12);
          color: var(--text-muted);
        }

        .row-actions {
          display: flex;
          justify-content: flex-end;
          gap: 0.25rem;
        }

        .row-action {
          width: 32px;
          height: 32px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: var(--radius-md);
          background: transparent;
          color: var(--text-muted);
          text-decoration: none;
          transition: all 0.15s ease;
        }

        .row-action:hover:not(:disabled) {
          background: rgba(74, 58, 255, 0.08);
          color: var(--accent-primary);
        }

        .row-action:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }

        .row-action-success {
          color: #059669;
        }

        .row-action-success:hover:not(:disabled) {
          background: #ECFDF5;
          color: #047857;
        }

        .row-action-danger:hover:not(:disabled) {
          background: #FEF2F2;
          color: #DC2626;
        }

        .leads-pagination {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-top: 1.25rem;
          gap: 1rem;
        }

        .pagination-btn {
          padding: 0.5rem 1.25rem;
          background: var(--bg-card);
          color: var(--text-main);
          border: 1px solid var(--border-color);
          border-radius: var(--radius-md);
          font-weight: 500;
          font-size: 0.875rem;
        }

        .pagination-btn:hover:not(:disabled) {
          border-color: var(--accent-primary);
          color: var(--accent-primary);
        }

        .pagination-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .btn-export {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.6rem 1.1rem;
          background: var(--accent-primary);
          color: white;
          border-radius: var(--radius-md);
          font-weight: 500;
          font-size: 0.875rem;
          box-shadow: 0 2px 8px rgba(74, 58, 255, 0.25);
          transition: all 0.2s ease;
          white-space: nowrap;
        }

        .btn-export:hover:not(:disabled) {
          background: var(--accent-hover);
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(74, 58, 255, 0.3);
        }

        .btn-export:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}
