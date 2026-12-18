# Offline LLM Chat App: POC Plan (React Native)

## 1. Goal

Build a proof-of-concept Android app (React Native) that runs an open-source LLM **fully on-device**, so the user can chat with it **without internet**, like a simple offline ChatGPT.

The app must be **model-agnostic**: the list of available models comes from a remote manifest (JSON). Swapping or adding a model means editing the manifest, not the app code, as long as the model uses a supported format (GGUF) and a known chat template.

### In scope for the POC
- Download a GGUF model once (internet needed only for this step), then chat fully offline.
- Streaming chat UI with a stop button.
- Remote model manifest + automatic model selection based on device RAM.
- Checksum verification, fallback to a smaller model if loading fails.
- Basic chat history saved locally.
- Simple performance metrics (load time, tokens/sec).

### Out of scope for the POC (later phases)
- RAG over user documents
- Tool calling / MCP
- User accounts, OAuth, RBAC
- Cloud model routing
- iOS release (keep code cross-platform, but test on Android only)

---

## 2. Target device (primary test phone)

| Spec | Value |
|---|---|
| RAM | 4 GB (about 1.5 to 2 GB actually free) |
| CPU | Snapdragon 680, octa-core, max 2.4 GHz |
| OS | Android 13 |
| Free storage | 19 GB |

**Implications**
- Use models of **1B parameters or less**, 4-bit quantized (Q4_K_M), file size **under ~0.8 GB**. RAM is the limit, not storage.
- 19 GB free storage means several small models can be kept installed at once for side-by-side comparison. Keep at least 2 GB free so Android stays stable.
- CPU inference only. Do not rely on GPU/NPU acceleration on this chip.
- Use **4 threads** (big cores), not 8.
- Context length: **1024 to 2048 tokens** maximum.
- If the app runs well on this phone, it will run on most Android phones.

---

## 3. Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | React Native with **Expo (development build)** + TypeScript | Native modules require a dev build, not Expo Go |
| Inference | **llama.rn** (React Native binding for llama.cpp) | Runs GGUF models. Check the latest version and Android support before installing |
| Model format | **GGUF**, Q4_K_M quantization | Download from Hugging Face |
| File download | `expo-file-system` (`createDownloadResumable`) | Must support pause/resume |
| Checksum | Native SHA-256 of the file (for example `@dr.pogodin/react-native-fs` `hash()`) | Hashing a 500+ MB file in JS is too slow |
| Device memory | `react-native-device-info` (`getTotalMemory`) + small native module for **available** memory (`ActivityManager.MemoryInfo.availMem`) | Total RAM alone is not enough |
| Local storage | `react-native-mmkv` (chat history, settings, installed models) | |
| State | Zustand (or React context) | Keep it simple |
| Navigation | Expo Router or React Navigation | |
| Manifest hosting | Static JSON file (GitHub raw, Gist, or any CDN) | No real backend needed for the POC |

> Before installing anything, verify that each library is still maintained and compatible with the current Expo SDK / React Native version.

---

## 4. Candidate models (initial manifest)

| ID | Model | Approx. size (Q4_K_M) | Min RAM | Role |
|---|---|---|---|---|
| `qwen2.5-0.5b-q4` | Qwen2.5-0.5B-Instruct | ~0.4 GB | 3 GB | Default for 4 GB phones |
| `qwen3-0.6b-q4` | Qwen3-0.6B | ~0.5 GB | 3 GB | Alternative small model |
| `llama3.2-1b-q4` | Llama 3.2 1B Instruct | ~0.8 GB | 4 GB | Better quality, tight on 4 GB |
| `gemma3-1b-q4` | Gemma 3 1B IT | ~0.8 GB | 4 GB | Comparison model |
| `llama3.2-3b-q4` | Llama 3.2 3B Instruct | ~2.0 GB | 6 GB | For future higher-RAM phones |

Sizes are estimates. Fill in exact sizes, URLs and SHA-256 checksums from the actual Hugging Face files. **Check each model's license** before listing it (Qwen: Apache-2.0 for most sizes; Llama and Gemma have their own terms).

---

## 5. Model manifest format

Hosted as a static JSON file. The app fetches it when online and caches the last copy for offline use.

