import type { App, TFile, Vault } from 'obsidian';
import path from 'path';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';
import type { ICombinedBooksAndHighlights } from '../types';
import { renderHighlightsTemplate, renderSingleHighlightTemplate } from './renderHighlightsTemplate';

export default class SaveHighlights {
  private app: App;
  private vault: Vault;
  private settings: AppleBooksHighlightsImportPluginSettings;

  constructor(app: App, settings: AppleBooksHighlightsImportPluginSettings) {
    this.app = app;
    this.vault = this.app.vault;
    this.settings = settings;
  }

  async saveAllBooksHighlightsToVault(highlights: ICombinedBooksAndHighlights[]): Promise<void> {
    const highlightsFolderPath = this.vault.getFolderByPath(this.settings.highlightsFolder);
    if (!highlightsFolderPath) {
      await this.vault.createFolder(this.settings.highlightsFolder);
    }

    for (const combinedHighlight of highlights) {
      // Render template for highlights based on settings
      const renderedTemplate = await renderHighlightsTemplate(combinedHighlight, this.settings.template);

      // Save highlights to vault
      const filePath = path.join(this.settings.highlightsFolder, `${combinedHighlight.bookFileName}.md`);
      await this.createOrModifyBookFile(filePath, renderedTemplate);

      // 每个高亮一个文件的方式再存一份
      await this.saveHighlightSplitByFile(combinedHighlight);
    }
  }

  async saveHighlightSplitByFile(combinedHighlight: ICombinedBooksAndHighlights) {
    // 创建一个文件夹，存放每个书籍的所有高亮文件
    const bookFolderPath = path.join(this.settings.highlightsFolder, combinedHighlight.bookFileName);
    const folder = this.vault.getFolderByPath(bookFolderPath);
    if (!folder) {
      await this.vault.createFolder(bookFolderPath);
    }
    // 遍历高亮
    for (const highlight of combinedHighlight.annotations) {
      // 判断是否发生变更
      const filePath = path.join(bookFolderPath, `${highlight.id}.md`);
      const vaultFile = this.vault.getFileByPath(filePath) as TFile;
      if (vaultFile) {
        const cache = this.app.metadataCache.getFileCache(vaultFile);
        const frontmatter = cache?.frontmatter;
        if (frontmatter?.highlight_modification_date === highlight.highlightModificationDate) {
          continue;
        }
      }

      const params = {
        bookId: combinedHighlight.bookId,
        bookTitle: combinedHighlight.bookTitle,
      }
      const renderedTemplate = await renderSingleHighlightTemplate(highlight, params, this.settings.singleHighlightTemplate);
      if (vaultFile) {
        await this.vault.modify(vaultFile, renderedTemplate);
      } else {
        await this.vault.create(filePath, renderedTemplate);
      }
    }
  }

  async createOrModifyBookFile(filePath: string, data: string): Promise<void> {
    const vaultFile = this.vault.getFileByPath(filePath) as TFile;
    if (vaultFile) {
      await this.vault.modify(vaultFile, data);
    } else {
      await this.vault.create(filePath, data);
    }
  }
}
