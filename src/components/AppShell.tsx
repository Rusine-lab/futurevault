import React, { useState } from 'react';
import {
  LogOut,
  Menu,
  X,
  Shield,
  Users,
} from 'lucide-react';
import {
  ActiveSession,
  PROJECT_CLASS,
  PROJECT_NAME,
} from '../types/futurevault';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
}

interface AppShellProps {
  session: ActiveSession;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  pageTitle: string;
  pageSubtitle?: string;
  headerAction?: React.ReactNode;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function AppShell({
  session,
  navItems,
  activeTab,
  onSelectTab,
  pageTitle,
  pageSubtitle,
  headerAction,
  onSignOut,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const roleLabel =
    session.accountType === 'ADMIN'
      ? session.adminRole || 'Administrator'
      : `Member #${String(session.memberNumber || 0).padStart(2, '0')}`;

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-navy-900 text-slate-100">
      {/* Brand header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full overflow-hidden border border-gold-400/50 bg-[#182b4d] shrink-0">
            <img
              src="/assets/aistudio/Old_Money_Elegant_Monogram_Letter_Crown_Logo_06fb5dda.png"
              alt="FUTUREVAULT logo"
              className="w-full h-full object-cover origin-[50%_43%] scale-[2.2]"
            />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-white truncate">
            {PROJECT_NAME}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-slate-300 hover:text-white rounded-md"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Main navigation">
        <div className="px-3 pb-2 text-[11px] font-medium text-slate-400">
          Class {PROJECT_CLASS} · {session.accountType === 'ADMIN' ? 'Administration' : 'Personal Ledger'}
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums shrink-0 ${
                    active ? 'text-teal-100' : 'text-gold-400'
                  }`}
                >
                  {item.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active user profile & sign out */}
      <div className="p-4 border-t border-white/10 shrink-0 space-y-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">{session.fullName}</div>
          <div className="text-xs text-slate-400 truncate">{roleLabel}</div>
          <div className="text-[11px] text-slate-500 truncate mt-0.5">{session.email}</div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center justify-center gap-2 h-9 px-3 text-xs font-medium text-slate-200 border border-white/15 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-navy-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[82vw] h-full shadow-2xl">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-navy-900 rounded-lg hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-navy-900 truncate">
                {pageTitle}
              </h1>
              {pageSubtitle && (
                <p className="text-xs text-slate-500 truncate hidden sm:block">
                  {pageSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {headerAction}
            {!headerAction && (
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
                {session.accountType === 'ADMIN' ? (
                  <Shield className="w-3.5 h-3.5 text-teal-700" />
                ) : (
                  <Users className="w-3.5 h-3.5 text-teal-700" />
                )}
                <span className="font-medium text-navy-900">{roleLabel}</span>
              </div>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1380px] w-full mx-auto">
          {children}
        </main>

        {/* Quiet Legal Footer */}
        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-4 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <span>
            {PROJECT_NAME} · Class {PROJECT_CLASS} · January 2027 – December 2028
          </span>
          <span>
            Financial record-keeping platform only — no money is transferred or held inside this application.
          </span>
        </footer>
      </div>
    </div>
  );
}
