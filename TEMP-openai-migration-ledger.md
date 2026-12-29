# OpenAI API migration decision ledger

## Scope and selection

The approved change covers the private T3 Designer furniture workshop, its
provider readiness, one live pre-release reconstruction and a GitOps rollout
after testing. Application source must stay independent of operator identities,
project identifiers, spend settings and encrypted deployment values. The user
selected [GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra)
with [Persistent reasoning](https://developers.openai.com/api/docs/guides/persistent-reasoning).
The API uses direct server-side HTTP. No OpenAI SDK or framework change is needed.

| Workflow | Route and decision | Evidence |
| --- | --- | --- |
| New furniture | Implemented. `planAsset` selects the asset policy for visual analysis and optional product lookup. | Live authenticated photo submission through Chrome and the API. |
| Clarification or revision | Implemented. The planner uses the same policy with the previous recipe and renders when supplied. | Mocked outbound contract and browser revision tests. |
| Visual review | Implemented. `reviewAsset` compares the original references with three audited renders, with up to three review rounds. | Live first-round acceptance and deterministic multi-round worker tests. |
| Project generation and foundation agents | Existing server model and reasoning policy retained. | General request policy and regression tests in the API suite. |
| Local subscription | Existing private Codex path retained. No automatic hosted-to-local fallback. | Provider selection tests. No live subscription request. |
| Readiness | Implemented. Authenticated workshop checks share a bounded model lookup and Blender check. New submissions stop before reservation on known errors. | HTTP credit, idempotency, recovery and browser tests. Model access alone does not establish available funds. |

## Request and data decisions

| Capability | Applicability and result | Rationale |
| --- | --- | --- |
| Instruction files and transport | Existing `AGENTS.md`, HTTP Responses and SSE retained. | Each independent worker step is a single structured request. Chat Completions conversion, WebSockets and background retrieval have no role here. |
| Zero Data Retention and residency | Existing `store: false` retained. Account eligibility and regional guarantees are unknown. | No retention or residency guarantee follows from this flag. Private product inputs and selected views go to the server's provider. No keys go to Blender or the browser. |
| Tiers and caching | Provider default tier and automatic caching retained. | No requested tier, prompt cache keys, extended retention, explicit breakpoints or cache diagnostics. Avoid adding sensitive identifiers to routing metadata. Usage stays numeric. |
| State and compaction | Independent requests, all instructions supplied per call. | The worker owns candidate versions, evidence and retries. No provider conversation ID, output replay, encrypted reasoning reuse, summaries or compaction. |
| Reasoning and verbosity | Implemented beta mode with the hosted clock and `reasoning.experimental.persistent.deadline="24h"`. Effort omitted. | The local 30-minute timeout per call and cancellation remain in force. There is no verbosity override. `T3_ASSET_REASONING=max` is an explicit operator alternative. |
| Streaming and phases | Implemented final-only extraction, bounded stream parsing and classified incomplete responses. | Ignore intermediate messages and tool payloads. Capture terminal accounting on failure when supplied. No reasoning excerpts or raw errors in activity. |
| Structured outputs | Existing strict schema and nested recipe validation retained. | A 32,000-token output ceiling per workshop call includes reasoning. GLB validation and visual review remain separate. Only validated declarative recipes can reach Blender. |
| Tools | Hosted clock for persistent requests, optional hosted search for product links during planning only. | Keep automatic tool selection and the existing search-turn ceiling. No custom tools, tool search, parallel client execution or programmatic code execution. No external actions from reference content. |

## Validation and release boundary

The live pre-release run used one original synthetic bench design, three raster
references and supplied measurements of 1.20 × 0.463 × 0.44 metres. Both calls
returned the selected model and a reasoning deadline. The single job took
397 seconds and consumed 8,008 input tokens and 15,091 output tokens. The
private ledger charged one asset and released the reservation. Blender produced
an editable source and a self-contained GLB with 15 meshes and 31,116 triangles.
Review accepted minor hue and seam differences. The result remains an editable
draft. A local reopen verified view selection and rotation without another
model request. This example does not measure reconstruction quality for
arbitrary store pages, dimensions or materials.

Focused tests cover `openai.test.ts`, `codex.test.ts`, `generation-credits.test.ts`,
`references.test.ts`, `backend.test.ts` and the asset browser specs. The release
workflow also runs `pnpm check`, `pnpm audit:english`, `pnpm blender:validate`,
the full web build, browser suites and Linux image smoke tests. Keep run-specific
CI, image, rollout and billing evidence in the private operator record.
