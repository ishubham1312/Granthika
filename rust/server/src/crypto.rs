use aes::cipher::block_padding::Pkcs7;
use aes::cipher::{BlockDecryptMut, BlockEncryptMut, KeyIvInit};
use aes::Aes256;
use base64::Engine;
use hmac::Hmac;
use sha1::Sha1;

type Encryptor = cbc::Encryptor<Aes256>;
type Decryptor = cbc::Decryptor<Aes256>;

const PASSPHRASE: &[u8] = b"Pas5pr@se";
const SALT: &[u8] = b"s@1tValue";
const ITERATIONS: u32 = 2;
const IV: [u8; 16] = *b"@1B2c3D4e5F6g7H8";

fn key() -> [u8; 32] {
    let mut out = [0u8; 32];
    pbkdf2::pbkdf2_hmac::<Sha1>(PASSPHRASE, SALT, ITERATIONS, &mut out);
    out
}

pub fn encrypt_password(plain: &str) -> String {
    let key = key();
    let encryptor = Encryptor::new(&key.into(), &IV.into());
    let ciphertext = encryptor.encrypt_padded_vec_mut::<Pkcs7>(plain.as_bytes());
    base64::engine::general_purpose::STANDARD.encode(ciphertext)
}

pub fn decrypt_password(encoded: &str) -> Option<String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(encoded.trim())
        .ok()?;
    let key = key();
    let decryptor = Decryptor::new(&key.into(), &IV.into());
    let plain = decryptor.decrypt_padded_vec_mut::<Pkcs7>(&bytes).ok()?;
    String::from_utf8(plain).ok()
}

pub fn password_matches(stored: &str, entered: &str) -> bool {
    match decrypt_password(stored) {
        Some(plain) => plain.trim().to_lowercase() == entered.trim().to_lowercase(),
        None => false,
    }
}

#[allow(dead_code)]
fn _assert_hmac(_: Hmac<Sha1>) {}
