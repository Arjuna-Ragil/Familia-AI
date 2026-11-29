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

