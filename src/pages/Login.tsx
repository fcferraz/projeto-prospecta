import { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { supabase } from '../services/supabase';

type Modo = 'signin' | 'signup' | 'forgot';

export function Login() {
  const [modo, setModo] = useState<Modo>('signin');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  function limparMensagens() {
    setErro('');
    setSucesso('');
  }

  function trocarModo(novoModo: Modo) {
    limparMensagens();
    setSenha('');
    setModo(novoModo);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    limparMensagens();
    setCarregando(true);

    try {
      if (modo === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
        // App.tsx detecta a sessão automaticamente via onAuthStateChange

      } else if (modo === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password: senha });
        if (error) throw error;
        setSucesso('Conta criada! Verifique seu e-mail para confirmar o cadastro.');

      } else if (modo === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSucesso('Link de recuperação enviado! Verifique seu e-mail.');
      }
    } catch (err: any) {
      // Traduz as mensagens de erro mais comuns do Supabase
      const msg: string = err?.message ?? 'Erro desconhecido';
      if (msg.includes('Invalid login credentials')) {
        setErro('E-mail ou senha incorretos.');
      } else if (msg.includes('Email not confirmed')) {
        setErro('Confirme seu e-mail antes de entrar.');
      } else if (msg.includes('User already registered')) {
        setErro('Este e-mail já está cadastrado. Faça login.');
      } else if (msg.includes('Password should be at least')) {
        setErro('A senha deve ter pelo menos 6 caracteres.');
      } else {
        setErro(msg);
      }
    } finally {
      setCarregando(false);
    }
  }

  // ── Títulos por modo ──────────────────────────────────────
  const titulos: Record<Modo, { title: string; subtitle: string; btn: string }> = {
    signin: {
      title: 'Bem-vindo de volta',
      subtitle: 'Entre na sua conta para continuar prospectando.',
      btn: 'Entrar',
    },
    signup: {
      title: 'Criar conta',
      subtitle: 'Comece a prospectar clientes com IA gratuitamente.',
      btn: 'Criar conta',
    },
    forgot: {
      title: 'Recuperar senha',
      subtitle: 'Enviaremos um link para você redefinir sua senha.',
      btn: 'Enviar link',
    },
  };

  const { title, subtitle, btn } = titulos[modo];

  return (
    <div className="login-wrapper">
      <div className="login-card">

        {/* Logo */}
        <div className="login-logo">
          <div className="login-logo-icon">P</div>
          <span className="login-logo-text">Prospecta</span>
        </div>

        {/* Voltar (só no modo forgot) */}
        {modo === 'forgot' && (
          <button
            onClick={() => trocarModo('signin')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              color: 'var(--text-muted)',
              fontSize: '0.8rem',
              marginBottom: '1rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={14} />
            Voltar ao login
          </button>
        )}

        <h2 className="login-title">{title}</h2>
        <p className="login-subtitle">{subtitle}</p>

        {/* Alerts */}
        {erro && <div className="alert error" style={{ marginBottom: '1rem' }}>{erro}</div>}
        {sucesso && <div className="alert success" style={{ marginBottom: '1rem' }}>{sucesso}</div>}

        {/* Formulário */}
        <form className="login-form" onSubmit={handleSubmit}>

          {/* Campo e-mail */}
          <div className="input-group">
            <label htmlFor="email">E-mail</label>
            <div style={{ position: 'relative' }}>
              <Mail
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
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="voce@empresa.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                style={{ paddingLeft: '2.25rem' }}
              />
            </div>
          </div>

          {/* Campo senha (não aparece no modo forgot) */}
          {modo !== 'forgot' && (
            <div className="input-group">
              <label htmlFor="senha">Senha</label>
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
                  id="senha"
                  type={mostrarSenha ? 'text' : 'password'}
                  required
                  autoComplete={modo === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={modo === 'signup' ? 'Mínimo 6 caracteres' : '••••••••'}
                  value={senha}
                  onChange={e => setSenha(e.target.value)}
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
          )}

          {/* Link "Esqueceu a senha?" no modo signin */}
          {modo === 'signin' && (
            <div style={{ textAlign: 'right', marginTop: '-0.25rem' }}>
              <button
                type="button"
                onClick={() => trocarModo('forgot')}
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--accent-primary)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                Esqueceu a senha?
              </button>
            </div>
          )}

          {/* Botão de submit */}
          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={carregando}
            style={{ marginTop: '0.25rem' }}
          >
            {carregando ? <span className="spinner" /> : btn}
          </button>
        </form>

        {/* Footer: alternar entre signin e signup */}
        {modo !== 'forgot' && (
          <div className="login-footer">
            {modo === 'signin' ? (
              <>
                Não tem conta?{' '}
                <button onClick={() => trocarModo('signup')}>Criar conta grátis</button>
              </>
            ) : (
              <>
                Já tem conta?{' '}
                <button onClick={() => trocarModo('signin')}>Entrar</button>
              </>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
