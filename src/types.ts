import type { Template } from 'handlebars';

export interface IBook {
  ZASSETID: string;
  ZTITLE: string;
  ZAUTHOR: string;
  ZGENRE: string;
  ZLANGUAGE: string;
  ZLASTOPENDATE: number;
  ZDATEFINISHED: number | null;
  ZCOVERURL: string;
  ZPATH: string;
}

export interface IBookAnnotation {
  ZANNOTATIONASSETID: string;
  ZFUTUREPROOFING5: string;
  ZANNOTATIONREPRESENTATIVETEXT: string;
  ZANNOTATIONSELECTEDTEXT: string;
  ZANNOTATIONLOCATION: string;
  ZANNOTATIONNOTE: string | null;
  ZANNOTATIONCREATIONDATE: number;
  ZANNOTATIONMODIFICATIONDATE: number;
  ZANNOTATIONSTYLE: 0 | 1 | 2 | 3 | 4 | 5;
}

export interface IHighlight {
  id: string; // 使用 ZANNOTATIONCREATIONDATE 生成的唯一 ID，格式为 YYYYMMDDHHmmss
  chapter: string;
  contextualText: string;
  highlight: string;
  highlightLocation: string;
  note: string | null;
  highlightStyle: IBookAnnotation['ZANNOTATIONSTYLE'];
  highlightCreationDate: number;
  highlightModificationDate: number;
}

export interface IChapterHighlight {
  chapter: string;
  level: number;
  highlights: IHighlight[];
}

export interface ICombinedBooksAndHighlights {
  bookTitle: string;
  bookId: string;
  bookAuthor: string;
  bookGenre: string;
  bookLanguage: string;
  bookLastOpenedDate: number;
  bookFinishedDate: number | null;
  bookCoverUrl: string;
  annotations: IHighlight[];
  chapterAnnotations: IChapterHighlight[];
  bookLastAnnotionModifyDate: number;
  bookFileName: string;
}

export enum IHighlightsSortingCriterion {
  CreationDateOldToNew = 'creationDateOldToNew',
  CreationDateNewToOld = 'creationDateNewToOld',
  LastModifiedDateOldToNew = 'lastModifiedDateOldToNew',
  LastModifiedDateNewToOld = 'lastModifiedDateNewToOld',
  Book = 'book',
}

export interface IBookHighlightsPluginSettings {
  highlightsFolder: string;
  backup: boolean;
  importOnStart: boolean;
  highlightsSortingCriterion: IHighlightsSortingCriterion;
  template: Template;
}

export interface IVaultBookInfo {
  bookId: string;
  bookLastAnnotionModifyDate: number;
  cover: string;
};

export interface ISuggestBook {
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
}
