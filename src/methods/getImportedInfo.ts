import type { App } from 'obsidian';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';


export const getBookLastAnnotionDateFromVault = async (app: App, settings: AppleBooksHighlightsImportPluginSettings):
  Promise<Map<string, number>> => {

  const bookIdAndLastAnnotionDateMap = new Map<string, number>();

  const highlightsFolderPath = app.vault.getFolderByPath(settings.highlightsFolder);
  if (highlightsFolderPath) {
    const files = app.vault.getFiles().filter((file) => file.path.startsWith(settings.highlightsFolder + '/'));
    for (const file of files) {
      // 从 obsidian 中的文件内容中提取 bookId 和 bookLastAnnotationDate        
      const cache = app.metadataCache.getFileCache(file);
      const frontmatter = cache?.frontmatter;
      const bookId = frontmatter?.bookId;
      const bookLastAnnotationDate = frontmatter?.bookLastAnnotationDate;

      if (bookId && bookLastAnnotationDate) {
        bookIdAndLastAnnotionDateMap.set(bookId, bookLastAnnotationDate);
      }
    }
  }
  return bookIdAndLastAnnotionDateMap;
}
