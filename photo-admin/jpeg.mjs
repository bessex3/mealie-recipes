export const maxBytes = 500_000;

export function validJpeg(input) {
  const bytes = new Uint8Array(input);
  if (bytes.length < 32 || bytes.length > maxBytes || bytes[0] !== 255 || bytes[1] !== 216) return false;
  const view = new DataView(bytes.buffer);
  let offset = 2;
  let dimensions = false;
  let tables = false;
  let huffman = false;
  while (offset + 4 < bytes.length) {
    if (bytes[offset++] !== 255) return false;
    const marker = bytes[offset++];
    const length = view.getUint16(offset);
    const end = offset + length;
    if (length < 2 || end > bytes.length) return false;
    switch (marker) {
      case 0xe0:
        // Canvas may emit a thumbnail-free JFIF header. Reject other APP data.
        if (length !== 16 || bytes.slice(offset + 2, offset + 7).join() !== '74,70,73,70,0' ||
            bytes[end - 2] || bytes[end - 1]) return false;
        break;
      case 0xdb:
        if (length < 67) return false;
        tables = true;
        break;
      case 0xc4:
        if (length < 20) return false;
        huffman = true;
        break;
      case 0xc0: {
        if (dimensions || length !== 17 || bytes[offset + 2] !== 8 || bytes[offset + 7] !== 3) return false;
        const height = view.getUint16(offset + 3);
        const width = view.getUint16(offset + 5);
        if (!height || !width || height > 1600 || width > 1600) return false;
        dimensions = true;
        break;
      }
      case 0xda:
        if (!dimensions || !tables || !huffman || length !== 12 || bytes[offset + 2] !== 3) return false;
        for (let i = end; i < bytes.length - 1; i++) {
          if (bytes[i] !== 255) continue;
          const next = bytes[++i];
          if (next === 217) return i === bytes.length - 1 && i > end + 1;
          if (next !== 0) return false;
        }
        return false;
      default:
        return false;
    }
    offset = end;
  }
  return false;
}

export async function readUpload(request) {
  if (request.headers.get('Content-Type') !== 'image/jpeg' || Number(request.headers.get('Content-Length')) > maxBytes) {
    return null;
  }
  const reader = request.body?.getReader();
  if (!reader) return null;
  const buffer = new Uint8Array(maxBytes);
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.length > maxBytes) {
      await reader.cancel();
      return null;
    }
    buffer.set(value, length);
    length += value.length;
  }
  const bytes = buffer.slice(0, length).buffer;
  return validJpeg(bytes) ? bytes : null;
}
