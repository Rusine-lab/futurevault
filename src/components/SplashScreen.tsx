import { PROJECT_CLASS, PROJECT_TAGLINE } from '../types/futurevault';

interface SplashScreenProps {
  fadingOut: boolean;
}

export function SplashScreen({ fadingOut }: SplashScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading FUTUREVAULT"
      className={`fixed inset-0 z-[100] bg-[#182b4d] flex flex-col items-center justify-center p-6 transition-opacity duration-500 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center text-center max-w-md w-full">
        <img
          src="/assets/aistudio/Old_Money_Elegant_Monogram_Letter_Crown_Logo_06fb5dda.png"
          alt="FUTUREVAULT official logo"
          className="w-48 h-48 sm:w-56 sm:h-56 object-contain mb-3 animate-[splash-fade_700ms_cubic-bezier(0.16,1,0.3,1)_both]"
        />

        <p className="font-display text-sm sm:text-base font-medium text-slate-200 tracking-wide [text-wrap:balance] animate-[splash-fade_700ms_150ms_cubic-bezier(0.16,1,0.3,1)_both]">
          {PROJECT_TAGLINE}
        </p>

        <p className="text-xs text-slate-400 mt-2 animate-[splash-fade_700ms_250ms_cubic-bezier(0.16,1,0.3,1)_both]">
          Class {PROJECT_CLASS} · January 2027 – December 2028
        </p>

        <div className="w-52 h-[3px] bg-white/15 rounded-full overflow-hidden mt-8">
          <div className="h-full w-full bg-gold-400 origin-left animate-[splash-progress_2800ms_cubic-bezier(0.16,1,0.3,1)_forwards]" />
        </div>
      </div>
    </div>
  );
}
