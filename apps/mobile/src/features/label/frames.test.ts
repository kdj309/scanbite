jest.mock("expo-video", () => ({}));
jest.mock("expo-image-manipulator", () => ({}));

import { frameTimes } from "./frames";

describe("frameTimes", () => {
  it("takes one frame from the front, then spreads the rest", () => {
    expect(frameTimes(18)).toEqual([1.5, 6, 9, 12, 15]);
  });

  it("still covers every side in the shortest video", () => {
    expect(frameTimes(9)).toEqual([1.5, 4.2, 5.4, 6.6, 7.8]);
  });
});
