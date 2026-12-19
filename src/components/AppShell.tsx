import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LogOut,
  Menu,
  X,
  ExternalLink,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  User,
  History,
  ShieldCheck,
  HelpCircle,
  Volume2,
  Music,
  Fan,
  Star,
  Banknote,
  ScrollText,
  CircleUser,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGame } from '../context/GameContext';
import { formatInrFromCents, SUPPORT_TELEGRAM_URL } from '../lib/format';
import { HowToPlayModal } from './HowToPlayModal';
import { MenuInfoModals, type MenuModalType } from './MenuInfoModals';

const AVATAR_OPTIONS = Array.from({ length: 10 }, (_, i) => `/assets/aistudio/avatars/av_${i}.png`);

interface AppShellProps {
  children: React.ReactNode;
  compactFooter?: boolean;
}

interface MenuToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  label: string;
}

function MenuToggleSwitch({ checked, onChange, label }: MenuToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
        checked
          ? 'bg-[#22a53d] border-[#22a53d]'
          : 'bg-[#2b2d30] border-[#45474c]'
      }`}
    >
      <span
        className={`inline-block h-[16px] w-[16px] rounded-full transition-transform shadow-sm ${
          checked
            ? 'translate-x-[18px] bg-white'
            : 'translate-x-[2px] bg-[#9b9ea3]'
        }`}
      />
    </button>
  );
}

export function AppShell({ children, compactFooter = false }: AppShellProps) {
  const { user, logout, adminUnlocked } = useAuth();
  const {
    soundEnabled,
    toggleSound,
    musicEnabled,
    toggleMusic,
    animationEnabled,
    toggleAnimation,
  } = useGame();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [activeInfoModal, setActiveInfoModal] = useState<MenuModalType>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('aviator_user_avatar');
      if (saved && AVATAR_OPTIONS.includes(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return AVATAR_OPTIONS[0];
  });

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' || location.pathname === '/game-Real' : location.pathname.startsWith(path);

  useEffect(() => {
    if (!drawerOpen) {
      setAvatarPickerOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const handleSelectAvatar = (src: string) => {
    setSelectedAvatar(src);
    setAvatarPickerOpen(false);
    try {
      localStorage.setItem('aviator_user_avatar', src);
    } catch {
      // ignore storage errors
    }
  };

  const handleLogout = async () => {
    setDrawerOpen(false);
    await logout();
    navigate('/');
  };

  const openInfoModal = (modal: MenuModalType) => {
    setDrawerOpen(false);
    setActiveInfoModal(modal);
  };

  const menuRowClass = (active = false) =>
    `w-full flex items-center gap-3.5 h-[46px] px-4 text-[14px] font-medium border-b border-white/[0.07] last:border-b-0 transition-colors text-left cursor-pointer ${
      active
        ? 'bg-[#2c2e33] text-white'
        : 'bg-[#232427] text-zinc-100 hover:bg-[#2c2e33] hover:text-white'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#0e0e10] text-zinc-100 overflow-x-hidden">
      {/* Slim Header matching reference screenshot */}
      <header className="sticky top-0 z-40 h-12 bg-[#1b1c1d] border-b border-white/8">
        <div className="max-w-[1680px] mx-auto h-full px-2.5 sm:px-3.5 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand Logo + solid amber How to play? pill */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              to="/"
              aria-label="Aviator Home"
              className="flex items-center whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e50924] rounded-md"
            >
              <img
                src="/assets/aistudio/aviator_wordmark.png"
                alt="Aviator"
                className="h-6 sm:h-7 w-auto block object-contain select-none"
                draggable={false}
              />
            </Link>

            <button
              type="button"
              onClick={() => setHowToPlayOpen(true)}
              title="How to play?"
              className="inline-flex items-center gap-1 h-7 px-2.5 sm:px-3 rounded-full bg-[#f5a623] hover:bg-[#fbbf24] text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-zinc-900/80 shrink-0" />
              <span className="hidden sm:inline">How to play?</span>
            </button>
          </div>

          {/* Right: Balance (or Sign In) + Hairline Divider + Always-Visible Menu Bar */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user ? (
              <Link
                to="/profile"
                className="inline-flex items-baseline gap-1 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
              >
                <span className="font-mono font-bold text-sm sm:text-[15px] text-[#22c55e] tabular-nums">
                  {formatInrFromCents(user.balance_cents)}
                </span>
                <span className="text-[11px] sm:text-xs font-mono font-medium text-zinc-300">
                  INR
                </span>
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-[#22a53d] hover:bg-[#1e9436] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
            )}

            <span className="h-6 w-px bg-white/15 shrink-0" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label="Toggle Menu"
              aria-expanded={drawerOpen}
              className="inline-flex items-center justify-center w-9 h-9 rounded-md text-zinc-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer shrink-0"
            >
              {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Top-Right Menu Dropdown matching reference design */}
      {drawerOpen && (
        <>
          <div
            className="fixed inset-0 top-12 z-40 bg-black/50"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <nav
            aria-label="Main menu"
            className="fixed right-2 sm:right-2.5 top-[50px] z-50 w-[min(340px,calc(100vw-16px))] bg-[#1e1f22] border border-white/10 rounded-[14px] shadow-[0_18px_48px_rgba(0,0,0,0.68)] max-h-[calc(100dvh-58px)] overflow-y-auto overflow-x-hidden"
          >
            {/* Top User Profile Header */}
            <div className="bg-[#232427] px-4 py-3.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-3">
                <img
                  src={selectedAvatar}
                  alt="Player avatar"
                  className="w-11 h-11 rounded-full object-cover shrink-0 border border-white/15 bg-[#121316]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold text-white tracking-tight truncate">
                    {user ? user.username : 'Guest Player'}
                  </p>
                  {user && (
                    <p className="text-[11px] font-mono text-zinc-400 truncate mt-0.5">
                      {user.id} · {formatInrFromCents(user.balance_cents)} INR
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setAvatarPickerOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-full bg-[#2a2b2f]/80 hover:bg-[#34363c] border border-white/20 text-zinc-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                >
                  <CircleUser className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                  <span className="flex flex-col text-[11px] leading-[1.12] font-medium text-left">
                    <span>Change</span>
                    <span>Avatar</span>
                  </span>
                </button>
              </div>

              {avatarPickerOpen && (
                <div className="mt-3 pt-3 border-t border-white/[0.08] grid grid-cols-5 gap-2">
                  {AVATAR_OPTIONS.map((src, idx) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => handleSelectAvatar(src)}
                      aria-label={`Select avatar ${idx + 1}`}
                      className={`aspect-square rounded-full overflow-hidden border-2 transition-transform hover:scale-105 cursor-pointer ${
                        selectedAvatar === src ? 'border-[#22c55e]' : 'border-transparent hover:border-white/40'
                      }`}
                    >
                      <img src={src} alt={`Avatar ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Audio & Animation Toggles Section */}
            <div className="bg-[#1b1c1e]">
              <div className="flex items-center justify-between h-[46px] px-4 border-b border-white/[0.07]">
                <div className="flex items-center gap-3.5">
                  <Volume2 className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                  <span className="text-[14px] font-medium text-zinc-100">Sound</span>
                </div>
                <MenuToggleSwitch
                  checked={soundEnabled}
                  onChange={toggleSound}
                  label="Toggle Sound"
                />
              </div>
              <div className="flex items-center justify-between h-[46px] px-4 border-b border-white/[0.07]">
                <div className="flex items-center gap-3.5">
                  <Music className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                  <span className="text-[14px] font-medium text-zinc-100">Music</span>
                </div>
                <MenuToggleSwitch
                  checked={musicEnabled}
                  onChange={toggleMusic}
                  label="Toggle Music"
                />
              </div>
              <div className="flex items-center justify-between h-[46px] px-4">
                <div className="flex items-center gap-3.5">
                  <Fan className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                  <span className="text-[14px] font-medium text-zinc-100">Animation</span>
                </div>
                <MenuToggleSwitch
                  checked={animationEnabled}
                  onChange={toggleAnimation}
                  label="Toggle Animation"
                />
              </div>
            </div>

            {/* Recessed Separator Strip matching reference screenshot */}
            <div className="h-[8px] bg-[#121315] border-y border-white/[0.05]" />

            {/* Core Menu Items matching reference screenshot */}
            <div className="bg-[#232427]">
              <button
                type="button"
                onClick={() => openInfoModal('free_bets')}
                className={menuRowClass(false)}
              >
                <Star className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                <span>Free Bets</span>
              </button>
              <Link
                to="/history"
                onClick={() => setDrawerOpen(false)}
                className={menuRowClass(isActive('/history'))}
              >
                <History className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                <span>My Bet History</span>
              </Link>
              <button
                type="button"
                onClick={() => openInfoModal('game_limits')}
                className={menuRowClass(false)}
              >
                <Banknote className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                <span>Game Limits</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setHowToPlayOpen(true);
                }}
                className={menuRowClass(false)}
              >
                <HelpCircle className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                <span>How To Play</span>
              </button>
              <button
                type="button"
                onClick={() => openInfoModal('game_rules')}
                className={menuRowClass(false)}
              >
                <ScrollText className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                <span>Game Rules</span>
              </button>
              <button
                type="button"
                onClick={() => openInfoModal('provably_fair')}
                className={menuRowClass(false)}
              >
                <ShieldCheck className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                <span>Provably Fair Settings</span>
              </button>
            </div>

            {/* Recessed Separator Strip */}
            <div className="h-[8px] bg-[#121315] border-y border-white/[0.05]" />

            {/* Existing Wallet, Team, Support & Account Sections in Matching Design */}
            <div className="bg-[#232427]">
              <Link
                to="/deposit"
                onClick={() => setDrawerOpen(false)}
                className={menuRowClass(isActive('/deposit'))}
              >
                <ArrowDownLeft className="w-[18px] h-[18px] text-[#22c55e] shrink-0" />
                <span>Deposit</span>
              </Link>
              <Link
                to="/withdrawal"
                onClick={() => setDrawerOpen(false)}
                className={menuRowClass(isActive('/withdrawal'))}
              >
                <ArrowUpRight className="w-[18px] h-[18px] text-amber-400 shrink-0" />
                <span>Withdrawal</span>
              </Link>
              <Link
                to="/team"
                onClick={() => setDrawerOpen(false)}
                className={menuRowClass(isActive('/team'))}
              >
                <Users className="w-[18px] h-[18px] text-sky-400 shrink-0" />
                <span>Team</span>
              </Link>
              <a
                href={SUPPORT_TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setDrawerOpen(false)}
                className={menuRowClass(false)}
              >
                <ExternalLink className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                <span>Support</span>
              </a>
              <Link
                to="/profile"
                onClick={() => setDrawerOpen(false)}
                className={menuRowClass(isActive('/profile'))}
              >
                <User className="w-[18px] h-[18px] text-zinc-400 shrink-0" />
                <span>Profile</span>
              </Link>
              {(user?.role === 'admin' || adminUnlocked) && (
                <Link
                  to="/admin"
                  onClick={() => setDrawerOpen(false)}
                  className="w-full flex items-center gap-3.5 h-[46px] px-4 text-[14px] font-medium bg-[#2a1a1d] hover:bg-[#352024] text-white border-t border-white/[0.07] transition-colors"
                >
                  <ShieldCheck className="w-[18px] h-[18px] text-[#e50924] shrink-0" />
                  <span>Admin Console</span>
                </Link>
              )}
            </div>

            {/* Footer Auth Actions */}
            <div className="px-3 py-2.5 bg-[#1b1c1e] border-t border-white/[0.07]">
              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 h-10 px-3 rounded-lg bg-[#e1273d]/20 border border-[#e1273d]/40 text-[13px] font-semibold text-red-300 hover:bg-[#e1273d]/30 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center justify-center h-10 px-3 rounded-lg bg-[#232427] border border-white/15 text-[13px] font-semibold text-white hover:bg-[#2f3136] transition-colors"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center justify-center h-10 px-3 rounded-lg bg-[#22a53d] hover:bg-[#1e9436] text-[13px] font-semibold text-white transition-colors"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </>
      )}

      <HowToPlayModal open={howToPlayOpen} onClose={() => setHowToPlayOpen(false)} />
      <MenuInfoModals activeModal={activeInfoModal} onClose={() => setActiveInfoModal(null)} />

      {/* Main Content */}
      <main className="flex-1 w-full">{children}</main>

      {/* Footer */}
      {!compactFooter && (
        <footer className="border-t border-white/8 bg-[#121318] py-4 px-4 mt-8">
          <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-400">
            <p className="font-medium text-zinc-400">
              Aviator Game Online · 18+ Responsible Play
            </p>
            <div className="flex flex-wrap items-center justify-center gap-5">
              <Link to="/history" className="hover:text-white transition-colors">
                History
              </Link>
              <Link to="/compliance" className="hover:text-white transition-colors">
                Compliance
              </Link>
              <Link to="/settings" className="hover:text-white transition-colors">
                Settings
              </Link>
              <Link to="/admin" className="hover:text-white transition-colors">
                Admin
              </Link>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
