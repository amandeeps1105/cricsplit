import { useState } from "react";
import { ActivityIndicator, Image, Modal, PanResponder, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PaymentRow } from "@shared/payments";
import { PROOF_MAX_CHANGES, PROOF_TEXT, proofStatus } from "@shared/proof";
import { discardProof, pickFromGallery, proofLink, replaceProof, uploadProof, type PickedProof } from "@/lib/proof";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { CheckIcon } from "./icons";
import { ErrorText, Hint, SmallButton, T } from "./pavilion";
import { Press } from "./Press";

/**
 * "Add payment screenshot" (section T, APP-ROUND 4l): the gallery, never the camera. Once it's
 * up, a small preview with Change and Remove. Same words as the website's ProofPicker.
 */
export function ProofPicker({ teamId, forPlayer, value, onChange, onUploading, compact = false, label = PROOF_TEXT.add, hint }: {
  teamId: string;
  /** Captain/treasurer recording a payment: the player the screenshot belongs to (section T2). */
  forPlayer?: string;
  value: PickedProof | null;
  onChange: (proof: PickedProof | null, removed?: boolean) => void;
  onUploading?: (busy: boolean) => void;
  compact?: boolean;
  label?: string;
  hint?: string;
}) {
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function uploading(b: boolean) {
    setBusy(b);
    onUploading?.(b);
  }

  async function pick() {
    setError(null);
    const uri = await pickFromGallery();
    if (!uri) return;
    uploading(true);
    const res = await uploadProof(uri, teamId, forPlayer);
    uploading(false);
    if ("error" in res) return setError(res.error);
    const old = value;
    onChange(res.proof);
    if (old) void discardProof(old.path).catch(() => {});
  }

  function remove() {
    const old = value;
    onChange(null, true);
    if (old) void discardProof(old.path).catch(() => {});
  }

  return (
    <View testID="proof-picker">
      {value ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.wash, padding: 10 }}>
          <Image source={{ uri: value.preview }} accessibilityLabel="Your payment screenshot" style={{ width: 48, height: 64, borderRadius: 8 }} />
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }} testID="proof-done">
            <CheckIcon size={16} strokeWidth={2.4} color={c.pitch} />
            <T style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 14 }}>{busy ? "Uploading…" : "Screenshot added"}</T>
          </View>
          <SmallButton title="Change" onPress={() => void pick()} disabled={busy} testID="proof-change" />
          <SmallButton title="Remove" danger onPress={remove} disabled={busy} testID="proof-remove" />
        </View>
      ) : compact ? (
        <SmallButton title={busy ? "Uploading…" : label} onPress={() => void pick()} busy={busy} testID="proof-add" />
      ) : (
        <Pressable onPress={() => void pick()} disabled={busy} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy }} testID="proof-add"
          style={({ pressed }) => ({ minHeight: 56, borderRadius: 16, borderWidth: 2, borderStyle: "dashed", borderColor: c.line, backgroundColor: c.wash,
            flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16, opacity: busy ? 0.7 : pressed ? 0.85 : 1 })}>
          {busy ? <ActivityIndicator color={c.ink} /> : null}
          <T style={{ fontFamily: font.semibold, fontSize: 15 }}>{busy ? "Uploading…" : label}</T>
        </Pressable>
      )}
      {!value && hint ? <Hint style={{ marginTop: 6 }}>{hint}</Hint> : null}
      {error ? <View style={{ marginTop: 6 }} accessibilityRole="alert"><ErrorText>{error}</ErrorText></View> : null}
    </View>
  );
}

/** A picture you can pinch to zoom, drag while zoomed, and double-tap to reset. */
function ZoomImage({ uri }: { uri: string }) {
  const { width, height } = useWindowDimensions();
  const [t, setT] = useState({ scale: 1, x: 0, y: 0 });
  const [pan] = useState(() => {
    // Gesture bookkeeping lives outside React state (it changes on every finger move).
    let cur = { scale: 1, x: 0, y: 0 };
    const s = { dist: 0, scale: 1, x: 0, y: 0, px: 0, py: 0, lastTap: 0 };
    const show = (next: typeof cur) => { cur = next; setT(next); };
    const dist = (ts: readonly { pageX: number; pageY: number }[]) => Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY);
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const ts = e.nativeEvent.touches;
        const now = Date.now();
        if (ts.length === 1 && now - s.lastTap < 300) { show({ scale: 1, x: 0, y: 0 }); s.lastTap = 0; return; }
        s.lastTap = now;
        Object.assign(s, { dist: ts.length >= 2 ? dist(ts) : 0, scale: cur.scale, x: cur.x, y: cur.y, px: ts[0]?.pageX ?? 0, py: ts[0]?.pageY ?? 0 });
      },
      onPanResponderMove: (e) => {
        const ts = e.nativeEvent.touches;
        if (ts.length >= 2) {
          if (!s.dist) { s.dist = dist(ts); s.scale = cur.scale; return; }
          show({ ...cur, scale: Math.min(5, Math.max(1, s.scale * (dist(ts) / s.dist))) });
        } else if (ts.length === 1 && cur.scale > 1) {
          show({ ...cur, x: s.x + ts[0].pageX - s.px, y: s.y + ts[0].pageY - s.py });
        }
      },
    });
  });
  return (
    <View style={{ flex: 1, overflow: "hidden" }} {...pan.panHandlers}>
      <Image source={{ uri }} resizeMode="contain" accessibilityLabel="Payment screenshot" testID="proof-full"
        style={{ width, height: height * 0.8, transform: [{ translateX: t.x }, { translateY: t.y }, { scale: t.scale }] }} />
    </View>
  );
}

