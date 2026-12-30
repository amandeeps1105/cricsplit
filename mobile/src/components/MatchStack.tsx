import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Easing, PanResponder, View, useWindowDimensions } from "react-native";
import { TicketRoom } from "@/components/ground";
import { InfoTip } from "@/components/InfoTip";
import { T } from "@/components/pavilion";
import { tick } from "@/lib/haptics";
import { useColors } from "@/theme/colors";
import { font } from "@/theme/fonts";
import { Press } from "./Press";

/** How far each ticket behind peeks out below the one before it. */
const PEEK = 13;
const SEEN = "cs-stack-seen";
const EASE = Easing.bezier(0.22, 0.8, 0.25, 1);
/** How far a ticket swings out to the side, in widths of the screen. */
const OUT = 1.12;

/** Coming in from the left: slower to start than EASE, so the eye can follow it. */
const COME = Easing.bezier(0.33, 0, 0.2, 1);

/**
 * The movement of one pile, outside React: React only knows which ticket is in front, every ticket keeps its own place and slides there.
 * React is told once the movement is over: drawing a ticket takes the phone long enough to swallow a movement that has just started
 * (owner, 30 Dec 2026: the swipe to the right couldn't be seen). A ticket is never rebuilt while it moves (owner, 30 Dec 2026: the pile flashed).
 * Moved by JavaScript, not on the graphics side: there, a screen redrawn in the middle of a movement could leave a ticket standing
 * half-way (owner, 30 Dec 2026: it got stuck). Whatever happens, `settle` puts every ticket in its place.
 * `x`: how far to the side; `depth`: its place in the pile (0 = front); `seen`: 0 or 1; `z`: which one is drawn over which.
 */
class Pile {
  readonly cards: { x: Animated.Value; depth: Animated.Value; seen: Animated.Value; z: Animated.Value }[];
  readonly handlers;
  private w = 360;
  private calm = false;
  private busy = false;
  private touched = false;
  private top = 0;
  private counters = new Set<() => void>();
  /** For the count below the pile ("2 of 7"): it changes at the swipe, not when the movement is over. */
  readonly watch = (f: () => void) => { this.counters.add(f); return () => { this.counters.delete(f); }; };
  readonly place = () => this.top;
  private turnTo(top: number) { this.top = top; this.counters.forEach((f) => f()); }
  private pulling: number | null = null;
  private readonly peek: number;

