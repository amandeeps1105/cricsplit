import { type PressableProps, Pressable, type StyleProp, type ViewStyle } from "react-native";

/**
 * Anything you can tap that has no look of its own for it: fades while the finger is on it, and is dim while it can't be used
 * (owner, 30 Dec 2026: every button shows its state). The big buttons (`Button`, `SmallButton`…) have their own.
 */
export function Press({ style, ...rest }: Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle> }) {
  return <Pressable {...rest} style={({ pressed }) => [style, pressed ? { opacity: 0.55 } : rest.disabled ? { opacity: 0.5 } : null]} />;
}
