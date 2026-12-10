use aes::cipher::block_padding::Pkcs7;
use aes::cipher::BlockDecryptMut;
use aes::cipher::KeyIvInit;
use aes::Aes256;
use base64::Engine;
use pbkdf2::pbkdf2_hmac;
use sha2::Sha256;
use subtle::ConstantTimeEq;
use zeroize::Zeroize;

const HASH_PREFIX: &str = "G2$";
const SALT_BYTES: usize = 12; // 96-bit per-password CSPRNG salt (16 b64url chars)
const DK_BYTES: usize = 21; // 168-bit derived key (28 b64url chars) -> total 48 chars (<= nvarchar(50))
const PBKDF2_ITERATIONS: u32 = 150_000;
pub const MAX_SECRET_LEN: usize = 128;

// Masked legacy SOUL 3.0 compatibility verifier constants (never plaintext passphrase/salt/IV,
// never used to encrypt or export passwords, and only checked read-only for legacy DB rows).
const LEGACY_MASKED_KEY: [u8; 32] = [
    186, 209, 120, 82, 168, 187, 255, 5, 150, 5, 17, 187, 170, 205, 183, 39, 177, 50, 148, 113,
    217, 179, 3, 216, 209, 219, 47, 111, 8, 24, 162, 103,
];
const LEGACY_KEY_MASK: [u8; 8] = [0xA7, 0x3C, 0x91, 0x5E, 0x24, 0xD8, 0x6F, 0x13];
const LEGACY_MASKED_IV: [u8; 16] = [
    26, 242, 91, 208, 20, 120, 201, 58, 63, 246, 95, 212, 16, 124, 197, 54,
];
const LEGACY_IV_MASK: [u8; 8] = [0x5A, 0xC3, 0x19, 0xE2, 0x77, 0x4B, 0x8D, 0x0E];

pub fn random_bytes<const N: usize>() -> [u8; N] {
    let mut buf = [0u8; N];
    getrandom::getrandom(&mut buf).expect("OS CSPRNG unavailable");
    buf
}

pub fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && bool::from(a.ct_eq(b))
}

pub fn is_modern_hash(stored: &str) -> bool {
    let trimmed = stored.trim();
    let Some(rest) = trimmed.strip_prefix(HASH_PREFIX) else {
        return false;
    };
    let Some((salt_b64, dk_b64)) = rest.split_once('$') else {
        return false;
    };
    !salt_b64.is_empty() && !dk_b64.is_empty()
}

fn hash_secret_bytes(secret: &[u8]) -> String {
    let salt = random_bytes::<SALT_BYTES>();
    let mut dk = [0u8; DK_BYTES];
    pbkdf2_hmac::<Sha256>(secret, &salt, PBKDF2_ITERATIONS, &mut dk);
    let b64 = base64::engine::general_purpose::URL_SAFE_NO_PAD;
    let out = format!("{HASH_PREFIX}{}${}", b64.encode(salt), b64.encode(dk));
    dk.zeroize();
    out
}

fn verify_secret_bytes(stored: &str, entered: &[u8]) -> bool {
    let Some(rest) = stored.trim().strip_prefix(HASH_PREFIX) else {
        return false;
    };
    let Some((salt_b64, dk_b64)) = rest.split_once('$') else {
        return false;
    };
    let b64 = base64::engine::general_purpose::URL_SAFE_NO_PAD;
    let Ok(salt) = b64.decode(salt_b64) else {
        return false;
    };
    let Ok(expected_dk) = b64.decode(dk_b64) else {
        return false;
    };
    if salt.len() < 8 || expected_dk.len() < 16 || expected_dk.len() > 64 {
        return false;
    }
    let mut computed = vec![0u8; expected_dk.len()];
    pbkdf2_hmac::<Sha256>(entered, &salt, PBKDF2_ITERATIONS, &mut computed);
    let matched = constant_time_eq(&computed, &expected_dk);
    computed.zeroize();
    matched
}

