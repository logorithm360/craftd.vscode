export interface ToolSchema {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
}

export const EXTENSION_TOOLS: ToolSchema[] = [
  {
    type: 'function',
    function: {
      name: 'get_workspace_files',
      description: 'List all files in the workspace (respects .gitignore). Returns relative file paths.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Optional: subdirectory path to list. Defaults to workspace root.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read the contents of a file in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file within the workspace.',
          },
          startLine: {
            type: 'number',
            description: 'Optional: 1-indexed start line. Defaults to 1.',
          },
          endLine: {
            type: 'number',
            description: 'Optional: 1-indexed end line. Defaults to end of file.',
          },
        },
        required: ['filePath'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_active_editor',
      description: 'Get the content and metadata of the currently active editor.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_diagnostics',
      description: 'Get diagnostics (errors, warnings, hints) for a file or the entire workspace.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Optional: relative file path. If omitted, returns diagnostics for all files in the active editor group.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_in_files',
      description: 'Search for a literal string across project files.',
      parameters: {
        type: 'object',
        properties: {
          pattern: {
            type: 'string',
            description: 'The search pattern (literal string, not regex).',
          },
          filePattern: {
            type: 'string',
            description: 'Optional: glob pattern to filter files (e.g. "*.tsx"). Defaults to all text files.',
          },
        },
        required: ['pattern'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'insert_text',
      description: 'Insert text at the cursor position in the active editor. Use sparingly — only for small fixes the student has already attempted.',
      parameters: {
        type: 'object',
        properties: {
          text: {
            type: 'string',
            description: 'The text to insert at the cursor.',
          },
        },
        required: ['text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'show_message',
      description: 'Show a notification popup in VS Code.',
      parameters: {
        type: 'object',
        properties: {
          message: {
            type: 'string',
            description: 'The message to display.',
          },
          level: {
            type: 'string',
            enum: ['info', 'warning', 'error'],
            description: 'Notification severity level.',
          },
        },
        required: ['message'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'open_file',
      description: 'Open a file in the editor and navigate the student to a specific line.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file to open.',
          },
          line: {
            type: 'number',
            description: 'Optional: 1-indexed line number to navigate to.',
          },
        },
        required: ['filePath'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run a terminal command in the workspace. Use to check build output, run tests, or install dependencies. Avoid destructive commands.',
      parameters: {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            description: 'The shell command to execute.',
          },
        },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'explain_code_inline',
      description: 'Add a brief explanatory comment above selected lines in the editor. Use sparingly — prefer chat explanations.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file.',
          },
          startLine: {
            type: 'number',
            description: 'Start line of the code block to explain (1-indexed).',
          },
          endLine: {
            type: 'number',
            description: 'End line of the code block to explain (1-indexed).',
          },
          explanation: {
            type: 'string',
            description: 'The explanatory comment to insert above the code block.',
          },
        },
        required: ['filePath', 'startLine', 'endLine', 'explanation'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'generate_code_inline',
      description: 'Generate code and insert it at the cursor position.',
      parameters: {
        type: 'object',
        properties: {
          code: {
            type: 'string',
            description: 'The code snippet to suggest inline.',
          },
        },
        required: ['code'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Replace specific text in a file. Use read_file first to get current content. The oldString must match exactly — include surrounding context for uniqueness when needed.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file within the workspace.',
          },
          oldString: {
            type: 'string',
            description: 'The exact text to replace (must match file contents exactly).',
          },
          newString: {
            type: 'string',
            description: 'The replacement text.',
          },
        },
        required: ['filePath', 'oldString', 'newString'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Write content to a file, creating or overwriting it. Use this to create new files or replace small files entirely. For targeted edits, use edit_file instead.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file within the workspace.',
          },
          content: {
            type: 'string',
            description: 'The full file content to write.',
          },
        },
        required: ['filePath', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'replace_lines',
      description: 'Replace a range of lines in a file by line number. Lines are 1-indexed. Use this when you know exact line numbers from a previous read_file call.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file.',
          },
          startLine: {
            type: 'number',
            description: 'First line to replace (1-indexed, inclusive).',
          },
          endLine: {
            type: 'number',
            description: 'Last line to replace (1-indexed, inclusive).',
          },
          newText: {
            type: 'string',
            description: 'The replacement text (can be multiple lines).',
          },
        },
        required: ['filePath', 'startLine', 'endLine', 'newText'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'find_references',
      description: 'Find all references to a symbol at a given position. Uses language server.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file containing the symbol.',
          },
          line: {
            type: 'number',
            description: '0-indexed line number.',
          },
          column: {
            type: 'number',
            description: '0-indexed column number.',
          },
        },
        required: ['filePath', 'line', 'column'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'find_definition',
      description: 'Find definition of a symbol at a given position. Uses language server.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file containing the symbol.',
          },
          line: {
            type: 'number',
            description: '0-indexed line number.',
          },
          column: {
            type: 'number',
            description: '0-indexed column number.',
          },
        },
        required: ['filePath', 'line', 'column'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_hover_info',
      description: 'Get type and documentation info (hover info) at a given position. Uses language server.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file containing the symbol.',
          },
          line: {
            type: 'number',
            description: '0-indexed line number.',
          },
          column: {
            type: 'number',
            description: '0-indexed column number.',
          },
        },
        required: ['filePath', 'line', 'column'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_document_symbols',
      description: 'List symbols (classes, functions, methods, variables) in a document. Uses language server.',
      parameters: {
        type: 'object',
        properties: {
          filePath: {
            type: 'string',
            description: 'Relative path to the file.',
          },
        },
        required: ['filePath'],
      },
    },
  },
];
