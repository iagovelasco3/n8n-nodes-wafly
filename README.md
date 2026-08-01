<p align="center">
  <img src="https://raw.githubusercontent.com/iagovelasco3/n8n-nodes-wafly/main/nodes/Wafly/wafly.svg" alt="Wafly" width="120" />
</p>

<h1 align="center">n8n-nodes-wafly</h1>

<p align="center"><strong>WhatsApp that hands your AI agent a finished thought — not three half-typed fragments.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/n8n-nodes-wafly"><img src="https://img.shields.io/npm/v/n8n-nodes-wafly.svg" alt="NPM Version" /></a>
  <a href="https://www.npmjs.com/package/n8n-nodes-wafly"><img src="https://img.shields.io/npm/dm/n8n-nodes-wafly.svg" alt="Downloads" /></a>
  <a href="https://wafly.com.br"><img src="https://img.shields.io/badge/free%20trial-3%20days-brightgreen" alt="Free trial" /></a>
</p>

---

## The problem this solves

Nobody writes a paragraph on WhatsApp. People send `hi`, then `you there?`, then
`how much is it?` — and half the time the real question arrives as a voice note.

Your webhook gets three separate calls plus an audio file your LLM cannot hear.
So the agent answers three times, and the first two answers were written before
the person finished asking.

**Wafly fixes this in the pipe, not in your workflow.**

```
   3 messages + 1 voice note          →      1 webhook call
   ─────────────────────────                 ──────────────────────────────
   "hi"                                      text: "hi\nyou there?\nhow much is it?"
   "you there?"                              buffered: { count: 3 }
   "how much is it?"                         transcription: { text: "I'd like two units" }
   [audio 0:12]
```

One call to your agent. Whole question. Audio already text.

| | Without Wafly | With Wafly |
|---|---|---|
| Split messages | 3 webhooks, 3 LLM calls, 3 replies | 1 webhook, 1 reply |
| Voice notes | download → convert → speech-to-text | arrives transcribed |
| Waiting for the user to finish | Wait node + queue + dedupe logic | a setting |
| Session, reconnects, QR | your servers | managed |

The payload shape does not change, so **an existing workflow keeps working
without edits** — your AI Agent node just receives the whole thought at once.

## Quick start

```bash
# In n8n: Settings → Community Nodes → Install → n8n-nodes-wafly
```

Then create a **Wafly API** credential:

| Field | Value |
|---|---|
| Client Token | from the Wafly dashboard, under **Security** |
| Instance | your instance name |
| Token | your instance token |
| Base URL | `https://wafly.com.br/api-bridge-whats` |

No account yet? **[Create one at wafly.com.br](https://wafly.com.br)** — 3-day
free trial, no card. Connect by QR Code and the node works immediately.

Full install guide, Docker and troubleshooting: **[INSTALL.md](INSTALL.md)**.

## Turn on the two things that matter

Both are **per-instance settings** — run once, not per message.

### Group split messages

```json
{
  "resource": "instance",
  "operation": "setMessageBuffer",
  "bufferWindowSeconds": 8,
  "bufferMaxWaitSeconds": 30,
  "bufferMaxMessages": 10,
  "bufferMode": "concat",
  "bufferIncludeGroups": false
}
```

Your webhook then receives:

```json
{
  "phone": "5511999999999",
  "text": { "message": "hi\nyou there?\nhow much is it?" },
  "buffered": { "count": 3, "messageIds": ["...", "...", "..."], "waitedMs": 8012 }
}
```

| Field | Default | What it does |
|---|---|---|
| Window (seconds) | 8 | Silence window. Restarts on every new message, so delivery happens when the person stops typing. Max 20. |
| Max Wait (seconds) | 30 | Hard ceiling from the first message, so someone typing non-stop cannot postpone delivery forever. Max 30. |
| Max Messages | 10 | Deliver immediately once this many pile up. Max 50. |
| Mode | concat | `concat` keeps the usual payload shape. `batch` adds a `bufferedMessages` array and changes it. |
| Include Groups | false | Grouping in group chats is **per participant** — different people never get merged. |

When a single message arrives, the payload is identical to before, without the
extra `buffered` field. Media, reactions and button replies are never grouped.
If text is still waiting when an audio arrives, the pending text is delivered
**first**, so the conversation never reaches your agent out of order.

Read the current setting with **Get Message Buffer**, revert with **Disable
Message Buffer**.

### Transcribe voice notes

```json
{
  "resource": "instance",
  "operation": "setTranscription",
  "transcriptionApiKey": "sk-proj-...",
  "transcriptionMaxAudioSeconds": 300,
  "transcriptionMonthlyCap": 500
}
```

```json
{
  "audio": { "audioUrl": "https://...", "seconds": 4 },
  "transcription": { "status": "ok", "text": "hi, how much is it?", "latency_ms": 1180 }
}
```

**The OpenAI key is yours.** The cost lands on your own OpenAI account and Wafly
charges nothing on top. It is stored encrypted and never returned by the API.
Set a monthly cap so it cannot run away.

If the provider refuses (wrong key, quota) or the cap is reached, **the message
still arrives** — with `transcription.status = "error"` and the reason. Nothing
is dropped. Leave the key field empty on later calls to keep the stored key and
change only the limits.

## Everything else the node covers

<details>
<summary><strong>Messages</strong></summary>

Text · image · video · audio · document · location · contact card · polls ·
links with preview · delete message
</details>

<details>
<summary><strong>Groups</strong></summary>

Create · list (paginated) · metadata · add/remove participants · approve/reject
pending · promote/demote admins · leave · update name, description and photo ·
get and reset invite link · group settings
</details>

<details>
<summary><strong>Instance</strong></summary>

QR Code · connection status · connect/disconnect · restart · device info ·
check whether numbers exist on WhatsApp · message buffer · audio transcription
</details>

<details>
<summary><strong>Newsletter / Channel, Community, Chat, Call</strong></summary>

Full coverage of the published API. See **Operation** under each resource.
</details>

> **Webhook URLs are configured in the Wafly dashboard** (Instance → Webhooks),
> not through this node.

## Ready-made workflows

The [`examples/templates/`](examples/templates) folder has eight importable
workflows, including an AI agent that replies once, group moderation, OTP with
SMS fallback and lead qualification with human hand-off.

## Docs and support

- [API documentation](https://wafly.com.br/documentation) · base URL `https://wafly.com.br/api-bridge-whats`
- [Blog](https://wafly.com.br/blog/) — cost per number, server footprint, migrating providers
- [Issues](https://github.com/iagovelasco3/n8n-nodes-wafly/issues) · [Discord](https://discord.gg/ME2yyKZUFp) · [WhatsApp community](https://chat.whatsapp.com/BWS3Sv7TM738uIafAueH2J) · contato@wafly.com.br

## Development

```bash
git clone https://github.com/iagovelasco3/n8n-nodes-wafly.git
cd n8n-nodes-wafly && npm install && npm run build
npm link && cd ~/.n8n && npm link n8n-nodes-wafly
```

`npm run lint` · `npm run lintfix`

Contributions welcome — fork, branch, PR.

## License

MIT — see [LICENSE](LICENSE).

---

Made by the [Wafly](https://wafly.com.br) team.
