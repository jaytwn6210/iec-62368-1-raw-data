import { describe, expect, it } from "vitest";
import { fillSequentialChannels } from "./channel-mapping";

const points = ["first", "second", "third", "fourth"];
const channels = ["CH0001", "CH0002", "CH0003", "CH0004", "CH0005"];

describe("temperature channel mapping", () => {
  it("fills subsequent points in PDF order after the first channel is selected", () => {
    expect(fillSequentialChannels(points, channels, {}, {})).toEqual({
      first: "", second: "", third: "", fourth: "",
    });
    expect(fillSequentialChannels(points, channels, {}, { first: "CH0002" })).toEqual({
      first: "CH0002", second: "CH0003", third: "CH0004", fourth: "CH0005",
    });
  });

  it("keeps manual changes and continues after the selected channel", () => {
    expect(fillSequentialChannels(points, channels, {}, { first: "CH0001", second: "CH0004" })).toEqual({
      first: "CH0001", second: "CH0004", third: "CH0005", fourth: "",
    });
    expect(fillSequentialChannels(points, channels, {}, { first: "CH0001", second: "CH0004", third: "CH0002" })).toEqual({
      first: "CH0001", second: "CH0004", third: "CH0002", fourth: "CH0003",
    });
  });

  it("fills blanks after an existing mapping and lets a user clear a row", () => {
    expect(fillSequentialChannels(points, channels, { first: "CH0001", third: "CH0004" }, {})).toEqual({
      first: "CH0001", second: "CH0002", third: "CH0004", fourth: "CH0005",
    });
    expect(fillSequentialChannels(points, channels, { first: "CH0001" }, { second: "" })).toEqual({
      first: "CH0001", second: "", third: "", fourth: "",
    });
  });

  it("uses the new PDF channel at the same position when one channel number changes", () => {
    expect(fillSequentialChannels(
      ["first", "second", "third"],
      ["CH0331", "CH0337", "CH0338"],
      { first: "CH0331", second: "CH0347", third: "CH0338" },
      { first: "CH0331" },
    )).toEqual({ first: "CH0331", second: "CH0337", third: "CH0338" });
  });
});
