/**
 * Fetches an image with byte-level download progress.
 * Returns a Blob constructed from the streamed chunks.
 */
export async function loadImage(url: string, onProgress: (p: number) => void): Promise<Blob> {
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status} ${res.statusText}`);

  const total = Number(res.headers.get("content-length")) || 0;
  const type = res.headers.get("content-type") || "application/octet-stream";

  if (!res.body) {
    const blob = await res.blob();
    onProgress(1);
    return blob;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      if (total > 0) onProgress(Math.min(1, loaded / total));
    }
  }

  onProgress(1);
  return new Blob(chunks, { type });
}
