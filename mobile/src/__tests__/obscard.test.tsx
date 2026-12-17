/** The dark card (owner, 17 Dec): stays fully dark when it grows after opening (the player card on "Loading…"). */
import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";
import { ObsCard } from "@/components/pavilion";
import { renderScreen } from "../../test/render";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const layout = (width: number, height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });

it("has a solid dark colour under the gradient, and redraws the gradient at the card's new size", async () => {
  await renderScreen(<ObsCard testID="card"><Text>Loading…</Text></ObsCard>);
  const body = screen.getByTestId("card-body");
  expect(StyleSheet.flatten(body.props.style).backgroundColor).toBeTruthy();
  await fireEvent(body, "layout", layout(340, 170));
  const svg = () => screen.getByTestId("card-gradient", { includeHiddenElements: true });
  expect(svg().props.height).toBe(170);
  await fireEvent(body, "layout", layout(340, 420));
  expect(svg().props.height).toBe(420);
});
