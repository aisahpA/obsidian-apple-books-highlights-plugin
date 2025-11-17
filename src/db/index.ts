import { spawn } from 'child_process';
import type { IBook, IBookAnnotation } from '../types';

export const dbRequest = async (dbPath: string, sqlQuery: string): Promise<IBook[]> => {
  let result = await jsonRequest(dbPath, sqlQuery);
  return result ? JSON.parse(result) : [];
}

export const annotationsRequest = async (dbPath: string, sqlQuery: string): Promise<IBookAnnotation[]> => {
  let result = await jsonRequest(dbPath, sqlQuery);
  return result ? JSON.parse(result) : [];
}

export const jsonRequest = async (dbPath: string, sqlQuery: string): Promise<string> => {
  const dbQueryResult = spawn('sqlite3', [dbPath, sqlQuery, '-json']);

  let result = '';
  for await (const chunk of dbQueryResult.stdout) {
    result += chunk;
  }
  return result;
}
