import type { App } from 'obsidian';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';
import type { ImportedBookInfo } from '../types';


export const getImportedBookInfos = async (app: App, settings: AppleBooksHighlightsImportPluginSettings):
  Promise<ImportedBookInfo[]> => {

  const importedBookInfos: ImportedBookInfo[] = [];

  const highlightsFolderPath = app.vault.getFolderByPath(settings.highlightsFolder);
  if (highlightsFolderPath) {
    const files = app.vault.getFiles().filter((file) => file.path.startsWith(settings.highlightsFolder + '/'));
    for (const file of files) {
      // 从 obsidian 中的文件内容中提取 bookId 和 bookLastAnnotationDate        
      const cache = app.metadataCache.getFileCache(file);
      const frontmatter = cache?.frontmatter;
      const bookId = frontmatter?.bookId;
      const bookCoverUrl = frontmatter?.cover;
      const bookLastAnnotationDate = frontmatter?.bookLastAnnotationDate;

      if (bookId) {
        importedBookInfos.push({
          bookId,
          bookCoverUrl,
          bookLastAnnotationDate
        });
      }
    }
  }
  return importedBookInfos;
}
