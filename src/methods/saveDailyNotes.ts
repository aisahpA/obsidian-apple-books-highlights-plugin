import { Notice } from 'obsidian';
import type { App, TFile, Vault } from 'obsidian';
import path from 'path';
import type { AppleBooksHighlightsImportPluginSettings } from '../settings';
import type { ICombinedBooksAndHighlights } from '../types';
import { renderHighlightsTemplate } from './renderHighlightsTemplate';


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

    const dailyNoteFile = this.getDailyNoteFile();
    if (!dailyNoteFile) {
      new Notice(`Daily note for today does not exist. Please create it first.`);
      return;
    }

    const dailyNoteContent = await this.buildDailyNoteContent(highlights);
    if (dailyNoteContent.length == 0) {
      return;
    }

    const existFileContent = await this.vault.cachedRead(dailyNoteFile);
    const freshContext = await this.insertAfter(existFileContent, dailyNoteContent);
    this.vault.modify(dailyNoteFile, freshContext);
  }

  private getDailyNoteFile(): TFile {
    const today = window.moment().format(this.settings.dailyNotesFormat);
    const dailyNotePath = path.join(this.settings.dailyNotesLocation, `${today}.md`);
    const dailyNoteFile = this.vault.getFileByPath(dailyNotePath) as TFile;
    return dailyNoteFile;
  }

  private async buildDailyNoteContent(highlights: ICombinedBooksAndHighlights[]): Promise<string> {
    let dailyNoteContent = '';
    const today = window.moment().format('YYYYMMDD');

    for (const combinedHighlight of highlights) {
      const todayHighlights = combinedHighlight.annotations
        .filter((a) => a.id.slice(0, 8) == today)
        .sort((a, b) => a.highlightCreationDate - b.highlightCreationDate);

      if (todayHighlights.length === 0) {
        continue;
      }

      const filename = await renderHighlightsTemplate(combinedHighlight, this.settings.filenameTemplate);

      dailyNoteContent += "### " + filename + "\n\n" +
        todayHighlights.map((a) => `![[${filename}#^${a.id}]]\n`).join('\n') + '\n\n';
    }

    return dailyNoteContent;
  }

  private async insertAfter(fileContent: string, formatted: string): Promise<string> {
    const targetString: string = this.settings.insertAfter;
    const targetRegex = new RegExp(`s*${targetString}s*`);
    const fileContentLines: string[] = this.getLinesInString(fileContent);
    const targetPosition = fileContentLines.findIndex((line) => targetRegex.test(line));
    const targetNotFound = targetPosition === -1;
    if (targetNotFound) {
      new Notice(`没有在Daily Note中找到区间开始：${targetString}！请检查Daily Notes设置`);
      throw new Error('cannot find ' + targetString);
    }
    return this.insertTextAfterPosition(formatted, fileContent, targetPosition);
  }

  private insertTextAfterPosition(text: string, body: string, pos: number): string {
    const splitContent = body.split('\n');
    const pre = splitContent.slice(0, pos + 1).join('\n');
    const remainContent = splitContent.slice(pos + 1);
    const insertBefore = this.settings.insertBefore;
    const endPostion = remainContent.findIndex((line) =>
      new RegExp(`s*${insertBefore}s*`).test(line)
    );
    const targetNotFound = endPostion === -1;
    if (targetNotFound) {
      new Notice(`没有在Daily Note中找到区间结束：${insertBefore}！请检查Daily Notes设置`);
      throw new Error('cannot find ' + insertBefore);
    }

    const post = remainContent.slice(endPostion - 1).join('\n');
    return `${pre}\n${text}\n${post}`;
  }

  getLinesInString = (input: string) => {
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
