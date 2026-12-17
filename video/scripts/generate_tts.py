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
        "title": "AstroLend · Gno Storage Market",
        "leadSec": 1.15,
        "tailSec": 0.85,
        "tts": (
            "Meet AstroLend — Gno land's first Liquid Storage Deposit Market, automated state sweeper network, "
            "and modular isolated lending protocol. Deployed on Gno land mainnet and live today on Onyx testnet."
        ),
    },
    {
        "id": "problem-scale",
        "act": 1,
        "actLabel": "01 / PROBLEM & SCALE",
        "title": "The Gno Storage Bottleneck",
        "leadSec": 0.55,
        "tailSec": 0.80,
        "tts": (
            "On Gno land, every byte stored on-chain locks G NOT as a Storage Deposit. "
            "Data-heavy d Apps face heavy capital lockups, while expired records trap G NOT in bloated state forever. "
            "AstroLend turns storage economics into a liquid market — powered by nineteen production mainnet contracts, "
            "reusable expiring-state libraries, isolated lending silos, and twenty-four-seven solvency verification."
        ),
    },
    {
        "id": "highlight-storage-vault",
        "act": 2,
        "actLabel": "02 / HIGHLIGHTS · 1/4",
        "title": "Liquid Storage Vault & Grants",
        "leadSec": 0.55,
        "tailSec": 0.80,
        "tts": (
            "Highlight one: the Liquid Storage Vault and d App Storage Grants. "
            "G NOT holders pool capital to sponsor storage deposits and receive s t G NOT — "
            "a liquid receipt token that accrues real yield from recurring lease fees. "
            "Builders scale games, social realms, and orderbooks with zero upfront G NOT lockup, "
            "paying predictable fees in a U S D or G NOT."
        ),
    },
    {
        "id": "highlight-ttl-sweeper",
        "act": 2,
        "actLabel": "02 / HIGHLIGHTS · 2/4",
        "title": "Expiring State & Dutch Sweepers",
        "leadSec": 0.55,
        "tailSec": 0.85,
        "tts": (
            "Highlight two: Expiring State and Permissionless Dutch-Auction Sweeping. "
            "Any Gno realm can import our reusable t t l v two library to tag temporary orders, game sessions, "
            "or posts with deadlines. Once expired, open sweepers prune stale state, "
            "return unlocked G NOT back to the vault, and claim a dynamically escalating Dutch-auction bounty."
        ),
    },
    {
        "id": "highlight-stgnot-lending",
        "act": 2,
        "actLabel": "02 / HIGHLIGHTS · 3/4",
        "title": "Self-Repaying Credit & Prime Vault",
        "leadSec": 0.55,
        "tailSec": 0.80,
        "tts": (
            "Highlight three: Self-Repaying s t G NOT Credit and Modular Isolated Lending. "
            "Because s t G NOT plugs directly into AstroLend's immutable isolated core, "
            "depositors borrow a U S D while ongoing storage yield continuously strengthens their collateral. "
            "Passive lenders earn automated real yield in the Prime Vault under an adaptive ninety percent utilization curve."
        ),
    },
    {
        "id": "highlight-router-por",
        "act": 2,
        "actLabel": "02 / HIGHLIGHTS · 4/4",
        "title": "1-Click Router & PoR Shield",
        "leadSec": 0.55,
        "tailSec": 0.85,
        "tts": (
            "Highlight four: One-Click Atomic Routing and Proof-of-Reserve Protection. "
            "Users loop yield-bearing collateral up to three X or reverse-unwind cleanly in a single Adena confirmation. "
            "Meanwhile, p o r v two circuit breakers isolate stressed bridged assets in one block "
            "without halting repayments or native G NOT — guarded twenty-four-seven by live keepers and invariant provers."
        ),
    },
    {
        "id": "dev-guide",
        "act": 3,
        "actLabel": "03 / DEVELOPER GUIDE",
        "title": "Integrate TTL & SDK in Minutes",
        "leadSec": 0.55,
        "tailSec": 0.85,
        "tts": (
            "Integrating takes minutes. Import our live t t l v two package in any Gno realm "
            "to unlock sponsored storage deposits and automated state cleanup — "
            "or install the zero-dependency TypeScript S D K to mint s t G NOT, "
            "fetch signed AstroOracle bundles, and execute one-popup Adena lending transactions."
        ),
    },
    {
        "id": "roadmap-outro",
        "act": 4,
        "actLabel": "04 / ROADMAP & LAUNCH",
        "title": "gnoland-1 Mainnet & Scale",
        "leadSec": 0.55,
        "tailSec": 3.40,
        "tts": (
            "AstroLend and Gno Storage Market are live on Onyx testnet with nineteen production contracts "
            "deployed on Gno land mainnet and ten already live through G P A S. "
            "Next come full mainnet bootstrap, builder storage grants, permissionless B two B vaults, "
            "and multisig governance. Explore the live app at lend dot astroteam dot site."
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
