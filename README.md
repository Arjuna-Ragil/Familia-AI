<div align="center">
  <img src="docs/title-card.png" alt="Winbar Logo" width=450>
</div>

#

Charlotte is a semi-autonomous multi-platform AI companion designed for local environment. It integrates system-level OS interactions, computer vision, and a persistent local vector memory system. Engineered with a microservices architecture, it ensures data sovereignty by running its core reasoning, embedding, and memory storage entirely on local infrastructure. No Paying Cloud Services.

> Currently, the Desktop version (windows) is released (still experimental) but the mobile and web version is still under development. 

## Core Features

<div align="center">
  <br>
  <img src="docs/Charlotte-intro.gif" width="600" alt="Intro">
  <br>
  <br>
</div>

* **Local LLM Brain:** the whole system is build around local AI running on llama.cpp. No chat going out, full privacy
* **Local Inference Engine:** Employs ONNX Runtime in Golang. Maximize performance efficiency by using ONNX model for embedding model and TTS model
* **Agentic Workflow:** Implements ReAct (Reasoning and Acting) loops, allowing the agent to evaluate outputs and chain tools autonomously without constant user prompting.
* **Persistent Vector Memory:** Utilizes SQLite combined with the `sqlite-vec` extension to store and retrieve contextual memory through Cosine Similarity vector search.
* **Wake Word & TTS:** Features continuous listening and an isolated Text-to-Speech service for natural voice interaction.
* **OS Integration & Vision (Function Calling):** Interacts with the local operating system, reads screen context via computer vision, and opens local applications.

## Fun Features

*   **Customizable Wardrobe:** Personalize the agent's appearance with the ability to change clothes and outfits.
    <div align="center">
      <br>
      <img src="docs/Charlotte-outfit-demo.gif" width="600" alt="Outfit demo">
      <br>
      <br>
    </div>
*   **Interactive 3D Avatar:** Instead of a traditional technical interface, interactions are visually represented through a fully rendered 3D character model on the desktop.
*   **Dynamic Animations:** Features playful idle behaviors and fluid animations that react to the current state and conversation, bringing the character to life.
    <div align="center">
      <br>
      <img src="docs/Charlotte-idle-demo.gif" width="600" alt="Idle demo">
      <br>
      <br>
    </div>

## System Architecture

The project utilizes a monorepo structure, dividing the frontend client and backend microservices to ensure dependency isolation, particularly for CGO and ONNX Runtime shared libraries.

*   `Charlotte-PC`: The Wails-based desktop frontend application targeting all platforms.
*   `Charlotte-Mobile`: A kotlin-based application that act as a client for charlotte, having all features in the desktop version.
*   `Web`: A browser based client with limited access. Charlotte will only act as a chatbot in this version. No memory & tools.
*   `server/main`: The primary Go backend handling memory insertion, vector normalization (L2), semantic search, and the core reasoning loop. 
*   `server/tts`: An isolated Go service dedicated to Text-to-Speech generation. Kept separate from the main server to prevent CGO shared library conflicts between different versions of ONNX Runtime.

> In this project, the llm (running on llama.cpp) is a separate service. Not included in this project repo. To enable the llm capability of charlotte, please run the llama-server.cpp service at port 8080
> Currently, the release version only contained the windows version. Other has not been released.
> This project also depends on tailscale for connecting services.

## Technology Stack

*   **Frontend:** React, Next.js, Kotlin (mobile), Three.js (`pixiv/three-vrm`)
*   **Backend:** Go, Gin Framework
*   **Database:** SQLite, sqlite-vec
*   **Framework:** Wails (desktop)
*   **AI/ML:** ONNX Runtime, Hugging Face Tokenizers
*   **Infrastructure:** Docker, GitHub Actions, llama.cpp, Tailscale

> The model used are: `unsloth/gemma-4-E4B-it-GGUF` (LLM), `csukuangfj/kokoro-en-v0_19 & k2-fsa/sherpa-onnx-go` (TTS), `nomic-ai/nomic-embed-text-v1.5` (Embedding)

## Installation
Charlotte installation process isn't optimized yet, but here is a quick breakdown on how to setup Charlotte:

1. Install llama.cpp and run the LLM model from there (The current system is setup so the llama.cpp run on the local desktop or localhost)
2. Setup a compose file on your server or local. Follow the compose example in the `server` folder. This compose file will grab both image `charlotte-server` & `charlotte-server-tts`
3. Git clone the project
4. Insert your Server IP address also the endpoint on where llama.cpp and the `server` setup is installed.
5. For testing, run `wails dev` (Desktop) or run in android studio (mobile). If you want to compile into a program, run `wails build` and run the compiled program.

> Since Charlotte doesnt have an input yet for IP address, you need to insert it into the code and build or compile it yourself.

## Development Notes

### CGO and Windows Environment
Compiling the backend requires CGO for ONNX Runtime and `sqlite-vec`. Native Windows compilation using MSYS2/MinGW is not recommended due to missing static libraries (e.g., `libtokenizers.a`). Development and testing for the backend services should be conducted inside WSL2 (Ubuntu) or directly within Docker containers.

### Model Management
Large binary models (such as `.onnx` files) are excluded from version control. The backend `Dockerfile` is configured to automatically pull the required models directly from Hugging Face during the image build stage.

## Acknowledgements
Special thanks to all this great open-source projects & models that made Charlotte possible:
* [ggml-org / llama.cpp](https://github.com/ggml-org/llama.cpp)
* [k2-fsa / sherpa-onnx-go](https://github.com/k2-fsa/sherpa-onnx-go)
* [kbinani / screenshot](https://github.com/kbinani/screenshot)
* [fsnotify / fsnotify](https://github.com/fsnotify/fsnotify)
* [daulet / tokenizers](https://github.com/daulet/tokenizers)
* [asg017 / sqlite-vec](https://github.com/asg017/sqlite-vec)
* [mattn / go-sqlite3](https://github.com/mattn/go-sqlite3)
* [pixiv / three-vrm](https://github.com/pixiv/three-vrm)
* [wailsapp / wails](https://github.com/wailsapp/wails)
* [searxng / searxng](https://github.com/searxng/searxng)
* [valkey-io / valkey](https://github.com/valkey-io/valkey)
* [ccoreilly / vosk-browser](https://github.com/ccoreilly/vosk-browser)
* [yalue / onnxruntime_go](https://github.com/yalue/onnxruntime_go)
* [microsoft / onnxruntime](https://github.com/microsoft/onnxruntime)
* [unsloth/gemma-4-E4B-it-GGUF](https://huggingface.co/unsloth/gemma-4-E4B-it-GGUF)
* [csukuangfj/kokoro-en-v0_19](https://huggingface.co/csukuangfj/kokoro-en-v0_19)
* [nomic-ai/nomic-embed-text-v1.5](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5)
