import { Notice, Plugin } from 'obsidian';
import AggregateDetails from './src/methods/aggregateDetails';
import SaveDailyNotes from './src/methods/saveDailyNotes';
import SaveHighlights from './src/methods/saveHighlightsToVault';
// import { IBookHighlightsPluginSearchModal } from './src/search';
import { AppleBooksHighlightsImportPluginSettings, IBookHighlightsSettingTab } from './src/settings';

export default class IBookHighlightsPlugin extends Plugin {
  settings: AppleBooksHighlightsImportPluginSettings;
  saveHighlights: SaveHighlights;
  saveDailyNotes: SaveDailyNotes;
  aggregateDetails: AggregateDetails;

  async onload() {
    const settings = await this.loadSettings();
    this.saveHighlights = new SaveHighlights(this.app, settings);
    this.saveDailyNotes = new SaveDailyNotes(this.app, settings);
    this.aggregateDetails = new AggregateDetails(this.app, settings);

    if (settings.importOnStart) {
      await this.aggregateAndSaveHighlights();
    }

    this.addRibbonIcon('book-open', this.manifest.name, async () => {
      try {
        await this.aggregateAndSaveHighlights()
          .then(() => {
            new Notice('Apple Books highlights imported successfully');
          })
          .catch((error) => {
            new Notice(`[${this.manifest.name}]:\nError importing highlights. Check console for details (⌥ ⌘ I)`, 0);
            console.error(`[${this.manifest.name}]: ${error}`);
          });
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
          await this.aggregateAndSaveHighlights();
        } catch (error) {
          new Notice(`[${this.manifest.name}]:\nError importing highlights. Check console for details (⌥ ⌘ I)`, 0);
          console.error(`[${this.manifest.name}]: ${error}`);
        }
      },
    });

    // this.addCommand({
    //   id: 'import-single-highlights',
    //   name: 'From a specific book...',
    //   callback: () => {
    //     try {
    //       new IBookHighlightsPluginSearchModal(this.app, this).open();
    //     } catch (error) {
    //       new Notice(`[${this.manifest.name}]:\nError importing highlights. Check console for details (⌥ ⌘ I)`, 0);
    //       console.error(`[${this.manifest.name}]: ${error}`);
    //     }
    //   },
    // });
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
    const highlights = await this.aggregateDetails.aggregateAllBooks();
    if (highlights.length === 0) {
      new Notice('No new highlights to import.');
      return;
    }

    await this.saveHighlights.saveAllBooksHighlightsToVault(highlights);
    new Notice(`Import completed. ${highlights.length} books' highlights imported.`);

    await this.saveDailyNotes.saveDailyNotes(highlights);
  }
}
