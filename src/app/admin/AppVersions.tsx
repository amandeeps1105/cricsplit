import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/forms";
import { ui } from "@/components/ui";
import { adminSetAppVersion } from "@/lib/actions/admin";
import { Steady } from "@/components/Steady";

export interface AppVersionRow {
  platform: "android" | "ios";
  min_supported_version: string;
  latest_version: string;
  update_message: string | null;
  update_url: string | null;
}

const NAME = { android: "Android", ios: "iPhone" } as const;

/**
 * Mobile app versions (M1a.4). An app older than "Oldest allowed" shows only
 * "Please update CricSplit" with a button to the update link. Raise it only when
 * an old app would break.
 */
export function AppVersions({ rows }: { rows: AppVersionRow[] }) {
  return (
    <ul className="divide-y divide-line" aria-label="Mobile app versions"><Steady>
      {(["android", "ios"] as const).map((platform) => {
        const r = rows.find((x) => x.platform === platform);
        const id = (k: string) => `appv-${platform}-${k}`;
        return (
          <li key={platform}>
            <ActionForm action={adminSetAppVersion} className="space-y-3 py-4" success="Saved. Apps check this when they start.">
              <input type="hidden" name="platform" value={platform} />
              <p className="font-semibold">{NAME[platform]}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={id("min")} className={ui.label}>Oldest allowed</label>
                  <input id={id("min")} name="min" required pattern="\d{1,4}\.\d{1,4}\.\d{1,4}" inputMode="decimal"
                    defaultValue={r?.min_supported_version ?? "0.0.0"} className={ui.input} />
                </div>
                <div>
                  <label htmlFor={id("latest")} className={ui.label}>Latest</label>
                  <input id={id("latest")} name="latest" required pattern="\d{1,4}\.\d{1,4}\.\d{1,4}" inputMode="decimal"
                    defaultValue={r?.latest_version ?? "0.0.0"} className={ui.input} />
                </div>
              </div>
              <div>
                <label htmlFor={id("message")} className={ui.label}>Update message (optional)</label>
                <input id={id("message")} name="message" maxLength={200} defaultValue={r?.update_message ?? ""}
                  placeholder="This version is too old. Please update to keep using CricSplit." className={ui.input} />
              </div>
              <div>
                <label htmlFor={id("url")} className={ui.label}>Update link (optional)</label>
                <input id={id("url")} name="url" type="url" maxLength={500} defaultValue={r?.update_url ?? ""}
                  placeholder={platform === "android" ? "https://expo.dev/… (latest APK, later the Play link)" : "https://apps.apple.com/…"}
                  className={ui.input} />
              </div>
              <SubmitButton className={ui.buttonGhost} pending="Saving…">Save {NAME[platform]}</SubmitButton>
            </ActionForm>
          </li>
        );
      })}
    </Steady></ul>
  );
}
