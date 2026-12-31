const YEAR = new Date().getFullYear();

export function Footer() {
  return (
    <footer className="no-print mt-20 border-t border-white/[0.08] bg-obsidian/60">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-5 py-8 text-[12.5px] text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2">
          <img src="/assets/voxorix-mark.svg" alt="" className="h-5 w-5 opacity-80" />
          <span>© {YEAR} Voxorix. All rights reserved.</span>
        </div>
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Legal">
          <a href="/privacy" className="hover:text-white">Privacy</a>
          <a href="/terms" className="hover:text-white">Terms</a>
          <a href="/settings" className="hover:text-white">Settings</a>
          <a href="mailto:[CONFIRM: support email]" className="hover:text-white">Support</a>
        </nav>
      </div>
    </footer>
  );
}
