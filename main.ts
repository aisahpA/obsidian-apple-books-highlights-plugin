import { Notice, Plugin } from 'obsidian';
import { aggregateBookAndHighlightDetails } from './src/methods/aggregateDetails';
import SaveHighlights from './src/methods/saveHighlightsToVault';
import SaveDailyNotes from './src/methods/saveDailyNotes';
import { getBookLastAnnotionDateFromVault } from './src/methods/getImportedInfo';
import { IBookHighlightsPluginSearchModal, OverwriteBookModal } from './src/search';
import { AppleBooksHighlightsImportPluginSettings, IBookHighlightsSettingTab } from './src/settings';

export default class IBookHighlightsPlugin extends Plugin {
  settings: AppleBooksHighlightsImportPluginSettings;
  saveHighlights: SaveHighlights;
  saveDailyNotes: SaveDailyNotes;

  async onload() {
    const settings = await this.loadSettings();
    this.saveHighlights = new SaveHighlights(this.app, settings);
    this.saveDailyNotes = new SaveDailyNotes(this.app, settings);

    if (settings.importOnStart) {
      await this.aggregateAndSaveHighlights();
    }

    this.addRibbonIcon('book-open', this.manifest.name, async () => {
      try {
        this.settings.backup
          ? await this.aggregateAndSaveHighlights()
              .then(() => {
                new Notice('Apple Books highlights imported successfully');
              })
              .catch((error) => {
                new Notice(`[${this.manifest.name}]:\nError importing highlights. Check console for details (⌥ ⌘ I)`, 0);
                console.error(`[${this.manifest.name}]: ${error}`);
              })
          : new OverwriteBookModal(this.app, this).open();
      } catch (error) {
        console.error(`[${this.manifest.name}]: ${error}`);
      }
    });

    this.addSettingTab(new IBookHighlightsSettingTab(this.app, this));

    this.addCommand({
      id: 'import-all-highlights',
      name: 'Import all',
      callback: async () => {
        try {
          this.settings.backup ? await this.aggregateAndSaveHighlights() : new OverwriteBookModal(this.app, this).open();
        } catch (error) {
          new Notice(`[${this.manifest.name}]:\nError importing highlights. Check console for details (⌥ ⌘ I)`, 0);
          console.error(`[${this.manifest.name}]: ${error}`);
        }
      },
    });

    this.addCommand({
      id: 'import-single-highlights',
      name: 'From a specific book...',
      callback: () => {
        try {
          new IBookHighlightsPluginSearchModal(this.app, this).open();
        } catch (error) {
          new Notice(`[${this.manifest.name}]:\nError importing highlights. Check console for details (⌥ ⌘ I)`, 0);
          console.error(`[${this.manifest.name}]: ${error}`);
        }
      },
    });
  }

  // biome-ignore lint/suspicious/noEmptyBlockStatements: The block is required for the plugin lifecycle.
  onunload() {}

  async loadSettings() {
    this.settings = Object.assign(new AppleBooksHighlightsImportPluginSettings(), await this.loadData());

    return this.settings;
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  async aggregateAndSaveHighlights(): Promise<void> {

    const bookIdAndLastAnnotionDateMap = await getBookLastAnnotionDateFromVault(this.app, this.settings);

    const highlights = await aggregateBookAndHighlightDetails(bookIdAndLastAnnotionDateMap);

    if (highlights.length === 0) {
      if (bookIdAndLastAnnotionDateMap.size > 0) {
        new Notice('No new highlights to import.');
      } else {
        new Notice('No highlights found. Make sure you made some highlights in your Apple Books.');
      }
      return;
    }

    await this.saveHighlights.saveAllBooksHighlightsToVault(highlights);

    await this.saveDailyNotes.saveDailyNotes(highlights);
  }
}
