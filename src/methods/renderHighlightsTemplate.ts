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

export const renderHighlightsTemplate = async (highlight: ICombinedBooksAndHighlights, template: string) => {
  const compiledTemplate = getCompiledTemplate(template);
  const renderedTemplate = compiledTemplate(highlight);

  return renderedTemplate;
}

export const renderSingleHighlightTemplate = async (highlight: IHighlight, params: any, template: string) => {
  const compiledTemplate = getCompiledTemplate(template);
  const context = {
    ...highlight,
    ...params,
  };
  const renderedTemplate = compiledTemplate(context);

  return renderedTemplate;
}
