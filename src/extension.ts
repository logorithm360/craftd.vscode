// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import { TextDecoder } from 'node:util';

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export async function activate(context: vscode.ExtensionContext) {
	const output = vscode.window.createOutputChannel('Craftd Extension');
	context.subscriptions.push(output);
	output.appendLine('Activation started.');
	const projectViewProvider = new CraftdProjectViewProvider();
	context.subscriptions.push(
		vscode.window.registerTreeDataProvider('craftd-extension.projectView', projectViewProvider)
	);

	const isFrontend = await detectFrontendProjects(output);
	output.appendLine(`Frontend workspace detected: ${isFrontend}`);
	// The command has been defined in the package.json file
	// Now provide the implementation of the command with registerCommand
	// The commandId parameter must match the command field in package.json
	const disposable = vscode.commands.registerCommand('craftd-extension.helloWorld', async () => {
		const frontendWorkspace = await detectFrontendProjects(output);
		if (!frontendWorkspace) {
			vscode.window.showWarningMessage('Craftd Extension works only in frontend workspaces.');
			return;
		}

		// The code you place here will be executed every time your command is executed
		// Display a message box to the user
		vscode.window.showInformationMessage('Hello World from craftd-extension!');
	});

	context.subscriptions.push(disposable);
}

async function detectFrontendProjects(output: vscode.OutputChannel): Promise<boolean> {
	const workspaceFolders = vscode.workspace.workspaceFolders;
	if (!workspaceFolders) {
		output.appendLine('No workspace folders are open.');
		return false;
	}

	const FRONTEND_SIGNALS = [
		'react', 'react-dom',
		'vue', '@vue/core',
		'svelte',
		'@angular/core',
		'next',
		'nuxt',
		'remix', '@remix-run/react',
		'vite',
		'astro',
		'solid-js',
	];

	const CONFIG_FILES = [
		'vite.config.ts', 'vite.config.js',
		'next.config.js', 'next.config.ts', 'next.config.mjs',
		'nuxt.config.ts', 'nuxt.config.js',
		'svelte.config.js',
		'angular.json',
		'remix.config.js',
		'astro.config.mjs',
	];

	for (const folder of workspaceFolders) {
		const root = folder.uri;

		try {
			const pkgUri = vscode.Uri.joinPath(root, 'package.json');
			const raw = await vscode.workspace.fs.readFile(pkgUri);
			const pkg = JSON.parse(new TextDecoder('utf-8').decode(raw)) as {
				dependencies?: Record<string, string>;
				devDependencies?: Record<string, string>;
			};

			const allDeps = {
				...(pkg.dependencies ?? {}),
				...(pkg.devDependencies ?? {}),
			};

			if (FRONTEND_SIGNALS.some(dep => dep in allDeps)) {
				output.appendLine(`Frontend dependencies found in ${folder.name}.`);
				return true;
			}
		} catch (error) {
			output.appendLine(`Skipping package.json dependency check in ${folder.name}: ${String(error)}`);
		}

		for (const file of CONFIG_FILES) {
			try {
				await vscode.workspace.fs.stat(vscode.Uri.joinPath(root, file));
				output.appendLine(`Frontend config file "${file}" found in ${folder.name}.`);
				return true;
			} catch {
				// Keep checking.
			}
		}

		const uiSourceFiles = await vscode.workspace.findFiles(
			new vscode.RelativePattern(folder, 'src/**/*.{jsx,tsx,vue}'),
			'**/node_modules/**',
			1
		);

		if (uiSourceFiles.length > 0) {
			output.appendLine(`Frontend source files found in ${folder.name}.`);
			return true;
		}
	}

	return false;
}

// This method is called when your extension is deactivated
export function deactivate() {}

class CraftdProjectViewProvider implements vscode.TreeDataProvider<CraftdTreeItem> {
	getTreeItem(element: CraftdTreeItem): vscode.TreeItem {
		return element;
	}

	getChildren(element?: CraftdTreeItem): Thenable<CraftdTreeItem[]> {
		if (element) {
			return Promise.resolve([]);
		}

		return Promise.resolve([
			new CraftdTreeItem('Scan Frontend Workspace', 'Run Craftd project scan', 'craftd-extension.helloWorld')
		]);
	}
}

class CraftdTreeItem extends vscode.TreeItem {
	constructor(label: string, tooltip: string, commandId: string) {
		super(label, vscode.TreeItemCollapsibleState.None);
		this.tooltip = tooltip;
		this.command = {
			command: commandId,
			title: label
		};
	}
}
