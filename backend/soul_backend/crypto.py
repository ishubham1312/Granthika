"""Exact re-implementation of SOUL's password encoding.

SOUL3 Crypt.PasswordEncodingDecoding derives a 256-bit key with PBKDF2
(HMAC-SHA1, 2 iterations) from the passphrase ``Pas5pr@se`` and salt
``s@1tValue`` and encrypts the password with AES-256-CBC using the fixed IV
``@1B2c3D4e5F6g7H8`` and PKCS#7 padding.  The ciphertext is stored as Base64
in UserDetail.U_Pass.
"""
from __future__ import annotations

import base64
import hashlib

# ``cryptography`` takes ~0.3 s to import, so it is loaded on the first password
# operation instead of during backend start-up.
_Cipher = None
algorithms = None
modes = None
padding = None


def _load_crypto():
    global _Cipher, algorithms, modes, padding
    if _Cipher is None:
        from cryptography.hazmat.primitives import padding as _padding
        from cryptography.hazmat.primitives.ciphers import Cipher as _CipherClass
        from cryptography.hazmat.primitives.ciphers import algorithms as _algorithms
        from cryptography.hazmat.primitives.ciphers import modes as _modes

        padding = _padding
        algorithms = _algorithms
        modes = _modes
        _Cipher = _CipherClass
    return _Cipher

_PASSPHRASE = b"Pas5pr@se"
_SALT = b"s@1tValue"
_ITERATIONS = 2
_KEY_LENGTH = 32
_IV = b"@1B2c3D4e5F6g7H8"

_KEY = hashlib.pbkdf2_hmac("sha1", _PASSPHRASE, _SALT, _ITERATIONS, _KEY_LENGTH)


def encrypt_password(plain: str) -> str:
    Cipher = _load_crypto()
    padder = padding.PKCS7(128).padder()
    data = padder.update(plain.encode("utf-8")) + padder.finalize()
    encryptor = Cipher(algorithms.AES(_KEY), modes.CBC(_IV)).encryptor()
    ciphertext = encryptor.update(data) + encryptor.finalize()
    return base64.b64encode(ciphertext).decode("ascii")


def decrypt_password(encoded: str) -> str:
    Cipher = _load_crypto()
    ciphertext = base64.b64decode(encoded)
    decryptor = Cipher(algorithms.AES(_KEY), modes.CBC(_IV)).decryptor()
    padded = decryptor.update(ciphertext) + decryptor.finalize()
    unpadder = padding.PKCS7(128).unpadder()
    return (unpadder.update(padded) + unpadder.finalize()).decode("utf-8")


def password_matches(stored: str, entered: str) -> bool:
    """SOUL compares the decrypted value case-insensitively after trimming."""
    try:
        return decrypt_password(stored).strip().casefold() == entered.strip().casefold()
    except Exception:
        return False
