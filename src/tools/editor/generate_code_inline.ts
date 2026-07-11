import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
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
};

async function execute(args: Record<string, unknown>, _ctx: ToolContext): Promise<string> {
  const code = args.code as string;
  return JSON.stringify({ code, note: 'Inline generation not fully implemented — will show in chat instead' });
}

export const generateCodeInlineTool: ToolDefinition = { schema, execute };
