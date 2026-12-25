import assert from "node:assert/strict";
import test from "node:test";
import {
    createEmailVerificationCode,
    createTrustedDeviceToken,
    hashEmailVerificationCode,
    hashTrustedDeviceToken,
    verifyEmailVerificationCode
} from "../backend/login-security.mjs";

test("email verification codes are six digits and are checked without storing the code", () => {
    const code = createEmailVerificationCode();
    const hash = hashEmailVerificationCode(code);
    assert.match(code, /^\d{6}$/);
    assert.match(hash, /^[a-f0-9]{64}$/);
    assert.notEqual(hash, code);
    assert.equal(verifyEmailVerificationCode(code, hash), true);
    assert.equal(verifyEmailVerificationCode("123", hash), false);
    assert.equal(verifyEmailVerificationCode("000000", "invalid"), false);
});

test("remembered-device tokens are opaque and stored as one-way hashes", () => {
    const token = createTrustedDeviceToken();
    const hash = hashTrustedDeviceToken(token);
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.match(hash, /^[a-f0-9]{64}$/);
    assert.notEqual(hash, token);
    assert.equal(hashTrustedDeviceToken(token), hash);
});
