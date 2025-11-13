import type { App, TFile, Vault } from 'obsidian';
import { Notice } from 'obsidian';
import path from 'path';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';
import type { ICombinedBooksAndHighlights } from '../types';

export default class SaveDailyNotes {
  private app: App;
  private vault: Vault;
  private settings: AppleBooksHighlightsImportPluginSettings;

  constructor(app: App, settings: AppleBooksHighlightsImportPluginSettings) {
    this.app = app;
    this.vault = this.app.vault;
    this.settings = settings;
  }

  async saveDailyNotes(highlights: ICombinedBooksAndHighlights[]): Promise<void> {
    if (!this.settings.dailyNotesToggle) {
      return;
    }

    for (let i = 0; i < this.settings.dailyNotesDays; i++) {
      const day = window.moment().subtract(i, 'days');
      await this.saveDailyNotesForSpecifiedDay(highlights, day);
    }
  }

  private async saveDailyNotesForSpecifiedDay(highlights: ICombinedBooksAndHighlights[], day: moment.Moment): Promise<void> {
    const dayFileName = day.format(this.settings.dailyNotesFormat);
    const dailyNoteFile = this.getDailyNoteFile(dayFileName);
    if (!dailyNoteFile) {
      console.warn(`Daily note for ${dayFileName} does not exist. Please create it first.`);
      return;
    }

    const dailyNoteContent = this.buildDailyNoteContent(highlights, day);
    if (dailyNoteContent.length === 0) {
      return;
    }

    const existFileContent = await this.vault.cachedRead(dailyNoteFile);
    const freshContext = await this.insertAfter(existFileContent, dailyNoteContent);
    this.vault.modify(dailyNoteFile, freshContext);
  }

  private getDailyNoteFile(dayfileName: string): TFile {
    const dailyNotePath = path.join(this.settings.dailyNotesLocation, `${dayfileName}.md`);
    const dailyNoteFile = this.vault.getFileByPath(dailyNotePath) as TFile;
    return dailyNoteFile;
  }

  private buildDailyNoteContent(highlights: ICombinedBooksAndHighlights[], day: moment.Moment): string {
    let dailyNoteContent = '';
    const dayStr = day.format('YYYYMMDD');

    for (const combinedHighlight of highlights) {
      const dayHighlights = combinedHighlight.annotations
        .filter((a) => a.id.slice(0, 8) === dayStr)
        .sort((a, b) => a.highlightCreationDate - b.highlightCreationDate);

      if (dayHighlights.length === 0) {
        continue;
      }

      const filename = combinedHighlight.bookFileName;

      dailyNoteContent += `### ${filename}\n\n ${dayHighlights.map((a) => `![[${filename}#^${a.id}]]\n`).join('\n')}\n`;
    }

    return dailyNoteContent;
  }

  private insertAfter(fileContent: string, formatted: string): string {
    const targetString: string = this.settings.insertAfter;
    const targetRegex = new RegExp(`s*${targetString}s*`);
    const fileContentLines: string[] = this.getLinesInString(fileContent);
    const targetPosition = fileContentLines.findIndex((line) => targetRegex.test(line));
    const targetNotFound = targetPosition === -1;
    if (targetNotFound) {
      new Notice(`没有在Daily Note中找到区间开始：${targetString}！请检查Daily Notes设置`);
      throw new Error(`cannot find ${targetString}`);
    }
    return this.insertTextAfterPosition(formatted, fileContent, targetPosition);
  }

  private insertTextAfterPosition(text: string, body: string, pos: number): string {
    const splitContent = body.split('\n');
    const pre = splitContent.slice(0, pos + 1).join('\n');
    const remainContent = splitContent.slice(pos + 1);
    const insertBefore = this.settings.insertBefore;
    const endPostion = remainContent.findIndex((line) => new RegExp(`s*${insertBefore}s*`).test(line));
    const targetNotFound = endPostion === -1;
    if (targetNotFound) {
      new Notice(`没有在Daily Note中找到区间结束：${insertBefore}！请检查Daily Notes设置`);
      throw new Error(`cannot find ${insertBefore}`);
    }

    const post = remainContent.slice(endPostion - 1).join('\n');
    return `${pre}\n${text}\n${post}`;
  }

  private getLinesInString = (input: string) => {
    const lines: string[] = [];
    let tempString = input;

    while (tempString.contains('\n')) {
      const lineEndIndex = tempString.indexOf('\n');
      lines.push(tempString.slice(0, lineEndIndex));
      tempString = tempString.slice(lineEndIndex + 1);
    }

    lines.push(tempString);

    return lines;
  };
}
