'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Images,
  LoaderCircle,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserRound,
  WifiOff,
} from 'lucide-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { EXERCISE_LIST, PLAN_WEEKS } from '@/lib/catalog';
import { db, nowIso, putProfileLocal, wipeLocalData } from '@/lib/db';
import { cn, formatDateShort, formatNumber, formatTime } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { canInstall, isStandalone, onInstallChange, promptInstall } from '@/lib/pwa';
import { AUTH_FLAG_KEY, supabase } from '@/lib/supabase';
import type { LocalProfile } from '@/lib/types';
import { BottomSheet } from './BottomSheet';
import { DemoSheet } from './DemoSheet';
import { ExerciseImage } from './ExerciseMedia';
import { useSync } from './SyncProvider';
import { useToast } from './Toast';
import { Pill, SectionTitle } from './ui';

function parseDraft(value: string): number {
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return NaN;
  return Number(normalized);
}

const subscribeInstall = (listener: () => void) => onInstallChange(listener);

export function SettingsScreen({
  profile,
  onSignedOut,
}: {
  profile: LocalProfile;
  onSignedOut: () => void;
}) {
  const toast = useToast();
  const sync = useSync();

  // -------------------------------------------------------------------------
  // Perfil
  // -------------------------------------------------------------------------
  const [name, setName] = useState(profile.displayName);
  const [startWeight, setStartWeight] = useState(formatNumber(profile.startWeightKg, 1));
  const [targetWeight, setTargetWeight] = useState(formatNumber(profile.targetWeightKg, 1));
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Se o perfil mudar (salvo agora ou sincronizado de outro aparelho), recarrega os campos.
  const [loadedProfileAt, setLoadedProfileAt] = useState(profile.updatedAt);
  if (loadedProfileAt !== profile.updatedAt) {
    setLoadedProfileAt(profile.updatedAt);
    setName(profile.displayName);
    setStartWeight(formatNumber(profile.startWeightKg, 1));
    setTargetWeight(formatNumber(profile.targetWeightKg, 1));
    setProfileError(null);
  }

  const normalized = (v: string) => {
    const n = parseDraft(v);
    return Number.isFinite(n) ? formatNumber(n, 1) : v;
  };
  const profileDirty =
    name.trim() !== profile.displayName ||
    normalized(startWeight) !== formatNumber(profile.startWeightKg, 1) ||
    normalized(targetWeight) !== formatNumber(profile.targetWeightKg, 1);

  async function handleSaveProfile() {
    if (savingProfile) return;
    setProfileError(null);
    const cleanName = name.trim();
    const start = parseDraft(startWeight);
    const target = parseDraft(targetWeight);
    if (!cleanName) {
      setProfileError('Digite seu nome.');
      return;
    }
    if (cleanName.length > 40) {
      setProfileError('Use no máximo 40 caracteres no nome.');
      return;
    }
    if (!Number.isFinite(start) || start < 30 || start > 400) {
      setProfileError('Confira o peso inicial: use um valor entre 30 e 400 kg.');
      return;
    }
    if (!Number.isFinite(target) || target < 30 || target > 400) {
      setProfileError('Confira a meta: use um valor entre 30 e 400 kg.');
      return;
    }
    setSavingProfile(true);
    try {
      await putProfileLocal({
        ...profile,
        displayName: cleanName,
        startWeightKg: Math.round(start * 10) / 10,
        targetWeightKg: Math.round(target * 10) / 10,
        updatedAt: nowIso(),
      });
      haptic(10);
      toast('Perfil atualizado.', 'success');
    } catch {
      setProfileError('Não foi possível salvar o perfil agora.');
    } finally {
      setSavingProfile(false);
    }
  }

  // -------------------------------------------------------------------------
  // Senha
  // -------------------------------------------------------------------------
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  function openPassword() {
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setPasswordError(null);
    setPasswordOpen(true);
  }

  async function handleSavePassword() {
    if (savingPassword) return;
    setPasswordError(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setPasswordError('Sem internet. Conecte-se para alterar a senha.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('Use uma senha com pelo menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('As senhas não são iguais.');
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        const msg = (error.message ?? '').toLowerCase();
        setPasswordError(
          msg.includes('should be different')
            ? 'A nova senha precisa ser diferente da atual.'
            : msg.includes('failed to fetch') || msg.includes('network')
              ? 'Sem conexão com o servidor. Tente novamente.'
              : 'Não foi possível alterar a senha agora. Tente novamente.',
        );
        setSavingPassword(false);
        return;
      }
      haptic(12);
      toast('Senha alterada com sucesso.', 'success');
      setPasswordOpen(false);
    } catch {
      setPasswordError('Sem conexão com o servidor. Tente novamente.');
    } finally {
      setSavingPassword(false);
    }
  }

  // -------------------------------------------------------------------------
  // Sair da conta
  // -------------------------------------------------------------------------
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSignOutError(null);
    setSigningOut(true);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const left = await db.outbox.count();
        if (left > 0) {
          setSignOutError('Há alterações pendentes e sem internet. Conecte-se e sincronize antes de sair para não perdê-las.');
          setSigningOut(false);
          return;
        }
      } else {
        const left = await db.outbox.count();
        if (left > 0) {
          await sync.syncNow();
          const remaining = await db.outbox.count();
          if (remaining > 0) {
            setSignOutError('Não foi possível enviar todas as alterações para a nuvem. Tente sincronizar novamente antes de sair.');
            setSigningOut(false);
            return;
          }
        }
      }
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // mesmo sem servidor, apagamos a sessão local abaixo
      }
      window.localStorage.removeItem(AUTH_FLAG_KEY);
      await wipeLocalData();
      setSignOutOpen(false);
      onSignedOut();
    } catch {
      setSignOutError('Não foi possível sair agora. Tente novamente.');
      setSigningOut(false);
    }
  }

  // -------------------------------------------------------------------------
  // Fotos da academia
  // -------------------------------------------------------------------------
  const photos = useLiveQuery(() => db.photos.toArray(), []);
  const photoMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const p of photos ?? []) {
      map.set(p.exerciseId, Boolean(p.blob && !p.deletedAt));
    }
    return map;
  }, [photos]);
  const customCount = useMemo(() => {
    let count = 0;
    for (const value of photoMap.values()) if (value) count += 1;
    return count;
  }, [photoMap]);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [photoExerciseId, setPhotoExerciseId] = useState<string | null>(null);
  const photoList = useMemo(() => [...EXERCISE_LIST].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), []);

  // -------------------------------------------------------------------------
  // Instalação / PWA
  // -------------------------------------------------------------------------
  const [installing, setInstalling] = useState(false);
  const standalone = useSyncExternalStore(
    subscribeInstall,
    () => isStandalone(),
    () => false,
  );
  const installable = useSyncExternalStore(
    subscribeInstall,
    () => canInstall(),
    () => false,
  );

  async function handleInstall() {
    if (installing) return;
    setInstalling(true);
    try {
      const result = await promptInstall();
      if (result === 'accepted') {
        toast('App instalado. Procure o ícone na tela inicial.', 'success');
      }
    } finally {
      setInstalling(false);
    }
  }

  const syncTitle =
    sync.status === 'synced'
      ? 'Tudo sincronizado'
      : sync.status === 'syncing'
        ? 'Sincronizando…'
        : sync.status === 'offline'
          ? 'Sem internet'
          : sync.status === 'error'
            ? 'Falha na sincronização'
            : 'Alterações pendentes';

  return (
    <div className="page settings-page">
      <header className="top-bar">
        <div>
          <span className="eyebrow">CONTA E APP</span>
          <h1>Ajustes</h1>
        </div>
        <span className="settings-avatar" aria-hidden="true">
          {(profile.displayName || 'P').trim().charAt(0).toUpperCase()}
        </span>
      </header>

      {/* Conta e sincronização */}
      <section className="panel account-panel" aria-labelledby="account-title">
        <div className="account-head">
          <span className="account-avatar" aria-hidden="true">
            {(profile.displayName || 'P').trim().charAt(0).toUpperCase()}
          </span>
          <div>
            <h2 id="account-title">{profile.displayName}</h2>
            <span className="account-email">
              <Mail size={14} aria-hidden="true" /> {profile.email || 'Conta pessoal'}
            </span>
          </div>
        </div>

        <div className={`sync-card sync-card--${sync.status}`}>
          <span className="sync-card-icon" aria-hidden="true">
            {sync.status === 'synced' ? (
              <CircleCheck size={20} />
            ) : sync.status === 'offline' ? (
              <CloudOff size={20} />
            ) : sync.status === 'syncing' ? (
              <RefreshCw size={20} className="spin" />
            ) : sync.status === 'error' ? (
              <CircleAlert size={20} />
            ) : (
              <Cloud size={20} />
            )}
          </span>
          <div className="sync-card-text">
            <strong>{syncTitle}</strong>
            <span>
              {sync.online
                ? sync.lastSyncedAt
                  ? `Última sincronização: ${formatDateShort(sync.lastSyncedAt)} às ${formatTime(sync.lastSyncedAt)}`
                  : 'Os dados serão enviados para a nuvem em instantes.'
                : 'Suas alterações ficam salvas no aparelho e sobem quando a internet voltar.'}
              {sync.pending > 0 ? ` · ${sync.pending} pendente${sync.pending === 1 ? '' : 's'}` : ''}
            </span>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn--solid"
            onClick={() => void sync.syncNow()}
            disabled={sync.status === 'syncing' || !sync.online}
            aria-label="Sincronizar agora"
          >
            <RefreshCw size={19} className={sync.status === 'syncing' ? 'spin' : ''} />
          </button>
        </div>
        {sync.lastError && (
          <p className="inline-error inline-error--soft">
            <WifiOff size={15} aria-hidden="true" /> {sync.lastError}
          </p>
        )}

        <div className="account-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={openPassword}>
            <Lock size={16} /> Alterar senha
          </button>
          <button
            type="button"
            className="btn btn-ghost-danger btn-sm"
            onClick={() => {
              setSignOutError(null);
              setSignOutOpen(true);
            }}
          >
            <LogOut size={16} /> Sair da conta
          </button>
        </div>
      </section>

      {/* Perfil */}
      <section className="progress-section" aria-labelledby="profile-title">
        <SectionTitle>
          <span id="profile-title">Seu perfil</span>
        </SectionTitle>
        <div className="panel settings-form">
          {profileError && (
            <p className="banner banner--error" role="alert">
              {profileError}
            </p>
          )}
          <label className="field">
            <span className="field-label">Nome</span>
            <div className="field-control">
              <UserRound size={18} aria-hidden="true" />
              <input
                type="text"
                value={name}
                maxLength={40}
                autoComplete="given-name"
                onChange={(e) => {
                  setName(e.target.value);
                  setProfileError(null);
                }}
                disabled={savingProfile}
              />
            </div>
          </label>
          <div className="form-grid form-grid--2">
            <label className="field">
              <span className="field-label">Peso inicial (kg)</span>
              <div className="field-control">
                <input
                  type="text"
                  inputMode="decimal"
                  value={startWeight}
                  onChange={(e) => {
                    setStartWeight(e.target.value.replace(/[^\d.,]/g, '').replace('.', ',').slice(0, 6));
                    setProfileError(null);
                  }}
                  autoComplete="off"
                  disabled={savingProfile}
                />
              </div>
            </label>
            <label className="field">
              <span className="field-label">Meta de peso (kg)</span>
              <div className="field-control">
                <input
                  type="text"
                  inputMode="decimal"
                  value={targetWeight}
                  onChange={(e) => {
                    setTargetWeight(e.target.value.replace(/[^\d.,]/g, '').replace('.', ',').slice(0, 6));
                    setProfileError(null);
                  }}
                  autoComplete="off"
                  disabled={savingProfile}
                />
              </div>
            </label>
          </div>
          <p className="panel-footnote">
            O peso inicial é a base quando a semana 1 ainda não tem medida (padrão: 78 kg). A meta é usada na projeção e no
            cálculo de semanas para chegar lá.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void handleSaveProfile()}
            disabled={!profileDirty || savingProfile}
          >
            {savingProfile ? <LoaderCircle size={20} className="spin" /> : <Check size={20} strokeWidth={2.8} />}
            Salvar perfil
          </button>
        </div>
      </section>

      {/* Fotos da academia */}
      <section className="progress-section" aria-labelledby="photos-title">
        <SectionTitle
          action={
            <Pill tone={customCount > 0 ? 'accent' : 'outline'}>
              {customCount} de {EXERCISE_LIST.length} trocadas
            </Pill>
          }
        >
          <span id="photos-title">Fotos da minha academia</span>
        </SectionTitle>
        <div className="panel photos-panel">
          <button
            type="button"
            className="collapse-toggle"
            onClick={() => {
              haptic(6);
              setPhotosOpen((v) => !v);
            }}
            aria-expanded={photosOpen}
            aria-controls="photos-list"
          >
            <span className="collapse-toggle-icon" aria-hidden="true">
              <Images size={20} />
            </span>
            <span>
              <strong>Trocar imagens de referência pelas fotos da sua academia</strong>
              <small>
                Cada exercício tem uma imagem de referência. Ao trocar, a sua foto aparece no treino, funciona offline e
                sincroniza com sua conta.
              </small>
            </span>
            {photosOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </button>
          {photosOpen && (
            <ul className="photo-exercise-list" id="photos-list">
              {photoList.map((ex) => {
                const custom = photoMap.get(ex.id) ?? false;
                return (
                  <li key={ex.id}>
                    <button type="button" className="photo-exercise-row" onClick={() => setPhotoExerciseId(ex.id)}>
                      <ExerciseImage exerciseId={ex.id} className="photo-exercise-thumb" alt="" />
                      <span className="photo-exercise-text">
                        <strong>{ex.name}</strong>
                        <span>{ex.equipment}</span>
                      </span>
                      <span className={cn('photo-status', custom && 'is-custom')}>{custom ? 'Sua academia' : 'Referência'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Instalar */}
      <section className="progress-section" aria-labelledby="install-title">
        <SectionTitle
          action={standalone ? <Pill tone="accent">Instalado</Pill> : <Pill tone="outline">PWA</Pill>}
        >
          <span id="install-title">Instalar no celular</span>
        </SectionTitle>
        <div className="panel install-panel">
          <div className="install-row">
            <span className="install-icon" aria-hidden="true">
              <Smartphone size={20} />
            </span>
            <div>
              <strong>{standalone ? 'Você está usando o app instalado' : 'Tenha o app na tela inicial'}</strong>
              <p>
                Funciona em tela cheia, abre offline e guarda seus treinos mesmo sem internet. O vídeo do YouTube é a
                única parte que precisa de conexão.
              </p>
            </div>
          </div>
          {installable && !standalone && (
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => void handleInstall()}
              disabled={installing}
            >
              {installing ? <LoaderCircle size={20} className="spin" /> : <Download size={19} />}
              Instalar app
            </button>
          )}
          {!standalone && (
            <div className="install-steps">
              <div>
                <span className="install-os">Android · Chrome</span>
                <p>
                  Toque no menu <strong>⋮</strong> do navegador e escolha <strong>Instalar app</strong> ou{' '}
                  <strong>Adicionar à tela inicial</strong>.
                </p>
              </div>
              <div>
                <span className="install-os">iPhone · Safari</span>
                <p>
                  Toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Sobre */}
      <section className="progress-section" aria-labelledby="about-title">
        <SectionTitle>
          <span id="about-title">Sobre e créditos</span>
        </SectionTitle>
        <div className="panel about-panel">
          <p className="about-lead">
            <strong>Pedro Treino</strong> substitui a planilha de acompanhamento de {PLAN_WEEKS} semanas: treinos em
            ordem, sem dia fixo, progressão de carga automática, medidas corporais, resumo e projeção.
          </p>
          <div className="about-fact">
            <ShieldCheck size={17} aria-hidden="true" />
            <p>
              Seus dados ficam salvos neste aparelho e são sincronizados com a sua conta pessoal na nuvem. As fotos da
              academia ficam em um espaço privado da sua conta.
            </p>
          </div>
          <div className="about-credit">
            <span className="eyebrow">ANIMAÇÕES E IMAGENS DE REFERÊNCIA</span>
            <p>
              <strong>Open Exercises Dataset</strong>, de Laurent Wu, licença{' '}
              <strong>CC BY 4.0</strong>. As animações e os quadros de referência foram adaptados: recortados e
              convertidos para WebP. As imagens de referência são quadros das animações, não fotos da sua academia; use
              o botão “Trocar pela foto da minha academia” para colocar as suas.
            </p>
            <div className="about-links">
              <a
                href="https://github.com/laurentwu/open-exercises-dataset"
                target="_blank"
                rel="noopener noreferrer"
              >
                Repositório do dataset <ExternalLink size={14} />
              </a>
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
                Licença CC BY 4.0 <ExternalLink size={14} />
              </a>
            </div>
          </div>
          <p className="about-version">Versão 1.0.0 · feito para Pedro</p>
        </div>
      </section>

      {/* Janela: alterar senha */}
      <BottomSheet
        open={passwordOpen}
        onClose={() => {
          if (!savingPassword) setPasswordOpen(false);
        }}
        eyebrow="Segurança"
        title="Alterar senha"
      >
        <p className="sheet-lead">Escolha uma senha nova com pelo menos 8 caracteres. Você continua conectado neste aparelho.</p>
        {passwordError && (
          <p className="banner banner--error" role="alert">
            {passwordError}
          </p>
        )}
        <label className="field">
          <span className="field-label">Nova senha</span>
          <div className="field-control">
            <Lock size={18} aria-hidden="true" />
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Pelo menos 8 caracteres"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setPasswordError(null);
              }}
              disabled={savingPassword}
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
        <label className="field">
          <span className="field-label">Repita a nova senha</span>
          <div className="field-control">
            <Lock size={18} aria-hidden="true" />
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Digite de novo"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setPasswordError(null);
              }}
              disabled={savingPassword}
            />
          </div>
        </label>
        <div className="sheet-footer">
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void handleSavePassword()}
            disabled={savingPassword}
          >
            {savingPassword ? <LoaderCircle size={20} className="spin" /> : <Check size={20} strokeWidth={2.8} />}
            Salvar nova senha
          </button>
        </div>
      </BottomSheet>

      {/* Janela: sair da conta */}
      <BottomSheet
        open={signOutOpen}
        onClose={() => {
          if (!signingOut) setSignOutOpen(false);
        }}
        eyebrow="Conta"
        title="Sair da conta?"
      >
        <p className="sheet-lead">
          Os dados sincronizados continuam na nuvem e voltam quando você entrar de novo. Este aparelho será limpo para
          proteger sua conta.
        </p>
        {sync.pending > 0 && (
          <p className="banner banner--warn">
            <CircleAlert size={18} aria-hidden="true" />
            <span>
              {sync.pending} alteração{sync.pending === 1 ? '' : 'ões'} ainda não sincronizada{sync.pending === 1 ? '' : 's'}.
              {sync.online
                ? ' Ao sair, o app tenta enviar tudo antes de limpar o aparelho.'
                : ' Sem internet, elas serão perdidas se você sair agora.'}
            </span>
          </p>
        )}
        {signOutError && (
          <p className="banner banner--error" role="alert">
            {signOutError}
          </p>
        )}
        <div className="sheet-footer">
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={() => setSignOutOpen(false)}
            disabled={signingOut}
          >
            Continuar conectado
          </button>
          <button
            type="button"
            className="btn btn-danger btn-block"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
          >
            {signingOut ? <LoaderCircle size={20} className="spin" /> : <LogOut size={19} />}
            {sync.pending > 0 ? 'Sincronizar e sair' : 'Sair da conta'}
          </button>
        </div>
      </BottomSheet>

      {/* Janela: foto de um exercício */}
      <DemoSheet
        open={photoExerciseId !== null}
        onClose={() => setPhotoExerciseId(null)}
        exerciseId={photoExerciseId ?? 'supino-reto-barra'}
        contextLabel="Foto da minha academia"
      />
    </div>
  );
}
