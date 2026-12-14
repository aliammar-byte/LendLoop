const encoder = new TextEncoder();

function fromHex(value: string): Uint8Array | null {
  if (!/^[a-f0-9]{64}$/i.test(value)) return null;
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

async function keyFor(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signPayload(secret: string, payload: string): Promise<string> {
  const signature = await crypto.subtle.sign("HMAC", await keyFor(secret), encoder.encode(payload));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export async function verifySignature(
  secret: string,
  payload: string,
  signature: string,
): Promise<boolean> {
  const bytes = fromHex(signature);
  if (!bytes) return false;
  return crypto.subtle.verify(
    "HMAC",
    await keyFor(secret),
    bytes.buffer as ArrayBuffer,
    encoder.encode(payload),
  );
}

export function signatureMessage(
  timestamp: string,
  method: string,
  pathname: string,
  body: string,
): string {
  return `${timestamp}.${method.toUpperCase()}.${pathname}.${body}`;
}

export function isFreshTimestamp(timestamp: string, now = Date.now()): boolean {
  const value = Number(timestamp);
  return Number.isSafeInteger(value) && Math.abs(now - value) <= 5 * 60_000;
}
