import { type App, Notice } from 'obsidian';
import path from 'path';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';
import type { IBook, IBookAnnotation, ICombinedBooksAndHighlights, IHighlight, ISuggestBook } from '../types';
import { calculateAppleDate, preserveNewlineIndentation, removeTrailingSpaces } from '../utils';
import { copyCoverImageFromEpub, parseEpub } from '../utils/epubParse';
import { getAnnotationsForOneBook } from './getAnnotations';
import { getBooks, getOneBook } from './getBooks';
import { renderHighlightsTemplate } from './renderHighlightsTemplate';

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
    const results: ICombinedBooksAndHighlights[] = [];

    // 分批处理
    for (let i = 0; i < books.length; i += this.threadNum) {
      const batch = books.slice(i, i + this.threadNum);
      const batchResults = await Promise.all(batch.map((book) => this.aggregateOneByIBook(book)));
      results.push(...batchResults.filter((result) => result !== null) as ICombinedBooksAndHighlights[]);
    }
    return results;
  }

  async aggregateOneBook(bookId: string): Promise<ICombinedBooksAndHighlights | null> {
    const book = await getOneBook(bookId);
    return await this.aggregateOneByIBook(book);
  }

  private async aggregateOneByIBook(book: IBook): Promise<ICombinedBooksAndHighlights | null> {
    const combinedBook = this.assembleCombinedBookBase(book);

    // 生成书籍文件名
    const bookFileName = await renderHighlightsTemplate(combinedBook, this.settings.filenameTemplate);
    combinedBook.bookFileName = bookFileName;

    // 获取已导入书籍信息
    const vaultBookInfo = this.vaultFileUtils.getOneBookInfoFromVault(bookFileName);

    // 如果数据库中的最后打开时间与 vault 中存储的相同，则跳过该书籍的导入
    if (vaultBookInfo?.bookLastOpenedDate && vaultBookInfo.bookLastOpenedDate === combinedBook.bookLastOpenedDate) {
      return null;
    }

    const annotations = await getAnnotationsForOneBook(combinedBook.bookId);
    if (annotations.length === 0) {
      return null;
    }

    if (this.settings.noteCountLimit !== -1 && annotations.length <= this.settings.noteCountLimit) {
      return null;
    }

    // 如果数据库中的笔记数量与 vault 中存储的相同，则跳过该书籍的导入
    if (vaultBookInfo?.noteCount && vaultBookInfo.noteCount === annotations.length) {
      return null;
    }

    // 如果 vault 中的封面 URL 存在，则使用它
    if (vaultBookInfo?.bookCoverUrl) {
      combinedBook.bookCoverUrl = vaultBookInfo.bookCoverUrl;
    }

    // 组装标注
    combinedBook.annotations = this.assembleHighlights(annotations);

    // 组装章节标注
    await this.assembleChapterHighlights(combinedBook);

    return combinedBook;
  }

  private assembleCombinedBookBase(book: IBook): ICombinedBooksAndHighlights {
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

  private async assembleChapterHighlights(combinedBook: ICombinedBooksAndHighlights) {
    // 解析 EPUB 图书
    const bookLocalPath = path.join(this.settings.localEpubBooksFolder, `${combinedBook.bookTitle}.epub`);
    let parseResult;
    try {
      parseResult = await parseEpub(bookLocalPath, combinedBook.annotations);
    } catch (error) {
      new Notice(`Error parsing EPUB: ${error.message}`);
      console.error(error);
      return;
    }
    // 目录
    combinedBook.chapterAnnotations = parseResult.toc.map((chapter) => {
      return {
        chapter: chapter.title,
        level: chapter.level,
        highlights: chapter.highlights || [],
      };
    });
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
    combinedBook.bookCoverUrl = await this.dealWithCover(combinedBook.bookCoverUrl,
      parseResult.meta.coverHref, bookLocalPath, combinedBook.bookTitle);
  }

  private async dealWithCover(beforeCover: string, parseCoverHref: string, bookLocalPath: string, bookTitle: string): Promise<string> {
    if (beforeCover) {
      return beforeCover;
    }
    if (!this.settings.coverSaveLocation) {
      return '';
    }
    if (!parseCoverHref) {
      return '';
    }
    // 获取绝对路径
    const coverSaveFullPath = this.vaultFileUtils.getFolderSystemAbsPath(this.settings.coverSaveLocation);
    if (coverSaveFullPath) {
      const coverfileName = await copyCoverImageFromEpub(bookLocalPath, parseCoverHref, coverSaveFullPath, bookTitle,);
      if (coverfileName) {
        return `[[${coverfileName}]]`;
      }
    }
    new Notice(`Error: cover save loaction(${this.settings.coverSaveLocation}) is invalid.`);
    return '';
  }
}
