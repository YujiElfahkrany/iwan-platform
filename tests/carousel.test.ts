import { describe, it, expect } from "vitest";
import { COPIES, classIndexAt, middleCopyOf, rebasePosition, trackLength } from "@/lib/carousel";

describe("trackLength", () => {
  it("renders every class once per copy", () => {
    expect(trackLength(4)).toBe(4 * COPIES);
  });
});

describe("classIndexAt", () => {
  it("maps each copy back to the same class", () => {
    // With 3 classes, positions 0, 3 and 6 are the same class seen three times.
    expect(classIndexAt(0, 3)).toBe(0);
    expect(classIndexAt(3, 3)).toBe(0);
    expect(classIndexAt(6, 3)).toBe(0);
    expect(classIndexAt(4, 3)).toBe(1);
  });

  it("handles a position scrolled off the front", () => {
    expect(classIndexAt(-1, 3)).toBe(2);
  });

  it("survives an empty list rather than dividing by zero", () => {
    expect(classIndexAt(2, 0)).toBe(0);
  });
});

describe("middleCopyOf", () => {
  it("points at the copy that has a full copy on either side", () => {
    // 3 classes, 3 copies: the middle copy occupies positions 3..5.
    expect(middleCopyOf(0, 3)).toBe(3);
    expect(middleCopyOf(2, 3)).toBe(5);
  });
});

describe("rebasePosition", () => {
  it("leaves the viewer alone while they are inside the middle copy", () => {
    expect(rebasePosition(3, 3)).toBeNull();
    expect(rebasePosition(5, 3)).toBeNull();
  });

  it("moves a viewer who scrolled forward back to the same class in the middle", () => {
    // Position 6 is class 0 again, one copy too far along.
    expect(rebasePosition(6, 3)).toBe(3);
  });

  it("moves a viewer who scrolled backward the same way", () => {
    // Position 2 is class 2 in the first copy; its middle twin is position 5.
    expect(rebasePosition(2, 3)).toBe(5);
  });

  it("asks for nothing when there are no classes", () => {
    expect(rebasePosition(0, 0)).toBeNull();
  });
});
