import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';
import { minimatch } from 'minimatch';
import { GraphModel, IncludeEdge, IncludeTreeProvider } from './tree';

async function fileExists(p: string): Promise<boolean> {
  try { await fs.stat(p); return true; } catch { return false; }
}

function mmAny(p: string, globs: string[]): boolean {
  return globs.some(g => minimatch(p, g, { dot: true, nocase: false }));
}

const INCLUDE_RE = /#\s*include\s*([<"])([^">]+)[>"]/g;

async function scanWorkspace(
  cfg: vscode.WorkspaceConfiguration,
  token: vscode.CancellationToken
): Promise<string[]> {
  const ws = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!ws) return [];
  const followSymlinks = cfg.get<boolean>('followSymlinks', true);
  const fileGlobs = cfg.get<string[]>('fileGlobs', ['**/*.{c,cpp,cc,cxx,h,hpp}']);
  const excludeGlobs = cfg.get<string[]>('excludeGlobs', ['**/.git/**', '**/build/**', '**/out/**', '**/.vscode/**']);
  const maxFiles = cfg.get<number>('maxFiles', 5000);

  const result: string[] = [];
  async function walk(dir: string) {
    if (token.isCancellationRequested) return;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      if (token.isCancellationRequested) return;
      const full = path.join(dir, e.name);
      const rel = path.relative(ws!, full);
      if (mmAny(rel, excludeGlobs)) continue;

      if (e.isSymbolicLink() && !followSymlinks) continue;

      if (e.isDirectory()) {
        await walk(full);
      } else {
        if (mmAny(rel, fileGlobs)) {
          result.push(full);
          if (result.length >= maxFiles) return;
        }
      }
    }
  }

  await walk(ws);
  return result;
}

async function parseIncludes(file: string): Promise<IncludeEdge[]> {
  const text = await fs.readFile(file, 'utf8');
  const edges: IncludeEdge[] = [];
  for (const m of text.matchAll(INCLUDE_RE)) {
    const bracket = m[1];
    const body = m[2].trim();
    edges.push({
      target: body,
      kind: bracket === '"' ? 'local' : 'system'
    });
  }
  return edges;
}

async function resolveInclude(
  fromFile: string,
  e: IncludeEdge,
  includeDirs: string[]
): Promise<IncludeEdge> {
  const tryPaths: string[] = [];
  if (e.kind === 'local') {
    tryPaths.push(path.resolve(path.dirname(fromFile), e.target));
  }
  for (const d of includeDirs) {
    tryPaths.push(path.resolve(d, e.target));
  }

  for (const p of tryPaths) {
    if (await fileExists(p)) {
      return { ...e, resolvedPath: p, missing: false };
    }
  }
  return { ...e, missing: true };
}

export async function activate(context: vscode.ExtensionContext) {
  const cfg = vscode.workspace.getConfiguration('includeNavigator');
  const graph = new GraphModel();
  const provider = new IncludeTreeProvider(context, graph);
  const treeView = vscode.window.createTreeView('includeNavigator.view', {
    treeDataProvider: provider
  });

  async function buildForwardGraph(showReverse = false) {
    const includeDirs = cfg.get<string[]>('includeDirs', []);
    const tokenSrc = new vscode.CancellationTokenSource();
    const token = tokenSrc.token;

    vscode.window.withProgress({
      location: vscode.ProgressLocation.Window,
      title: 'Include Navigator: scanning...',
      cancellable: true
    }, async (_progress, _token) => {
      _token.onCancellationRequested(() => tokenSrc.cancel());
      graph.clear();

      const files = await scanWorkspace(cfg, token);
      for (const f of files) {
        if (token.isCancellationRequested) break;
        const rawEdges = await parseIncludes(f);
        const resolved: IncludeEdge[] = [];
        for (const e of rawEdges) {
          const re = await resolveInclude(f, e, includeDirs);
          resolved.push(re);
        }
        graph.setEdges(f, resolved);
      }
      provider.refresh();

      if (showReverse) {
        const active = vscode.window.activeTextEditor?.document.fileName;
        if (active) {
          const parents = graph.getParents(path.basename(active));
          if (parents.length === 0) {
            vscode.window.showInformationMessage('Reverse: файлов, включающих активный, не найдено.');
          } else {
            vscode.window.showInformationMessage(`Reverse: найдено включений — ${parents.length}`);
          }
        }
      }
    });
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('includeNavigator.scan', () => buildForwardGraph(false)),
    vscode.commands.registerCommand('includeNavigator.refresh', () => provider.refresh()),
    vscode.commands.registerCommand('includeNavigator.showReverse', () => buildForwardGraph(true)),
    vscode.workspace.onDidSaveTextDocument(async (doc) => {
      if (!/\.(c|cc|cpp|cxx|h|hpp)$/i.test(doc.fileName)) return;
      await buildForwardGraph(false);
    }),
    treeView
  );
}

export function deactivate() {}
