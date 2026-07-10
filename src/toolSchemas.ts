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
      description: 'Search for a regex pattern across project files.',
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
      description: 'Generate code and show it as an inline suggestion at the cursor. The student can tab-accept it.',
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
];
