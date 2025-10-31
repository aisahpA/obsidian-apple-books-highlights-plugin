import type { IBook, IBookAnnotation, ICombinedBooksAndHighlights } from '../types';
import { preserveNewlineIndentation, removeTrailingSpaces, calculateAnnotionId } from '../utils';
import { getAnnotations } from './getAnnotations';
import { getBooks } from './getBooks';

export const aggregateBookAndHighlightDetails = async (bookIdAndLastAnnotionDateMap?: Map<string, number>): Promise<ICombinedBooksAndHighlights[]> => {
  const books = await getBooks();
  const annotations = await getAnnotations();

  const resultingHighlights: ICombinedBooksAndHighlights[] = books.reduce((highlights: ICombinedBooksAndHighlights[], book: IBook) => {
    const bookRelatedAnnotations: IBookAnnotation[] = annotations.filter(
      (annotation: IBookAnnotation) => annotation.ZANNOTATIONASSETID === book.ZASSETID,
    );

    if (bookRelatedAnnotations.length > 0) {

      // 获取最后的标记时间
      const bookLastAnnotationDate = Math.max(...bookRelatedAnnotations.map((annotation) => annotation.ZANNOTATIONMODIFICATIONDATE));

      if (bookIdAndLastAnnotionDateMap && bookIdAndLastAnnotionDateMap.has(book.ZASSETID)) {
        const existingLastAnnotationDate = bookIdAndLastAnnotionDateMap.get(book.ZASSETID) as number;
        if (bookLastAnnotationDate <= existingLastAnnotationDate) {
          // 如果数据库中的最后标记时间不晚于 Obsidian 中的时间，则跳过该书籍
          return highlights;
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
        bookCoverUrl: book.ZCOVERURL,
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
