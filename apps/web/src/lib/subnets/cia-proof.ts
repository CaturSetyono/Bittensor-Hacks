// Wallet proof for Chain Insights (SN134), as the official `chain-insights` package builds it
// (src/mcp/wallet-proof.ts, MIT): an EIP-191 personal_sign by an EVM key over
// "cia-mcp-permit\n<host>\n<unix seconds>", sent as `X-CIA-Wallet-Proof: v1;<address>;<unix>;<signature hex>`.
// The free tier needs only a key that signs; it holds no money (the package calls it the free-tier key).
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";

export const PROOF_HEADER = "X-CIA-Wallet-Proof";

export const proofMessage = (host: string, unix: number) => `cia-mcp-permit\n${host}\n${unix}`;

function keyBytes(privateKey: string): Uint8Array {
  const hex = privateKey.trim().replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("CHAIN_INSIGHTS_SIGNING_KEY must be a 32-byte hex key (0x followed by 64 hex characters).");
  return hexToBytes(hex);
}

/** EVM address (lowercase) of a secp256k1 private key. */
export function addressOf(privateKey: string): string {
  const pub = secp256k1.getPublicKey(keyBytes(privateKey), false); // 65 bytes, 0x04 prefix
  return `0x${bytesToHex(keccak_256(pub.slice(1)).slice(-20))}`;
}

/** EIP-191 hash of a text message, as personal_sign signs it. */
export function hashMessage(message: string): Uint8Array {
  const body = utf8ToBytes(message);
  const prefix = utf8ToBytes(`\x19Ethereum Signed Message:\n${body.length}`);
  const all = new Uint8Array(prefix.length + body.length);
  all.set(prefix);
  all.set(body, prefix.length);
  return keccak_256(all);
}

/** personal_sign: 65 bytes r ‖ s ‖ v (v = 27 or 28), hex without 0x. */
export function personalSign(message: string, privateKey: string): string {
  const rec = secp256k1.sign(hashMessage(message), keyBytes(privateKey), { prehash: false, format: "recovered" }); // [recovery, r, s]
  const out = new Uint8Array(65);
  out.set(rec.slice(1, 65), 0);
  out[64] = 27 + rec[0];
  return bytesToHex(out);
}

/** Recovers the signer address of a personal_sign signature (for tests). */
export function recoverAddress(message: string, sigHex: string): string {
  const sig = hexToBytes(sigHex.replace(/^0x/, ""));
  const rec = new Uint8Array(65);
  rec[0] = sig[64] - 27;
  rec.set(sig.slice(0, 64), 1);
  const pub = secp256k1.recoverPublicKey(rec, hashMessage(message), { prehash: false });
  const full = secp256k1.Point.fromBytes(pub).toBytes(false);
  return `0x${bytesToHex(keccak_256(full.slice(1)).slice(-20))}`;
}

export function walletProof(privateKey: string, host: string, now = new Date()): string {
  const unix = Math.floor(now.getTime() / 1000);
  return `v1;${addressOf(privateKey)};${unix};${personalSign(proofMessage(host, unix), privateKey)}`;
}
