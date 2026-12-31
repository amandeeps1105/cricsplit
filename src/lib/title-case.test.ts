import { expect, it } from "vitest";
import { titleCase } from "./title-case";

it("capitalises buttons and links, small words aside", () => {
  expect(titleCase("Tell the captain you've paid")).toBe("Tell the Captain You've Paid");
  expect(titleCase("I paid in cash. What do I do?")).toBe("I Paid in Cash. What Do I Do?");
  expect(titleCase("Pay with your UPI app")).toBe("Pay with Your UPI App");
  expect(titleCase("hello@cricsplit.com")).toBe("hello@cricsplit.com");
});
