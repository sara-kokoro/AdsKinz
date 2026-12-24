"""Minimal native SegWit (P2WPKH) transaction building. Standard library only."""

from __future__ import annotations

import hashlib
import struct
from collections.abc import Callable

_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
_B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
SEQUENCE = 0xFFFFFFFD  # replaceable (RBF)


def dsha(data: bytes) -> bytes:
    return hashlib.sha256(hashlib.sha256(data).digest()).digest()


def hash160(data: bytes) -> bytes:
    digest = hashlib.sha256(data).digest()
    try:
        return hashlib.new("ripemd160", digest).digest()
    except ValueError:  # OpenSSL builds without RIPEMD160
        from Crypto.Hash import RIPEMD160

        return RIPEMD160.new(digest).digest()


def _polymod(values: list[int]) -> int:
    chk = 1
    for value in values:
        top = chk >> 25
        chk = (chk & 0x1FFFFFF) << 5 ^ value
        for i, gen in enumerate((0x3B6A57B2, 0x26508E6D, 0x1EA119FA, 0x3D4233DD, 0x2A1462B3)):
            chk ^= gen if (top >> i) & 1 else 0
    return chk


def script_for(address: str) -> bytes:
    """scriptPubKey of a mainnet address. Raises on a bad checksum."""
    if address.lower().startswith("bc1"):
        if address not in (address.lower(), address.upper()):
            raise ValueError("Mixed-case Bitcoin address.")
        data = [_CHARSET.index(c) for c in address.lower()[3:]]
        version = data[0]
        expected = 1 if version == 0 else 0x2BC830A3
        if _polymod([3, 3, 0, 2, 3, *data]) != expected:
            raise ValueError("Bad Bitcoin address checksum.")
        acc = bits = 0
        program = bytearray()
        for value in data[1:-6]:
            acc, bits = (acc << 5) | value, bits + 5
            while bits >= 8:
                bits -= 8
                program.append((acc >> bits) & 0xFF)
        if bits >= 5 or acc & ((1 << bits) - 1) or version > 16:
            raise ValueError("Bad Bitcoin address.")
        if (version == 0 and len(program) not in (20, 32)) or not 2 <= len(program) <= 40:
            raise ValueError("Bad Bitcoin address length.")
        return bytes([0x50 + version if version else 0, len(program)]) + bytes(program)
    number = 0
    for char in address:
        number = number * 58 + _B58.index(char)
    raw = number.to_bytes(25, "big")
    if dsha(raw[:21])[:4] != raw[21:]:
        raise ValueError("Bad Bitcoin address checksum.")
    if raw[0] == 0:
        return b"\x76\xa9\x14" + raw[1:21] + b"\x88\xac"
    if raw[0] == 5:
        return b"\xa9\x14" + raw[1:21] + b"\x87"
    raise ValueError("Not a mainnet Bitcoin address.")


def _varint(n: int) -> bytes:
    return bytes([n]) if n < 0xFD else b"\xfd" + struct.pack("<H", n)


def _outpoint(txid: str, vout: int) -> bytes:
    return bytes.fromhex(txid)[::-1] + struct.pack("<I", vout)


def _output(value: int, script: bytes) -> bytes:
    return struct.pack("<q", value) + _varint(len(script)) + script


def sighash(
    inputs: list[tuple[str, int, int]],  # (txid, vout, sequence)
    outputs: bytes,
    index: int,
    pubkey: bytes,
    value: int,
    version: int = 2,
    locktime: int = 0,
) -> bytes:
    """BIP143 signature hash (SIGHASH_ALL) of one P2WPKH input."""
    txid, vout, sequence = inputs[index]
    script_code = b"\x19\x76\xa9\x14" + hash160(pubkey) + b"\x88\xac"
    return dsha(
        struct.pack("<I", version)
        + dsha(b"".join(_outpoint(t, v) for t, v, _ in inputs))
        + dsha(b"".join(struct.pack("<I", s) for _, _, s in inputs))
        + _outpoint(txid, vout)
        + script_code
        + struct.pack("<q", value)
        + struct.pack("<I", sequence)
        + dsha(outputs)
        + struct.pack("<II", locktime, 1)
    )


def build_sweep(
    utxos: list[tuple[str, int, int, bytes, Callable[[bytes], bytes]]],  # txid, vout, sats, pubkey, sign
    destination: str,
    fee: int,
) -> str:
    """Spend every UTXO into one output (no change). Returns the raw hex."""
    amount = sum(u[2] for u in utxos) - fee
    if amount < 1000:
        raise ValueError("Nothing left after fees.")
    outputs = _output(amount, script_for(destination))
    inputs = [(u[0], u[1], SEQUENCE) for u in utxos]
    body = b"".join(_outpoint(t, v) + b"\x00" + struct.pack("<I", s) for t, v, s in inputs)
    witness = b""
    for i, (_, _, value, pubkey, sign) in enumerate(utxos):
        signature = sign(sighash(inputs, outputs, i, pubkey, value)) + b"\x01"
        witness += b"\x02" + _varint(len(signature)) + signature + _varint(len(pubkey)) + pubkey
    return (
        struct.pack("<I", 2) + b"\x00\x01" + _varint(len(inputs)) + body
        + b"\x01" + outputs + witness + struct.pack("<I", 0)
    ).hex()
