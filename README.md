<div align="center">
  <img src="docs/Familia-Banner.png" alt="Familia Banner" width="450">
</div>

# Familia

**Familia** is a decentralized, local-first AI companion ecosystem where every device runs its own autonomous agent—complete with its own persona, local memory, voice, and device-native capabilities—connected together via **peer-to-peer (P2P) networking**. Rather than acting as thin terminals sharing one centralized bot, your desktop and mobile devices each carry their own living companion and collaborate directly over Tailscale, powered by **hybrid Local/Cloud AI inference**, **file-based Markdown long-term memory** with background auto-distillation, and interactive **3D VRM** or battery-saving **2D PNGTuber** avatars.

> Currently, **`Familia-PC`** (Windows desktop release, macOS/Linux buildable via Wails) and **`Familia-Android`** (active mobile client) live in this repository alongside **`server/`** (the self-hosted Docker audio gateway used by Android for STT/TTS).

---

## Core Highlights

https://github.com/user-attachments/assets/3e32f5ac-aa00-4f87-bb53-9eb1900d53a4

> *Note: Parts of this demo video are sped up. Response speed for local on-device inference depends on each device's hardware specifications.*

* **Decentralized P2P Agent Ecosystem:** Each device runs an independent agent with its own identity, memory, and local context. Pair your PC and Android nodes over Tailscale with short-lived invite codes so agents can check each other's live status, exchange messages, and delegate tasks directly between devices.
* **Local-First & Hybrid Cloud AI:** Run models locally on your own hardware or switch seamlessly to Cloud APIs (OpenAI-compatible, Gemini, ElevenLabs) right from Settings—no code edits required.
* **Local Markdown Memory + Auto-Distillation:** Instead of heavy vector databases, Familia stores persistent notes as plain Markdown files (`profile.md`, `topics/<slug>.md`, `daily/YYYY-MM-DD.md`). Active conversations buffer safely into `.pending/` JSON files, skip trivial small talk with a zero-token filter, and distill in the background when idle or after startup—instantly yielding whenever the user sends a message.
* **Index-First Retrieval:** On every turn, only your communication style (`profile.md`) and a lightweight index of topic slugs and recent daily dates are injected into the prompt; detailed memories are fetched on demand via `read_memory`.
* **Natural Voice & Wake Word:** Offline wake word detection (`Vosk`) + Speech-to-Text (`whisper.cpp` on PC; remote audio gateway on Android) + natural multi-voice Text-to-Speech (`Piper` on PC; remote audio gateway on Android) with lip-sync playback.

---

## Avatar & Companion Experience

* **3D VRM Mode:** Interactive desktop/mobile 3D character powered by Three.js and `@pixiv/three-vrm`, featuring lip-sync, eye tracking, procedural idle animations, and custom `.vrm` model importing.

  <div align="center">
    <br>
    <img src="docs/Charlotte-outfit-demo.gif" width="600" alt="3D Model Switching Demo">
    <br>
    <br>
  </div>

* **2D PNGTuber Mode (Battery-Saver):** Designed for lower CPU/GPU usage and longer battery life on laptops and phones. Idle images smoothly dim to a configurable brightness (`idleBrightness`) and light up with voice-reactive bounce while speaking, with full custom image import/delete support (`default.png` fallback).
* **Desktop Companion UX (`Familia-PC`):** Frameless, transparent, always-on-top overlay with **Ghost / Click-Through Mode (`Win+Alt+H` on Windows / `Cmd+Option+H` on macOS)**, a **Stop button** that cleanly aborts active LLM requests, tool loops, and TTS synthesis while keeping your prompt, and a **Proactive Companion** watcher on Windows for ambient check-ins.

  <div align="center">
    <br>
    <img src="docs/Charlotte-idle-demo.gif" width="600" alt="Idle Animation Demo">
    <br>
    <br>
  </div>

---

## Installation

### Desktop (`Familia-PC`) — Quick Setup for Users

1. **Download Familia:**
   Grab the latest build for your OS from the repository's **Releases** tab:
   * **Windows:** `Familia-PC-windows-amd64-installer.exe` (installer) or `Familia-PC-windows-amd64-portable.exe` (portable)
   * **macOS:** `Familia-PC-macOS-universal.dmg`
   * **Linux:** `Familia-PC-Linux-amd64.tar.gz`

