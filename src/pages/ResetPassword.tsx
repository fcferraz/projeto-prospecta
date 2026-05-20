import React, { useState } from 'react';
import { supabase } from '../services/supabase';
import { Lock, ArrowRight, Loader2, CheckCircle2 } from 'lucide-react';

export function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setError('As senhas não coincidem. Verifique e tente novamente.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setSuccess(true);
      setTimeout(async () => {
        await supabase.auth.signOut();
        window.location.href = '/';
      }, 2500);
    } catch (error: any) {
      setError(error.message || 'Não foi possível atualizar sua senha. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <div className="login-header">
          <div className="logo-icon-large">P</div>
          <h2>Definir nova senha</h2>
          <p>Crie uma nova senha segura para acessar sua conta no Prospecta.</p>
        </div>

        {error && <div className="alert error">{error}</div>}
        {success && (
          <div className="alert success flex-center" style={{ gap: '0.5rem' }}>
            <CheckCircle2 size={18} />
            Senha atualizada! Redirecionando para o login...
          </div>
        )}

        {!success && (
          <form onSubmit={handleSubmit} className="login-form">
            <div className="input-group">
              <label htmlFor="password">Nova senha</label>
              <div className="input-wrapper">
                <Lock className="input-icon" size={18} />
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                />
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="confirm-password">Confirme a nova senha</label>
              <div className="input-wrapper">
                <Lock className="input-icon" size={18} />
                <input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                />
              </div>
            </div>

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? (
                <span className="flex-center"><Loader2 className="spinner" size={18} /> Aguarde...</span>
              ) : (
                <span className="flex-center">
                  Salvar nova senha
                  <ArrowRight size={18} style={{ marginLeft: '8px' }} />
                </span>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
