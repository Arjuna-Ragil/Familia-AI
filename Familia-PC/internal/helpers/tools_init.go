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
  },
  {
    "type": "function",
    "function": {
      "name": "list_workspace_files",
      "description": "Lists files and folders inside your dedicated workspace folder (Documents/Familia) recursively up to max_depth.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "Optional subfolder path relative to Documents/Familia (leave empty for root)"
          },
          "max_depth": {
            "type": "integer",
            "description": "Maximum folder recursion depth (default 3, max 6)"
          }
        }
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "read_workspace_file",
      "description": "Reads text content from a file in your workspace folder (Documents/Familia). Supports plain-text files (.md, .txt, .json, code) as well as extracting text from .docx and .pdf files, with line-based pagination.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "Relative file path inside Documents/Familia (e.g., notes/todo.md or report.docx)"
          },
          "start_line": {
            "type": "integer",
            "description": "Optional 1-based starting line number (defaults to 1)"
          },
          "end_line": {
            "type": "integer",
            "description": "Optional 1-based ending line number (defaults to up to 250 lines from start_line)"
          }
        },
        "required": ["path"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "search_workspace",
      "description": "Searches inside Documents/Familia by filename across all files (including .docx and .pdf) and by line content across plain-text files.",
      "parameters": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string",
            "description": "Case-insensitive keyword or filename substring to search for"
          },
          "path": {
            "type": "string",
            "description": "Optional subfolder path relative to Documents/Familia to narrow the search"
          }
        },
        "required": ["query"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "write_workspace_file",
      "description": "Creates or overwrites any plain-text file (such as .md, .txt, .html, .css, .js, .json, .py) inside the active workspace, automatically creating subfolders specified in path. Keep initial writes concise and modular (for large files, write a clean base and expand via edit_workspace_file so JSON arguments don't get truncated). For .docx files, always use create_word_document instead.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "Relative file path including extension inside Documents/Familia (e.g., notes/todo.md or web/index.html)"
          },
          "content": {
            "type": "string",
            "description": "Complete plain-text content to write into the file"
          },
          "overwrite": {
            "type": "boolean",
            "description": "Set to true to overwrite an existing file (defaults to false)"
          }
        },
        "required": ["path", "content"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "edit_workspace_file",
      "description": "Edits an existing plain-text file inside Documents/Familia using exact text matching (target -> replacement). Call read_workspace_file first to inspect the exact lines, and do NOT include line-number prefixes (like '12: ') in target.",
      "parameters": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "description": "Relative file path inside Documents/Familia"
          },
          "target": {
            "type": "string",
            "description": "Exact existing text block to replace (include 1-3 surrounding lines if needed to match uniquely; omit line-number prefixes)"
          },
          "replacement": {
            "type": "string",
            "description": "New replacement text (or empty string to delete the target block)"
          },
          "replace_all": {
            "type": "boolean",
            "description": "Set to true to replace all occurrences of target (or replace the entire file if target is omitted); defaults to false"
          }
        },
        "required": ["path", "replacement"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "move_workspace_item",
      "description": "Moves or renames one or more files or folders inside Documents/Familia in a single batch (automatically creating missing destination parent folders). Supports plain-text files, .docx, .pdf, and entire folders.",
      "parameters": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "description": "List of {source, destination} moves to execute",
            "items": {
              "type": "object",
              "properties": {
                "source": {
                  "type": "string",
                  "description": "Existing relative path inside Documents/Familia"
                },
                "destination": {
                  "type": "string",
                  "description": "New relative path inside Documents/Familia"
                }
              },
              "required": ["source", "destination"]
            }
          },
          "source": {
            "type": "string",
            "description": "Optional single-item fallback source path if items is omitted"
          },
          "destination": {
            "type": "string",
            "description": "Optional single-item fallback destination path if items is omitted"
          },
          "overwrite": {
            "type": "boolean",
            "description": "Set to true to overwrite an existing destination file (defaults to false)"
          }
        },
        "required": ["items"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "delete_workspace_item",
      "description": "Soft-deletes one or more files or folders inside Documents/Familia by moving them into Documents/Familia/.trash/ so they can still be recovered by the user if needed.",
      "parameters": {
        "type": "object",
        "properties": {
          "paths": {
            "type": "array",
            "description": "List of existing relative paths inside Documents/Familia to move to .trash",
            "items": {
              "type": "string"
            }
          },
          "path": {
            "type": "string",
            "description": "Optional single-item fallback relative path if paths is omitted"
          }
        },
        "required": ["paths"]
      }
    }
  },
  {
    "type": "function",
    "function": {
      "name": "select_focus_folder",
      "description": "Prompts the user with a native folder picker dialog (action='pick') to focus all workspace tools onto a specific project directory, or clears it back to the default Documents/Familia workspace (action='reset'). Call this only when the user asks to work on or switch to another folder, or return to the default folder.",
      "parameters": {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": ["pick", "reset"],
            "description": "Use 'pick' to open the folder selection dialog for the user, or 'reset' to revert back to Documents/Familia"
          }
        },
        "required": ["action"]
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

