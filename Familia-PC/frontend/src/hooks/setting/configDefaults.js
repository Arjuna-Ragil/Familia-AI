export function getDefaultConfig() {
  const savedMode = localStorage.getItem('familia_llm_mode') || 'local';
  return {
    baseServerUrl: 'http://localhost:8081',
    searchServerUrl: 'http://localhost:8082',
    llmServerUrl: 'http://localhost:8080/v1/chat/completions',
    llmModel: 'gemma-4-E4B',
    llmApiKey: '',
    llmProviderMode: savedMode,
    cloudModels: [],
    activeCloudModelId: '',
    llamaPath: '',
    sttProviderMode: 'server',
    whisperPath: '',
    sttPort: 8085,
    sttModel: 'ggml-base.bin',
    sttLanguage: 'auto',
    sttUseGpu: false,
    sttCloudProvider: 'openai_compatible',
    sttCloudEndpoint: 'https://api.groq.com/openai/v1/audio/transcriptions',
    sttCloudApiKey: '',
    sttCloudModel: 'whisper-large-v3-turbo',
    ttsProviderMode: 'server',
    piperPath: '',
    ttsModel: 'en_GB-cori-medium.onnx',
    ttsCloudProvider: 'openai_compatible',
    ttsCloudEndpoint: 'https://api.openai.com/v1/audio/speech',
    ttsCloudApiKey: '',
    ttsCloudModel: 'tts-1',
    ttsCloudVoice: 'nova',
    ttsSid: 0,
    webcamEnabled: false,
    proactiveEnabled: false,
    proactiveIntervalMinutes: 30,
    memoryEnabled: true,
    autoDistillMemory: false,
    focusFolder: '',
    persona: {
      characterName: 'Familia',
      userName: 'User',
      personality: 'Caring, smart, kinda shy, but still wants to open up. Slightly likes the user. Warm and conversational, not rigid.',
      appearance: 'Dark hair with pinkish color gradient flowing down, glasses with pink shaded lenses, and a pink bowtie in hair.',
      rolePurpose: 'Help and assist in day-to-day activities, studying, or general tasks.',
      additionalNotes: 'Always speak in English in the chat conversation, but for generated documents or files, write in whatever language requested.'
    },
    mcpServers: {}
  };
}

