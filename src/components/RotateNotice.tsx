import { PhoneRotateIcon } from "./icons";

/** Shown instead of the app when a phone is held sideways (see globals.css). */
export function RotateNotice() {
  return (
    <div className="rotate-notice outfield-stripes fixed inset-0 z-50 flex-col items-center justify-center gap-3 px-8 text-center text-white">
      <PhoneRotateIcon size={44} className="text-bail" />
      <p className="font-display text-2xl font-bold">Turn your phone upright</p>
      <p className="max-w-xs text-sm text-board-text">CricSplit is made for portrait. Rotate your phone to carry on.</p>
    </div>
  );
}