2. **Download Local AI Engines *(Optional if using Cloud APIs)*:**

   > For piper, you can download it in this repo release page, since the original repo doesn't have a compiled C++ release
   
   Extract the engines you want to run locally into any folder on your PC:
   * **LLM (`llama.cpp`):** Download the release for your OS/GPU (includes `llama-server`) from [ggml-org/llama.cpp Releases](https://github.com/ggml-org/llama.cpp/releases)
   * **Speech-to-Text (`whisper.cpp`):** Download the release (includes `whisper-server`) from [ggml-org/whisper.cpp Releases](https://github.com/ggml-org/whisper.cpp/releases)
   * **Text-to-Speech (`Piper`):** Get [OHF-Voice/piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) (`piper_exe` / `piper` binary, recommended especially for multi-speaker VCTK and LibriTTS-R voices)
   * **Web Search *(Optional)*:** Run [SearXNG](https://github.com/searxng/searxng) if you want `web_search` enabled (`web_fetch` works out of the box without any extra setup)

3. **Set Up in the App (No Config Files Needed):**
   * Launch **Familia** and open **Settings → System**.
   * Select the extracted folders for **LLM Runner**, **STT Runner**, and **TTS Runner**.
   * Download or pick your Whisper & Piper voice models directly in the UI, choose your LLM preset, and click **Start All**.
   * *(Prefer Cloud instead?)* Switch LLM, STT, or TTS to **Cloud API** inside **Settings → System** and enter your API endpoint & key (OpenAI-compatible, Gemini, ElevenLabs)—no local binaries required.

### Android (`Familia-Android`)
> still experimental, so no build release yet as of this readme is written
* Download the Android build from **Releases** (when published) or install directly from Android Studio (`Familia-Android/`).
* In **Settings**, import a `.litertlm` / `.task` model for on-device inference or add a Cloud API preset.
* *(Optional for voice STT/TTS)* Deploy `server/` on your host/homelab via Docker (`docker compose up -d`) and enter its URL in Android Settings.

---

## Building from Source (For Developers)

### Desktop (`Familia-PC`)
1. **Prerequisites:** Go (`1.26+`), Node.js & npm, and the [Wails CLI](https://wails.io/docs/gettingstarted/installation) *(plus WebView2 runtime on Windows, or GTK3/WebKit2GTK build packages on Linux)*.
2. **Run or Build:**
   ```bash
   cd Familia-PC
   wails dev    # Live development mode
   wails build  # Production binary in build/bin/
   ```

### Android (`Familia-Android`) & Audio Server (`server/`)
1. **Audio Gateway *(for Android STT/TTS)*:**
   ```bash
   cd server
   docker compose up --build -d
   ```
2. **Android Client:** Open `Familia-Android/` in **Android Studio**, sync Gradle (`arm64-v8a`), and run/build on Android (`minSdk 24`).

---

## Platform Breakdown

| Capability | `Familia-PC` (Desktop) | `Familia-Android` (Mobile) |
| :--- | :--- | :--- |
| **Framework & UI** | Go + Wails v2, React 19, Vite, Tailwind CSS v4 | Kotlin, Jetpack Compose, Material 3 |
| **Avatar Rendering** | 3D VRM (`three-vrm`) & 2D PNGTuber | 3D VRM (WebView) & 2D PNGTuber |
| **LLM Inference** | Built-in `llama-server` (`llama.cpp` + `model.ini`) or Cloud API | On-device `LiteRT-LM` (`.litertlm`/`.task`) or Cloud API (auto-frees RAM on switch) |
| **Wake Word & STT** | `vosk-browser` + built-in `whisper-server` (`whisper.cpp`, download/delete models) or Cloud STT | Offline `vosk-android` + VAD -> remote `server/` (`/api/stt`) |
| **TTS Engine** | Built-in `piper` CLI (`piper1-gpl`, UK/US Male/Female/VCTK/LibriTTS-R, download/delete, pitch/SID) or Cloud TTS | Remote `server/` (`/api/tts` with `sid`) + native playback & lip-sync |
| **Long-Term Memory** | `Documents/Familia/memory/` + auto-distill + `memory-management` skill | Local workspace `memory/` + auto-distill + memory tools |
| **Vision & Attachments** | Image & document attachments (`.docx`, `.pdf`, `.pptx`, `.xlsx`, text/code), `take_screenshot`, `capture_webcam` | Gallery image attachment + direct CameraX photo capture |
| **Tools & Extensibility** | Progressive Skill Catalog (`list_catalog` / `read_catalog` / `call_tool`), `.docx` & `.xlsx` generator, Workspace + **Focus Folder**, built-in `web_fetch` + SearXNG `web_search`, custom `ext_skills/`, **MCP Servers**, App Launcher | Built-in tools (`read_memory`, `save_memory`, `update_memory`, `remove_memory`, SearXNG `web_search`, `send_message_to_agent`, `check_agent_status`) |
| **Networking** | Tailscale P2P node | Tailscale P2P node |

---

## Architecture & Repository Structure

* **`Familia-PC/`** — Standalone Wails v2 desktop application. Handles UI, avatar rendering, local runner lifecycle management (**Quick Start All / Stop All**), chat & tool loop, progressive skill catalog, MCP clients, Windows proactive context tracking, local Markdown memory, and P2P networking—all configurable from **Settings** without external backend containers.
* **`Familia-Android/`** — Native Android client built with Kotlin and Jetpack Compose. Runs on-device LLMs via Google AI Edge **LiteRT-LM** (or Cloud API), offline **Vosk** wake word, CameraX vision, local Markdown memory, and P2P Tailscale sync, while connecting to `server/` for remote STT/TTS audio endpoints.
* **`server/`** — Self-hosted Docker Compose services (`main` & `audio`) currently used by **`Familia-Android`** for remote `/api/stt` and `/api/tts` processing.

---

## Technology Stack

* **Desktop (`Familia-PC`):** Go (pure Go runtime for desktop build—no `sqlite-vec`/ONNX CGO setup required), Wails v2, React 19, Vite, Tailwind CSS v4, Three.js (`@pixiv/three-vrm`), `vosk-browser`, `lucide-react`, `excelize/v2`, `ledongthuc/pdf`, `kbinani/screenshot`, `golang.design/x/hotkey`
* **Mobile (`Familia-Android`):** Kotlin, Jetpack Compose, Material 3, Google AI Edge `litertlm-android`, `vosk-android`, AndroidX CameraX & WebKit, OkHttp, `kotlinx.serialization`
* **Local AI & Audio Runners:** `llama.cpp` (`llama-server`), `whisper.cpp` (`whisper-server`), Piper (`OHF-Voice/piper1-gpl`), SearXNG (optional local web search)
* **Networking:** Tailscale HTTP P2P

---

## Acknowledgements
Special thanks to all the open-source projects, libraries, and model creators across **Desktop (`Familia-PC`)**, **Mobile (`Familia-Android`)**, and **Self-Hosted Server (`server/`)** that make Familia possible:

### AI Engines, Models & Search
* [ggml-org / llama.cpp](https://github.com/ggml-org/llama.cpp)
* [ggml-org / whisper.cpp](https://github.com/ggml-org/whisper.cpp)
* [OHF-Voice / piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) & [rhasspy / piper-voices](https://huggingface.co/rhasspy/piper-voices)
* [google-ai-edge / LiteRT-LM](https://github.com/google-ai-edge/LiteRT-LM)
* [alphacephei / vosk-api](https://github.com/alphacephei/vosk-api) & [ccoreilly / vosk-browser](https://github.com/ccoreilly/vosk-browser)
* [huggingface / transformers.js](https://github.com/huggingface/transformers.js)
* [searxng / searxng](https://github.com/searxng/searxng)
* [unsloth / gemma-4-E4B-it-GGUF](https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF)

### Desktop (`Familia-PC`)
* [wailsapp / wails](https://github.com/wailsapp/wails)
* [facebook / react](https://github.com/facebook/react), [vitejs / vite](https://github.com/vitejs/vite), [tailwindlabs / tailwindcss](https://github.com/tailwindlabs/tailwindcss), & [lucide-icons / lucide](https://github.com/lucide-icons/lucide)
* [mrdoob / three.js](https://github.com/mrdoob/three.js) & [pixiv / three-vrm](https://github.com/pixiv/three-vrm)
* [xuri / excelize](https://github.com/xuri/excelize)
* [ledongthuc / pdf](https://github.com/ledongthuc/pdf)
* [kbinani / screenshot](https://github.com/kbinani/screenshot)
* [golang.design / hotkey](https://github.com/golang-design/hotkey)
* [joho / godotenv](https://github.com/joho/godotenv)

### Mobile (`Familia-Android`)
* AndroidX (Jetpack Compose, Material 3, CameraX, WebKit)
* [square / okhttp](https://github.com/square/okhttp)
* [Kotlin / kotlinx.serialization](https://github.com/Kotlin/kotlinx.serialization)

### Self-Hosted Server (`server/`)
* [gin-gonic / gin](https://github.com/gin-gonic/gin)
* [k2-fsa / sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (`sherpa-onnx-go-linux` & Kokoro/Whisper release models)
* [microsoft / onnxruntime](https://github.com/microsoft/onnxruntime) & [yalue / onnxruntime_go](https://github.com/yalue/onnxruntime_go)
* [daulet / tokenizers](https://github.com/daulet/tokenizers)
* [asg017 / sqlite-vec](https://github.com/asg017/sqlite-vec) & [mattn / go-sqlite3](https://github.com/mattn/go-sqlite3)
* [nomic-ai / nomic-embed-text-v1.5](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5)
* [fsnotify / fsnotify](https://github.com/fsnotify/fsnotify)
* [jgm / pandoc](https://github.com/jgm/pandoc) & [FFmpeg](https://ffmpeg.org/)
