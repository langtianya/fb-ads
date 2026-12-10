import { describe, expect, it } from 'vitest';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { imagePixelFingerprint } from './imagePixels.js';

describe('exact decoded pixel identity', () => {
  it('ignores JPEG comment metadata while preserving image content', () => {
    const original = jpeg.encode({ width: 2, height: 2, data: Buffer.alloc(16, 255) }, 90).data;
    const comment = Buffer.from([0xff, 0xfe, 0, 5, 65, 66, 67]);
    const modified = Buffer.concat([original.subarray(0, 2), comment, original.subarray(2)]);
    expect(modified.equals(original)).toBe(false);
    expect(imagePixelFingerprint(modified)).toBe(imagePixelFingerprint(original));
  });
  it('does not treat changed alpha or a changed pixel as identical', () => {
    const data = Buffer.alloc(16, 255);
    const encode = () => PNG.sync.write({ width: 2, height: 2, data } as PNG);
    const first = imagePixelFingerprint(encode());
    data[3] = 254;
    expect(imagePixelFingerprint(encode())).not.toBe(first);
    data[3] = 255; data[0] = 254;
    expect(imagePixelFingerprint(encode())).not.toBe(first);
  });
  it('rejects corrupted data', () => {
    expect(() => imagePixelFingerprint(Buffer.from('bad'))).toThrow('解码失败');
  });
});
