import { exec } from 'child_process';
import { promisify } from 'util';
import { getWorkspaceRoot } from './context';

const execAsync = promisify(exec);

export async function runCommand(command: string): Promise<string> {
  const forbidden = ['rm -rf', 'sudo', 'shutdown', 'docker rm', 'git push --force'];
  if (forbidden.some((f) => command.toLowerCase().includes(f))) {
    return JSON.stringify({ error: 'Command blocked for safety' });
  }
  try {
    const root = getWorkspaceRoot();
    const { stdout, stderr } = await execAsync(command, { cwd: root, timeout: 30000, maxBuffer: 1024 * 1024 });
    return JSON.stringify({ executed: true, stdout: stdout.substring(0, 10000), stderr: stderr.substring(0, 5000), exitCode: 0 });
  } catch (error: any) {
    return JSON.stringify({
      executed: false,
      stdout: error.stdout?.substring(0, 10000) || '',
      stderr: error.stderr?.substring(0, 5000) || error.message,
      exitCode: error.code || -1,
    });
  }
}
