import { useCallback, useEffect, useState, type FormEvent } from "react";
import { KeyRound, Pencil, Plus, Search, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { api, buildQuery } from "../lib/api";
import type { User } from "../lib/types";
import { formatDateTime } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useI18n, usePageMessages } from "../i18n/I18nContext";
import {
  Badge,
  ErrorBanner,
  Field,
  Modal,
  PageHeader,
  PageLoading,
  Pagination,
} from "../components/ui";

interface RoleMeta {
  key: string;
  label: string;
  description: string;
}

const ROLE_LABELS: Record<string, { es: string; en: string }> = {
  superadmin: { es: "Superadministrador", en: "Super administrator" },
  admin: { es: "Administrador", en: "Administrator" },
  investigador: { es: "Investigador", en: "Researcher" },
  profesional_salud: { es: "Profesional de salud", en: "Health professional" },
  analista_datos: { es: "Analista de datos", en: "Data analyst" },
  auditor: { es: "Auditor", en: "Auditor" },
};

const ROLE_DESCRIPTIONS: Record<string, { es: string; en: string }> = {
  superadmin: {
    es: "Control total de la plataforma.",
    en: "Full control of the platform.",
  },
  admin: {
    es: "Gestión operativa, usuarios y configuración.",
    en: "Operational management, users and configuration.",
  },
  investigador: {
    es: "Datos, modelos, predicciones y reportes.",
    en: "Data, models, predictions and reports.",
  },
  profesional_salud: {
    es: "Evaluación de registros y predicciones.",
    en: "Assessment of records and predictions.",
  },
  analista_datos: {
    es: "Datasets, modelos y analítica.",
    en: "Datasets, models and analytics.",
  },
  auditor: {
    es: "Lectura de bitácora, reportes y métricas.",
    en: "Read-only access to audit log, reports and metrics.",
  },
};

const M = {
  es: {
    loadError: "No se pudieron cargar los usuarios.",
    createSuccess: "Usuario creado correctamente.",
    createError: "No se pudo crear el usuario.",
    updateSuccess: "Usuario actualizado.",
    updateError: "No se pudo actualizar.",
    resetSuccess: "Contraseña restablecida. El usuario deberá cambiarla al ingresar.",
    resetError: "No se pudo restablecer la contraseña.",
    eyebrow: "Administración",
    title: "Usuarios y roles",
    description:
      "Control de acceso basado en roles. Cada cambio queda registrado en la bitácora; no se eliminan cuentas, solo se desactivan.",
    newUser: "Nuevo usuario",
    leastPrivilege:
      "El principio de mínimo privilegio está activo: investigadores y analistas no administran usuarios; auditores solo leen bitácora, reportes y métricas. Solo un superadministrador puede crear otro superadministrador.",
    search: "Buscar",
    searchPlaceholder: "Nombre o correo…",
    role: "Rol",
    all: "Todos",
    status: "Estado",
    activePlural: "Activos",
    inactivePlural: "Inactivos",
    accounts: "Cuentas de la plataforma",
    registered: "{n} usuarios registrados",
    loading: "Cargando usuarios…",
    colUser: "Usuario",
    colRole: "Rol",
    colStatus: "Estado",
    colLastAccess: "Último acceso",
    colCreated: "Creado",
    colActions: "Acciones",
    active: "Activo",
    inactive: "Inactivo",
    never: "Nunca",
    edit: "Editar",
    resetPasswordTitle: "Restablecer contraseña",
    roleMatrix: "Matriz de roles",
    createTitle: "Nuevo usuario",
    createDescription: "La cuenta se crea activa. La contraseña debe cumplir la política de seguridad.",
    cancel: "Cancelar",
    creating: "Creando…",
    createUser: "Crear usuario",
    fullName: "Nombre completo",
    email: "Correo electrónico",
    tempPassword: "Contraseña temporal",
    passwordHint: "Mínimo 10 caracteres, mayúscula, minúscula, número y símbolo. El usuario deberá cambiarla.",
    editWithName: "Editar {name}",
    editUser: "Editar usuario",
    saving: "Guardando…",
    saveChanges: "Guardar cambios",
    resetTitle: "Restablecer contraseña",
    resetDescription: "Se asignará una nueva contraseña temporal a {email}.",
    resetAction: "Restablecer",
    newTempPassword: "Nueva contraseña temporal",
    newPasswordHint: "Mínimo 10 caracteres, con mayúscula, minúscula, número y símbolo.",
  },
  en: {
    loadError: "The users could not be loaded.",
    createSuccess: "User created successfully.",
    createError: "The user could not be created.",
    updateSuccess: "User updated.",
    updateError: "The user could not be updated.",
    resetSuccess: "Password reset. The user must change it at sign-in.",
    resetError: "The password could not be reset.",
    eyebrow: "Administration",
    title: "Users and roles",
    description:
      "Role-based access control. Every change is recorded in the audit log; accounts are not deleted, only deactivated.",
    newUser: "New user",
    leastPrivilege:
      "The principle of least privilege is active: researchers and analysts do not manage users; auditors only read the audit log, reports and metrics. Only a super administrator can create another super administrator.",
    search: "Search",
    searchPlaceholder: "Name or email…",
    role: "Role",
    all: "All",
    status: "Status",
    activePlural: "Active",
    inactivePlural: "Inactive",
    accounts: "Platform accounts",
    registered: "{n} registered users",
    loading: "Loading users…",
    colUser: "User",
    colRole: "Role",
    colStatus: "Status",
    colLastAccess: "Last sign-in",
    colCreated: "Created",
    colActions: "Actions",
    active: "Active",
    inactive: "Inactive",
    never: "Never",
    edit: "Edit",
    resetPasswordTitle: "Reset password",
    roleMatrix: "Role matrix",
    createTitle: "New user",
    createDescription: "The account is created active. The password must meet the security policy.",
    cancel: "Cancel",
    creating: "Creating…",
    createUser: "Create user",
    fullName: "Full name",
    email: "Email",
    tempPassword: "Temporary password",
    passwordHint: "At least 10 characters, uppercase, lowercase, number and symbol. The user must change it.",
    editWithName: "Edit {name}",
    editUser: "Edit user",
    saving: "Saving…",
    saveChanges: "Save changes",
    resetTitle: "Reset password",
    resetDescription: "A new temporary password will be assigned to {email}.",
    resetAction: "Reset",
    newTempPassword: "New temporary password",
    newPasswordHint: "At least 10 characters, with uppercase, lowercase, number and symbol.",
  },
};

