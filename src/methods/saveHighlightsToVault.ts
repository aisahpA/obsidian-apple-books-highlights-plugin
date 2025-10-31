import type { App, TFile, Vault } from 'obsidian';
import path from 'path';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';
import type { ICombinedBooksAndHighlights } from '../types';
import BackupHighlights from '../utils/backupHighlights';
import { renderHighlightsTemplate } from './renderHighlightsTemplate';
import { sortHighlights } from './sortHighlights';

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

    const isBackupEnabled = this.settings.backup;

    if (highlightsFolderPath) {
      if (isBackupEnabled) {
        const backupMethods = new BackupHighlights(this.vault, this.settings);
        await backupMethods.backupAllHighlights();
      } else {
        //await this.vault.delete(highlightsFolderPath, true);
        //await this.vault.createFolder(this.settings.highlightsFolder);
      }
    } else {
      await this.vault.createFolder(this.settings.highlightsFolder);
    }

    for (const combinedHighlight of highlights) {
      // Order highlights according to the value in settings
      const sortedHighlights = sortHighlights(combinedHighlight, this.settings.highlightsSortingCriterion);

      // Render template for highlights and filename based on settings
      const renderedTemplate = await renderHighlightsTemplate(sortedHighlights, this.settings.template);
      const renderedFilenameTemplate = await renderHighlightsTemplate(sortedHighlights, this.settings.filenameTemplate);

      // Save highlights to vault
      const filePath = path.join(this.settings.highlightsFolder, `${renderedFilenameTemplate}.md`);

      await this.createOrModifyBookFile(filePath, renderedTemplate);
    }
  }

  async saveSingleBookHighlightsToVault(highlights: ICombinedBooksAndHighlights[], shouldCreateFile: boolean): Promise<void> {
    const highlightsFolderPath = this.vault.getFolderByPath(this.settings.highlightsFolder);

    if (!highlightsFolderPath) {
      await this.vault.createFolder(this.settings.highlightsFolder);
    }

    for (const combinedHighlight of highlights) {
      // Order highlights according to the value in settings
      const sortedHighlights = sortHighlights(combinedHighlight, this.settings.highlightsSortingCriterion);

      // Render template for highlights and filename based on settings
      const renderedTemplate = await renderHighlightsTemplate(sortedHighlights, this.settings.template);
      const renderedFilenameTemplate = await renderHighlightsTemplate(sortedHighlights, this.settings.filenameTemplate);

      // Save highlights to vault
      const filePath = path.join(this.settings.highlightsFolder, `${renderedFilenameTemplate}.md`);

      if (shouldCreateFile) {
        await this.createNewBookFile(filePath, renderedTemplate);
      } else {
        const isBackupEnabled = this.settings.backup;
        const backupMethods = new BackupHighlights(this.vault, this.settings);

        const vaultFile = this.vault.getFileByPath(filePath) as TFile;

        if (isBackupEnabled) {
          backupMethods.backupSingleBookHighlights(combinedHighlight.bookTitle);
        }

        await this.modifyExistingBookFile(vaultFile, renderedTemplate);
      }
    }
  }

  async modifyExistingBookFile(file: TFile, data: string): Promise<void> {
    await this.vault.modify(file, data);
  }

  async createNewBookFile(filePath: string, data: string): Promise<void> {
    await this.vault.create(filePath, data);
  }

  async createOrModifyBookFile(filePath: string, data: string): Promise<void> {
    const vaultFile = this.vault.getFileByPath(filePath) as TFile;
    if (vaultFile) {
      await this.modifyExistingBookFile(vaultFile, data);
    } else {
      await this.createNewBookFile(filePath, data);
    }
  }

  async getBookLastAnnotionDateFromVault(): Promise<Map<string, number>> {
    const bookIdAndLastAnnotionDateMap = new Map<string, number>();

    const highlightsFolderPath = this.vault.getFolderByPath(this.settings.highlightsFolder);

    if (highlightsFolderPath) {

      const files = this.app.vault.getFiles().filter((file) => file.path.startsWith(this.settings.highlightsFolder + '/'));
      for (const file of files) {
        // 从 obsidian 中的文件内容中提取 bookId 和 bookLastAnnotationDate        
        const cache = this.app.metadataCache.getFileCache(file);
        const frontmatter = cache?.frontmatter;
        const bookId = frontmatter?.book_id;
        const bookLastAnnotationDate = frontmatter?.book_last_annotation_date;

        if (bookId && bookLastAnnotationDate) {
          bookIdAndLastAnnotionDateMap.set(bookId, bookLastAnnotationDate);
        }
      }
    }
    return bookIdAndLastAnnotionDateMap;
  }
}
