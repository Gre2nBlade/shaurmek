import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, USE_MOCKS, apiClient } from '../../api/client';
import { useApp } from '../../store/AppContext';
import type { AuthUser, UserRole } from '../../types/inventory';
import { IconClose, IconTrash } from '../icons/AppIcons';
import { CustomSelect } from '../ui/CustomSelect';

const ROLE_OPTIONS = [
  { value: 'CASHIER', label: 'Кассир' },
  { value: 'MANAGER', label: 'Управляющий' },
];

export const AccountSettingsModal: React.FC = () => {
  const { currentUser, isManager, accountSettingsOpen, setAccountSettingsOpen, updateCurrentUser, pushToast } =
    useApp();

  const [tab, setTab] = useState<'account' | 'users'>('account');

  // Own profile name form
  const [profileName, setProfileName] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  // Own password change form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);

  // Manager employee management state
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('CASHIER');
  const [editSaving, setEditSaving] = useState(false);

  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPwd, setResetPwd] = useState('');
  const [resetSaving, setResetSaving] = useState(false);

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newUserPwd, setNewUserPwd] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('CASHIER');
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [userCreating, setUserCreating] = useState(false);

  const loadUsers = useCallback(async () => {
    if (!isManager) return;
    if (USE_MOCKS) {
      setUsers([
        { id: 'demo-manager', username: 'manager', fullName: 'Анна Соколова', role: 'MANAGER', isActive: true },
        { id: 'demo-cashier', username: 'cashier', fullName: 'Дмитрий Орлов', role: 'CASHIER', isActive: true },
      ]);
      return;
    }
    setLoadingUsers(true);
    try {
      const list = await apiClient.getUsers();
      setUsers(list);
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Не удалось загрузить сотрудников');
    } finally {
      setLoadingUsers(false);
    }
  }, [isManager, pushToast]);

  useEffect(() => {
    if (!accountSettingsOpen || !currentUser) return;
    setTab('account');
    setProfileName(currentUser.fullName);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
    setEditTargetId(null);
    setResetTargetId(null);
    setResetPwd('');
    setDeleteConfirmId(null);
    setUserFormError(null);
  }, [accountSettingsOpen, currentUser]);

  useEffect(() => {
    if (accountSettingsOpen && tab === 'users' && isManager) {
      loadUsers();
    }
  }, [accountSettingsOpen, tab, isManager, loadUsers]);

  useEffect(() => {
    if (!accountSettingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountSettingsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [accountSettingsOpen, setAccountSettingsOpen]);

  if (!accountSettingsOpen || !currentUser) return null;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = profileName.trim();
    if (!trimmed) {
      pushToast('error', 'Укажите имя и фамилию');
      return;
    }
    if (USE_MOCKS) {
      updateCurrentUser({ ...currentUser, fullName: trimmed });
      pushToast('success', 'Имя обновлено');
      return;
    }
    setProfileSaving(true);
    try {
      const updated = await apiClient.updateMe(trimmed);
      updateCurrentUser(updated);
      pushToast('success', 'Имя обновлено');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Не удалось обновить имя');
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('Заполните все поля');
      return;
    }
    if (newPassword.length < 4) {
      setPasswordError('Новый пароль должен содержать минимум 4 символа');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Новые пароли не совпадают');
      return;
    }
    if (USE_MOCKS) {
      pushToast('warning', 'В демо-режиме смена пароля доступна при подключении к серверу');
      return;
    }

    setPasswordSaving(true);
    try {
      await apiClient.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      pushToast('success', 'Пароль успешно изменён');
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : 'Не удалось изменить пароль');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSaveUserEdit = async (u: AuthUser) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      pushToast('error', 'Имя сотрудника не может быть пустым');
      return;
    }
    if (USE_MOCKS) {
      pushToast('warning', 'В демо-режиме редактирование сотрудников доступно при подключении к серверу');
      return;
    }
    setEditSaving(true);
    try {
      const updated = await apiClient.updateUser(u.id, { fullName: trimmed, role: editRole });
      setUsers((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      if (updated.id === currentUser.id) {
        updateCurrentUser(updated);
      }
      setEditTargetId(null);
      pushToast('success', 'Данные сотрудника обновлены');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Не удалось обновить данные');
    } finally {
      setEditSaving(false);
    }
  };

  const handleResetUserPassword = async (userId: string) => {
    if (resetPwd.length < 4) {
      pushToast('error', 'Пароль должен содержать минимум 4 символа');
      return;
    }
    if (USE_MOCKS) {
      pushToast('warning', 'В демо-режиме сброс пароля доступен при подключении к серверу');
      return;
    }
    setResetSaving(true);
    try {
      await apiClient.resetUserPassword(userId, resetPwd);
      setResetTargetId(null);
      setResetPwd('');
      pushToast('success', 'Пароль сотрудника обновлён');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Не удалось сбросить пароль');
    } finally {
      setResetSaving(false);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (USE_MOCKS) {
      pushToast('warning', 'В демо-режиме удаление сотрудников доступно при подключении к серверу');
      return;
    }
    setDeletingId(userId);
    try {
      await apiClient.deleteUser(userId);
      setUsers((prev) => prev.filter((row) => row.id !== userId));
      setDeleteConfirmId(null);
      pushToast('success', 'Сотрудник удалён');
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : 'Не удалось удалить сотрудника');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormError(null);

    if (!newFullName.trim() || newUsername.trim().length < 2 || newUserPwd.length < 4) {
      setUserFormError('Укажите имя, логин (от 2 симв.) и пароль (от 4 симв.)');
      return;
    }
    if (USE_MOCKS) {
      pushToast('warning', 'В демо-режиме добавление сотрудников доступно при подключении к серверу');
      return;
    }

    setUserCreating(true);
    try {
      await apiClient.createUser({
        username: newUsername.trim(),
        fullName: newFullName.trim(),
        password: newUserPwd,
        role: newUserRole,
      });
      setNewFullName('');
      setNewUsername('');
      setNewUserPwd('');
      setNewUserRole('CASHIER');
      pushToast('success', 'Сотрудник добавлен');
      await loadUsers();
    } catch (err) {
      setUserFormError(err instanceof ApiError ? err.message : 'Не удалось добавить сотрудника');
    } finally {
      setUserCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-md"
      onClick={() => setAccountSettingsOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Настройки аккаунта"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[580px] max-h-[90vh] overflow-y-auto bg-surface-card border border-border-subtle rounded-2xl p-lg lg:p-xl flex flex-col gap-lg shadow-[0_18px_48px_rgba(24,24,27,0.12)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-md">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2 className="text-[18px] leading-[24px] font-semibold text-foreground-primary">
              Настройки аккаунта
            </h2>
            <p className="text-[13px] text-foreground-secondary truncate">
              {currentUser.fullName} · @{currentUser.username}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAccountSettingsOpen(false)}
            aria-label="Закрыть настройки аккаунта"
            className="touch-press w-9 h-9 rounded-lg border border-border-subtle flex items-center justify-center text-foreground-secondary hover:bg-surface-muted cursor-pointer"
          >
            <IconClose size={16} />
          </button>
        </div>

        {/* Manager tabs */}
        {isManager && (
          <div className="inline-flex p-1 rounded-xl bg-surface-muted border border-border-subtle self-start">
            <button
              type="button"
              onClick={() => setTab('account')}
              className={`px-md py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                tab === 'account'
                  ? 'bg-surface-card text-foreground-primary shadow-sm'
                  : 'text-foreground-secondary hover:text-foreground-primary'
              }`}
            >
              Мой аккаунт
            </button>
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`px-md py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                tab === 'users'
                  ? 'bg-surface-card text-foreground-primary shadow-sm'
                  : 'text-foreground-secondary hover:text-foreground-primary'
              }`}
            >
              Сотрудники
            </button>
          </div>
        )}

        {/* Tab 1: Profile Name + Change Own Password */}
        {tab === 'account' && (
          <div className="flex flex-col gap-lg">
            <form
              onSubmit={handleProfileSave}
              className="p-md rounded-xl bg-surface-muted/60 border border-border-subtle flex flex-col gap-sm"
            >
              <span className="text-[13px] font-semibold text-foreground-primary">Профиль</span>
              <div className="flex items-center gap-sm">
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Имя и фамилия"
                  className="flex-1 h-[40px] px-md rounded-xl border border-border-subtle bg-surface-card text-[14px] text-foreground-primary focus:outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={profileSaving || !profileName.trim() || profileName.trim() === currentUser.fullName}
                  className="touch-press h-[40px] px-md rounded-lg border border-border-subtle bg-surface-card text-[13px] font-semibold text-foreground-primary hover:bg-surface-muted disabled:hover:bg-surface-card disabled:opacity-45 cursor-pointer"
                >
                  {profileSaving ? 'Сохранение…' : 'Сохранить имя'}
                </button>
              </div>
            </form>

            <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-md">
              <h3 className="text-[14px] font-semibold text-foreground-primary">Сменить пароль</h3>

              <div className="flex flex-col gap-xs">
                <label htmlFor="acc-cur-pwd" className="text-[13px] font-medium text-foreground-secondary">
                  Текущий пароль
                </label>
                <input
                  id="acc-cur-pwd"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="h-[42px] px-md rounded-xl border border-border-subtle bg-background-canvas text-[14px] text-foreground-primary focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                <div className="flex flex-col gap-xs">
                  <label htmlFor="acc-new-pwd" className="text-[13px] font-medium text-foreground-secondary">
                    Новый пароль
                  </label>
                  <input
                    id="acc-new-pwd"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Минимум 4 символа"
                    className="h-[42px] px-md rounded-xl border border-border-subtle bg-background-canvas text-[14px] text-foreground-primary placeholder:text-foreground-muted focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="flex flex-col gap-xs">
                  <label htmlFor="acc-confirm-pwd" className="text-[13px] font-medium text-foreground-secondary">
                    Повторите пароль
                  </label>
                  <input
                    id="acc-confirm-pwd"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-[42px] px-md rounded-xl border border-border-subtle bg-background-canvas text-[14px] text-foreground-primary focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {passwordError && (
                <div
                  role="alert"
                  className="px-md py-sm rounded-xl bg-status-critical-bg border border-status-critical/25 text-[13px] font-medium text-status-critical"
                >
                  {passwordError}
                </div>
              )}

              <div className="flex justify-end gap-sm pt-xs">
                <button
                  type="button"
                  onClick={() => setAccountSettingsOpen(false)}
                  className="h-[40px] px-md rounded-lg border border-border-subtle bg-surface-card text-[14px] font-semibold text-foreground-primary hover:bg-surface-muted cursor-pointer"
                >
                  Закрыть
                </button>
                <button
                  type="submit"
                  disabled={passwordSaving}
                  className="touch-press h-[40px] px-lg rounded-lg bg-primary text-surface-card text-[14px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {passwordSaving ? 'Сохранение…' : 'Сменить пароль'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Tab 2: Employees Management (Manager only) */}
        {tab === 'users' && isManager && (
          <div className="flex flex-col gap-lg">
            <div className="flex flex-col gap-sm">
              <h3 className="text-[14px] font-semibold text-foreground-primary">
                Сотрудники ({users.length})
              </h3>
              {loadingUsers ? (
                <div className="py-md text-[13px] text-foreground-secondary">Загрузка списка…</div>
              ) : (
                <div className="flex flex-col gap-sm">
                  {users.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const isEditing = editTargetId === u.id;
                    const isResetting = resetTargetId === u.id;
                    const isConfirmingDelete = deleteConfirmId === u.id;
                    return (
                      <div
                        key={u.id}
                        className="p-md rounded-xl bg-background-canvas border border-border-subtle flex flex-col gap-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-sm">
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-foreground-primary truncate">
                              {u.fullName}
                            </div>
                            <div className="font-mono text-[12px] text-foreground-secondary">
                              @{u.username} · {u.role === 'MANAGER' ? 'Управляющий' : 'Кассир'}
                            </div>
                          </div>

                          <div className="flex items-center gap-xs shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditTargetId(null);
                                } else {
                                  setEditTargetId(u.id);
                                  setEditName(u.fullName);
                                  setEditRole(u.role);
                                  setResetTargetId(null);
                                  setDeleteConfirmId(null);
                                }
                              }}
                              className="h-[32px] px-sm rounded-lg border border-border-subtle bg-surface-card text-[12px] font-semibold text-foreground-primary hover:bg-surface-muted cursor-pointer"
                            >
                              {isEditing ? 'Отмена' : 'Изменить'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (isResetting) {
                                  setResetTargetId(null);
                                  setResetPwd('');
                                } else {
                                  setResetTargetId(u.id);
                                  setResetPwd('');
                                  setEditTargetId(null);
                                  setDeleteConfirmId(null);
                                }
                              }}
                              className="h-[32px] px-sm rounded-lg border border-border-subtle bg-surface-card text-[12px] font-semibold text-foreground-primary hover:bg-surface-muted cursor-pointer"
                            >
                              {isResetting ? 'Отмена' : 'Пароль'}
                            </button>

                            {!isSelf &&
                              (isConfirmingDelete ? (
                                <div className="flex items-center gap-xs">
                                  <button
                                    type="button"
                                    disabled={deletingId === u.id}
                                    onClick={() => handleDeleteUser(u.id)}
                                    className="h-[32px] px-sm rounded-lg bg-status-critical text-surface-card text-[12px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                                  >
                                    Удалить
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirmId(null)}
                                    className="h-[32px] px-sm rounded-lg border border-border-subtle bg-surface-card text-[12px] font-medium text-foreground-secondary hover:bg-surface-muted cursor-pointer"
                                  >
                                    Нет
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteConfirmId(u.id);
                                    setEditTargetId(null);
                                    setResetTargetId(null);
                                  }}
                                  title="Удалить сотрудника"
                                  aria-label={`Удалить сотрудника ${u.fullName}`}
                                  className="w-[32px] h-[32px] rounded-lg border border-border-subtle bg-surface-card text-foreground-secondary hover:text-status-critical hover:border-status-critical/40 flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <IconTrash size={14} />
                                </button>
                              ))}
                          </div>
                        </div>

                        {isEditing && (
                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-sm pt-xs">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Имя и фамилия"
                              className="h-[36px] px-sm rounded-lg border border-border-subtle bg-surface-card text-[13px] text-foreground-primary focus:outline-none focus:border-primary"
                            />
                            <CustomSelect
                              size="sm"
                              value={editRole}
                              options={ROLE_OPTIONS}
                              onChange={(val) => setEditRole(val as UserRole)}
                              ariaLabel="Роль сотрудника"
                            />
                            <button
                              type="button"
                              disabled={editSaving}
                              onClick={() => handleSaveUserEdit(u)}
                              className="h-[36px] px-md rounded-lg bg-primary text-surface-card text-[13px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                            >
                              Сохранить
                            </button>
                          </div>
                        )}

                        {isResetting && (
                          <div className="flex items-center gap-sm pt-xs">
                            <input
                              type="password"
                              value={resetPwd}
                              onChange={(e) => setResetPwd(e.target.value)}
                              placeholder="Новый пароль (от 4 симв.)"
                              className="flex-1 h-[36px] px-sm rounded-lg border border-border-subtle bg-surface-card text-[13px] text-foreground-primary focus:outline-none focus:border-primary"
                            />
                            <button
                              type="button"
                              disabled={resetSaving}
                              onClick={() => handleResetUserPassword(u.id)}
                              className="h-[36px] px-md rounded-lg bg-primary text-surface-card text-[13px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                            >
                              Сохранить
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <form
              onSubmit={handleCreateUser}
              className="pt-md border-t border-border-subtle flex flex-col gap-md"
            >
              <h3 className="text-[14px] font-semibold text-foreground-primary">Добавить сотрудника</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Имя и фамилия"
                  className="h-[40px] px-md rounded-xl border border-border-subtle bg-background-canvas text-[13px] text-foreground-primary placeholder:text-foreground-muted focus:outline-none focus:border-primary"
                />
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="Логин (латиницей)"
                  className="h-[40px] px-md rounded-xl border border-border-subtle bg-background-canvas text-[13px] text-foreground-primary placeholder:text-foreground-muted focus:outline-none focus:border-primary"
                />
                <input
                  type="password"
                  value={newUserPwd}
                  onChange={(e) => setNewUserPwd(e.target.value)}
                  placeholder="Пароль (от 4 симв.)"
                  className="h-[40px] px-md rounded-xl border border-border-subtle bg-background-canvas text-[13px] text-foreground-primary placeholder:text-foreground-muted focus:outline-none focus:border-primary"
                />
                <CustomSelect
                  value={newUserRole}
                  options={ROLE_OPTIONS}
                  onChange={(val) => setNewUserRole(val as UserRole)}
                  ariaLabel="Роль сотрудника"
                />
              </div>

              {userFormError && (
                <div
                  role="alert"
                  className="px-md py-sm rounded-xl bg-status-critical-bg border border-status-critical/25 text-[13px] font-medium text-status-critical"
                >
                  {userFormError}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={userCreating}
                  className="touch-press h-[38px] px-lg rounded-lg bg-primary text-surface-card text-[13px] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {userCreating ? 'Создание…' : 'Добавить сотрудника'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
