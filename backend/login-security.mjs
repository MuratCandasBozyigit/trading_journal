import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export function createEmailVerificationCode() {
    return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashEmailVerificationCode(code) {
    return createHash("sha256").update(code).digest("hex");
}

export function verifyEmailVerificationCode(code, expectedHash) {
    if (!/^\d{6}$/.test(code) || !/^[a-f0-9]{64}$/i.test(expectedHash)) return false;
    const suppliedHash = Buffer.from(hashEmailVerificationCode(code), "hex");
    const storedHash = Buffer.from(expectedHash, "hex");
    return timingSafeEqual(suppliedHash, storedHash);
}

export function createTrustedDeviceToken() {
    return randomBytes(32).toString("base64url");
}

export function hashTrustedDeviceToken(token) {
    return createHash("sha256").update(token).digest("hex");
}
