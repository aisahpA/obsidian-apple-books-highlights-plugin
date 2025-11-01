import type { IBook, IBookAnnotation, ICombinedBooksAndHighlights, ImportedBookInfo } from '../types';
import { preserveNewlineIndentation, removeTrailingSpaces, calculateAnnotionId } from '../utils';
import { getAnnotations } from './getAnnotations';
import { getBooks } from './getBooks';

export const aggregateBookAndHighlightDetails = async (importedBookInfos?: ImportedBookInfo[]): Promise<ICombinedBooksAndHighlights[]> => {
  const books = await getBooks();
  const annotations = await getAnnotations();

  const resultingHighlights: ICombinedBooksAndHighlights[] = books.reduce((highlights: ICombinedBooksAndHighlights[], book: IBook) => {
    const bookRelatedAnnotations: IBookAnnotation[] = annotations.filter(
      (annotation: IBookAnnotation) => annotation.ZANNOTATIONASSETID === book.ZASSETID,
    );

    if (bookRelatedAnnotations.length > 0) {

      let bookCoverUrl = book.ZCOVERURL;
      // 获取最后的标记时间
      const bookLastAnnotationDate = Math.max(...bookRelatedAnnotations.map((annotation) => annotation.ZANNOTATIONMODIFICATIONDATE));

      if (importedBookInfos) {
        const bookInfo = importedBookInfos.find((info) => info.bookId === book.ZASSETID);
        if (bookInfo) {
          // 如果数据库中的最后标记时间与 vault 中存储的相同，则跳过该书籍的导入
          if (bookInfo.bookLastAnnotationDate && bookLastAnnotationDate == bookInfo.bookLastAnnotationDate) {
            return highlights;
          }
          // 如果数据库中的封面 URL 存在，则使用它
          if (bookInfo.bookCoverUrl) {
            bookCoverUrl = bookInfo.bookCoverUrl;
          }
        }
      }

      // Obsidian forbids adding certain characters to the title of a note, so they must be replaced with a dash (-)
      // | # ^ [] \ / :
      // after the replacement, two or more spaces are replaced with a single one
      const normalizedBookTitle = book.ZTITLE.replace(/[|#^[\]\\/:]+/g, ' -').replace(/\s{2,}/g, ' ');

      highlights.push({
        bookTitle: normalizedBookTitle,
        bookId: book.ZASSETID,
        bookAuthor: book.ZAUTHOR,
        bookGenre: book.ZGENRE,
        bookLanguage: book.ZLANGUAGE,
        bookLastOpenedDate: book.ZLASTOPENDATE,
        bookFinishedDate: book.ZDATEFINISHED,
        bookCoverUrl: bookCoverUrl,
        bookLastAnnotationDate: bookLastAnnotationDate,
        annotations: bookRelatedAnnotations.map((annotation) => {
          const textForContext = annotation.ZANNOTATIONREPRESENTATIVETEXT;
          const userNote = annotation.ZANNOTATIONNOTE;

          return {
            id: calculateAnnotionId(annotation.ZANNOTATIONCREATIONDATE),
            chapter: annotation.ZFUTUREPROOFING5,
            contextualText: removeTrailingSpaces(preserveNewlineIndentation(textForContext)),
            highlight: preserveNewlineIndentation(annotation.ZANNOTATIONSELECTEDTEXT),
            note: userNote ? preserveNewlineIndentation(userNote) : userNote,
            highlightLocation: annotation.ZANNOTATIONLOCATION,
            highlightStyle: annotation.ZANNOTATIONSTYLE,
            highlightCreationDate: annotation.ZANNOTATIONCREATIONDATE,
            highlightModificationDate: annotation.ZANNOTATIONMODIFICATIONDATE,
          };
        }),
      });
    }

    return highlights;
  }, []);

  return resultingHighlights;
};
