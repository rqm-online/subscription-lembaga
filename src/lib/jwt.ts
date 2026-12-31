import { SignJWT, jwtVerify, type JWTPayload } from 'jose';

function getSecretKey(): Uint8Array {
  const secretKey = process.env.BETTER_AUTH_SECRET;
  if (!secretKey || !secretKey.trim()) {
    throw new Error('BETTER_AUTH_SECRET environment variable is required');
  }
  return new TextEncoder().encode(secretKey);
}

export async function signToken(payload: JWTPayload, expiresIn: string = '30d'): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getSecretKey());
}

export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const secretKey = process.env.BETTER_AUTH_SECRET;
    if (!secretKey || !secretKey.trim()) {
      return null;
    }
    const encodedKey = new TextEncoder().encode(secretKey);
    const { payload } = await jwtVerify(token, encodedKey, {
      algorithms: ['HS256'],
    });
    return payload;
  } catch {
    return null;
  }
}
