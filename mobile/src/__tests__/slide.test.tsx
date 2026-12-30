/** Slide to submit: never back to the start once it's saved (owner, 30 Dec 2026). */
import { act, fireEvent, screen } from "@testing-library/react-native";
import { SlideSubmit } from "@/components/pavilion";
import { renderScreen } from "../../test/render";

jest.mock("@/lib/supabase", () => ({ supabase: { rpc: async () => ({ data: null }) } }));

const slide = () => screen.getByTestId("s");
const go = () => fireEvent(slide(), "accessibilityAction", { nativeEvent: { actionName: "activate" } });

it("dark with Sending, then green with Payment Sent, and it stays so", async () => {
  let answer: (ok: boolean) => void = () => {};
  const submit = jest.fn(() => new Promise<boolean>((r) => { answer = r; }));
  await renderScreen(<SlideSubmit testID="s" title="Submit ₹1 for review" busyTitle="Sending…" savedTitle="Payment Sent" onSubmit={submit} />);
  expect(screen.getByTestId("slide-knob")).toBeOnTheScreen();
  await go();
  expect(slide()).toHaveAccessibleName("Sending…");
  expect(screen.queryByTestId("slide-knob")).toBeNull();
  await go();
  expect(submit).toHaveBeenCalledTimes(1);
  await act(async () => answer(true));
  expect(slide()).toHaveAccessibleName("Payment Sent");
  expect(slide()).toBeDisabled();
});

it("refused: back to the start, ready for another try", async () => {
  const submit = jest.fn(async () => false);
  await renderScreen(<SlideSubmit testID="s" title="Submit ₹1 for review" onSubmit={submit} />);
  await go();
  expect(slide()).toHaveAccessibleName("Submit ₹1 for review");
  expect(slide()).toBeEnabled();
  expect(screen.getByTestId("slide-knob")).toBeOnTheScreen();
});