  constructor(private readonly n: number, private readonly show: (top: number) => void) {
    this.peek = Math.min(2, n - 1);
    this.cards = Array.from({ length: n }, (_v, i) => ({
      x: new Animated.Value(0), depth: new Animated.Value(Math.min(i, this.peek)), seen: new Animated.Value(i <= this.peek ? 1 : 0), z: new Animated.Value(n - i) }));
    this.handlers = PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      // A new swipe while the last one is still moving: that one is finished at once, so no swipe is ever lost.
      onPanResponderGrant: () => { if (this.busy) this.settle(); },
      onPanResponderMove: (_e, g) => this.drag(g.dx),
      onPanResponderRelease: (_e, g) => {
        const far = Math.abs(g.dx) > this.w * 0.24 || (Math.abs(g.vx) > 0.45 && Math.abs(g.dx) > 28);
        if (far) this.go(g.dx < 0 ? 1 : -1);
        else this.letGo();
      },
      onPanResponderTerminate: () => this.letGo(),
    }).panHandlers;
  }

  setup(w: number, calm: boolean) { this.w = w; this.calm = calm; }

  private at(i: number) { return (i - this.top + this.n) % this.n; }
  private to(v: Animated.Value, toValue: number, duration: number, easing = EASE) {
    return Animated.timing(v, { toValue, duration, easing, useNativeDriver: false });
  }
  /** Which one is over which: the front one on top. */
  private stack() { this.cards.forEach((card, i) => card.z.setValue(this.n - this.at(i))); }
  /** Every ticket but `skip` slides to its place. */
  private lay(ms: number, skip = -1, easing = EASE) {
    return Animated.parallel(this.cards.flatMap((card, i) => {
      if (i === skip) return [];
      const p = this.at(i);
      const depth = Math.min(p, this.peek);
      const seen = p <= this.peek ? 1 : 0;
      if (!ms) { card.x.setValue(0); card.depth.setValue(depth); card.seen.setValue(seen); return []; }
      return [this.to(card.depth, depth, ms, easing), this.to(card.seen, seen, ms, easing)];
    }));
  }
  /** Counts the movements: one that was cut short must not finish the next one's work. */
  private turn = 0;
  private start(movement: Animated.CompositeAnimation, then: () => void) {
    const turn = ++this.turn;
    movement.start(() => { if (turn === this.turn) then(); });
  }
  /** Everything where it belongs, now. */
  private settle = () => {
    this.turn++;
    this.pulling = null;
    this.busy = false;
    this.lay(0);
    this.stack();
    this.show(this.top);
  };

  /** The finger is on it: to the left pulls the front one away, to the right brings the one before back in from the left. */
  private drag(dx: number) {
    if (this.busy) return;
    this.touched = true;
    const before = (this.top - 1 + this.n) % this.n;
    if (dx < 0) {
      if (this.pulling !== null) this.dropPulled();
      this.cards[this.top].x.setValue(dx);
      const lift = Math.min(1, (-dx / this.w) * 1.3);
      this.cards.forEach((card, i) => {
        const p = this.at(i);
        if (p === 0 || p > this.peek + 1) return;
        card.depth.setValue(Math.min(p - lift, this.peek));
        card.seen.setValue(p <= this.peek ? 1 : lift);
      });
    } else {
      if (this.pulling === null) {
        this.lay(0);
        this.pull(before);
      }
      // The left swipe backwards: it comes in with the finger, leaning, and the others step back to make room.
      this.cards[before].x.setValue(Math.min(0, dx - this.away));
      const back = Math.min(1, (dx / this.w) * 1.3);
      this.cards.forEach((card, i) => {
        const p = this.at(i);
        if (i === before || p > this.peek) return;
        card.depth.setValue(Math.min(p + back, this.peek));
        card.seen.setValue(p === this.peek ? 1 - back : 1);
      });
    }
  }
  /** Just out of sight on the left. */
  private get away() { return this.w - 20; }
  /** Set a ticket out of sight on the left, over the others, ready to come in. */
  private pull(i: number) {
    const card = this.cards[i];
    card.x.setValue(-this.away);
    card.depth.setValue(0);
    card.seen.setValue(1);
    card.z.setValue(this.n + 1);
    this.pulling = i;
  }
  private dropPulled() {
    this.pulling = null;
    this.lay(0);
    this.stack();
  }
  /** Not far enough: back to how it was. */
  private letGo() {
    if (this.busy) return;
    this.busy = true;
    const i = this.pulling;
    if (i === null) this.start(Animated.parallel([this.to(this.cards[this.top].x, 0, 240), this.lay(240)]), this.settle);
    else this.start(Animated.parallel([this.to(this.cards[i].x, -this.away, 220), this.lay(220, i)]), this.settle);
  }

  /** 1: the next older match; -1: back to the one before. */
  go(dir: 1 | -1) {
    if (this.busy || this.n < 2) return;
    this.busy = true;
    this.touched = true;
    tick();
    void AsyncStorage.setItem(SEEN, "1").catch(() => {});
    if (this.calm) {
      this.turnTo((this.top + dir + this.n) % this.n);
      return this.settle();
    }
    if (dir === 1) {
      const i = this.top;
      const card = this.cards[i];
      this.turnTo((i + 1) % this.n);
      this.start(Animated.parallel([this.lay(300, i), this.to(card.x, -this.w * OUT, 210, Easing.out(Easing.ease))]), () => {
        // Out of sight now: behind the others, and back in to the bottom of the pile.
        this.stack();
        card.depth.setValue(this.peek);
        this.start(this.to(card.x, 0, 310), () => {
          if (this.at(i) > this.peek) this.start(this.to(card.seen, 0, 140), this.settle);
          else this.settle();
        });
      });
      return;
    }
    const i = (this.top - 1 + this.n) % this.n;
    if (this.pulling === null) this.pull(i);
    this.pulling = null;
    this.turnTo(i);
    this.start(Animated.parallel([this.lay(440, i, COME), this.to(this.cards[i].x, 0, 440, COME)]), this.settle);
  }

  /** Once on this phone: the front ticket leans to the left and back, to show that the pile can be swiped. */
  nudge() {
    if (this.busy || this.touched || this.calm) return;
    void AsyncStorage.setItem(SEEN, "1").catch(() => {});
    const soft = Easing.inOut(Easing.ease);
    Animated.sequence([this.to(this.cards[this.top].x, -46, 400, soft), this.to(this.cards[this.top].x, 0, 600, soft)]).start();
  }
}

/**
 * Finished matches as a pile of tickets (website `MatchStack`, owner 26 Dec 2026): two peek out from below; a swipe to the left
 * puts the front one at the back and shows the next older match, to the right brings it back, round and round. "See All 7" lays
 * them out as a list. The first time, the front ticket nudges left once to show it can be swiped. No movement with "Reduce motion".
 */
