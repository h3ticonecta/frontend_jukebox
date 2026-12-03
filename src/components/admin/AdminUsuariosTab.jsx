import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Save, UserCog, UserX, Users } from 'lucide-react';
import {
  createUsuarioPainel,
  deactivateUsuarioPainel,
  fetchUsuariosPainelResumo,
  listUsuariosPainel,
  mapUsuarioPainelError,
  updateUsuarioPainel,
} from '../../api/usuariosPainel';
import { cn } from '../../lib/utils';

const EMPTY_CREATE = {
  username: '',
  password: '',
  email: '',
  nome_exibicao: '',
  telefone: '',
  cargo: 'operador',
  observacao: '',
  is_active: true,
};

function formatDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return String(iso);
  }
}

function cargoLabel(cargo) {
  if (cargo === 'administrador') return 'Administrador';
  if (cargo === 'operador') return 'Operador';
  return cargo || '—';
}

function usuarioToDraft(user) {
  return {
    email: user.email || '',
    nome_exibicao: user.nome_exibicao || '',
    telefone: user.telefone || '',
    cargo: user.cargo === 'administrador' ? 'administrador' : 'operador',
    observacao: user.observacao || '',
    is_active: user.is_active !== false,
    password: '',
  };
}

function RowFields({ form, onChange, disabled, showPasswordHint }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      <label className="block sm:col-span-2">
        <span className="block text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
          Nome de exibição
        </span>
        <input
          type="text"
          value={form.nome_exibicao}
          disabled={disabled}
          onChange={(e) => onChange({ ...form, nome_exibicao: e.target.value })}
          className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-sm"
        />
      </label>
      <label className="block">
        <span className="block text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
          E-mail
        </span>
        <input
          type="email"
          value={form.email}
          disabled={disabled}
          onChange={(e) => onChange({ ...form, email: e.target.value })}
          className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-sm"
        />
      </label>
      <label className="block">
        <span className="block text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
          Telefone
        </span>
        <input
          type="tel"
          value={form.telefone}
          disabled={disabled}
          onChange={(e) => onChange({ ...form, telefone: e.target.value })}
          className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-sm"
        />
      </label>
      <label className="block">
        <span className="block text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
          Cargo
        </span>
        <select
          value={form.cargo}
          disabled={disabled}
          onChange={(e) => onChange({ ...form, cargo: e.target.value })}
          className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-sm"
        >
          <option value="operador">Operador</option>
          <option value="administrador">Administrador</option>
        </select>
      </label>
      <label className="block">
        <span className="block text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
          {showPasswordHint ? 'Nova senha (opcional)' : 'Senha'}
        </span>
        <input
          type="password"
          autoComplete="new-password"
          value={form.password}
          disabled={disabled}
          onChange={(e) => onChange({ ...form, password: e.target.value })}
          placeholder={showPasswordHint ? 'Deixe em branco para manter' : ''}
          className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-sm"
        />
      </label>
      <label className="flex items-end gap-2 pb-2 sm:col-span-2">
        <input
          type="checkbox"
          checked={!!form.is_active}
          disabled={disabled}
          onChange={(e) => onChange({ ...form, is_active: e.target.checked })}
          className="rounded border-border"
        />
        <span className="text-sm text-foreground">Usuário ativo</span>
      </label>
      <label className="block sm:col-span-3">
        <span className="block text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
          Observação
        </span>
        <textarea
          rows={2}
          value={form.observacao}
          disabled={disabled}
          onChange={(e) => onChange({ ...form, observacao: e.target.value })}
          className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-sm resize-y min-h-[4rem]"
        />
      </label>
    </div>
  );
}

