package helpers

import (
	"Familia/internal"
	"log"
	"os"
)

// Only include the primary or based tools, not all internal tools is listed here. 
// The other internal tools are in the skills folder, dont list them here

const defaultToolsRawJSON = `[
  {
    "type": "function",
    "function": {
      "name": "read_memory",
      "description": "Lists the local memory file tree or searches/reads markdown notes in Documents/Familia/memory (profile, topics, and daily logs). Pass query=\"\" or \"tree\" to inspect available files, or a keyword/topic slug to read matching entries.",
      "parameters": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string",
            "description": "Search keyword, topic/date filename, or empty/\"tree\" to list all memory files"
          }
        }
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "take_screenshot",
      "description": "Captures the user's current screen to analyze or help with what they are looking at.",
      "parameters": {
        "type": "object",
        "properties": {}
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "capture_webcam",
      "description": "Captures a photo from the user's webcam to see their face, expression, or surroundings.",
      "parameters": {
        "type": "object",
        "properties": {}
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "web_search",
      "description": "Search the web for up-to-date information.",
      "parameters": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string",
            "description": "Search query"
          }
        },
        "required": ["query"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "web_fetch",
      "description": "Fetches and extracts readable text from a specific HTTP/HTTPS webpage URL (useful for reading full articles, documentation, or inspecting a URL returned by web_search or shared by the user).",
      "parameters": {
        "type": "object",
        "properties": {
          "url": {
            "type": "string",
            "description": "The full HTTP or HTTPS URL to fetch"
          },
          "max_chars": {
            "type": "integer",
            "description": "Optional max characters to return (default 8000, max 24000)"
          }
        },
        "required": ["url"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "select_focus_folder",
      "description": "Prompts the user with a native folder picker dialog (action='pick') to focus workspace tools onto a chosen project folder, or clears back to Documents/Familia (action='reset'). Call only when asked to switch or reset folders.",
      "parameters": {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": ["pick", "reset"],
            "description": "'pick' opens folder selection dialog; 'reset' restores Documents/Familia"
          }
        },
        "required": ["action"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "list_catalog",
      "description": "Lists available skill folders (built-in internal & ext_skills/), or files inside a specific folder. ALWAYS call this first whenever the user asks for any capability outside the core tools (code/workspace files, Word docs, saving/editing memory, desktop/agent actions, or any custom script/task) — never refuse a request without checking list_catalog first.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "Optional skill folder name. Leave empty to list all enabled skill folders."
          }
        }
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "read_catalog",
      "description": "Reads a skill's SKILL.md SOP or inspects a specific tool/script file inside the skills catalog to learn exact parameters and behavior before calling call_tool.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "Skill folder name (defaults to reading SKILL.md) or relative file path inside a skill folder (e.g. 'skill_1/tool_1.go')."
          }
        },
        "required": ["path"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "call_tool",
      "description": "Executes a skill tool or script from the catalog. Always place 'name' at the TOP level (NOT inside 'arguments'), e.g. {\"name\": \"create_word_document\", \"arguments\": {\"filename\": \"report\", \"content\": \"# Title\"}}.",
      "parameters": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "REQUIRED at top level. Exact tool name (e.g. 'create_word_document', 'create_excel_document', 'read_workspace_file') or skill/script path (e.g. 'git/git_status.ps1'). For multi-tool folders like 'document-creation', use the specific tool name."
          },
          "arguments": {
            "type": "object",
            "description": "JSON object containing that tool's parameters (use {} if none)."
          }
        },
        "required": ["name"]
      }
    }
  }
]`

const defaultAppsRawJSON = `{
  "chrome": "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "steam": "C:\\Program Files (x86)\\Steam\\steam.exe"
}`

func GetDefaultToolsBytes() []byte {
	return []byte(defaultToolsRawJSON)
}

func GetDefaultAppsBytes() []byte {
	return []byte(defaultAppsRawJSON)
}

func AppsFilePath() string {
	return internal.ResolveAppDataFile("apps.json")
}

func EnsureToolsDirectory() {
	appsPath := AppsFilePath()
	if info, err := os.Stat(appsPath); os.IsNotExist(err) || (err == nil && info.Size() == 0) {
		if err := os.WriteFile(appsPath, GetDefaultAppsBytes(), 0644); err != nil {
			log.Printf("[Tools] Failed to write default apps.json: %v", err)
		} else {
			log.Printf("[Tools] Created default %s", appsPath)
		}
	}
}
