export namespace dto {
	
	export class PromptTokensDetails {
	    cached_tokens?: number;
	
	    static createFrom(source: any = {}) {
	        return new PromptTokensDetails(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.cached_tokens = source["cached_tokens"];
	    }
	}
	export class LLMUsage {
	    prompt_tokens: number;
	    completion_tokens: number;
	    total_tokens: number;
	    prompt_tokens_details?: PromptTokensDetails;
	
	    static createFrom(source: any = {}) {
	        return new LLMUsage(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.prompt_tokens = source["prompt_tokens"];
	        this.completion_tokens = source["completion_tokens"];
	        this.total_tokens = source["total_tokens"];
	        this.prompt_tokens_details = this.convertValues(source["prompt_tokens_details"], PromptTokensDetails);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ChatResponse {
	    reply: string;
	    llmUserContent?: string;
	    usage?: LLMUsage;
	
	    static createFrom(source: any = {}) {
	        return new ChatResponse(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.reply = source["reply"];
	        this.llmUserContent = source["llmUserContent"];
	        this.usage = this.convertValues(source["usage"], LLMUsage);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class EngineInstallOption {
	    id: string;
	    label: string;
	    description?: string;
	    sizeLabel?: string;
	    recommended?: boolean;
	    assetNames?: string[];
	    assetUrls?: string[];
	
	    static createFrom(source: any = {}) {
	        return new EngineInstallOption(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.label = source["label"];
	        this.description = source["description"];
	        this.sizeLabel = source["sizeLabel"];
	        this.recommended = source["recommended"];
	        this.assetNames = source["assetNames"];
	        this.assetUrls = source["assetUrls"];
	    }
	}
	export class EngineSetupInfo {
	    mode: string;
	    releasesUrl?: string;
	    hint?: string;
	    steps?: string[];
	    options?: EngineInstallOption[];
	
	    static createFrom(source: any = {}) {
	        return new EngineSetupInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.mode = source["mode"];
	        this.releasesUrl = source["releasesUrl"];
	        this.hint = source["hint"];
	        this.steps = source["steps"];
	        this.options = this.convertValues(source["options"], EngineInstallOption);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class InviteResult {
	    code: string;
	    expiresAt: string;
	
	    static createFrom(source: any = {}) {
	        return new InviteResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.code = source["code"];
	        this.expiresAt = source["expiresAt"];
	    }
	}
	
	export class LlamaModelPreset {
	    alias: string;
	    hf?: string;
	    model?: string;
	
	    static createFrom(source: any = {}) {
	        return new LlamaModelPreset(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.alias = source["alias"];
	        this.hf = source["hf"];
	        this.model = source["model"];
	    }
	}
	export class LlamaRunnerConfig {
	    llamaPath: string;
	    contextSize: number;
	    parallel: number;
	    gpuLayers: number;
	    sleepIdleSeconds: number;
	    port: number;
	    activeModel: string;
	    models: LlamaModelPreset[];
	
	    static createFrom(source: any = {}) {
	        return new LlamaRunnerConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.llamaPath = source["llamaPath"];
	        this.contextSize = source["contextSize"];
	        this.parallel = source["parallel"];
	        this.gpuLayers = source["gpuLayers"];
	        this.sleepIdleSeconds = source["sleepIdleSeconds"];
	        this.port = source["port"];
	        this.activeModel = source["activeModel"];
	        this.models = this.convertValues(source["models"], LlamaModelPreset);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class LlamaRunnerStatus {
	    isRunning: boolean;
	    pid: number;
	    port: number;
	    activeModel: string;
	    recentLogs: string[];
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new LlamaRunnerStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.isRunning = source["isRunning"];
	        this.pid = source["pid"];
	        this.port = source["port"];
	        this.activeModel = source["activeModel"];
	        this.recentLogs = source["recentLogs"];
	        this.error = source["error"];
	    }
	}
	export class LlamaVerifyResult {
	    valid: boolean;
	    resolvedPath: string;
	    targetPath: string;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new LlamaVerifyResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.valid = source["valid"];
	        this.resolvedPath = source["resolvedPath"];
	        this.targetPath = source["targetPath"];
	        this.error = source["error"];
	    }
	}
	export class ToolCall {
	    id: string;
	    type: string;
	    // Go type: struct { Name string "json:\"name\""; Arguments string "json:\"arguments\"" }
	    function: any;
	
	    static createFrom(source: any = {}) {
	        return new ToolCall(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.type = source["type"];
	        this.function = this.convertValues(source["function"], Object);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Message {
	    role: string;
	    content: any;
	    tool_calls?: ToolCall[];
	    tool_call_id?: string;
	
	    static createFrom(source: any = {}) {
	        return new Message(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.role = source["role"];
	        this.content = source["content"];
	        this.tool_calls = this.convertValues(source["tool_calls"], ToolCall);
	        this.tool_call_id = source["tool_call_id"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class PeerStatus {
	    id: string;
	    agentName: string;
	    deviceName: string;
	    tailscaleIp: string;
	    port: number;
	    status: string;
	    latencyMs?: number;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new PeerStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.agentName = source["agentName"];
	        this.deviceName = source["deviceName"];
	        this.tailscaleIp = source["tailscaleIp"];
	        this.port = source["port"];
	        this.status = source["status"];
	        this.latencyMs = source["latencyMs"];
	        this.error = source["error"];
	    }
	}
	export class PiperModelPreset {
	    name: string;
	    fileName: string;
	    downloadUrl?: string;
	    configUrl?: string;
	    sizeLabel?: string;
	    note?: string;
	    downloaded: boolean;
	
	    static createFrom(source: any = {}) {
	        return new PiperModelPreset(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.fileName = source["fileName"];
	        this.downloadUrl = source["downloadUrl"];
	        this.configUrl = source["configUrl"];
	        this.sizeLabel = source["sizeLabel"];
	        this.note = source["note"];
	        this.downloaded = source["downloaded"];
	    }
	}
	export class PiperSpeakerOption {
	    id: number;
	    name: string;
	
	    static createFrom(source: any = {}) {
	        return new PiperSpeakerOption(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	    }
	}
	export class PiperVerifyResult {
	    valid: boolean;
	    resolvedPath: string;
	    targetPath: string;
	    binaryName?: string;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new PiperVerifyResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.valid = source["valid"];
	        this.resolvedPath = source["resolvedPath"];
	        this.targetPath = source["targetPath"];
	        this.binaryName = source["binaryName"];
	        this.error = source["error"];
	    }
	}
	
	export class WhisperModelPreset {
	    name: string;
	    fileName: string;
	    downloadUrl?: string;
	    sizeLabel?: string;
	    downloaded: boolean;
	
	    static createFrom(source: any = {}) {
	        return new WhisperModelPreset(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.fileName = source["fileName"];
	        this.downloadUrl = source["downloadUrl"];
	        this.sizeLabel = source["sizeLabel"];
	        this.downloaded = source["downloaded"];
	    }
	}
	export class SttRunnerConfig {
	    whisperPath: string;
	    port: number;
	    language: string;
	    useGpu: boolean;
	    threads: number;
	    activeModel: string;
	    models: WhisperModelPreset[];
	
	    static createFrom(source: any = {}) {
	        return new SttRunnerConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.whisperPath = source["whisperPath"];
	        this.port = source["port"];
	        this.language = source["language"];
	        this.useGpu = source["useGpu"];
	        this.threads = source["threads"];
	        this.activeModel = source["activeModel"];
	        this.models = this.convertValues(source["models"], WhisperModelPreset);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class SttRunnerStatus {
	    isRunning: boolean;
	    pid: number;
	    port: number;
	    activeModel: string;
	    recentLogs: string[];
	    downloadingModel?: string;
	    downloadProgress?: number;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new SttRunnerStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.isRunning = source["isRunning"];
	        this.pid = source["pid"];
	        this.port = source["port"];
	        this.activeModel = source["activeModel"];
	        this.recentLogs = source["recentLogs"];
	        this.downloadingModel = source["downloadingModel"];
	        this.downloadProgress = source["downloadProgress"];
	        this.error = source["error"];
	    }
	}
	
	export class TtsRunnerConfig {
	    piperPath: string;
	    activeModel: string;
	    activeModelSpeakers: number;
	    speakerOptions?: PiperSpeakerOption[];
	    models: PiperModelPreset[];
	
	    static createFrom(source: any = {}) {
	        return new TtsRunnerConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.piperPath = source["piperPath"];
	        this.activeModel = source["activeModel"];
	        this.activeModelSpeakers = source["activeModelSpeakers"];
	        this.speakerOptions = this.convertValues(source["speakerOptions"], PiperSpeakerOption);
	        this.models = this.convertValues(source["models"], PiperModelPreset);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class TtsRunnerStatus {
	    downloadingModel?: string;
	    downloadProgress?: number;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new TtsRunnerStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.downloadingModel = source["downloadingModel"];
	        this.downloadProgress = source["downloadProgress"];
	        this.error = source["error"];
	    }
	}
	
	export class WhisperVerifyResult {
	    valid: boolean;
	    resolvedPath: string;
	    targetPath: string;
	    error?: string;
	
	    static createFrom(source: any = {}) {
	        return new WhisperVerifyResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.valid = source["valid"];
	        this.resolvedPath = source["resolvedPath"];
	        this.targetPath = source["targetPath"];
	        this.error = source["error"];
	    }
	}

}

export namespace handlers {
	
	export class ConnectionCheckResult {
	    ok: boolean;
	    message: string;
	
	    static createFrom(source: any = {}) {
	        return new ConnectionCheckResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.ok = source["ok"];
	        this.message = source["message"];
	    }
	}

}

export namespace internal {
	
	export class CloudModelConfig {
	    id: string;
	    alias: string;
	    provider: string;
	    endpointUrl: string;
	    apiKey: string;
	    model: string;
	
	    static createFrom(source: any = {}) {
	        return new CloudModelConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.alias = source["alias"];
	        this.provider = source["provider"];
	        this.endpointUrl = source["endpointUrl"];
	        this.apiKey = source["apiKey"];
	        this.model = source["model"];
	    }
	}
	export class MCPServerConfig {
	    name: string;
	    mentionTag: string;
	    keywords: string[];
	    command: string;
	    args: string[];
	    env?: Record<string, string>;
	    enabled: boolean;
	
	    static createFrom(source: any = {}) {
	        return new MCPServerConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.mentionTag = source["mentionTag"];
	        this.keywords = source["keywords"];
	        this.command = source["command"];
	        this.args = source["args"];
	        this.env = source["env"];
	        this.enabled = source["enabled"];
	    }
	}
	export class PersonaConfig {
	    characterName: string;
	    userName: string;
	    personality: string;
	    appearance: string;
	    rolePurpose: string;
	    additionalNotes: string;
	
	    static createFrom(source: any = {}) {
	        return new PersonaConfig(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.characterName = source["characterName"];
	        this.userName = source["userName"];
	        this.personality = source["personality"];
	        this.appearance = source["appearance"];
	        this.rolePurpose = source["rolePurpose"];
	        this.additionalNotes = source["additionalNotes"];
	    }
	}
	export class Config {
	    searchServerUrl: string;
	    llmServerUrl: string;
	    llmModel: string;
	    llmApiKey?: string;
	    llmProviderMode?: string;
	    activeCloudModelId?: string;
	    cloudModels?: CloudModelConfig[];
	    ttsSid: number;
	    persona: PersonaConfig;
	    mcpServers: Record<string, MCPServerConfig>;
	    agentName?: string;
	    deviceName?: string;
	    p2pPort?: number;
	    llamaPath?: string;
	    sttProviderMode?: string;
	    whisperPath?: string;
	    sttPort?: number;
	    sttModel?: string;
	    sttLanguage?: string;
	    sttUseGpu: boolean;
	    sttCloudProvider?: string;
	    sttCloudEndpoint?: string;
	    sttCloudApiKey?: string;
	    sttCloudModel?: string;
	    ttsProviderMode?: string;
	    piperPath?: string;
	    ttsModel?: string;
	    ttsCloudProvider?: string;
	    ttsCloudEndpoint?: string;
	    ttsCloudApiKey?: string;
	    ttsCloudModel?: string;
	    ttsCloudVoice?: string;
	    webcamEnabled: boolean;
	    proactiveEnabled: boolean;
	    proactiveIntervalMinutes: number;
	    memoryEnabled: boolean;
	    autoDistillMemory: boolean;
	    focusFolder: string;
	    disabledInternalSkills?: string[];
	    onboardingCompleted: boolean;
	
	    static createFrom(source: any = {}) {
	        return new Config(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.searchServerUrl = source["searchServerUrl"];
	        this.llmServerUrl = source["llmServerUrl"];
	        this.llmModel = source["llmModel"];
	        this.llmApiKey = source["llmApiKey"];
	        this.llmProviderMode = source["llmProviderMode"];
	        this.activeCloudModelId = source["activeCloudModelId"];
	        this.cloudModels = this.convertValues(source["cloudModels"], CloudModelConfig);
	        this.ttsSid = source["ttsSid"];
	        this.persona = this.convertValues(source["persona"], PersonaConfig);
	        this.mcpServers = this.convertValues(source["mcpServers"], MCPServerConfig, true);
	        this.agentName = source["agentName"];
	        this.deviceName = source["deviceName"];
	        this.p2pPort = source["p2pPort"];
	        this.llamaPath = source["llamaPath"];
	        this.sttProviderMode = source["sttProviderMode"];
	        this.whisperPath = source["whisperPath"];
	        this.sttPort = source["sttPort"];
	        this.sttModel = source["sttModel"];
	        this.sttLanguage = source["sttLanguage"];
	        this.sttUseGpu = source["sttUseGpu"];
	        this.sttCloudProvider = source["sttCloudProvider"];
	        this.sttCloudEndpoint = source["sttCloudEndpoint"];
	        this.sttCloudApiKey = source["sttCloudApiKey"];
	        this.sttCloudModel = source["sttCloudModel"];
	        this.ttsProviderMode = source["ttsProviderMode"];
	        this.piperPath = source["piperPath"];
	        this.ttsModel = source["ttsModel"];
	        this.ttsCloudProvider = source["ttsCloudProvider"];
	        this.ttsCloudEndpoint = source["ttsCloudEndpoint"];
	        this.ttsCloudApiKey = source["ttsCloudApiKey"];
	        this.ttsCloudModel = source["ttsCloudModel"];
	        this.ttsCloudVoice = source["ttsCloudVoice"];
	        this.webcamEnabled = source["webcamEnabled"];
	        this.proactiveEnabled = source["proactiveEnabled"];
	        this.proactiveIntervalMinutes = source["proactiveIntervalMinutes"];
	        this.memoryEnabled = source["memoryEnabled"];
	        this.autoDistillMemory = source["autoDistillMemory"];
	        this.focusFolder = source["focusFolder"];
	        this.disabledInternalSkills = source["disabledInternalSkills"];
	        this.onboardingCompleted = source["onboardingCompleted"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	

}

export namespace sense {
	
	export class ActivitySummary {
	    totalSamples: number;
	    switchCount: number;
	    dominantApp: string;
	    recentApps: string[];
	
	    static createFrom(source: any = {}) {
	        return new ActivitySummary(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.totalSamples = source["totalSamples"];
	        this.switchCount = source["switchCount"];
	        this.dominantApp = source["dominantApp"];
	        this.recentApps = source["recentApps"];
	    }
	}
	export class OSSnapshot {
	    // Go type: time
	    timestamp: any;
	    processName: string;
	    windowTitle: string;
	    openApps: string[];
	    idleSeconds: number;
	    isScreenLocked: boolean;
	    hasBattery: boolean;
	    batteryPercent: number;
	    isCharging: boolean;
	
	    static createFrom(source: any = {}) {
	        return new OSSnapshot(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.timestamp = this.convertValues(source["timestamp"], null);
	        this.processName = source["processName"];
	        this.windowTitle = source["windowTitle"];
	        this.openApps = source["openApps"];
	        this.idleSeconds = source["idleSeconds"];
	        this.isScreenLocked = source["isScreenLocked"];
	        this.hasBattery = source["hasBattery"];
	        this.batteryPercent = source["batteryPercent"];
	        this.isCharging = source["isCharging"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class StateTracker {
	
	
	    static createFrom(source: any = {}) {
	        return new StateTracker(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	
	    }
	}
	export class TemporalContext {
	    current: OSSnapshot;
	    previous?: OSSnapshot;
	    appSwitched: boolean;
	    sameAppStreak: number;
	    // Go type: time
	    sameAppSince: any;
	    recentActivity: ActivitySummary;
	
	    static createFrom(source: any = {}) {
	        return new TemporalContext(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.current = this.convertValues(source["current"], OSSnapshot);
	        this.previous = this.convertValues(source["previous"], OSSnapshot);
	        this.appSwitched = source["appSwitched"];
	        this.sameAppStreak = source["sameAppStreak"];
	        this.sameAppSince = this.convertValues(source["sameAppSince"], null);
	        this.recentActivity = this.convertValues(source["recentActivity"], ActivitySummary);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class UserInteractionState {
	    isTyping: boolean;
	    isRecording: boolean;
	    isSpeaking: boolean;
	    // Go type: time
	    lastUserChatAt: any;
	
	    static createFrom(source: any = {}) {
	        return new UserInteractionState(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.isTyping = source["isTyping"];
	        this.isRecording = source["isRecording"];
	        this.isSpeaking = source["isSpeaking"];
	        this.lastUserChatAt = this.convertValues(source["lastUserChatAt"], null);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace services {
	
	export class MemoryService {
	
	
	    static createFrom(source: any = {}) {
	        return new MemoryService(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	
	    }
	}
	export class MemoryStatus {
	    memoryEnabled: boolean;
	    autoDistillMemory: boolean;
	    memoryDir: string;
	    pendingSessions: number;
	    isDistilling: boolean;
	    lastDistillInfo?: string;
	    lastError?: string;
	
	    static createFrom(source: any = {}) {
	        return new MemoryStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.memoryEnabled = source["memoryEnabled"];
	        this.autoDistillMemory = source["autoDistillMemory"];
	        this.memoryDir = source["memoryDir"];
	        this.pendingSessions = source["pendingSessions"];
	        this.isDistilling = source["isDistilling"];
	        this.lastDistillInfo = source["lastDistillInfo"];
	        this.lastError = source["lastError"];
	    }
	}
	export class ModelInfo {
	    name: string;
	    fileName: string;
	    path: string;
	    url: string;
	    size: number;
	
	    static createFrom(source: any = {}) {
	        return new ModelInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.fileName = source["fileName"];
	        this.path = source["path"];
	        this.url = source["url"];
	        this.size = source["size"];
	    }
	}
	export class NetworkStatus {
	    agentName: string;
	    deviceName: string;
	    tailscaleIp: string;
	    p2pPort: number;
	    listening: boolean;
	    listeningAddr?: string;
	    peers: dto.PeerStatus[];
	    errorMessage?: string;
	
	    static createFrom(source: any = {}) {
	        return new NetworkStatus(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.agentName = source["agentName"];
	        this.deviceName = source["deviceName"];
	        this.tailscaleIp = source["tailscaleIp"];
	        this.p2pPort = source["p2pPort"];
	        this.listening = source["listening"];
	        this.listeningAddr = source["listeningAddr"];
	        this.peers = this.convertValues(source["peers"], dto.PeerStatus);
	        this.errorMessage = source["errorMessage"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ProactiveService {
	
	
	    static createFrom(source: any = {}) {
	        return new ProactiveService(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	
	    }
	}
	export class SttRunnerService {
	
	
	    static createFrom(source: any = {}) {
	        return new SttRunnerService(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	
	    }
	}

}

export namespace skill {
	
	export class SkillMeta {
	    folderName: string;
	    name: string;
	    description: string;
	    origin: string;
	    enabled: boolean;
	    kind: string;
	    conflictError?: string;
	    compiledTools: string[];
	    scriptFiles: string[];
	    files: string[];
	    timeoutSeconds: number;
	    skillMdPath: string;
	    body: string;
	    rawContent: string;
	
	    static createFrom(source: any = {}) {
	        return new SkillMeta(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.folderName = source["folderName"];
	        this.name = source["name"];
	        this.description = source["description"];
	        this.origin = source["origin"];
	        this.enabled = source["enabled"];
	        this.kind = source["kind"];
	        this.conflictError = source["conflictError"];
	        this.compiledTools = source["compiledTools"];
	        this.scriptFiles = source["scriptFiles"];
	        this.files = source["files"];
	        this.timeoutSeconds = source["timeoutSeconds"];
	        this.skillMdPath = source["skillMdPath"];
	        this.body = source["body"];
	        this.rawContent = source["rawContent"];
	    }
	}

}