```json
{
  "version": 1,
  "updatedAt": "2026-12-19",
  "models": [
    {
      "id": "qwen2.5-0.5b-q4",
      "name": "Qwen2.5 0.5B Instruct",
      "url": "https://huggingface.co/<org>/<repo>/resolve/main/<file>.gguf",
      "sha256": "<checksum>",
      "sizeMB": 400,
      "minRamGB": 3,
      "minFreeRamMB": 900,
      "contextTokens": 2048,
      "chatTemplate": "auto",
      "stopTokens": [],
      "defaultParams": { "temperature": 0.7, "topP": 0.9, "maxTokens": 512 },
      "license": "Apache-2.0",
      "recommended": true
    }
  ]
}
```

**Field rules**
- `chatTemplate`: `"auto"` means use the template embedded in the GGUF file (preferred). Otherwise one of `"chatml"`, `"llama3"`, `"gemma"` as an override.
- `minRamGB`: total device RAM required.
- `minFreeRamMB`: free RAM required at load time (file size + context cache + margin).
- Add a new model = add one entry. No app update needed unless it uses a new, unsupported template or format.

---

## 6. Architecture

```
┌──────────────────────────── UI ─────────────────────────────┐
│ ChatScreen   ModelsScreen   SettingsScreen   MetricsOverlay │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────── Services ───────────────────────────┐
│ ManifestService   → fetch + cache manifest                  │
│ DeviceService     → total RAM, free RAM, free disk          │
│ ModelSelector     → pick best model that fits this device   │
│ DownloadService   → resumable download + SHA-256 verify     │
│ ModelStore        → installed models, active model (MMKV)   │
│ ChatStore         → conversations + messages (MMKV)         │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────── Inference interface ────────────────────┐
│ LLMEngine (interface)                                       │
│   load(modelPath, options) / unload()                       │
│   chat(messages, params, onToken) → result                  │
│   stop()                                                    │
│ LlamaRnEngine implements LLMEngine (uses llama.rn)          │
└─────────────────────────────────────────────────────────────┘
```

**Key principle:** UI and stores talk only to `LLMEngine`. Swapping the runtime (for example LiteRT-LM later) means writing a new class that implements the same interface.

### `LLMEngine` interface (TypeScript)

```ts
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type GenParams = {
  temperature: number;
  topP: number;
  maxTokens: number;
  stop?: string[];
};

export type GenResult = {
  text: string;
  tokensGenerated: number;
  tokensPerSecond: number;
  stoppedByUser: boolean;
};

export interface LLMEngine {
  load(modelPath: string, opts: { contextTokens: number; threads: number }): Promise<void>;
  unload(): Promise<void>;
  isLoaded(): boolean;
  chat(messages: ChatMessage[], params: GenParams, onToken: (t: string) => void): Promise<GenResult>;
  stop(): Promise<void>;
}
```

---

## 7. Model selection logic

```
1. Read totalRamGB, freeRamMB, freeDiskMB.
2. Candidates = manifest models where
     minRamGB <= totalRamGB  AND  sizeMB * 1.2 <= freeDiskMB.
3. Sort candidates by sizeMB descending (largest first).
4. Prefer the largest "recommended" model; user can override in ModelsScreen.
5. At load time: if freeRamMB < model.minFreeRamMB → warn the user and
   offer the next smaller installed model.
6. If load() throws or the app crashes during load (detect via a
   "loading" flag left in storage on next start) → mark model as
   "failed on this device" and fall back to the next smaller model.
```

---

## 8. Folder structure

```
offline-llm-poc/
├── app/                      # screens (Expo Router)
│   ├── index.tsx             # Chat screen
│   ├── models.tsx            # Model list / download / select
│   └── settings.tsx          # Params, system prompt, metrics toggle
├── src/
│   ├── engine/
│   │   ├── LLMEngine.ts      # interface + types
│   │   └── LlamaRnEngine.ts  # llama.rn implementation
│   ├── services/
│   │   ├── ManifestService.ts
│   │   ├── DeviceService.ts
│   │   ├── ModelSelector.ts
│   │   └── DownloadService.ts
│   ├── stores/
│   │   ├── modelStore.ts
│   │   └── chatStore.ts
│   ├── components/
│   │   ├── MessageBubble.tsx
│   │   ├── ChatInput.tsx
│   │   └── ModelCard.tsx
│   ├── native/               # small Android module for free RAM (if needed)
│   └── config/
│       └── defaults.ts       # manifest URL, default system prompt, threads
├── manifest/
│   └── models.json           # sample manifest (host this file remotely)
└── PLAN.md
```

