const defaultTemplate = `---
title: "{{{bookTitle}}}"
author: "{{{bookAuthor}}}"
genre: {{{bookGenre}}}
bookId: {{{bookId}}}
note_count: {{annotations.length}}
book_last_opened_date: {{bookLastOpenedDate}}
book_last_read_date: {{dateFormat bookLastOpenedDate "YYYY-MM-DD"}}
book_finished_date: {{dateFormat bookFinishedDate "YYYY-MM-DD"}}
apple_books_link: ibooks://assetid/{{bookId}}
cover: "{{{bookCoverUrl}}}"
tags:
  - books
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
bookId: {{{bookId}}}
bookTitle: {{{bookTitle}}}
chapter: {{{chapter}}}
created: {{dateFormat highlightCreationDate "YYYY-MM-DD"}}
highlight_modification_date: {{highlightModificationDate}}
apple_books_link: {{#if highlightLocation}}ibooks://assetid/{{bookId}}#{{highlightLocation}}{{/if}}
tags: 
  - highlight
---
{{#if contextualText}}{{{contextualText}}}{{else}}{{{highlight}}}{{/if}}
{{#if note}}

> {{{note}}}
{{/if}}
`;

export default defaultTemplate;
