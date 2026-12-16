import asyncio
import json
import subprocess
from pathlib import Path

import edge_tts

VIDEO_ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = VIDEO_ROOT / "public" / "audio"
RAW_TIMINGS_PATH = AUDIO_DIR / "raw_timings.json"

VOICES = ["en-US-AndrewMultilingualNeural", "en-US-BrianNeural", "en-US-GuyNeural"]
RATE = "+4%"

SCENES = [
    {
        "id": "intro",
        "act": 1,
        "actLabel": "01 / INTRO",
        "title": "AstroLend · Gno.land",
        "leadSec": 1.15,
        "tailSec": 0.85,
        "tts": (
            "Meet AstroLend — the three-layer modular money market, curated real-yield vault, "
            "and self-repaying credit engine built natively on Gno land. Live today on Onyx testnet."
        ),
    },
    {
        "id": "problem-scale",
        "act": 1,
        "actLabel": "01 / PROBLEM & IMPACT",
        "title": "Built for Gno.land Scale",
        "leadSec": 0.55,
        "tailSec": 0.80,
        "tts": (
            "Legacy lending pools bundle every asset into one fragile silo — when a single collateral token crashes "
            "or a bridge stalls, bad debt hits everyone. AstroLend eliminates contagion with thirteen active Gno V M realms, "
            "six isolated live markets, nineteen thousand dollars in testnet liquidity, "
            "and four continuous on-chain solvency invariants."
        ),
    },
    {
        "id": "highlight-3layer-vault",
        "act": 2,
        "actLabel": "02 / HIGHLIGHTS · 1/4",
        "title": "Isolated Core & Prime Vault",
        "leadSec": 0.55,
        "tailSec": 0.80,
        "tts": (
            "Highlight one: Isolated Markets and the Prime Curated Vault. Every collateral pair operates in its own risk silo "
            "with an adaptive interest curve targeting ninety percent utilization. Passive lenders deposit a U S D once into "
            "the Prime Vault for automated real yield, guarded by an asymmetric twenty-four-hour timelock where raising caps "
            "waits a day while cutting risk is instant."
        ),
    },
    {
        "id": "highlight-flash-loop",
        "act": 2,
        "actLabel": "02 / HIGHLIGHTS · 2/4",
        "title": "1-Click Loop & Reverse Unwind",
        "leadSec": 0.55,
        "tailSec": 0.85,
        "tts": (
            "Highlight two: One-Click Flash Loop and One-Click Unwind. Powered by a zero-point-zero-five percent flash loan "
            "and our atomic swap desk, users scale yield-bearing collateral up to three X in one Adena confirmation — "
            "and when exiting, reverse the entire loop cleanly in a single transaction, either closing to a U S D or keeping their collateral."
        ),
    },
    {
        "id": "highlight-self-repay-lp",
        "act": 2,
        "actLabel": "02 / HIGHLIGHTS · 3/4",
        "title": "Self-Repaying Locked LP Loans",
        "leadSec": 0.55,
        "tailSec": 0.80,
        "tts": (
            "Highlight three: Self-Repaying Locked L P Loans via AstroLock. Liquidity providers pledge time-locked AstroSwap positions "
            "without ever unlocking liquidity. Real trading fees harvest automatically, convert to a U S D, and pay down loan debt "
            "on-chain — deployed onto Onyx testnet with zero core redeployment and non-destructive liquidation."
        ),
    },
    {
        "id": "highlight-por-ops",
        "act": 2,
        "actLabel": "02 / HIGHLIGHTS · 4/4",
        "title": "PoR Shield & 24/7 Live Keeper",
        "leadSec": 0.55,
        "tailSec": 0.85,
        "tts": (
            "Highlight four: Proof-of-Reserve Circuit Breakers and Twenty-Four-Seven Live Operations. Before bridged borrowing executes, "
            "p o r v two verifies multi-signer reserve backing. In live Onyx drills, pausing the w ETH bridge isolated w ETH borrows "
            "immediately while repayments and native G NOT kept running — backed by an autonomous live Keeper clearing unhealthy debt in twelve seconds."
        ),
    },
    {
        "id": "dev-guide",
        "act": 3,
        "actLabel": "03 / DEVELOPER GUIDE",
        "title": "Integrate in 3 Steps",
        "leadSec": 0.55,
        "tailSec": 0.85,
        "tts": (
            "Building with AstroLend takes minutes. Install the zero-dependency TypeScript S D K, "
            "fetch signed AstroOracle price bundles automatically, and compose single-popup Adena manifests for supplying, borrowing, "
            "flash-looping, or harvesting locked L P fees — backed by open Gno V M realms and live solvency APIs."
        ),
    },
    {
        "id": "roadmap-outro",
        "act": 4,
        "actLabel": "04 / ROADMAP & LAUNCH",
        "title": "Onyx Live · Mainnet Ready",
        "leadSec": 0.55,
        "tailSec": 3.40,
        "tts": (
            "AstroLend is live today on Onyx testnet with six isolated markets, self-repaying L P credit, and twenty-four-seven keeper protection. "
            "Next come same-block oracle caching, permissionless B two B curated vaults, multisig governance, external audits, and Gno land mainnet. "
            "Explore the live app at lend dot astroteam dot site."
        ),
    },
]