export default function UsersPage() {
  const { user: currentUser, can } = useAuth();
  const { notify } = useToast();
  const tx = usePageMessages(M);
  const { lang } = useI18n();
  const [items, setItems] = useState<User[]>([]);
  const [roles, setRoles] = useState<RoleMeta[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState<User | null>(null);
  const [resetOpen, setResetOpen] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);

  const [newUser, setNewUser] = useState({
    email: "",
    full_name: "",
    role: "investigador",
    password: "",
    must_change_password: true,
  });
  const [editForm, setEditForm] = useState({ full_name: "", role: "", is_active: true });
  const [newPassword, setNewPassword] = useState("");

  const roleLabel = (key: string, fallback?: string) =>
    ROLE_LABELS[key]?.[lang] ?? fallback ?? key;

  const roleDescription = (key: string, fallback?: string) =>
    ROLE_DESCRIPTIONS[key]?.[lang] ?? fallback ?? "";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<{ items: User[]; total: number }>(
        `/users${buildQuery({ q, role, active: active === "" ? undefined : active === "true", page, page_size: pageSize })}`
      );
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx.loadError);
    } finally {
      setLoading(false);
    }
  }, [q, role, active, page, pageSize, tx.loadError]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.get<RoleMeta[]>("/users/roles").then(setRoles).catch(() => undefined);
  }, []);

  const createUser = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post("/users", newUser);
      notify(tx.createSuccess, "success");
      setCreateOpen(false);
      setNewUser({ email: "", full_name: "", role: "investigador", password: "", must_change_password: true });
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.createError, "error");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (user: User) => {
    setEditForm({ full_name: user.full_name, role: user.role, is_active: user.is_active });
    setEditOpen(user);
  };

  const saveEdit = async () => {
    if (!editOpen) return;
    setBusy(true);
    try {
      await api.patch(`/users/${editOpen.id}`, editForm);
      notify(tx.updateSuccess, "success");
      setEditOpen(null);
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.updateError, "error");
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    if (!resetOpen) return;
    setBusy(true);
    try {
      await api.post(`/users/${resetOpen.id}/reset-password`, {
        new_password: newPassword,
        must_change_password: true,
      });
      notify(tx.resetSuccess, "success");
      setResetOpen(null);
      setNewPassword("");
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.resetError, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={
          can("users", "write") ? (
            <button className="btn-accent" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              {tx.newUser}
            </button>
          ) : undefined
        }
      />

      <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-900">
        <ShieldCheck className="mr-1.5 inline h-4 w-4" />
        {tx.leastPrivilege}
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <section className="card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block lg:col-span-2">
            <span className="label">{tx.search}</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                className="input pl-9"
                placeholder={tx.searchPlaceholder}
                value={q}
                onChange={(event) => {
                  setQ(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </label>
          <label className="block">
            <span className="label">{tx.role}</span>
            <select
              className="input"
              value={role}
              onChange={(event) => {
                setRole(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{tx.all}</option>
              {roles.map((item) => (
                <option key={item.key} value={item.key}>
                  {roleLabel(item.key, item.label)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">{tx.status}</span>
            <select
              className="input"
              value={active}
              onChange={(event) => {
                setActive(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{tx.all}</option>
              <option value="true">{tx.activePlural}</option>
              <option value="false">{tx.inactivePlural}</option>
            </select>
          </label>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="text-sm font-bold text-ink">{tx.accounts}</h2>
            <p className="text-xs text-slate-500">{tx.registered.replace("{n}", String(total))}</p>
          </div>
        </div>
        {loading ? (
          <PageLoading label={tx.loading} />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{tx.colUser}</th>
                    <th>{tx.colRole}</th>
                    <th>{tx.colStatus}</th>
                    <th>{tx.colLastAccess}</th>
                    <th>{tx.colCreated}</th>
                    <th className="text-right">{tx.colActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-50 text-xs font-bold text-navy-700">
                            {item.full_name.slice(0, 1).toUpperCase()}
                          </span>
                          <div>
                            <p className="text-xs font-semibold text-ink">{item.full_name}</p>
                            <p className="text-[10px] text-slate-400">{item.email}</p>
                          </div>
                        </div>
                      </td>
                      <td><Badge tone="info">{roleLabel(item.role, item.role_label)}</Badge></td>
                      <td>
                        <Badge tone={item.is_active ? "success" : "danger"}>
                          {item.is_active ? tx.active : tx.inactive}
                        </Badge>
                      </td>
                      <td className="text-[11px]">{item.last_login_at ? formatDateTime(item.last_login_at) : tx.never}</td>
                      <td className="text-[11px]">{formatDateTime(item.created_at)}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                            title={tx.edit}
                            onClick={() => startEdit(item)}
                            disabled={!can("users", "write")}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            className="rounded-md p-1.5 text-amber-600 hover:bg-amber-50"
                            title={tx.resetPasswordTitle}
                            onClick={() => setResetOpen(item)}
                            disabled={!can("users", "write")}
                          >
                            <KeyRound className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={pageSize} total={total} onChange={setPage} />
          </>
        )}
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-bold text-ink">{tx.roleMatrix}</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {roles.map((item) => (
            <div key={item.key} className="rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
              <div className="flex items-center gap-2">
                {item.key === "auditor" ? (
                  <ShieldCheck className="h-4 w-4 text-navy-600" />
                ) : item.key === "superadmin" ? (
                  <UserCheck className="h-4 w-4 text-emerald-600" />
                ) : (
                  <UserX className="h-4 w-4 text-slate-400" />
                )}
                <p className="text-xs font-bold text-ink">{roleLabel(item.key, item.label)}</p>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{roleDescription(item.key, item.description)}</p>
            </div>
          ))}
        </div>
      </section>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={tx.createTitle}
        description={tx.createDescription}
        size="md"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setCreateOpen(false)}>{tx.cancel}</button>
            <button className="btn-accent" form="user-form" disabled={busy}>
              {busy ? tx.creating : tx.createUser}
            </button>
          </>
        }
      >
        <form id="user-form" onSubmit={createUser} className="space-y-3">
          <Field label={tx.fullName}>
            <input className="input" value={newUser.full_name} onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })} required minLength={3} />
          </Field>
          <Field label={tx.email}>
            <input type="email" className="input" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required />
          </Field>
          <Field label={tx.role}>
            <select className="input" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
              {roles
                .filter((item) => item.key !== "superadmin" || currentUser?.role === "superadmin")
                .map((item) => (
                  <option key={item.key} value={item.key}>
                    {roleLabel(item.key, item.label)}
                  </option>
                ))}
            </select>
          </Field>
          <Field
            label={tx.tempPassword}
            hint={tx.passwordHint}
          >
            <input type="password" className="input" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required minLength={10} />
          </Field>
        </form>
      </Modal>

      <Modal
        open={editOpen !== null}
        onClose={() => setEditOpen(null)}
        title={editOpen ? tx.editWithName.replace("{name}", editOpen.full_name) : tx.editUser}
        description={editOpen?.email}
        size="sm"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setEditOpen(null)}>{tx.cancel}</button>
            <button className="btn-accent" onClick={saveEdit} disabled={busy}>
              {busy ? tx.saving : tx.saveChanges}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={tx.fullName}>
            <input className="input" value={editForm.full_name} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} />
          </Field>
          <Field label={tx.role}>
            <select className="input" value={editForm.role} onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}>
              {roles
                .filter((item) => item.key !== "superadmin" || currentUser?.role === "superadmin")
                .map((item) => (
                  <option key={item.key} value={item.key}>
                    {roleLabel(item.key, item.label)}
                  </option>
                ))}
            </select>
          </Field>
          <Field label={tx.status}>
            <select className="input" value={editForm.is_active ? "true" : "false"} onChange={(e) => setEditForm({ ...editForm, is_active: e.target.value === "true" })}>
              <option value="true">{tx.active}</option>
              <option value="false">{tx.inactive}</option>
            </select>
          </Field>
        </div>
      </Modal>

      <Modal
        open={resetOpen !== null}
        onClose={() => setResetOpen(null)}
        title={tx.resetTitle}
        description={resetOpen ? tx.resetDescription.replace("{email}", resetOpen.email) : undefined}
        size="sm"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setResetOpen(null)}>{tx.cancel}</button>
            <button className="btn-accent" onClick={resetPassword} disabled={busy || newPassword.length < 10}>
              {busy ? tx.saving : tx.resetAction}
            </button>
          </>
        }
      >
        <Field label={tx.newTempPassword} hint={tx.newPasswordHint}>
          <input type="password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}
