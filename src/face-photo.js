const MAX_EDGE = 2048;

function canvasFrom(source) {
  const scale = Math.min(1, MAX_EDGE / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function readOrientation(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return 1;
  let offset = 2;
  while (offset + 8 < view.byteLength) {
    const marker = view.getUint16(offset);
    offset += 2;
    if (marker === 0xffda || marker === 0xffd9) break;
    const size = view.getUint16(offset);
    if (marker === 0xffe1 && offset + size <= view.byteLength) {
      const start = offset + 2;
      if (view.getUint32(start) === 0x45786966) {
        const tiff = start + 6;
        const little = view.getUint16(tiff) === 0x4949;
        const ifd = tiff + view.getUint32(tiff + 4, little);
        if (ifd + 2 > view.byteLength) return 1;
        const count = view.getUint16(ifd, little);
        for (let i = 0; i < count; i += 1) {
          const entry = ifd + 2 + i * 12;
          if (entry + 10 > view.byteLength) break;
          if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little) || 1;
        }
      }
    }
    offset += size;
  }
  return 1;
}

function drawOriented(image, orientation) {
  const swap = orientation >= 5 && orientation <= 8;
  const canvas = document.createElement("canvas");
  canvas.width = swap ? image.height : image.width;
  canvas.height = swap ? image.width : image.height;
  const ctx = canvas.getContext("2d");
  switch (orientation) {
    case 2: ctx.translate(canvas.width, 0); ctx.scale(-1, 1); break;
    case 3: ctx.translate(canvas.width, canvas.height); ctx.rotate(Math.PI); break;
    case 4: ctx.translate(0, canvas.height); ctx.scale(1, -1); break;
    case 5: ctx.rotate(0.5 * Math.PI); ctx.scale(1, -1); break;
    case 6: ctx.rotate(0.5 * Math.PI); ctx.translate(0, -image.height); break;
    case 7: ctx.rotate(0.5 * Math.PI); ctx.translate(image.width, -image.height); ctx.scale(-1, 1); break;
    case 8: ctx.rotate(-0.5 * Math.PI); ctx.translate(-image.width, 0); break;
    default: break;
  }
  ctx.drawImage(image, 0, 0);
  return canvas;
}

function stripJpegExif(buffer) {
  const src = new Uint8Array(buffer);
  if (src.length < 4 || src[0] !== 0xff || src[1] !== 0xd8) return null;
  const parts = [src.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 <= src.length) {
    if (src[offset] !== 0xff) return null;
    const marker = src[offset + 1];
    if (marker === 0xda || marker === 0xd9) {
      parts.push(src.subarray(offset));
      break;
    }
    const size = (src[offset + 2] << 8) | src[offset + 3];
    const next = offset + 2 + size;
    if (size < 2 || next > src.length) return null;
    const isExif = marker === 0xe1 && size >= 8 && src[offset + 4] === 0x45 && src[offset + 5] === 0x78 && src[offset + 6] === 0x69 && src[offset + 7] === 0x66;
    if (!isExif) parts.push(src.subarray(offset, next));
    offset = next;
  }
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out.buffer;
}

async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function decodeFacePhoto(file) {
  const buffer = await file.arrayBuffer();
  const orientation = readOrientation(buffer);
  if (typeof createImageBitmap === "function") {
    try {
      // Chrome may ignore imageOrientation:"none" and apply EXIF itself.
      // Strip the tag, decode the raw pixels, then turn them with the stored orientation.
      const rawBuffer = orientation === 1 ? buffer : stripJpegExif(buffer) || buffer;
      const bitmap = await createImageBitmap(new Blob([rawBuffer], { type: file.type || "image/jpeg" }), { imageOrientation: "none" });
      const oriented = orientation === 1 ? bitmap : drawOriented(bitmap, orientation);
      const canvas = canvasFrom(oriented);
      bitmap.close?.();
      return canvas;
    } catch {
      // Fall through to the image element. Modern browsers already apply EXIF there.
    }
  }
  const image = await loadImage(file);
  return canvasFrom(image);
}

export function defaultCrop(image) {
  const tall = image.height > image.width * 1.15;
  return { zoom: 1, panX: 0, panY: tall ? 0.16 : 0, rotate: 0 };
}