def probe_duration(mp3_path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(mp3_path),
        ],
        text=True,
    ).strip()
    return float(out)


def proportional_fallback_words(text: str, duration: float) -> list[dict]:
    tokens = text.split()
    total_chars = max(1, sum(len(t) for t in tokens))
    cur = 0.0
    items = []
    for tok in tokens:
        share = (len(tok) / total_chars) * duration
        items.append({"text": tok, "startSec": round(cur, 4), "endSec": round(cur + share, 4)})
        cur += share
    return items


async def _stream_once(scene: dict, voice: str, mp3_path: Path) -> list[dict]:
    comm = edge_tts.Communicate(
        scene["tts"],
        voice,
        rate=RATE,
        boundary="WordBoundary",
    )
    raw_words: list[dict] = []
    with open(mp3_path, "wb") as f:
        async for chunk in comm.stream():
            ctype = chunk.get("type")
            if ctype == "audio":
                f.write(chunk["data"])
            elif ctype == "WordBoundary":
                start_sec = chunk["offset"] / 10_000_000.0
                dur_sec = chunk["duration"] / 10_000_000.0
                raw_words.append(
                    {
                        "text": str(chunk.get("text", "")).strip(),
                        "startSec": round(start_sec, 4),
                        "endSec": round(start_sec + dur_sec, 4),
                    }
                )
    return raw_words


async def synthesize_scene(scene: dict) -> dict:
    mp3_path = AUDIO_DIR / f"scene-{scene['id']}.mp3"
    raw_words: list[dict] = []
    chosen_voice = VOICES[0]

    for attempt in range(4):
        voice = VOICES[0] if attempt < 2 else VOICES[min(attempt - 1, len(VOICES) - 1)]
        try:
            raw_words = await asyncio.wait_for(_stream_once(scene, voice, mp3_path), timeout=25.0)
            if mp3_path.exists() and mp3_path.stat().st_size > 2000:
                chosen_voice = voice
                break
        except Exception as exc:
            print(f"[warn] attempt {attempt+1} failed for {scene['id']} ({voice}): {exc}", flush=True)
            await asyncio.sleep(1.0)
    else:
        raise RuntimeError(f"Failed TTS for scene {scene['id']} after 4 attempts")

    dur = probe_duration(mp3_path)
    used_fallback = False
    if not raw_words:
        raw_words = proportional_fallback_words(scene["tts"], dur)
        used_fallback = True

    return {
        **scene,
        "voice": chosen_voice,
        "mp3File": mp3_path.name,
        "durationSec": round(dur, 4),
        "usedFallbackWords": used_fallback,
        "words": raw_words,
    }


async def main() -> None:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    results = []
    for s in SCENES:
        res = await synthesize_scene(s)
        results.append(res)
        print(
            f"[tts] {res['id']}: {res['durationSec']:.2f}s | {res['voice']} | "
            f"{len(res['words'])} words (fallback={res['usedFallbackWords']})",
            flush=True,
        )

    RAW_TIMINGS_PATH.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[tts] Wrote {RAW_TIMINGS_PATH}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
