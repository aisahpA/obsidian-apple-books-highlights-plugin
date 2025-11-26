import { type App, Notice } from 'obsidian';
import path from 'path';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';
import type { IBook, IBookAnnotation, ICombinedBooksAndHighlights, IHighlight, ISuggestBook } from '../types';
import { calculateAppleDate, preserveNewlineIndentation, removeTrailingSpaces } from '../utils';
import { copyCoverImageFromEpub, type EpubParseResult, parseEpub } from '../utils/epubParse';
import { getAnnotationsForOneBook, getBookIdAndLastAnnotionModifyDateMap } from './getAnnotations';
import { getBooks, getOneBook } from './getBooks';
import { renderFileNameTemplate } from './renderHighlightsTemplate';

import VaultFileUtils from './vaultFileUtils';

export default class AggregateDetails {
  private app: App;
  private settings: AppleBooksHighlightsImportPluginSettings;
  private vaultFileUtils: VaultFileUtils;
  private threadNum = 5;

  constructor(app: App, settings: AppleBooksHighlightsImportPluginSettings) {
    this.app = app;
    this.settings = settings;
    this.vaultFileUtils = new VaultFileUtils(this.app, settings);
  }

  async getSuggestBooks(): Promise<ISuggestBook[]> {
    const books = await getBooks();
    return books
      .sort((a: IBook, b: IBook) => b.ZLASTOPENDATE - a.ZLASTOPENDATE)
      .map((book: IBook) => {
        return {
          bookId: book.ZASSETID,
          bookTitle: this.cleanTitle(book.ZTITLE),
          bookAuthor: book.ZAUTHOR,
        };
      });
  }

  async aggregateAllBooks(): Promise<ICombinedBooksAndHighlights[]> {
    const books = await getBooks();
    const bookIdAndLastAnnotionModifyDateMap = await getBookIdAndLastAnnotionModifyDateMap();
    const results: ICombinedBooksAndHighlights[] = [];

    // 分批处理
    for (let i = 0; i < books.length; i += this.threadNum) {
      const batch = books.slice(i, i + this.threadNum);
      const batchResults = await Promise.all(batch.map((book) => this.aggregateOneByIBook(book, bookIdAndLastAnnotionModifyDateMap)));
      results.push(...batchResults.filter((result) => result !== null) as ICombinedBooksAndHighlights[]);
    }
    return results;
  }

  async aggregateOneBook(bookId: string): Promise<ICombinedBooksAndHighlights | null> {
    const book = await getOneBook(bookId);
    const bookIdAndLastAnnotionModifyDateMap = await getBookIdAndLastAnnotionModifyDateMap(bookId);
    return await this.aggregateOneByIBook(book, bookIdAndLastAnnotionModifyDateMap);
  }

  private async aggregateOneByIBook(book: IBook, bookIdAndLastAnnotionModifyDateMap: Map<string, number>): Promise<ICombinedBooksAndHighlights | null> {
    const lastAnnotionModifyDate = bookIdAndLastAnnotionModifyDateMap.get(book.ZASSETID);
    if (!lastAnnotionModifyDate) {
      return null;
    }
    const combinedBook = this.assembleCombinedBookBase(book, lastAnnotionModifyDate);

    // 生成书籍文件名
    combinedBook.bookFileName = await renderFileNameTemplate(combinedBook, this.settings.filenameTemplate);

    // 获取已导入书籍信息
    const vaultBookInfo = this.vaultFileUtils.getOneBookInfoFromVault(combinedBook.bookFileName);

    // 如果数据库中的最后修改时间与 vault 中存储的相同，则跳过该书籍的导入
    if (vaultBookInfo?.bookLastAnnotionModifyDate && vaultBookInfo.bookLastAnnotionModifyDate === combinedBook.bookLastAnnotionModifyDate) {
      return null;
    }

    const annotations = await getAnnotationsForOneBook(combinedBook.bookId);

    // 如果标注数量小于等于指定数量，则跳过
    if (this.settings.noteCountLimit !== -1 && annotations.length <= this.settings.noteCountLimit) {
      return null;
    }

    // 优先使用 vault 中的封面 URL
    if (vaultBookInfo?.cover) {
      combinedBook.bookCoverUrl = vaultBookInfo.cover;
    }

    // 组装标注
    combinedBook.annotations = this.assembleHighlights(annotations);

    // 组装章节标注
    const parseResult = await this.parseEpubBook(book, combinedBook);
    if (parseResult) {
      await this.supplyBookInfo(combinedBook, parseResult);
      await this.assembleChapterHighlights(combinedBook, parseResult);
    }

    return combinedBook;
  }

  private assembleCombinedBookBase(book: IBook, lastAnnotionModifyDate: number): ICombinedBooksAndHighlights {
    return {
      bookTitle: this.cleanTitle(book.ZTITLE),
      bookId: book.ZASSETID,
      bookAuthor: book.ZAUTHOR,
      bookGenre: book.ZGENRE,
      bookLanguage: book.ZLANGUAGE,
      bookLastOpenedDate: book.ZLASTOPENDATE,
      bookFinishedDate: book.ZDATEFINISHED,
      bookCoverUrl: book.ZCOVERURL,
      annotations: [],
      chapterAnnotations: [],
      bookLastAnnotionModifyDate: lastAnnotionModifyDate,
      bookFileName: '',
    };
  }

