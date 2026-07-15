# Delete Guard Extension

🛡️ Smart file deletion review system for Pi.

## Features

### Three-Mode Review System

| Mode | Trigger | Action |
|------|---------|--------|
| **User Review** | Default | Shows dialog for manual approval |
| **Quick Shortcuts** | Press A/B/D | Instant allow/block/delegate |
| **Auto-Delegate** | 3 min timeout | Automatically delegates to subagent |

### Review Dialog

When a deletion command is detected, a smart dialog appears:

```
──────────────────────────────────────────
 ⚠️  File Deletion Review
──────────────────────────────────────────

 ⏱️ Auto-delegate in 2:45

 Command:
 $ rm -rf ./temp

 Files to delete:
 📁 temp — directory (5 files, 2 dirs)
 📄 old-log.txt — 1.2 MB

 Choose action:
 ▸ ✅ Allow
   🚫 Block
   🤖 Delegate to Subagent

 ↑↓ navigate • Enter to select • A/B/D shortcuts • Esc cancel
──────────────────────────────────────────
```

### Critical Path Detection

These paths are automatically flagged as critical (🔴):

- `.git/` — Git repository
- `.env` — Environment variables
- `package.json` — Dependencies
- `.ssh/` — SSH keys
- `.pi/` — Pi configuration
- `config/` — Configuration files

### Subagent Review

When delegated to subagent, the AI analyzes:

1. **WHAT** — Exactly what will be deleted
2. **WHY** — Why the deletion might be needed
3. **IMPACT** — What happens after deletion
4. **RISK** — Safety assessment
5. **VERDICT** — APPROVE or REJECT

## Commands

| Command | Description |
|---------|-------------|
| `/delete-guard` | Show guard status |

## Configuration

Timeout can be adjusted by modifying the constant:

```typescript
const AUTO_DELEGATE_TIMEOUT_MS = 3 * 60 * 1000; // 3 minutes
```

## Detected Patterns

- `rm`, `rm -rf`, `rmdir`
- `del`, `erase` (Windows)
- `unlink`, `shred`
- `find ... -delete`
- `find ... -exec rm`

## Usage

The guard activates automatically. No configuration needed.

When the AI tries to delete files:
1. Dialog appears with deletion details
2. Choose: Allow (A) / Block (B) / Delegate (D)
3. Or wait 3 minutes for auto-delegation