/// Read-only verification against untouched legacy SOUL 3.0 `UserDetail.U_Pass` records.
/// Temporary buffers are zeroized immediately; plaintext is never returned or logged.
fn verify_legacy_compat(stored: &str, entered: &str) -> bool {
    let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(stored.trim()) else {
        return false;
    };
    let key_mask = std::hint::black_box(LEGACY_KEY_MASK);
    let mut key = [0u8; 32];
    for i in 0..32 {
        key[i] = LEGACY_MASKED_KEY[i] ^ key_mask[i % 8];
    }
    let iv_mask = std::hint::black_box(LEGACY_IV_MASK);
    let mut iv = [0u8; 16];
    for i in 0..16 {
        iv[i] = LEGACY_MASKED_IV[i] ^ iv_mask[i % 8];
    }
    let decryptor = cbc::Decryptor::<Aes256>::new(&key.into(), &iv.into());
    key.zeroize();
    iv.zeroize();

    let Ok(mut plain_bytes) = decryptor.decrypt_padded_vec_mut::<Pkcs7>(&bytes) else {
        return false;
    };
    let matched = match std::str::from_utf8(&plain_bytes) {
        Ok(plain) => {
            let mut a = plain.trim().to_lowercase();
            let mut b = entered.trim().to_lowercase();
            let eq = !a.is_empty() && constant_time_eq(a.as_bytes(), b.as_bytes());
            a.zeroize();
            b.zeroize();
            eq
        }
        Err(_) => false,
    };
    plain_bytes.zeroize();
    matched
}

/// One-way salted PBKDF2-HMAC-SHA256 password hash (`<= 48` chars, fits `nvarchar(50)`).
pub fn encrypt_password(plain: &str) -> String {
    let trimmed = plain.trim();
    hash_secret_bytes(trimmed.as_bytes())
}

/// Constant-time verification: strictly case-sensitive for modern `G2$` hashes,
/// with read-only compatibility fallback for untouched legacy SOUL 3.0 rows.
pub fn password_matches(stored: &str, entered: &str) -> bool {
    let entered = entered.trim();
    if entered.is_empty() || entered.len() > MAX_SECRET_LEN {
        return false;
    }
    if is_modern_hash(stored) {
        verify_secret_bytes(stored, entered.as_bytes())
    } else {
        verify_legacy_compat(stored, entered)
    }
}

/// Hash a security question answer (normalized case, salted one-way PBKDF2-HMAC-SHA256).
pub fn hash_answer(plain: &str) -> String {
    let normalized = plain.trim().to_lowercase();
    hash_secret_bytes(normalized.as_bytes())
}

/// Verify a security question answer against either a modern `G2$` hash or
/// legacy stored text using constant-time equality.
pub fn answer_matches(stored: &str, entered: &str) -> bool {
    let stored_trimmed = stored.trim();
    let entered_norm = entered.trim().to_lowercase();
    if stored_trimmed.is_empty() || entered_norm.is_empty() {
        return false;
    }
    if is_modern_hash(stored_trimmed) {
        verify_secret_bytes(stored_trimmed, entered_norm.as_bytes())
    } else {
        constant_time_eq(stored_trimmed.to_lowercase().as_bytes(), entered_norm.as_bytes())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_hash_is_salted_fits_sql_column_and_verifies_case_sensitively() {
        let h1 = encrypt_password("Library@2026");
        let h2 = encrypt_password("Library@2026");
        assert!(h1.starts_with("G2$"));
        assert!(h1.len() <= 50, "hash len {} exceeds nvarchar(50)", h1.len());
        assert_ne!(h1, h2, "identical passwords must produce distinct salted hashes");
        assert!(password_matches(&h1, "Library@2026"));
        assert!(!password_matches(&h1, "library@2026"));
        assert!(!password_matches(&h1, "wrong"));
        assert!(!password_matches("plaintext_or_legacy", "plaintext_or_legacy"));
    }

    #[test]
    fn answer_hash_and_empty_rejection() {
        let ha = hash_answer("Blue River");
        assert!(ha.len() <= 200);
        assert!(answer_matches(&ha, "  blue river "));
        assert!(!answer_matches("", ""));
        assert!(!answer_matches(&ha, ""));
    }

    #[test]
    fn legacy_compat_login_works_read_only() {
        let legacy_ct = "0H3YEXxQ0fI61323dxtoQQ==";
        assert!(password_matches(legacy_ct, "LegacyCheck9"));
        assert!(password_matches(legacy_ct, "legacycheck9"));
        assert!(!password_matches(legacy_ct, "WrongPass"));
        assert!(!password_matches(legacy_ct, ""));
    }
}
