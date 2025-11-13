import { type App, Notice, SuggestModal } from 'obsidian';
import type IBookHighlightsPlugin from '../main';
import type { ISuggestBook } from './types';

abstract class IBookHighlightsPluginSuggestModal extends SuggestModal<ISuggestBook> {
  plugin: IBookHighlightsPlugin;
  constructor(app: App, plugin: IBookHighlightsPlugin) {
    super(app);
    this.plugin = plugin;
  }
}

export class IBookHighlightsPluginSearchModal extends IBookHighlightsPluginSuggestModal {
  async getSuggestions(query: string): Promise<ISuggestBook[]> {
    try {
      const allBooks = await this.plugin.aggregateDetails.getSuggestBooks();

      return allBooks.filter((book) => {
        const titleMatch = book.bookTitle.toLowerCase().includes(query.toLowerCase());
        const authorMatch = book.bookAuthor.toLowerCase().includes(query.toLowerCase());

        return titleMatch || authorMatch;
      });
    } catch (error) {
      new Notice(`[${this.plugin.manifest.name}]:\nError importing highlights. Check console for details (⌥ ⌘ I)`, 0);
      console.error(`[${this.plugin.manifest.name}]: ${error}`);
      return [];
    }
  }

  renderSuggestion(value: ISuggestBook, el: HTMLElement) {
    el.createEl('div', { text: value.bookTitle });
    el.createEl('small', { text: value.bookAuthor });
  }

  async onChooseSuggestion(item: ISuggestBook) {
    const bookAndHighlights = await this.plugin.aggregateDetails.aggregateOneBook(item.bookId);
    if (!bookAndHighlights) {
      new Notice('No changes in book highlights, no need to import!');
      return;
    }

    await this.plugin.saveHighlights.saveAllBooksHighlightsToVault([bookAndHighlights]);
    new Notice(`Imported highlights from ${bookAndHighlights.bookTitle}`);

    await this.plugin.saveDailyNotes.saveDailyNotes([bookAndHighlights]);
  }
}
