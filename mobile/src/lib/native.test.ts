import { calendarLink } from "./native";

describe("calendarLink", () => {
  it("a match with a start time, in India time", () => {
    const u = new URL(calendarLink({ title: "Office XI vs Wipro", date: "2027-01-02", time: "07:30", place: "Sector 21 Ground" }));
    expect(u.searchParams.get("dates")).toBe("20270102T020000Z/20270102T060000Z");
    expect(u.searchParams.get("location")).toBe("Sector 21 Ground");
  });
  it("a match without a time: all day", () => {
    const u = new URL(calendarLink({ title: "Office XI vs Wipro", date: "2026-12-31" }));
    expect(u.searchParams.get("dates")).toBe("20261231/20270101");
  });
});
