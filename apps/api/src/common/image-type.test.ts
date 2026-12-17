import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sniffImageType } from "./image-type";

describe("sniffImageType", () => {
  it("recognises JPEG, PNG and WebP by their bytes", () => {
    assert.equal(
      sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))?.mime,
      "image/jpeg"
    );
    assert.equal(
      sniffImageType(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])
      )?.mime,
      "image/png"
    );
    assert.equal(
      sniffImageType(
        Buffer.concat([
          Buffer.from("RIFF"),
          Buffer.alloc(4),
          Buffer.from("WEBPVP8 "),
        ])
      )?.mime,
      "image/webp"
    );
  });

  it("rejects anything else, whatever it is called", () => {
    assert.equal(sniffImageType(Buffer.from("%PDF-1.7")), null);
    assert.equal(sniffImageType(Buffer.from("<html>")), null);
    assert.equal(sniffImageType(Buffer.alloc(0)), null);
  });
});
