import { annotationsRequest, jsonRequest } from '../db';
import { HIGHLIGHTS_DB_PATH, HIGHLIGHTS_LIBRARY_COLUMNS, HIGHLIGHTS_LIBRARY_NAME } from '../db/constants';
import type { IBookAnnotation } from '../types';

export const getAnnotations = async (): Promise<IBookAnnotation[]> => {
  const annotationDetails = (await annotationsRequest(
    HIGHLIGHTS_DB_PATH,
    `SELECT ${HIGHLIGHTS_LIBRARY_COLUMNS.join(', ')} FROM ${HIGHLIGHTS_LIBRARY_NAME} WHERE ZANNOTATIONDELETED IS 0 AND ZANNOTATIONSELECTEDTEXT IS NOT NULL`,
  )) as IBookAnnotation[];

  return annotationDetails;
};

export const getBookIdAndLastAnnotionModifyDateMap = async (bookId?: string): Promise<Map<string, number>> => {
  const map = new Map<string, number>();
  const result = (await jsonRequest(
    HIGHLIGHTS_DB_PATH,
    `SELECT 
      ZANNOTATIONASSETID AS bookId, 
      Max(ZANNOTATIONMODIFICATIONDATE) AS lastModifyDate 
    FROM ${HIGHLIGHTS_LIBRARY_NAME} 
    WHERE 
      ZANNOTATIONDELETED IS 0 
      AND ZANNOTATIONSELECTEDTEXT IS NOT NULL
    ${bookId ? `AND ZANNOTATIONASSETID = '${bookId}'` : 'GROUP BY ZANNOTATIONASSETID'}`,
  ));
  if (!result) {
    return map;
  }
  JSON.parse(result).forEach((item: any) => {
    map.set(item.bookId, item.lastModifyDate);
  });
  return map;
};

export const getAnnotationsForOneBook = async (bookId: string): Promise<IBookAnnotation[]> => {
  const annotationDetails = (await annotationsRequest(
    HIGHLIGHTS_DB_PATH,
    `SELECT ${HIGHLIGHTS_LIBRARY_COLUMNS.join(', ')} FROM ${HIGHLIGHTS_LIBRARY_NAME} WHERE ZANNOTATIONDELETED IS 0 AND ZANNOTATIONSELECTEDTEXT IS NOT NULL AND ZANNOTATIONASSETID = '${bookId}'`,
  )) as IBookAnnotation[];

  return annotationDetails;
};