export default function AdminUsuariosTab({ token, onAuthError }) {
  const [resumo, setResumo] = useState(null);
  const [itens, setItens] = useState([]);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [filtroCargo, setFiltroCargo] = useState('');
  const [filtroAtivo, setFiltroAtivo] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [creating, setCreating] = useState(EMPTY_CREATE);
  const [confirmDeactivateId, setConfirmDeactivateId] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const podeGerenciar = resumo?.pode_gerenciar === true;

  const handleAuthError = useCallback(
    (err) => {
      if (err?.status === 401 || err?.status === 403) {
        onAuthError?.();
        return true;
      }
      return false;
    },
    [onAuthError]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, lista] = await Promise.all([
        fetchUsuariosPainelResumo(token),
        listUsuariosPainel(token, {
          search,
          cargo: filtroCargo,
          ativo: filtroAtivo,
        }),
      ]);
      setResumo(sum);
      setItens(lista);
      setDrafts(Object.fromEntries(lista.map((u) => [u.id, usuarioToDraft(u)])));
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(mapUsuarioPainelError(err, 'Erro ao carregar usuários'));
      }
    } finally {
      setLoading(false);
    }
  }, [token, search, filtroCargo, filtroAtivo, handleAuthError]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const createUser = async () => {
    if (!creating.username?.trim() || !creating.password) {
      setError('Informe usuário e senha para criar o acesso.');
      return;
    }
    setSavingId('new');
    setError(null);
    setSuccess(null);
    try {
      await createUsuarioPainel(token, {
        username: creating.username.trim(),
        password: creating.password,
        email: creating.email?.trim() || '',
        nome_exibicao: creating.nome_exibicao?.trim() || '',
        telefone: creating.telefone?.trim() || '',
        cargo: creating.cargo,
        observacao: creating.observacao || '',
        is_active: !!creating.is_active,
      });
      setCreating(EMPTY_CREATE);
      setSuccess('Usuário criado.');
      await load();
    } catch (err) {
      if (!handleAuthError(err)) setError(mapUsuarioPainelError(err, 'Erro ao criar usuário'));
    } finally {
      setSavingId(null);
    }
  };

  const saveUser = async (id) => {
    const form = drafts[id];
    if (!form) return;
    setSavingId(id);
    setError(null);
    setSuccess(null);
    try {
      const body = {
        email: form.email?.trim() || '',
        nome_exibicao: form.nome_exibicao?.trim() || '',
        telefone: form.telefone?.trim() || '',
        cargo: form.cargo,
        observacao: form.observacao || '',
        is_active: !!form.is_active,
      };
      if (form.password?.trim()) body.password = form.password;
      await updateUsuarioPainel(token, id, body);
      setSuccess('Usuário atualizado.');
      await load();
    } catch (err) {
      if (!handleAuthError(err)) setError(mapUsuarioPainelError(err, 'Erro ao salvar usuário'));
    } finally {
      setSavingId(null);
    }
  };

  const deactivateUser = async (id) => {
    if (confirmDeactivateId !== id) {
      setConfirmDeactivateId(id);
      return;
    }
    setSavingId(id);
    setError(null);
    setSuccess(null);
    try {
      await deactivateUsuarioPainel(token, id);
      setConfirmDeactivateId(null);
      setSuccess('Usuário desativado.');
      await load();
    } catch (err) {
      if (!handleAuthError(err)) setError(mapUsuarioPainelError(err, 'Erro ao desativar usuário'));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="text-primary shrink-0" size={22} />
          <div>
            <h2 className="text-lg font-display text-primary">Usuários do painel</h2>
            <p className="text-xs text-muted-foreground">
              Acesso ao login em <code className="text-[11px]">#/admin</code> — não confundir com usuário da
              máquina.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="ml-auto p-2.5 min-w-[44px] min-h-[44px] rounded-lg border border-border text-muted-foreground hover:text-foreground disabled:opacity-50"
          title="Atualizar"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {resumo && (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-border bg-card/40 px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Total</p>
            <p className="text-2xl font-display text-foreground tabular-nums">
              {resumo.total_usuarios ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-emerald-400/90">Ativos</p>
            <p className="text-2xl font-display text-emerald-400 tabular-nums">
              {resumo.usuarios_ativos ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card/40 px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Inativos</p>
            <p className="text-2xl font-display text-muted-foreground tabular-nums">
              {resumo.usuarios_inativos ?? 0}
            </p>
          </div>
        </section>
      )}

      {!podeGerenciar && resumo && (
        <p className="text-sm text-amber-400/90 border border-amber-500/30 rounded-lg px-3 py-2">
          Seu perfil é <strong>operador</strong>: você pode consultar a lista, mas não criar nem editar
          cadastros.
        </p>
      )}

      <section className="flex flex-col md:flex-row flex-wrap gap-2">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Buscar usuário, e-mail ou nome…"
          className="flex-1 min-w-[200px] h-10 px-3 rounded-lg bg-muted border border-border text-sm"
        />
        <select
          value={filtroCargo}
          onChange={(e) => setFiltroCargo(e.target.value)}
          className="h-10 px-3 rounded-lg bg-muted border border-border text-sm"
          aria-label="Filtrar cargo"
        >
          <option value="">Todos os cargos</option>
          <option value="administrador">Administrador</option>
          <option value="operador">Operador</option>
        </select>
        <select
          value={filtroAtivo}
          onChange={(e) => setFiltroAtivo(e.target.value)}
          className="h-10 px-3 rounded-lg bg-muted border border-border text-sm"
          aria-label="Filtrar ativo"
        >
          <option value="">Ativos e inativos</option>
          <option value="true">Somente ativos</option>
          <option value="false">Somente inativos</option>
        </select>
      </section>

      {error && (
        <p className="text-sm text-destructive border border-destructive/30 rounded-lg px-3 py-2">{error}</p>
      )}
      {success && (
        <p className="text-sm text-emerald-400 border border-emerald-500/30 rounded-lg px-3 py-2">{success}</p>
      )}

      {podeGerenciar && (
        <section className="rounded-2xl border border-border bg-card/40 p-4 space-y-3">
          <h3 className="text-sm font-display text-secondary tracking-wider flex items-center gap-2">
            <Plus size={16} />
            Novo usuário
          </h3>
          <label className="block max-w-md">
            <span className="block text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
              Usuário (login)
            </span>
            <input
              type="text"
              autoComplete="off"
              value={creating.username}
              disabled={savingId === 'new'}
              onChange={(e) => setCreating({ ...creating, username: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-muted border border-border text-sm"
            />
          </label>
          <RowFields
            form={creating}
            disabled={savingId === 'new'}
            onChange={setCreating}
            showPasswordHint={false}
          />
          <button
            type="button"
            onClick={createUser}
            disabled={savingId === 'new'}
            className="h-10 px-4 rounded-lg bg-secondary text-secondary-foreground text-sm font-semibold hover:brightness-110 disabled:opacity-50"
          >
            Criar usuário
          </button>
        </section>
      )}

      {loading && itens.length === 0 ? (
        <p className="text-sm text-muted-foreground">Carregando usuários…</p>
      ) : itens.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum usuário encontrado com os filtros atuais.</p>
      ) : (
        <div className="space-y-3">
          {itens.map((user) => {
            const form = drafts[user.id] || usuarioToDraft(user);
            const busy = savingId === user.id;
            const isSelf = resumo?.usuario_atual_id != null && user.id === resumo.usuario_atual_id;
            return (
              <article
                key={user.id}
                className={cn(
                  'rounded-2xl border bg-card/40 p-4 space-y-3',
                  user.is_active ? 'border-border' : 'border-muted opacity-80'
                )}
              >
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate flex items-center gap-2">
                      <UserCog size={16} className="text-primary shrink-0" />
                      {user.nome_exibicao || user.username}
                      {isSelf && (
                        <span className="text-[10px] uppercase bg-primary/20 text-primary rounded px-1.5 py-0.5">
                          você
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      <span className="font-mono">{user.username}</span>
                      {' · '}
                      {cargoLabel(user.cargo)}
                      {user.is_superuser && ' · superuser'}
                      {!user.is_active && ' · inativo'}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Último acesso: {formatDateTime(user.last_login)}
                    </p>
                  </div>
                </div>

                {podeGerenciar ? (
                  <>
                    <RowFields
                      form={form}
                      disabled={busy}
                      showPasswordHint
                      onChange={(next) => setDrafts((prev) => ({ ...prev, [user.id]: next }))}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => saveUser(user.id)}
                        disabled={busy}
                        className="flex items-center gap-2 h-10 px-3 rounded-lg border border-primary/50 text-primary hover:bg-primary/10 text-sm disabled:opacity-50"
                      >
                        <Save size={15} />
                        Salvar
                      </button>
                      {user.is_active && (
                        <button
                          type="button"
                          onClick={() => deactivateUser(user.id)}
                          disabled={busy || isSelf}
                          title={isSelf ? 'Não é possível desativar a si mesmo' : undefined}
                          className={cn(
                            'flex items-center gap-2 h-10 px-3 rounded-lg border text-sm disabled:opacity-50',
                            confirmDeactivateId === user.id
                              ? 'border-destructive text-destructive bg-destructive/10'
                              : 'border-border text-muted-foreground hover:text-destructive hover:border-destructive/50'
                          )}
                        >
                          <UserX size={15} />
                          {confirmDeactivateId === user.id ? 'Confirmar desativação' : 'Desativar'}
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-muted-foreground text-xs">E-mail</dt>
                      <dd className="truncate">{user.email || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground text-xs">Telefone</dt>
                      <dd>{user.telefone || '—'}</dd>
                    </div>
                    {user.observacao ? (
                      <div className="sm:col-span-2">
                        <dt className="text-muted-foreground text-xs">Observação</dt>
                        <dd className="text-muted-foreground">{user.observacao}</dd>
                      </div>
                    ) : null}
                  </dl>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}