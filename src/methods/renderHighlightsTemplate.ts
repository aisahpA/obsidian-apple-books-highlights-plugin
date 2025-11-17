import * as Handlebars from 'handlebars';
import type { ICombinedBooksAndHighlights, IHighlight } from '../types';
import '../utils/helpers';

// 创建获取编译模板的函数
const getCompiledTemplate = (() => {
  const cache = new Map<string, Handlebars.TemplateDelegate<any>>();

  return (templateString: string): Handlebars.TemplateDelegate<any> => {
    if (!cache.has(templateString)) {
      const compiled = Handlebars.compile(templateString);
      cache.set(templateString, compiled);
    }
    return cache.get(templateString)!;
  };
})();

export const renderFileNameTemplate = async (highlight: ICombinedBooksAndHighlights, template: string) => {
  const compiledTemplate = getCompiledTemplate(template);
  return compiledTemplate(highlight);
}

export const renderHighlightsTemplate = async (highlight: ICombinedBooksAndHighlights, template: string) => {
  const compiledTemplate = getCompiledTemplate(template);
  return compiledTemplate(highlight);
}

export const renderSingleHighlightTemplate = async (highlight: IHighlight, bookId: string, bookTitle: string, template: string) => {
  const compiledTemplate = getCompiledTemplate(template);
  const context = {
    ...highlight,
    bookId,
    bookTitle,
  };
  return compiledTemplate(context);
}
