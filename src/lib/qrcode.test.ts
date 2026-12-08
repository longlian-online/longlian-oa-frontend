import { describe, expect, test } from "vite-plus/test";

import { generateQrMatrix } from "@/lib/qrcode";

describe("qrcode generator", () => {
  test("generates a valid square QR matrix with 7x7 finder patterns for TOTP URI", () => {
    const uri =
      "otpauth://totp/%E7%99%BD%E7%AE%B1%3Aroot?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=%E7%99%BD%E7%AE%B1&algorithm=SHA1&digits=6&period=30";
    const matrix = generateQrMatrix(uri);

    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix.every((row) => row.length === matrix.length)).toBe(true);
    // Top-left 7x7 finder pattern outer ring & center
    expect(matrix[0][0]).toBe(true);
    expect(matrix[0][6]).toBe(true);
    expect(matrix[6][0]).toBe(true);
    expect(matrix[3][3]).toBe(true);
    expect(matrix[1][1]).toBe(false);
    // Separator around top-left finder
    expect(matrix[7][0]).toBe(false);
    expect(matrix[0][7]).toBe(false);
  });

  test("throws when payload exceeds supported version capacity", () => {
    expect(() => generateQrMatrix("a".repeat(300))).toThrow();
  });
});