---

## 9. Implementation phases

Work through the phases in order. Finish each phase's acceptance criteria before starting the next.

### Phase 0: Project setup

**Already done by the developer (do not repeat):** Node.js LTS, JDK 17, Android Studio with SDK + Platform Tools + NDK, `ANDROID_HOME` and PATH set, USB debugging on, phone visible in `adb devices`.

Complete each step and its check before moving to the next one. If a step fails, fix it before continuing.

#### Step 0.1: Verify environment
```bash
node -v
java -version
adb devices
```
**Check:** Node prints an LTS version, Java prints 17, and the phone is listed as `device` (not `unauthorized`).

#### Step 0.2: Create the Expo project (TypeScript)
```bash
npx create-expo-app@latest offline-llm-poc --template blank-typescript
cd offline-llm-poc
```
Use an explicit template name: `--template` alone opens an interactive prompt.

**Check:** the folder contains `package.json`, `app.json`, `tsconfig.json` and `App.tsx`.

#### Step 0.3: Install Expo modules
```bash
npx expo install expo-dev-client expo-file-system
```
**Check:** both packages appear in `package.json` dependencies.

#### Step 0.4: Install the remaining libraries
```bash
npm install llama.rn react-native-mmkv react-native-device-info zustand
```
Before installing, check each library's README for:
- compatibility with the installed Expo SDK / React Native version;
- extra required packages (for example, newer `react-native-mmkv` versions need `react-native-nitro-modules`);
- whether the New Architecture must be on or off.

**Check:** `npm ls llama.rn react-native-mmkv react-native-device-info zustand` shows all four with no errors.

#### Step 0.5: Configure Android settings in `app.json`
- Set `android.package` (for example `com.yourname.offlinellm`).
- Set a `minSdkVersion` supported by llama.rn (check its README; 24 or higher is typical).
- Restrict the build to `arm64-v8a` if supported, to reduce build time and APK size.

**Check:** `app.json` is valid JSON and contains the Android package name.

#### Step 0.6: Generate the native Android project
```bash
npx expo prebuild --platform android
```
**Check:** an `android/` folder exists, with no errors in the output.

#### Step 0.7: Build and run on the phone
```bash
npx expo run:android
```
The first build can take 10 to 20 minutes, because llama.cpp is compiled from source.

**Check:** the app installs and opens on the phone, showing the blank starter screen.

#### Step 0.8: Project structure and tooling
- Create the folders from section 8 (`src/engine`, `src/services`, `src/stores`, `src/components`, `src/config`, `manifest/`).
- Add ESLint + Prettier.
- Add `src/engine/LLMEngine.ts` with the interface from section 6 (no implementation yet).
- Initialise git and make the first commit.

**Check:** `npx tsc --noEmit` passes, and the app still runs on the phone.

**Phase 0 done when:** all steps 0.1 to 0.8 pass and the blank app runs on the test phone from a development build.

### Phase 1: Hello model (hardcoded)
- [ ] Manually copy a small GGUF (Qwen2.5-0.5B Q4_K_M) to the app's document directory (via `adb push` or a temporary download button).
- [ ] Implement `LlamaRnEngine.load()` and a one-shot completion.
- [ ] Show the response on screen. Log load time and tokens/sec.

**Done when:** the phone, in airplane mode, answers "What is the capital of France?" correctly.

### Phase 2: Chat UI with streaming
- [ ] Chat screen: message list, input box, send button.
- [ ] Stream tokens into the last assistant bubble via `onToken`.
- [ ] Stop button calls `engine.stop()`.
- [ ] Default system prompt (editable in Settings).
- [ ] Keep conversation context; trim oldest messages when nearing `contextTokens`.

**Done when:** a 10-turn conversation works offline, with streaming and a working stop button.

