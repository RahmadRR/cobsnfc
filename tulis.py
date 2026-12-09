"""Tulis URL kartu ke chip NFC (NTAG213/215/216) memakai PN532 + CP2102.

Persiapan:
  1. Di admin, klik "Unduh CSV" (kartu.csv) SETELAH BASE_URL diisi domain final.
  2. Taruh kartu.csv di folder yang sama dengan skrip ini.
  3. pip install pyserial adafruit-circuitpython-pn532 adafruit-blinka
  4. Ganti PORT di bawah sesuai Device Manager, lalu: python tulis_chip.py

Skrip menulis satu token per chip, memverifikasi hasilnya, dan mencatat token + UID
ke ditulis.csv. Chip yang UID-nya sudah tercatat akan ditolak (mencegah menimpa chip lama).
"""
import csv
import os
import time

import serial
from adafruit_pn532.uart import PN532_UART

PORT = "COM3"
CSV_IN = "kartu.csv"          # hasil "Unduh CSV" dari admin
KOLOM_URL = "url_chip_dan_qr"  # kolom yang ditulis ke chip
CSV_LOG = "ditulis.csv"

# Kode singkatan URI dalam NDEF (menghemat memori chip)
PREFIX = [("https://www.", 0x02), ("http://www.", 0x01), ("https://", 0x04), ("http://", 0x03)]


def ndef_url(url: str) -> bytes:
    """Bungkus URL menjadi pesan NDEF + TLV untuk NTAG, dipadatkan ke kelipatan 4 byte."""
    kode, sisa = 0x00, url
    for awalan, c in PREFIX:
        if url.startswith(awalan):
            kode, sisa = c, url[len(awalan):]
            break
    payload = bytes([kode]) + sisa.encode("utf-8")
    record = bytes([0xD1, 0x01, len(payload), 0x55]) + payload  # MB|ME|SR, tipe 'U'
    if len(payload) > 250 or len(record) > 254:
        raise ValueError("URL terlalu panjang")
    tlv = bytes([0x03, len(record)]) + record + bytes([0xFE])
    return tlv + b"\x00" * (-len(tlv) % 4)


def baca(pn532, blok):
    d = pn532.ntag2xx_read_block(blok)
    return None if d is None else bytes(d[:4])


def tulis(pn532, data: bytes) -> None:
    for i in range(0, len(data), 4):
        if not pn532.ntag2xx_write_block(4 + i // 4, data[i:i + 4]):
            raise RuntimeError(f"Gagal menulis blok {4 + i // 4}")


def cocok(pn532, data: bytes) -> bool:
    return all(baca(pn532, 4 + i // 4) == data[i:i + 4] for i in range(0, len(data), 4))


def kapasitas(pn532) -> int:
    cc = baca(pn532, 3)  # Capability Container: byte ke-3 x 8 = ukuran memori pengguna
    if not cc or cc[0] != 0xE1:
        raise RuntimeError("Chip tidak dikenali sebagai NTAG (bukan NTAG213/215/216?)")
    return cc[2] * 8


def muat_log():
    if not os.path.exists(CSV_LOG):
        return {}
    with open(CSV_LOG, newline="", encoding="utf-8") as f:
        return {r["uid"]: r["token"] for r in csv.DictReader(f)}


def catat(token, uid, url):
    baru = not os.path.exists(CSV_LOG)
    with open(CSV_LOG, "a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if baru:
            w.writerow(["token", "uid", "url"])
        w.writerow([token, uid, url])


def main():
    with open(CSV_IN, newline="", encoding="utf-8-sig") as f:
        baris = list(csv.DictReader(f))
    sudah_uid = muat_log()
    sudah_token = set(sudah_uid.values())
    antre = [r for r in baris if r["token"] not in sudah_token]
    print(f"{len(antre)} chip menunggu ditulis (dari {len(baris)} token).")

    pn532 = PN532_UART(serial.Serial(PORT, 115200, timeout=0.1), debug=False)
    pn532.SAM_configuration()

    for r in antre:
        url = r[KOLOM_URL]
        data = ndef_url(url)
        print(f"\nTempelkan chip KOSONG untuk token {r['token']}\n  {url}")
        peringatan = None
        while True:
            uid = pn532.read_passive_target(timeout=0.5)
            if not uid:
                peringatan = None
                continue
            uid_hex = bytes(uid).hex().upper()
            if uid_hex in sudah_uid:
                if peringatan != uid_hex:
                    print(f"  Chip {uid_hex} sudah pernah ditulis (token {sudah_uid[uid_hex]}). Ganti dengan chip baru.")
                    peringatan = uid_hex
                time.sleep(0.3)
                continue
            try:
                if len(uid) != 7:
                    raise RuntimeError("UID bukan 7 byte: kemungkinan MIFARE Classic, bukan NTAG")
                if len(data) > kapasitas(pn532) :
                    raise RuntimeError("Memori chip tidak cukup")
                tulis(pn532, data)
                if not cocok(pn532, data):
                    raise RuntimeError("Verifikasi gagal, isi chip tidak sama dengan yang ditulis")
            except Exception as e:  # noqa: BLE001
                print(f"  GAGAL: {e}. Coba lagi atau ganti chip.")
                time.sleep(1)
                continue
            catat(r["token"], uid_hex, url)
            sudah_uid[uid_hex] = r["token"]
            print(f"  OK  UID {uid_hex}. Angkat chip, tempelkan chip berikutnya.")
            break
    print("\nSelesai.")


if __name__ == "__main__":
    main()