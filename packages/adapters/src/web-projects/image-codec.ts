import type { RgbaImage } from "@rakazo/core/web-projects";
import type { ImageCodec } from "./project-verify.js";

/** PNG and JPEG to raw RGBA and back. The image library is a native addon, loaded on first use. */
export const rgbaImageCodec: ImageCodec = {
  async decode(bytes, resizeTo) {
    const { default: sharp } = await import("sharp");
    let pipeline = sharp(bytes).ensureAlpha();
    if (resizeTo) pipeline = pipeline.resize(resizeTo.width, resizeTo.height, { fit: "fill" });
    const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });
    return {
      width: info.width,
      height: info.height,
      data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
    };
  },
  async encode(image: RgbaImage) {
    const { default: sharp } = await import("sharp");
    const raw = Buffer.from(image.data.buffer, image.data.byteOffset, image.data.byteLength);
    return sharp(raw, { raw: { width: image.width, height: image.height, channels: 4 } })
      .png()
      .toBuffer();
  },
};
