/**
 * Constants for NEAR Protocol
 */

// ==================== Network Endpoints ====================

export const NETWORK_PRESETS = {
  mainnet: {
    rpcUrl: "https://free.rpc.fastnear.com",
    networkId: "mainnet",
  },
  testnet: {
    rpcUrl: "https://rpc.testnet.fastnear.com",
    networkId: "testnet",
  },
  localnet: {
    rpcUrl: "http://localhost:3030",
    networkId: "localnet",
  },
  betanet: {
    rpcUrl: "https://rpc.betanet.near.org",
    networkId: "betanet",
  },
} as const

// ==================== Units ====================

export const YOCTO_PER_NEAR = BigInt("1000000000000000000000000")
export const GAS_PER_TGAS = BigInt("1000000000000")

// ==================== Gas Defaults ====================

export const DEFAULT_FUNCTION_CALL_GAS = "30000000000000" // 30 TGas

// ==================== Storage ====================

/**
 * Cost per byte of storage in yoctoNEAR.
 *
 * This is a protocol constant (10^19 yoctoNEAR per byte = 0.00001 NEAR/byte).
 * It has remained unchanged since NEAR genesis and would require a hard fork
 * to modify. Used for calculating available balance.
 *
 * @see https://docs.near.org/concepts/storage/storage-staking
 */
export const STORAGE_AMOUNT_PER_BYTE = BigInt("10000000000000000000") // 10^19 yoctoNEAR

// ==================== Account ID Validation ====================

export const ACCOUNT_ID_REGEX =
  /^(([a-z\d]+[-_])*[a-z\d]+\.)*([a-z\d]+[-_])*[a-z\d]+$/
export const UNIVERSAL_ACCOUNT_ID_REGEX = /^0u[0-9a-hjkmnp-tv-z]{51}[0g]$/
export const MIN_ACCOUNT_ID_LENGTH = 2
export const MAX_ACCOUNT_ID_LENGTH = 64

// ==================== Key Formats ====================

export const ED25519_KEY_PREFIX = "ed25519:"
export const SECP256K1_KEY_PREFIX = "secp256k1:"
/** Prefix for full ML-DSA-65 (FIPS 204) keys (1952-byte public key). */
export const ML_DSA_65_KEY_PREFIX = "ml-dsa-65:"
/**
 * Prefix for the 32-byte on-trie handle of an ML-DSA-65 access key, as returned
 * by view RPCs. This is a hash, not a usable public key: it cannot sign or be
 * used as an `AddKey` public key.
 */
export const ML_DSA_65_HASH_PREFIX = "ml-dsa-65-hash:"

// ==================== ML-DSA-65 (FIPS 204) byte lengths ====================

/** Full ML-DSA-65 public key length in bytes. */
export const ML_DSA_65_PUBLIC_KEY_LENGTH = 1952
/** ML-DSA-65 deterministic key-generation seed length in bytes. */
export const ML_DSA_65_SEED_LENGTH = 32
/**
 * Expanded ML-DSA-65 secret (private) key length in bytes. nearcore / near-cli
 * `ml-dsa-65:` credentials carry this raw expanded secret key, not the 32-byte
 * seed, so {@link MlDsa65KeyPair} accepts both forms.
 */
export const ML_DSA_65_SECRET_KEY_LENGTH = 4032
/** ML-DSA-65 signature length in bytes. */
export const ML_DSA_65_SIGNATURE_LENGTH = 3309
/** ML-DSA-65 on-trie handle (hash) length in bytes. */
export const ML_DSA_65_HASH_LENGTH = 32
/** Domain-separation prefix nearcore prepends when hashing an ML-DSA-65 public key into its on-trie handle. */
export const ML_DSA_65_PUBKEY_HASH_DOMAIN = "near:ml-dsa-65-pubkey-hash:v1"

// ==================== RPC Methods ====================

export const RPC_METHODS = {
  QUERY: "query",
  BROADCAST_TX_COMMIT: "broadcast_tx_commit",
  BROADCAST_TX_ASYNC: "broadcast_tx_async",
  TX_STATUS: "tx",
  BLOCK: "block",
  CHUNK: "chunk",
  VALIDATORS: "validators",
  GAS_PRICE: "gas_price",
  STATUS: "status",
} as const
