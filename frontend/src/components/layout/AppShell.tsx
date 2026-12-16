import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ENABLE_SIMULATOR } from '../../api/client';
import { useApp } from '../../store/AppContext';
import {
  IconAnalytics,
  IconBell,
  IconCatalog,
  IconDashboard,
  IconFlame,
  IconInventory,
  IconLogout,
  IconMoreDots,
  IconOrders,
  IconPlus,
  IconSettings,
  IconSupplies,
  ShaurmekLogo,
} from '../icons/AppIcons';
import { NewSupplyModal } from '../modals/NewSupplyModal';
import { WriteOffModal } from '../modals/WriteOffModal';
import { AlertsDrawer } from '../modals/AlertsDrawer';
import { SimulatorPopover } from '../modals/SimulatorPopover';
import { MobileMoreSheet } from '../modals/MobileMoreSheet';
import { AccountSettingsModal } from '../modals/AccountSettingsModal';
import { ToastContainer } from '../modals/ToastContainer';
import { PageSkeleton } from '../modals/PageSkeleton';

const NAV_ITEMS: { to: string; label: string; icon: React.FC<{ size?: number; className?: string }>; managerOnly?: boolean }[] = [
  { to: '/', label: 'Дашборд', icon: IconDashboard },
  { to: '/orders', label: 'Касса и заказы', icon: IconOrders },
  { to: '/inventory', label: 'Склад', icon: IconInventory },
  { to: '/supplies', label: 'Поставки и закупки', icon: IconSupplies, managerOnly: true },
  { to: '/stoplist', label: 'Горячие и Стоп-лист', icon: IconFlame },
  { to: '/catalog', label: 'Меню и Техкарты', icon: IconCatalog, managerOnly: true },
  { to: '/analytics', label: 'Аналитика', icon: IconAnalytics, managerOnly: true },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Дашборд',
  '/orders': 'Касса и заказы',
  '/inventory': 'Склад',
  '/supplies': 'Поставки и закупки',
  '/stoplist': 'Горячие предложения и Стоп-лист',
  '/catalog': 'Меню и Техкарты',
  '/analytics': 'Аналитика',
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const {
    currentUser,
    isManager,
    logout,
    alerts,
    connectionMode,
    activeShift,
    cycleShift,
    openNewSupply,
    setAlertsOpen,
    simulatorOpen,
    setSimulatorOpen,
    simulatorRunning,
    simulatorSpeed,
    setMobileMoreOpen,
    setAccountSettingsOpen,
    isLoadingSkeleton,
  } = useApp();

  const connLabel =
    connectionMode === 'demo' ? 'Демо · Локально' : connectionMode === 'online' ? 'Онлайн' : 'Нет связи';
  const connDotCls =
    connectionMode === 'demo'
      ? 'bg-brand-amber'
      : connectionMode === 'online'
        ? 'bg-status-fresh animate-pulse'
        : 'bg-status-critical';
  const connTextCls =
    connectionMode === 'demo'
      ? 'text-status-expiring'
      : connectionMode === 'online'
        ? 'text-status-fresh'
        : 'text-status-critical';
  const connTitle =
    connectionMode === 'demo'
      ? 'Локальный демо-режим на мок-данных (бэкенд FastAPI ещё не подключён)'
      : connectionMode === 'online'
        ? 'Подключено к серверу по SSE (/api/v1/events)'
        : 'Нет соединения с сервером';

  const unreadAlerts = alerts.filter((a) => !a.acknowledged).length;
  const pageTitle = ROUTE_TITLES[location.pathname] || 'Дашборд';
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.managerOnly || isManager);
  const mobilePrimaryItems = isManager
    ? [
        { to: '/', label: 'Дашборд', icon: IconDashboard },
        { to: '/orders', label: 'Касса', icon: IconOrders },
        { to: '/inventory', label: 'Склад', icon: IconInventory },
        { to: '/supplies', label: 'Поставки', icon: IconSupplies },
      ]
    : [
        { to: '/', label: 'Дашборд', icon: IconDashboard },
        { to: '/orders', label: 'Касса', icon: IconOrders },
        { to: '/inventory', label: 'Склад', icon: IconInventory },
        { to: '/stoplist', label: 'Горячие', icon: IconFlame },
      ];
  const isMoreActive = isManager
    ? ['/stoplist', '/catalog', '/analytics'].includes(location.pathname)
    : false;
  const roleLabel = isManager ? 'Управляющий' : 'Кассир';

  return (
    <div className="min-h-screen flex bg-background-canvas text-foreground-primary overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-[260px] shrink-0 h-screen sticky top-0 bg-surface-card border-r-[1.5px] border-border-divider flex-col justify-between p-lg z-20">
        <div className="flex flex-col gap-xl">
          <NavLink to="/" className="flex items-center gap-md px-sm py-xs rounded-lg hover:bg-surface-muted/60 transition-colors">
            <ShaurmekLogo size={32} />
            <div className="flex flex-col min-w-0">
              <span className="text-[16px] leading-[22px] font-semibold text-foreground-primary">Шаурмек</span>
              <span className="text-[12px] leading-[16px] font-medium text-foreground-secondary">Точка #1 · Центр</span>
            </div>
          </NavLink>

          <nav aria-label="Основная навигация" className="flex flex-col gap-xs">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-md px-md py-sm rounded-lg text-[14px] leading-[20px] transition-colors ${
                      isActive
                        ? 'bg-surface-muted text-foreground-primary font-semibold'
                        : 'text-foreground-secondary hover:bg-surface-muted hover:text-foreground-primary font-normal'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon size={20} className={isActive ? 'text-primary' : 'text-foreground-secondary'} />
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer: Пользователь + Связь + Смена */}
        <div className="flex flex-col gap-sm">
          {currentUser && (
            <div className="px-md py-sm rounded-xl bg-surface-muted/70 border border-border-subtle flex items-center justify-between gap-sm">
              <div className="min-w-0">
                <div className="text-[13px] leading-[18px] font-semibold text-foreground-primary truncate">
                  {currentUser.fullName}
                </div>
                <div className="text-[11px] leading-[14px] font-medium text-foreground-secondary">
                  {roleLabel}
                </div>
              </div>
              <div className="flex items-center gap-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setAccountSettingsOpen(true)}
                  title="Настройки аккаунта"
                  aria-label="Настройки аккаунта"
                  className="touch-press w-8 h-8 rounded-lg border border-border-subtle bg-surface-card text-foreground-secondary hover:text-foreground-primary hover:bg-surface-muted flex items-center justify-center transition-colors cursor-pointer"
                >
                  <IconSettings size={15} />
                </button>
                <button
                  type="button"
                  onClick={logout}
                  title="Выйти из аккаунта"
                  aria-label="Выйти из аккаунта"
                  className="touch-press w-8 h-8 rounded-lg border border-border-subtle bg-surface-card text-foreground-secondary hover:text-status-critical hover:border-status-critical/40 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <IconLogout size={15} />
                </button>
              </div>
            </div>
          )}

          <div className="p-md rounded-xl bg-surface-muted border border-border-subtle flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm" title={connTitle}>
            <span className="text-[12px] leading-[16px] font-medium text-foreground-secondary">Связь</span>
            <span className={`inline-flex items-center gap-xs text-[12px] leading-[16px] font-medium ${connTextCls}`}>
              <span className={`w-2 h-2 rounded-full ${connDotCls}`} />
              {connLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={cycleShift}
            title={
              activeShift.id === 'closed'
                ? 'Вне рабочего графика (нажмите, чтобы переключить на Полную смену)'
                : 'Нажмите, чтобы переключить автосмену по времени и Полную (09:00 – 23:00)'
            }
            className="w-full flex items-center justify-between gap-sm group cursor-pointer"
          >
            <span
              className={`text-[12px] leading-[16px] font-medium truncate ${
                activeShift.id === 'closed' ? 'text-status-expiring' : 'text-foreground-secondary'
              }`}
            >
              Смена · {activeShift.label}
            </span>
            <span className="font-mono text-[12px] leading-[16px] font-medium text-foreground-muted group-hover:text-foreground-primary tabular-nums whitespace-nowrap shrink-0 transition-colors">
              {activeShift.hours}
            </span>
          </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-[72px] lg:pb-0">
        {/* Topbar */}
        <header className="h-[58px] lg:h-[64px] bg-surface-card border-b-[1.5px] border-border-header sticky top-0 z-20 px-lg lg:px-xl flex items-center justify-between gap-md">
          <div className="flex items-center gap-md min-w-0">
            <NavLink to="/" className="lg:hidden shrink-0">
              <ShaurmekLogo size={28} />
            </NavLink>
            <h1 className="hidden lg:block text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-foreground-primary truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-sm lg:gap-md relative">
            {/* Simulator trigger (manager-only + controlled independently via VITE_ENABLE_SIMULATOR) */}
            {isManager && ENABLE_SIMULATOR && connectionMode !== 'offline' && (
              <button
                type="button"
                data-simulator-trigger
                onClick={() => setSimulatorOpen(!simulatorOpen)}
                className="touch-press inline-flex items-center gap-xs h-[34px] lg:h-[36px] px-md rounded-full bg-surface-muted border border-border-subtle hover:border-border-strong transition-colors cursor-pointer"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    simulatorRunning ? 'bg-status-fresh' : 'bg-foreground-muted'
                  }`}
                />
                <span className="text-[12px] font-medium text-foreground-primary tabular-nums">
                  <span className="hidden sm:inline">Симулятор · </span>
                  {simulatorSpeed}x
                </span>
              </button>
            )}

            {isManager && ENABLE_SIMULATOR && connectionMode !== 'offline' && simulatorOpen && <SimulatorPopover />}

            {/* Notifications bell */}
            <button
              type="button"
              aria-label="Уведомления о сроках годности"
              onClick={() => setAlertsOpen(true)}
              className="relative inline-flex items-center justify-center w-[36px] h-[36px] lg:w-[40px] lg:h-[40px] rounded-lg bg-surface-card border border-border-subtle text-foreground-primary hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <IconBell size={19} />
              {unreadAlerts > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-status-critical text-surface-card font-mono text-[11px] font-medium tabular-nums">
                  {unreadAlerts}
                </span>
              )}
            </button>

            {/* Primary CTA */}
            {isManager && (
              <button
                type="button"
                onClick={() => openNewSupply()}
                className="hidden sm:inline-flex items-center justify-center gap-sm h-[38px] lg:h-[40px] px-md lg:px-lg rounded-lg bg-primary text-surface-card text-[14px] lg:text-[15px] font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                <IconPlus size={16} />
                <span>Принять поставку</span>
              </button>
            )}
          </div>
        </header>

        {/* Workspace */}
        <main className="p-lg lg:p-xl max-w-[1440px] w-full mx-auto flex-1">
          {isLoadingSkeleton ? <PageSkeleton /> : children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Мобильная навигация"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-card border-t-[1.5px] border-border-divider grid grid-cols-5 h-[56px]"
      >
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `touch-press flex flex-col items-center justify-center gap-0.5 text-[11px] leading-[14px] ${
                  isActive
                    ? 'text-foreground-primary font-semibold bg-surface-muted/70'
                    : 'text-foreground-secondary font-normal'
                }`
              }
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          className={`touch-press flex flex-col items-center justify-center gap-0.5 text-[11px] leading-[14px] cursor-pointer ${
            isMoreActive
              ? 'text-foreground-primary font-semibold bg-surface-muted/70'
              : 'text-foreground-secondary font-normal'
          }`}
        >
          <IconMoreDots size={18} />
          <span>Ещё</span>
        </button>
      </nav>

      {/* Modals & Drawers */}
      <NewSupplyModal />
      <WriteOffModal />
      <AccountSettingsModal />
      <AlertsDrawer />
      <MobileMoreSheet />
      <ToastContainer />
    </div>
  );
};
