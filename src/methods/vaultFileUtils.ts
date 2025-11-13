import type { App, TFile } from 'obsidian';
import { FileSystemAdapter, Notice } from 'obsidian';
import path from 'path';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';
import type { IVaultBookInfo } from '../types';

export default class VaultFileUtils {
  private app: App;
  private settings: AppleBooksHighlightsImportPluginSettings;

  constructor(app: App, settings: AppleBooksHighlightsImportPluginSettings) {
    this.app = app;
    this.settings = settings;
  }

  getAllBookInfoFromVault(): IVaultBookInfo[] {
    const highlightsFolderPath = this.app.vault.getFolderByPath(this.settings.highlightsFolder);
    if (!highlightsFolderPath) {
      return [];
    }

    // 只获取指定文件夹下的直接子文件，不包括子文件夹中的文件
    const vaultBookInfos: IVaultBookInfo[] = this.app.vault
      .getMarkdownFiles()
      .filter((file) => {
        const fileDir = path.dirname(file.path);
        return fileDir === this.settings.highlightsFolder;
      })
      .map((file) => this.assembleBookInfo(file))
      .filter((file): file is IVaultBookInfo => file !== null);

    return vaultBookInfos;
  }

  getOneBookInfoFromVault(bookFileName: string): IVaultBookInfo | null {
    const pathToBookFile = path.join(this.settings.highlightsFolder, `${bookFileName}.md`);
    const file = this.app.vault.getFileByPath(pathToBookFile);
    return file ? this.assembleBookInfo(file) : null;
  }

  private assembleBookInfo(file: TFile): IVaultBookInfo | null {
    const cache = this.app.metadataCache.getFileCache(file);
    const frontmatter = cache?.frontmatter;

    if (!frontmatter?.bookId) {
      return null;
    }

    return {
      bookId: frontmatter.bookId,
      bookCoverUrl: frontmatter.cover,
      bookLastOpenedDate: frontmatter.book_last_opened_date,
      noteCount: frontmatter.note_count,
    };
  }

  getVaultAbsPath(): string {
    const adapter = this.app.vault.adapter;
    if (adapter instanceof FileSystemAdapter) {
      return adapter.getBasePath();
    }

    new Notice('无法获取本地文件系统路径，请检查插件运行环境。');
    return '';
  }

  getFolderSystemAbsPath(folderPath: string): string {
    const vaultAbsPath = this.getVaultAbsPath();
    if (!vaultAbsPath) {
      return '';
    }
    const folder = this.app.vault.getFolderByPath(folderPath);
    if (!folder) {
      return '';
    }
    return path.join(vaultAbsPath, folderPath);
  }
}
