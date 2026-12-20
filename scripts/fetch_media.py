"""Baixa as animações abertas (Open Exercises Dataset, CC BY 4.0) e gera os quadros de referência.

Uso: python scripts/fetch_media.py
Fonte: https://github.com/laurentwu/open-exercises-dataset
"""
from __future__ import annotations

import io
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEMO_DIR = ROOT / "public" / "exercises" / "demo"
REF_DIR = ROOT / "public" / "exercises" / "ref"
BASE = "https://raw.githubusercontent.com/laurentwu/open-exercises-dataset/main/media"

MEDIA = {
    "supino-reto-barra": "barbell-bench-press",
    "supino-inclinado-halteres": "dumbbell-incline-bench-press",
    "desenvolvimento-halteres": "dumbbell-seated-shoulder-press",
    "crucifixo-maquina": "pec-deck-fly",
    "elevacao-lateral-halteres": "dumbbell-lateral-raise",
    "triceps-polia-corda": "cable-rope-triceps-pushdown",
    "triceps-frances-halter": "dumbbell-seated-overhead-triceps-extension",
    "puxada-alta": "lat-pulldown",
    "remada-curvada-barra": "barbell-bent-over-row",
    "remada-unilateral-halter": "dumbbell-single-arm-row",
    "crucifixo-inverso-maquina": "reverse-pec-deck-fly",
    "rosca-direta-barra": "barbell-curl",
    "rosca-martelo-halteres": "dumbbell-hammer-curl",
    "agachamento-livre-barra": "barbell-back-squat",
    "terra-romeno-barra": "barbell-romanian-deadlift",
    "leg-press": "leg-press",
    "cadeira-extensora": "leg-extension",
    "mesa-flexora": "lying-leg-curl",
    "panturrilha-em-pe": "machine-standing-calf-raise",
    "supino-reto-maquina": "machine-chest-press",
    "remada-baixa-polia": "cable-seated-row",
    "abdominal-maquina": "machine-crunch",
    "agachamento-smith": "smith-machine-squat",
    "agachamento-bulgaro": "dumbbell-bulgarian-split-squat",
    "stiff-halteres": "dumbbell-romanian-deadlift",
    "cadeira-flexora": "seated-leg-curl",
    "panturrilha-sentada": "seated-calf-raise",
    "elevacao-pernas-barra": "hanging-leg-raise",
}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "pedro-workout-assets"})
    with urllib.request.urlopen(req, timeout=60) as response:
        return response.read()


def main() -> None:
    DEMO_DIR.mkdir(parents=True, exist_ok=True)
    REF_DIR.mkdir(parents=True, exist_ok=True)

    for slug, dataset_id in MEDIA.items():
        demo_path = DEMO_DIR / f"{slug}.webp"
        ref_path = REF_DIR / f"{slug}.webp"

        if not demo_path.exists():
            try:
                data = fetch(f"{BASE}/{dataset_id}.webp")
            except Exception as exc:  # noqa: BLE001
                print(f"ERRO demo {slug} ({dataset_id}): {exc}")
                continue
            demo_path.write_bytes(data)
            print(f"demo  {slug}: {len(data) // 1024} KB")

        if not ref_path.exists() and demo_path.exists():
            try:
                im = Image.open(io.BytesIO(demo_path.read_bytes()))
                im.seek(0)
                frame = im.convert("RGB")
                # Recorte quadrado central e redução para um poster leve.
                side = min(frame.size)
                left = (frame.width - side) // 2
                top = (frame.height - side) // 2
                frame = frame.crop((left, top, left + side, top + side)).resize((640, 640), Image.Resampling.LANCZOS)
                frame.save(ref_path, "WEBP", quality=86, method=6)
                print(f"ref   {slug}: {ref_path.stat().st_size // 1024} KB ({im.size}, {getattr(im, 'n_frames', 1)} quadros)")
            except Exception as exc:  # noqa: BLE001
                print(f"ERRO ref {slug}: {exc}")


if __name__ == "__main__":
    main()
