// Both indexes contain normalized, little-endian float32 vectors.
export function decodeVector(base64) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new Float32Array(bytes.buffer);
}

export function dotProduct(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

export async function loadExtractor() {
  const { pipeline, env } = await import("https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2");
  env.allowLocalModels = false;
  return pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { quantized: true });
}