/** Full screen on black, with Close. */
export function ProofModal({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!uri} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "#000", paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View style={{ alignItems: "flex-end", padding: 12 }}>
          <Press onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} testID="proof-close"
            style={{ minHeight: 44, minWidth: 64, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center", paddingHorizontal: 16 }}>
            <T style={{ color: "#fff", fontFamily: font.semibold }}>Close</T>
          </Press>
        </View>
        {uri ? <ZoomImage uri={uri} /> : null}
      </View>
    </Modal>
  );
}

/**
 * A payment's screenshot: a thumbnail (captain/treasurer, next to Approve) or a "View screenshot"
 * link. The 5-minute link is fetched when needed; the database decides who may see it.
 */
export function ProofView({ paymentId, thumbUrl, link = "View screenshot", label = "Open payment screenshot", testID = "proof-view" }: {
  paymentId: string; thumbUrl?: string | null; link?: string; label?: string; testID?: string;
}) {
  const c = useColors();
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState(false);
  async function open() {
    setError(false);
    // Links last 5 minutes: always ask for a fresh one when opening.
    const url = (await proofLink(paymentId).catch(() => null)) ?? thumbUrl ?? null;
    if (url) setUri(url);
    else setError(true);
  }
  return (
    <>
      {thumbUrl ? (
        <Press onPress={() => void open()} accessibilityRole="button" accessibilityLabel={label} testID={testID}>
          <Image source={{ uri: thumbUrl }} style={{ width: 48, height: 64, borderRadius: 8, backgroundColor: c.wash }} />
        </Press>
      ) : (
        <Press onPress={() => void open()} accessibilityRole="button" hitSlop={8} testID={testID} style={{ minHeight: 32, justifyContent: "center" }}>
          <T style={{ color: c.pitch, fontFamily: font.semibold, fontSize: 13, textDecorationLine: "underline" }}>{link}</T>
        </Press>
      )}
      {error ? <T style={{ color: c.muted, fontSize: 12 }}>Couldn&apos;t open it. Try again.</T> : null}
      <ProofModal uri={uri} onClose={() => setUri(null)} />
    </>
  );
}

/**
 * Under a player's own UPI payment (section T, MyProof.tsx on the website): View screenshot, and while
 * it's In Review, Change screenshot (or Add one if he gave only the UTR). At most 3 changes.
 * `recorded`: the captain recorded it (T2): view only.
 */
export function MyProof({ p, teamId, onChanged }: { p: PaymentRow; teamId: string; onChanged: () => void }) {
  const c = useColors();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (p.method !== "upi" || p.direction !== "in") return null;
  const status = proofStatus(p);
  const recorded = p.claimed_by_player === false;
  const hasProof = status === "kept";
  const changes = Number(p.proof_changes ?? 0);
  const canChange = !recorded && p.status === "claimed" && (!p.proof_added_at || changes < PROOF_MAX_CHANGES);
  if (!hasProof && status !== "deleted" && !canChange) return null;
  return (
    <View style={{ marginTop: 4, gap: 4 }} testID="my-proof">
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12 }}>
        {hasProof ? <ProofView paymentId={p.id} /> : null}
        {status === "deleted" ? <T style={{ color: c.faint, fontSize: 12 }}>{PROOF_TEXT.deleted}</T> : null}
        {canChange ? (
          <ProofPicker teamId={teamId} value={null} compact label={saving ? "Saving…" : hasProof ? "Change screenshot" : "Add screenshot"}
            onChange={(next) => {
              if (!next) return;
              setSaving(true);
              void replaceProof(p.id, next.path).then((r) => {
                setSaving(false);
                if ("error" in r) setError(r.error);
                else { setError(null); onChanged(); }
              });
            }} />
        ) : null}
      </View>
      {error ? <View accessibilityRole="alert"><ErrorText>{error}</ErrorText></View> : null}
    </View>
  );
}
