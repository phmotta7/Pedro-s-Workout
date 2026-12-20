'use client';

import { motion } from 'motion/react';
import {
  ArrowRight,
  CircleAlert,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  Mail,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useOnline } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import { BrandMark } from './ui';

export function Splash({ label = 'Carregando seu treino' }: { label?: string }) {
  return (
    <div className="splash">
      <div className="splash-glow" aria-hidden="true" />
      <motion.div
        className="splash-brand"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', bounce: 0, duration: 0.5 }}
      >
        <BrandMark size={58} />
        <h1>Pedro Treino</h1>
        <p>{label}</p>
      </motion.div>
    </div>
  );
}

function translateAuthError(error: { message?: string; status?: number } | null): string {
  const msg = (error?.message ?? '').toLowerCase();
  if (msg.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('email not confirmed')) return 'E-mail ainda não confirmado. Fale com o suporte.';
  if (msg.includes('rate limit') || error?.status === 429) return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos.';
  if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('fetch')) {
    return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  }
  return 'Não foi possível entrar agora. Tente novamente.';
}

export function LoginScreen({ onAuthed }: { onAuthed: (session: Session) => void }) {
  const [email, setEmail] = useState(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem('pw_last_email') ?? '';
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const pendingNotice = window.sessionStorage.getItem('pw_auth_notice');
      if (pendingNotice) window.sessionStorage.removeItem('pw_auth_notice');
      return pendingNotice;
    } catch {
      return null;
    }
  });
  const online = useOnline();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Digite um e-mail válido.');
      return;
    }
    if (!password) {
      setError('Digite sua senha.');
      return;
    }
    setLoading(true);
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (authError || !data.session) {
        setError(translateAuthError(authError));
        setLoading(false);
        return;
      }
      window.localStorage.setItem('pw_last_email', cleanEmail);
      onAuthed(data.session);
    } catch {
      setError('Sem conexão com o servidor. Confira a internet e tente de novo.');
      setLoading(false);
    }
  }

  async function handleForgot() {
    if (loading) return;
    setError(null);
    setNotice(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Digite seu e-mail acima primeiro. O link de recuperação vai para ele.');
      return;
    }
    setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/`,
      });
      if (resetError) {
        setError(
          resetError.status === 429 || (resetError.message ?? '').toLowerCase().includes('rate limit')
            ? 'Muitas tentativas em pouco tempo. Aguarde alguns minutos.'
            : 'Não foi possível enviar o e-mail agora. Tente novamente.',
        );
      } else {
        setNotice('Se este e-mail estiver cadastrado, o link para criar uma nova senha chegará em instantes. Confira também o spam.');
      }
    } catch {
      setError('Sem conexão com o servidor. Confira a internet e tente de novo.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-glow" aria-hidden="true" />
      <div className="auth-inner">
        <header className="auth-brand">
          <div className="auth-brand-row">
            <BrandMark size={38} />
            <span className="wordmark">Pedro Treino</span>
          </div>
          <h1>
            Seu treino.
            <br />
            <span>Sem dia fixo.</span>
          </h1>
          <p className="auth-lead">12 semanas, 5 treinos em ordem e tudo registrado mesmo sem internet.</p>
        </header>

        <form className="auth-card" onSubmit={handleSubmit} noValidate>
          <div className="auth-card-head">
            <h2>Entrar</h2>
            <p>Use o e-mail e a senha da sua conta.</p>
          </div>

          {!online && (
            <div className="banner banner--warn" role="status">
              <WifiOff size={18} />
              <span>Sem internet. Conecte-se para entrar pela primeira vez neste aparelho.</span>
            </div>
          )}

          {error && (
            <div className="banner banner--error" role="alert">
              <CircleAlert size={18} />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="banner banner--ok" role="status">
              <ShieldCheck size={18} />
              <span>{notice}</span>
            </div>
          )}

          <label className="field">
            <span className="field-label">E-mail</span>
            <div className="field-control">
              <Mail size={19} aria-hidden="true" />
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
              />
            </div>
          </label>

          <label className="field">
            <span className="field-label">Senha</span>
            <div className="field-control">
              <Lock size={19} aria-hidden="true" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
              <button
                type="button"
                className="field-action"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </label>

          <button type="submit" className="btn btn-primary auth-submit" disabled={loading || !online}>
            {loading ? (
              <>
                <LoaderCircle size={20} className="spin" />
                Entrando…
              </>
            ) : (
              <>
                Entrar
                <ArrowRight size={20} />
              </>
            )}
          </button>

          <button type="button" className="auth-link" onClick={handleForgot} disabled={loading || !online}>
            Esqueci minha senha
          </button>
        </form>

        <p className="auth-foot">
          <ShieldCheck size={15} /> Conta única e pessoal. Seus dados ficam no seu celular e são sincronizados na nuvem.
        </p>
      </div>
    </div>
  );
}

export function ResetPasswordScreen({
  onDone,
  onCancel,
}: {
  onDone: () => void;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    if (password.length < 8) {
      setError('Use uma senha com pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('As senhas não são iguais.');
      return;
    }
    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(
          (updateError.message ?? '').toLowerCase().includes('should be different')
            ? 'A nova senha precisa ser diferente da anterior.'
            : 'Não foi possível salvar a nova senha. Tente novamente.',
        );
        setLoading(false);
        return;
      }
      onDone();
    } catch {
      setError('Sem conexão com o servidor. Tente novamente.');
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-glow" aria-hidden="true" />
      <div className="auth-inner auth-inner--center">
        <header className="auth-brand auth-brand--compact">
          <div className="auth-brand-row">
            <BrandMark size={38} />
            <span className="wordmark">Pedro Treino</span>
          </div>
          <h1>
            Criar nova
            <br />
            <span>senha.</span>
          </h1>
        </header>
        <form className="auth-card" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="banner banner--error" role="alert">
              <CircleAlert size={18} />
              <span>{error}</span>
            </div>
          )}
          <label className="field">
            <span className="field-label">Nova senha</span>
            <div className="field-control">
              <Lock size={19} aria-hidden="true" />
              <input
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Pelo menos 8 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
              <button
                type="button"
                className="field-action"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
                tabIndex={-1}
              >
                {show ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </label>
          <label className="field">
            <span className="field-label">Repita a nova senha</span>
            <div className="field-control">
              <Lock size={19} aria-hidden="true" />
              <input
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Digite de novo"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                disabled={loading}
              />
            </div>
          </label>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? <LoaderCircle size={20} className="spin" /> : null}
            Salvar senha e entrar
          </button>
          <button type="button" className="auth-link" onClick={onCancel} disabled={loading}>
            Cancelar
          </button>
        </form>
      </div>
    </div>
  );
}
