#!/bin/bash
# Batch synthesize audio from extracted step text files using mmx.
# Usage: bash batch_tts.sh <txt_dir> <audio_dir> <voice_id> [start] [end]
# Example: bash batch_tts.sh audio/txt audio Voice20260525215114 1 16
set -e

TXT_DIR="$1"
OUT_DIR="$2"
VOICE="$3"
START="${4:-1}"
END="${5:-16}"
PARALLEL="${6:-4}"

mkdir -p "$OUT_DIR"

for ((i=START; i<=END; i++)); do
    num=$(printf "%02d" $i)
    txt="$TXT_DIR/s${num}.txt"
    out="$OUT_DIR/step-${num}.mp3"
    [ -f "$out" ] && { echo "s${num}: SKIP (exists)"; continue; }
    [ ! -f "$txt" ] && { echo "s${num}: MISSING $txt"; continue; }
    echo "s${num}: synthesizing..."
    mmx speech synthesize --text-file "$txt" --voice "$VOICE" --out "$out" --format mp3 2>&1 | grep -q "saved" && echo "  s${num}: OK" || echo "  s${num}: FAIL"
    if (( (i - START + 1) % PARALLEL == 0 )); then
        wait
    fi
done
wait
echo "Done: steps ${START}-${END}"
