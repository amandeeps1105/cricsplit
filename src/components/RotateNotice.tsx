import { PhoneRotateIcon } from "./icons";

/** Shown instead of the app when a phone is held sideways (see globals.css). */
export function RotateNotice() {
  return (
    <div className="rotate-notice night-sky fixed inset-0 z-[110] flex-col items-center justify-center gap-3 px-8 text-center text-white">
      <PhoneRotateIcon size={44} className="text-bail" />
      <p className="font-display text-[1.75rem] font-light tracking-[-0.04em]">Turn your phone upright</p>
      <p className="max-w-xs text-[15px] text-white/80">CricSplit is made for portrait. Rotate your phone to carry on.</p>
    </div>
  );
}
