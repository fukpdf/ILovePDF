# Provider Integration
Adapter interface: `test()`, `listModels()`, `generate(request)` returning text, usage and error. Adapters: OpenAI, Gemini, Claude, OpenRouter, OpenAI-compatible custom.
```mermaid
sequenceDiagram
 Feature->>AI Gateway: request
 AI Gateway->>D1: check permission and budget
 AI Gateway->>Provider: call with key decrypted server-side
 Provider-->>AI Gateway: result or error
 AI Gateway->>Provider: fallback once on timeout or 5xx
 AI Gateway->>D1: tokens, cost, status (no content)
```
Custom base URLs: HTTPS only, host allow-list, private and metadata addresses blocked, no redirects (SSRF). Reserve budget before calling so parallel requests cannot overspend. A new compatible provider is configuration; a new protocol needs an adapter.