export function MatchStack({ label, tickets, testID = "match-stack" }: { label: string; tickets: React.ReactNode[]; testID?: string }) {
  const { width } = useWindowDimensions();
  const n = tickets.length;
  const [front, setFront] = useState(0);
  const [all, setAll] = useState(false);
  const [calm, setCalm] = useState(false);
  const [h, setH] = useState(0);
  const pile = useMemo(() => new Pile(n, setFront), [n]);
  // A change in the list (a match reopened, say) starts from the newest again.
  const [count, setCount] = useState(n);
  if (count !== n) { setCount(n); setFront(0); }
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then(setCalm); }, []);
  useEffect(() => { pile.setup(width, calm); }, [pile, width, calm]);
  useEffect(() => {
    if (n < 2 || all || calm) return;
    let gone = false;
    const t = setTimeout(async () => {
      if (!gone && !(await AsyncStorage.getItem(SEEN).catch(() => "1")) && !gone) pile.nudge();
    }, 900);
    return () => { gone = true; clearTimeout(t); };
  }, [n, all, calm, pile]);

  if (n < 2 || all) {
    return (
      <View accessibilityLabel={label} style={{ gap: 12 }} testID={n < 2 ? testID : `${testID}-all`}>
        {tickets.map((t, i) => <View key={i}>{t}</View>)}
        {n >= 2 && <Footer text={`${n} matches`} button="Stack Them" onPress={() => setAll(false)} />}
      </View>
    );
  }
  const top = Math.min(front, n - 1);
  const peek = Math.min(2, n - 1);
  const place = (i: number) => (i - top + n) % n;
  // The ones in sight, the next in line and the one before (a swipe back brings it in): always the same tickets, never rebuilt.
  const drawn = tickets.map((_t, i) => i).filter((i) => place(i) <= peek + 1 || place(i) === n - 1);
  return (
    <View>
      <TicketRoom.Provider value={h}>
        <View accessibilityLabel={label} testID={testID} style={{ height: h ? h + peek * PEEK : undefined }} {...pile.handlers}>
          {drawn.map((i) => {
            const { x, depth, seen, z } = pile.cards[i];
            const p = place(i);
            return (
              <Animated.View key={i} testID={`${testID}-${i}`} pointerEvents={p === 0 ? "auto" : "none"} accessibilityElementsHidden={p !== 0} importantForAccessibility={p === 0 ? "auto" : "no-hide-descendants"}
                onLayout={(e) => { const tall = Math.ceil(e.nativeEvent.layout.height); setH((was) => (tall > was ? tall : was)); }}
                style={{ position: h || p ? "absolute" : "relative", left: 0, right: 0, top: 0, zIndex: z, opacity: seen, transformOrigin: "50% 100%",
                  transform: [{ translateX: x }, { translateY: Animated.multiply(depth, PEEK) },
                    { rotate: x.interpolate({ inputRange: [-width * OUT, 0, width * OUT], outputRange: ["-7deg", "0deg", "7deg"] }) },
                    { scale: depth.interpolate({ inputRange: [0, 2], outputRange: [1, 0.9] }) }] }}>
                {tickets[i]}
              </Animated.View>
            );
          })}
        </View>
      </TicketRoom.Provider>
      <Footer text={<Count pile={pile} n={n} />} button={`See All ${n}`} onPress={() => setAll(true)} tip
        actions={[{ label: "Next older match", go: () => pile.go(1) }, { label: "Match before", go: () => pile.go(-1) }]} />
    </View>
  );
}

function Count({ pile, n }: { pile: Pile; n: number }) {
  return <>{`${Math.min(useSyncExternalStore(pile.watch, pile.place, pile.place), n - 1) + 1} of ${n}`}</>;
}

function Footer({ text, button, onPress, tip, actions }: {
  text: React.ReactNode; button: string; onPress: () => void; tip?: boolean; actions?: { label: string; go: () => void }[];
}) {
  const c = useColors();
  return (
    <View style={{ marginTop: 4, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2 }}
      // A screen reader swipes up and down on the count to move through the pile.
      accessibilityActions={actions?.map((a) => ({ name: a.label }))}
      onAccessibilityAction={(e) => actions?.find((a) => a.label === e.nativeEvent.actionName)?.go()}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <T testID="stack-count" accessibilityLiveRegion="polite" style={{ color: c.muted, fontSize: 15, fontVariant: ["tabular-nums"] }}>{text}</T>
        {tip ? <InfoTip id="stack" label="swiping the tickets" /> : null}
      </View>
      <Press onPress={onPress} accessibilityRole="button" hitSlop={8} style={{ minHeight: 44, justifyContent: "center" }} testID="stack-toggle">
        <T style={{ fontFamily: font.semibold, fontSize: 15, textDecorationLine: "underline", textDecorationColor: c.line }}>{button}</T>
      </Press>
    </View>
  );
}
