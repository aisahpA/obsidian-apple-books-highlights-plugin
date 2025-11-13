import type { App, TFile, Vault } from 'obsidian';
import path from 'path';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';
import type { ICombinedBooksAndHighlights } from '../types';
import { renderHighlightsTemplate } from './renderHighlightsTemplate';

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
