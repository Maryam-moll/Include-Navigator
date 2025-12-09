import * as vscode from 'vscode';
import * as path from 'path';

export type IncludeEdge = {
  target: string;
  kind: 'local' | 'system';
  resolvedPath?: string;
  missing?: boolean;
};

export class GraphModel {
  forward: Map<string, IncludeEdge[]> = new Map();
  reverse: Map<string, Set<string>> = new Map();

  setEdges(file: string, edges: IncludeEdge[]) {
    this.forward.set(file, edges);
    for (const e of edges) {
      if (!this.reverse.has(e.target)) this.reverse.set(e.target, new Set());
      this.reverse.get(e.target)!.add(file);
    }
  }

  getEdges(file: string): IncludeEdge[] {
    return this.forward.get(file) ?? [];
  }

  getParents(file: string): string[] {
    return Array.from(this.reverse.get(file) ?? []);
  }

  clear() {
    this.forward.clear();
    this.reverse.clear();
  }

  files(): string[] {
    return Array.from(this.forward.keys()).sort();
  }
}

export class IncludeTreeProvider implements vscode.TreeDataProvider<TreeNode> {
  private _onDidChangeTreeData = new vscode.EventEmitter<TreeNode | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(
    private readonly ctx: vscode.ExtensionContext,
    private readonly graph: GraphModel
  ) {}

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: TreeNode): vscode.TreeItem {
    return element;
  }

  getChildren(element?: TreeNode): Thenable<TreeNode[]> {
    if (!element) {
      return Promise.resolve(
        this.graph.files().map(f => new FileNode(f, this.graph.getEdges(f)))
      );
    }
    if (element instanceof FileNode) {
      return Promise.resolve(
        element.edges.map(e => new IncludeNode(e))
      );
    }
    return Promise.resolve([]);
  }
}

export abstract class TreeNode extends vscode.TreeItem {}

export class FileNode extends TreeNode {
  constructor(public readonly filePath: string, public readonly edges: IncludeEdge[]) {
    super(path.basename(filePath), vscode.TreeItemCollapsibleState.Collapsed);
    this.description = vscode.workspace.asRelativePath(filePath);
    this.contextValue = 'fileNode';
    this.iconPath = new vscode.ThemeIcon('file-code');

    this.command = {
      command: 'vscode.open',
      title: 'Open File',
      arguments: [vscode.Uri.file(filePath)]
    };

    const missingCount = edges.filter(e => e.missing).length;
    const badge = `includes: ${edges.length}${missingCount ? ` | missing: ${missingCount}` : ''}`;
    this.tooltip = `${filePath}\n${badge}`;
  }
}

export class IncludeNode extends TreeNode {
  constructor(public readonly edge: IncludeEdge) {
    super(
      edge.kind === 'local' ? `"${edge.target}"` : `<${edge.target}>`,
      vscode.TreeItemCollapsibleState.None
    );
    this.contextValue = 'includeNode';

    if (edge.missing) {
      this.iconPath = new vscode.ThemeIcon('warning');
      this.description = 'missing';
      this.tooltip = `Файл не найден. Искали: локально и в includeDirs.`;
    } else if (edge.kind === 'system') {
      this.iconPath = new vscode.ThemeIcon('package');
      this.description = edge.resolvedPath ? 'system (found)' : 'system';
      this.tooltip = edge.resolvedPath ?? 'Системный include';
    } else {
      this.iconPath = new vscode.ThemeIcon('home');
      this.description = edge.resolvedPath ? 'local (found)' : 'local';
      this.tooltip = edge.resolvedPath ?? 'Локальный include';
    }

    if (edge.resolvedPath) {
      this.command = {
        command: 'vscode.open',
        title: 'Open Header',
        arguments: [vscode.Uri.file(edge.resolvedPath)]
      };
    }
  }
}
