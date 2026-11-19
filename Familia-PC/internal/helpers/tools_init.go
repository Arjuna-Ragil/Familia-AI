package helpers

import (
	"log"
	"os"
	"path/filepath"
)

const defaultToolsRawJSON = `[
  {
    "type": "function",
    "function": {
      "name": "open_app",
      "description": "Opens an application on the PC.",
      "parameters": {
        "type": "object",
        "properties": {
          "app_name": { "type": "string" }
        },
        "required": ["app_name"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "take_screenshot",
      "description": "Takes a screenshot of the main display and returns the image so you can see what is currently on the screen.",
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
      "description": "Takes a photo from the user's webcam/camera to see the user or their physical environment in front of the PC.",
      "parameters": {
        "type": "object",
        "properties": {}
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "save_memory",
      "description": "Saves a new memory to long-term storage.",
      "parameters": {
        "type": "object",
        "properties": {
          "title": { "type": "string", "description": "Title of the memory" },
          "content": { "type": "string", "description": "The contents to save" }
        },
        "required": ["title", "content"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "read_memory",
      "description": "Searches for a memory containing the query in the title and reads its contents.",
      "parameters": {
        "type": "object",
        "properties": {
          "query": { "type": "string", "description": "Search query to match against memory titles" }
        },
        "required": ["query"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "update_memory",
      "description": "Updates an existing memory file. Before you call this, YOU MUST RUN THE 'read_memory' TOOL FIRST to get the correct title of the memory you want to update. The title must match exactly with the title returned by the 'read_memory' tool",
      "parameters": {
        "type": "object",
        "properties": {
          "title": { "type": "string", "description": "Title of the existing memory to update" },
          "new_content": { "type": "string", "description": "The new content to write" },
          "mode": { "type": "string", "enum": ["overwrite", "append"], "description": "Whether to overwrite the entire memory or append to the end" }
        },
        "required": ["title", "new_content", "mode"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "remove_memory",
      "description": "Moves a memory to the trash. Before you call this, YOU MUST RUN THE 'read_memory' TOOL FIRST to get the correct title of the memory you want to update. The title must match exactly with the title returned by the 'read_memory' tool",
      "parameters": {
        "type": "object",
        "properties": {
          "title": { "type": "string", "description": "Title of the memory to remove" }
        },
        "required": ["title"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "web_search",
      "description": "Get the latest information from the web",
      "parameters": {
        "type": "object",
        "properties": {
          "query": { "type": "string", "description": "Search query" }
        },
        "required": ["query"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "create_word_document",
      "description": "Create and export a Microsoft Word (.docx) document. ALWAYS write the complete, thorough, actual content in the requested language without any placeholders, outlines, or summaries.",
      "parameters": {
        "type": "object",
        "properties": {
          "filename": {
            "type": "string",
            "description": "The file name without extension, e.g. tugas_klastering or catatan_harian"
          },
          "content": {
            "type": "string",
            "description": "Complete and detailed document content formatted in Markdown (headings with #, bullet lists, bold/italic, tables). NEVER use placeholders or notes like '(Here I would insert...)'. Write the actual complete text."
          }
        },
        "required": ["filename", "content"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "send_message_to_agent",
      "description": "Send a message, instruction, or delegate a task to another agent registered in the Familia network (for example 'clara' or 'cimol'). The system will dynamically verify whether the receiver is registered before sending.",
      "parameters": {
        "type": "object",
        "properties": {
          "receiver": {
            "type": "string",
            "description": "The name of the destination agent in lowercase (e.g., 'clara', 'cimol')"
          },
          "content": {
            "type": "string",
            "description": "The message content or task instruction to send to the agent"
          }
        },
        "required": ["receiver", "content"]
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

func EnsureToolsDirectory() {
	toolsDir := "tools"
	if err := os.MkdirAll(toolsDir, 0755); err != nil {
		log.Printf("[Tools] Failed to create tools directory: %v", err)
	}

	toolsPath := filepath.Join(toolsDir, "tools.json")
	if info, err := os.Stat(toolsPath); os.IsNotExist(err) || (err == nil && info.Size() == 0) {
		if err := os.WriteFile(toolsPath, GetDefaultToolsBytes(), 0644); err != nil {
			log.Printf("[Tools] Failed to write default tools.json: %v", err)
		} else {
			log.Printf("[Tools] Created default %s", toolsPath)
		}
	}

	appsPath := filepath.Join(toolsDir, "apps.json")
	if info, err := os.Stat(appsPath); os.IsNotExist(err) || (err == nil && info.Size() == 0) {
		if err := os.WriteFile(appsPath, GetDefaultAppsBytes(), 0644); err != nil {
			log.Printf("[Tools] Failed to write default apps.json: %v", err)
		} else {
			log.Printf("[Tools] Created default %s", appsPath)
		}
	}
}

