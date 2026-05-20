import React, { useState } from 'react';
import { supabase } from '../services/supabase';
import { Mail, Lock, ArrowRight, Loader2 } from 'lucide-react';

type Mode = 'signin' | 'signup' | 'forgot';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<Mode>('signin');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setMessage(null);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email,
          password,
        });
        if (error) throw error;
        setMessage('Verifique seu e-mail para confirmar o cadastro!');
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setMessage('Enviamos um link de recuperação para o seu e-mail. Confira sua caixa de entrada.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      }
    } catch (error: any) {
      setError(error.message || 'Ocorreu um erro durante a autenticação.');
    } finally {
      setLoading(false);
    }
  };

  const headerTitle =
    mode === 'signup' ? 'Criar sua conta'
    : mode === 'forgot' ? 'Recuperar senha'
    : 'Entrar no Prospecta';

  const headerSubtitle =
    mode === 'signup' ? 'Cadastre-se para começar a prospectar clientes com inteligência.'
    : mode === 'forgot' ? 'Informe seu e-mail e enviaremos um link seguro para você redefinir sua senha.'
    : 'Bem-vindo de volta! Insira seus dados para acessar sua base.';

  const submitLabel =
    mode === 'signup' ? 'Criar Conta'
    : mode === 'forgot' ? 'Enviar link de recuperação'
    : 'Acessar Plataforma';

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <div className="login-header">
          <div className="logo-icon-large">P</div>
          <h2>{headerTitle}</h2>
          <p>{headerSubtitle}</p>
        </div>

        {error && <div className="alert error">{error}</div>}
        {message && <div className="alert success">{message}</div>}

        <form onSubmit={handleAuth} className="login-form">
          <div className="input-group">
            <label htmlFor="email">E-mail corporativo</label>
            <div className="input-wrapper">
              <Mail className="input-icon" size={18} />
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com"
                required
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div className="input-group">
              <label htmlFor="password">Senha</label>
              <div className="input-wrapper">
                <Lock className="input-icon" size={18} />
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>
              {mode === 'signin' && (
                <button
                  type="button"
                  className="btn-link forgot-link"
                  onClick={() => switchMode('forgot')}
                >
                  Esqueceu sua senha? Clique aqui
                </button>
              )}
            </div>
          )}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? (
              <span className="flex-center"><Loader2 className="spinner" size={18} /> Aguarde...</span>
            ) : (
              <span className="flex-center">
                {submitLabel}
                <ArrowRight size={18} style={{marginLeft: '8px'}}/>
              </span>
            )}
          </button>
        </form>

        <div className="login-footer">
          {mode === 'forgot' ? (
            <p>
              Lembrou sua senha?
              <button type="button" className="btn-link" onClick={() => switchMode('signin')}>
                Voltar para o login
              </button>
            </p>
          ) : (
            <p>
              {mode === 'signup' ? 'Já tem uma conta?' : 'Ainda não tem conta?'}
              <button
                type="button"
                className="btn-link"
                onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')}
              >
                {mode === 'signup' ? 'Faça login aqui' : 'Crie uma agora'}
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
