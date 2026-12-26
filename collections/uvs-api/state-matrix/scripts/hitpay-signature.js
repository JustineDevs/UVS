// Bruno pre-request script: HitPay signs the exact raw JSON body with HMAC-SHA256.
// The salt must be supplied in the selected local environment; no credential is committed here.
const CryptoJS = require("crypto-js");
const interpolatedSalt = bru.interpolate("{{hitpaySalt}}");
const salt = interpolatedSalt && !interpolatedSalt.includes("{{")
  ? interpolatedSalt
  : bru.getSecretVar("hitpaySalt") || bru.getEnvVar("hitpaySalt");
if (!salt || salt.startsWith("CHANGE_ME_")) {
  throw new Error("Set hitpaySalt in the local Bruno environment before running signed HitPay cases");
}
const rawBody = req.getBody({ raw: true });
req.setHeader("Hitpay-Signature", CryptoJS.HmacSHA256(rawBody, salt).toString(CryptoJS.enc.Hex));
req.setHeader("Hitpay-Event-Object", "payment_request");
