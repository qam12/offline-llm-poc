# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Proof-of-concept Android app (Expo **development build** + TypeScript, Expo Router) that runs a GGUF LLM fully on-device with `llama.rn`, so the user can chat offline. The model list comes from a remote JSON manifest, so adding a model means editing the manifest, not the code.

`PLAN.md` holds the full spec: phases, acceptance criteria, manifest schema, selection logic and performance targets. Read the relevant section before starting a phase.

**Current phase:** Phase 0 (project setup) is not started.

## Environment (this Mac)

- The default `java` is JDK 21. Android builds need JDK 17, and `ANDROID_HOME` isn't set in non-interactive shells. Prefix build commands with:
  `export JAVA_HOME=$(/usr/libexec/java_home -v 17) ANDROID_HOME=$HOME/Library/Android/sdk; export PATH=$ANDROID_HOME/platform-tools:$PATH;`
- Never use Expo Go. Native modules (llama.rn, mmkv) require the dev build.

## Target device constraints

4 GB RAM (about 1.5 to 2 GB free), Snapdragon 680, Android 13, CPU-only inference. Use models of 1B parameters or less in Q4_K_M (under about 0.8 GB), **4 threads**, and a context of 2048 tokens or less. Assume memory pressure in every design choice: check free RAM before loading, unload when the app goes to the background.

## Commands

- Build and run on the phone: `npx expo run:android` (the first build compiles llama.cpp, 10 to 20 minutes)
- Regenerate native project: `npx expo prebuild --platform android` (`android/` is generated and gitignored)
- Type check: `npx tsc --noEmit`
- Lint: `npx eslint .`
- Device check: `adb devices`; logs: `adb logcat | grep -iE "ReactNativeJS|llama"`

## Architecture rules

- **All inference goes through the `LLMEngine` interface** (`src/engine/LLMEngine.ts`). UI and stores never import `llama.rn` directly; only `src/engine/LlamaRnEngine.ts` does. This keeps the runtime swappable.
- Layers: screens in `app/` (Expo Router: `index` = chat, `models`, `settings`) → stores in `src/stores/` (Zustand, persisted to MMKV) → services in `src/services/` (`ManifestService`, `DeviceService`, `ModelSelector`, `DownloadService`) → engine.
- The manifest schema is defined in `PLAN.md` §5. The sample lives in `manifest/models.json`. Prefer `chatTemplate: "auto"` (the template embedded in the GGUF).
- Model selection and fallback follow `PLAN.md` §7, including the "loading" flag in storage that detects a crash during load.
- Use strict TypeScript, with no `any` in `src/engine` or `src/services`.
- Android-only native code (such as the available-RAM module) goes in `src/native/`.
- Never commit `*.gguf` files.

## Process

- Work through the phases in order and meet each phase's acceptance criteria before moving on.
- Before installing a library, check its current version, maintenance status, and compatibility with the installed Expo SDK and New Architecture.
- After each phase: summarize what was built, what was tested on the device, and any deviations from the plan; update **Current phase** above; commit and push to `main`.