  private cleanTitle(title: string): string {
    // Obsidian forbids adding certain characters to the title of a note, so they must be replaced with a dash (-)
    // | # ^ [] \ / :
    // after the replacement, two or more spaces are replaced with a single one
    return title
      .replace(/[|#^[\]\\/:]+/g, ' -')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  private assembleHighlights(bookRelatedAnnotations: IBookAnnotation[]): IHighlight[] {
    return bookRelatedAnnotations.map((annotation) => {
      const createDateNum = annotation.ZANNOTATIONCREATIONDATE;
      const textForContext = annotation.ZANNOTATIONREPRESENTATIVETEXT;
      const userNote = annotation.ZANNOTATIONNOTE;

      return {
        id: calculateAppleDate(createDateNum).format('YYYYMMDDHHmmss'),
        chapter: annotation.ZFUTUREPROOFING5,
        contextualText: removeTrailingSpaces(preserveNewlineIndentation(textForContext)),
        highlight: preserveNewlineIndentation(annotation.ZANNOTATIONSELECTEDTEXT),
        note: userNote ? preserveNewlineIndentation(userNote) : userNote,
        highlightLocation: annotation.ZANNOTATIONLOCATION,
        highlightStyle: annotation.ZANNOTATIONSTYLE,
        highlightCreationDate: createDateNum,
        highlightModificationDate: annotation.ZANNOTATIONMODIFICATIONDATE,
      };
    });
  }

  private async parseEpubBook(book: IBook, combinedBook: ICombinedBooksAndHighlights): Promise<EpubParseResult | null> {
    if (book.ZPATH && !book.ZPATH.endsWith('.epub')) {
      return null;
    }
    
    // 解析 EPUB 图书
    const bookLocalPath = this.getEpubBookLocalPath(combinedBook.bookTitle);;
    let parseResult;
    try {
      parseResult = await parseEpub(bookLocalPath, combinedBook.annotations);
    } catch (error) {
      new Notice(`Error parsing EPUB: ${error.message}`);
      console.error(error);
      return null;
    }
    return parseResult;
  }

  private async supplyBookInfo(combinedBook: ICombinedBooksAndHighlights, parseResult: EpubParseResult) {
    // 作者、出版社、语言
    if (!combinedBook.bookAuthor) {
      combinedBook.bookAuthor = parseResult.meta.creator;
    }
    if (!combinedBook.bookGenre) {
      combinedBook.bookGenre = parseResult.meta.publisher;
    }
    if (!combinedBook.bookLanguage) {
      combinedBook.bookLanguage = parseResult.meta.language;
    }
    // 封面
    await this.dealWithCover(combinedBook, parseResult.meta.coverHref);
  }

  private async assembleChapterHighlights(combinedBook: ICombinedBooksAndHighlights, parseResult: EpubParseResult) {
    combinedBook.chapterAnnotations = parseResult.toc.map((chapter) => {
      return {
        chapter: chapter.title,
        level: chapter.level,
        highlights: chapter.highlights || [],
      };
    });
    // 过滤空的目录，但保留上层目录
    if (!this.settings.showEmptyChapterTitleToggle) {
      combinedBook.chapterAnnotations = combinedBook.chapterAnnotations.filter((chapter, index, array) => {
        // 如果章节本身有高亮，则保留
        if (chapter.highlights.length > 0) {
          return true;
        }

        // 检查后续章节中是否存在子章节（级别更高且可能是其子章节）
        for (let i = index + 1; i < array.length; i++) {
          const nextChapter = array[i];
          // 如果遇到同级或上级章节，停止查找
          if (nextChapter.level <= chapter.level) {
            break;
          }
          // 如果找到下级章节且包含高亮，则保留当前章节
          if (nextChapter.level > chapter.level && nextChapter.highlights.length > 0) {
            return true;
          }
        }

        return false;
      });
    }
  }

  private async dealWithCover(combinedBook: ICombinedBooksAndHighlights, parseCoverHref: string): Promise<void> {
    if (combinedBook.bookCoverUrl) {
      return;
    }
    if (!this.settings.coverSaveLocation) {
      return;
    }
    if (!parseCoverHref) {
      return;
    }
    // 获取绝对路径
    const coverSaveFullPath = this.vaultFileUtils.getFolderSystemAbsPath(this.settings.coverSaveLocation);
    if (coverSaveFullPath) {
      const bookLocalPath = this.getEpubBookLocalPath(combinedBook.bookTitle);
      const coverfileName = await copyCoverImageFromEpub(bookLocalPath, parseCoverHref, coverSaveFullPath, combinedBook.bookTitle,);
      if (coverfileName) {
        combinedBook.bookCoverUrl = `[[${coverfileName}]]`;
        return;
      }
    }
    new Notice(`Error: cover save loaction(${this.settings.coverSaveLocation}) is invalid.`);
    return;
  }

  private getEpubBookLocalPath(bookTitle: string): string {
    return path.join(this.settings.localEpubBooksFolder, `${bookTitle}.epub`);
  }
}