### Phase 3: Manifest + downloads
- [ ] `ManifestService`: fetch manifest from URL, cache in MMKV, use cache when offline.
- [ ] `DownloadService`: resumable download with progress, pause, resume, cancel.
- [ ] Verify SHA-256 after download; delete the file and show an error on mismatch.
- [ ] Show model size before download; check free disk space first.
- [ ] Models screen: list models, download, delete, set active.

**Done when:** a model can be downloaded from the manifest, verified, selected and used, then chat works with Wi-Fi off.

### Phase 4: Device-aware selection + fallback
- [ ] `DeviceService`: total RAM, free RAM (native module if needed), free disk.
- [ ] `ModelSelector`: logic from section 7.
- [ ] Hide or mark models that don't fit ("Needs 6 GB RAM").
- [ ] Crash/failed-load detection and automatic fallback.
- [ ] Unload model when the app goes to background (`AppState`); reload on return.

**Done when:** on the 4 GB phone the app auto-picks a ≤1B model, refuses the 3B model with a clear message, and recovers after a forced load failure.

### Phase 5: Persistence + polish
- [ ] Save conversations to MMKV; list, open and delete conversations.
- [ ] Settings: temperature, max tokens, context length, threads, system prompt.
- [ ] Metrics overlay: load time, tokens/sec, active model.
- [ ] Clear "offline model" notice: may make mistakes, no live internet knowledge.
- [ ] Graceful errors (out of memory, missing file, corrupted model).

**Done when:** the app survives restarts with history intact and shows metrics for every reply.

### Phase 6: Testing and evaluation
- [ ] Performance test on the 4 GB phone (see section 10).
- [ ] Small eval set: 20 to 30 fixed prompts (facts, summaries, simple reasoning, Urdu/English if needed). Save outputs per model to compare quality.
- [ ] Thermal test: 5 minutes of continuous generation; note slowdown.
- [ ] Test on at least one 6 to 8 GB phone if available.

**Done when:** a short results table exists for each tested model and device.

---

## 10. Performance targets (4 GB test phone)

| Metric | Target for 0.5B model | Target for 1B model |
|---|---|---|
| Model load time | < 10 s | < 20 s |
| Generation speed | ≥ 5 tokens/s | ≥ 2 to 3 tokens/s |
| Time to first token | < 3 s | < 5 s |
| App crashes from memory | 0 in 20 sessions | 0 in 20 sessions |
| Phone after 5 min generation | Warm, still usable | Warm, still usable |

These are initial targets for a CPU-only Snapdragon 680; adjust after Phase 1 measurements.

---

## 11. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Android kills the app (low memory) | Small models, capped context, check free RAM before load, unload in background |
| Slow generation on low-end CPU | 0.5B default, 4 threads, short max tokens, streaming so it feels responsive |
| Wrong chat template → garbled output | Use GGUF built-in template (`auto`); manifest override per model |
| Large downloads fail midway | Resumable downloads + checksum verification |
| Phone overheats / throttles | Cap response length; show a warning on long sessions |
| Small model hallucinations | Clear in-app disclaimer; eval set to pick the best model |
| llama.rn version / build issues | Pin versions; keep `LLMEngine` interface so the runtime can be swapped |
| Model license problems | `license` field in manifest; review before adding any model |

---

## 12. Future phases (after POC)

1. **Bigger models** for 6 GB+ phones (already supported via manifest).
2. **On-device RAG**: small embedding model + local vector index over user documents.
3. **Guardrails**: input/output checks for prompt injection and unsafe content.
4. **Tool calling**: only with validation in app code; anything touching real accounts goes through a backend with auth (OAuth/RBAC).
5. **Optional cloud routing** when online: small local model for easy questions, cloud model for hard ones.
6. **Observability**: opt-in logs, saved eval runs, comparison across models.
7. **iOS build**.

---

## 13. Instructions for Claude Code

- Follow the phases in order; do not skip acceptance criteria.
- Before installing a library, check its current version, maintenance status and compatibility with the current Expo SDK.
- Keep all inference behind the `LLMEngine` interface.
- Use TypeScript strictly; no `any` in services or engine code.
- After each phase, summarise what was built, what was tested on device, and any deviations from this plan.
