const defaultTemplate = `---
bookId: {{{bookId}}}
bookName: {{{bookTitle}}}
author: "{{{bookAuthor}}}"
genre: {{{bookGenre}}}
bookLastAnnotionModifyDate: {{bookLastAnnotionModifyDate}}
lastMarkDate: {{dateFormat bookLastAnnotionModifyDate "YYYY-MM-DD HH:mm:ss"}}
finishedDate: {{dateFormat bookFinishedDate "YYYY-MM-DD"}}
noteCount: {{annotations.length}}
appleBooksLink: ibooks://assetid/{{bookId}}
cover: "{{{bookCoverUrl}}}"
tags:
  - books/apple
---
{{#each chapterAnnotations}}

{{#if (eq level 1)}}##{{else if (eq level 2)}}###{{else if (eq level 3)}}####{{/if}} {{{chapter}}}
{{#each highlights}}

> [!quote] {{id}}
{{#if contextualText}}> {{{contextualText}}}{{else}}> {{{highlight}}}{{/if}}  ^{{id}}
{{#if note}}

> {{{note}}}
{{/if}}
{{/each}}
{{/each}}
`;

export const allowedFilenameTemplateVariables = [
  // The first variable is the default one
  'bookTitle',
  'bookId',
  'bookAuthor',
  'bookGenre',
  'bookLanguage',
];

export const defaultSingleHighlightTemplate = `---
created: {{dateFormat highlightCreationDate "YYYY-MM-DD"}}
modified: {{dateFormat highlightModificationDate "YYYY-MM-DD"}}
bookId: {{{bookId}}}
bookName: {{{bookTitle}}}
chapter: {{{chapter}}}
highlightModificationDate: {{highlightModificationDate}}
appleBooksLink: {{#if highlightLocation}}ibooks://assetid/{{bookId}}#{{highlightLocation}}{{/if}}
tags: 
  - highlight
---
{{#if contextualText}}{{{contextualText}}}{{else}}{{{highlight}}}{{/if}}
{{#if note}}

> {{{note}}}
{{/if}}
`;

export default defaultTemplate;
