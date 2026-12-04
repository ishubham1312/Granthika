use base64::Engine;
use pbkdf2::pbkdf2_hmac;
use sha2::Sha256;
use subtle::ConstantTimeEq;

const HASH_PREFIX: &str = "G2$";
const SALT_BYTES: usize = 12; // 96-bit per-password CSPRNG salt (16 b64url chars)
const DK_BYTES: usize = 21; // 168-bit derived key (28 b64url chars) -> total 48 chars (<= nvarchar(50))
const PBKDF2_ITERATIONS: u32 = 150_000;
pub const MAX_SECRET_LEN: usize = 128;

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
    format!("{HASH_PREFIX}{}${}", b64.encode(salt), b64.encode(dk))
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
    constant_time_eq(&computed, &expected_dk)
}

/// One-way salted PBKDF2-HMAC-SHA256 password hash (`<= 48` chars, fits `nvarchar(50)`).
/// No encryption keys or static passphrases are stored in the application.
pub fn encrypt_password(plain: &str) -> String {
    let trimmed = plain.trim();
    hash_secret_bytes(trimmed.as_bytes())
}

/// Constant-time, case-sensitive verification against a `G2$` password hash.
pub fn password_matches(stored: &str, entered: &str) -> bool {
    let entered = entered.trim();
    if entered.is_empty() || entered.len() > MAX_SECRET_LEN {
        return false;
    }
    verify_secret_bytes(stored, entered.as_bytes())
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
}
