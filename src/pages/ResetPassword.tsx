import { useState } from 'react';
import { Lock, Eye, EyeOff, CheckCircle } from 'lucide-react';
import { supabase } from '../services/supabase';

export function ResetPassword() {
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [concluido, setConcluido] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro('');

    if (novaSenha.length < 6) {
      setErro('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (novaSenha !== confirmar) {
      setErro('As senhas não coincidem.');
      return;
    }

    setCarregando(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: novaSenha });
      if (error) throw error;

      setConcluido(true);

      // Aguarda 2s para o usuário ler a mensagem e depois faz logout + redireciona
      setTimeout(async () => {
        await supabase.auth.signOut();
        window.location.href = '/';
      }, 2500);

    } catch (err: any) {
      const msg: string = err?.message ?? 'Erro desconhecido';
      if (msg.includes('New password should be different')) {
        setErro('A nova senha deve ser diferente da atual.');
      } else {
        setErro(msg);
      }
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="login-wrapper">
      <div className="login-card">

        {/* Logo */}
        <div className="login-logo">
          <div className="login-logo-icon">P</div>
          <span className="login-logo-text">Prospecta</span>
        </div>

        {concluido ? (
          /* ── Tela de sucesso ── */
          <div style={{ textAlign: 'center', padding: '1rem 0' }}>
            <CheckCircle
              size={48}
              color="var(--color-success)"
              style={{ marginBottom: '1rem' }}
            />
            <h2 className="login-title" style={{ marginBottom: '0.5rem' }}>
              Senha atualizada!
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              Redirecionando para o login...
            </p>
          </div>
        ) : (
          /* ── Formulário ── */
          <>
            <h2 className="login-title">Redefinir senha</h2>
            <p className="login-subtitle">
              Escolha uma nova senha para a sua conta.
            </p>

            {erro && (
              <div className="alert error" style={{ marginBottom: '1rem' }}>
                {erro}
              </div>
            )}

            <form className="login-form" onSubmit={handleSubmit}>

              <div className="input-group">
                <label htmlFor="nova-senha">Nova senha</label>
                <div style={{ position: 'relative' }}>
                  <Lock
                    size={16}
                    style={{
                      position: 'absolute',
                      left: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-subtle)',
                      pointerEvents: 'none',
                    }}
                  />
                  <input
                    id="nova-senha"
                    type={mostrarSenha ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    placeholder="Mínimo 6 caracteres"
                    value={novaSenha}
                    onChange={e => setNovaSenha(e.target.value)}
                    style={{ paddingLeft: '2.25rem', paddingRight: '2.5rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha(v => !v)}
                    style={{
                      position: 'absolute',
                      right: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-subtle)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'flex',
                    }}
                    tabIndex={-1}
                  >
                    {mostrarSenha ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="input-group">
                <label htmlFor="confirmar-senha">Confirmar nova senha</label>
                <div style={{ position: 'relative' }}>
                  <Lock
                    size={16}
                    style={{
                      position: 'absolute',
                      left: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-subtle)',
                      pointerEvents: 'none',
                    }}
                  />
                  <input
                    id="confirmar-senha"
                    type={mostrarSenha ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    placeholder="Repita a senha"
                    value={confirmar}
                    onChange={e => setConfirmar(e.target.value)}
                    style={{ paddingLeft: '2.25rem' }}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={carregando}
                style={{ marginTop: '0.25rem' }}
              >
                {carregando ? <span className="spinner" /> : 'Salvar nova senha'}
              </button>

            </form>
          </>
        )}

      </div>
    </div>
  );
}
