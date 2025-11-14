import { type App, Notice, PluginSettingTab, Setting } from 'obsidian';
import type IBookHighlightsPlugin from '../main';
import defaultTemplate, { allowedFilenameTemplateVariables, defaultSingleHighlightTemplate } from './template';
import { type IBookHighlightsPluginSettings, IHighlightsSortingCriterion } from './types';

export class AppleBooksHighlightsImportPluginSettings implements IBookHighlightsPluginSettings {
  highlightsFolder = 'ibooks-highlights';
  backup = false;
  importOnStart = false;
  highlightsSortingCriterion = IHighlightsSortingCriterion.CreationDateOldToNew;
  template = defaultTemplate;
  filenameTemplate = `{{{${allowedFilenameTemplateVariables[0]}}}}`;
  everyHighlightOneFileToggle = false;
  singleHighlightTemplate = defaultSingleHighlightTemplate;
  noteCountLimit = -1;
  showEmptyChapterTitleToggle = true;
  localEpubBooksFolder = '';
  coverSaveLocation = '';
  dailyNotesToggle = false;
  dailyNotesDays = 1;
  dailyNotesLocation = 'Daily';
  dailyNotesFormat = 'YYYY-MM-DD';
  insertAfter = '<!-- start of apple books -->';
  insertBefore = '<!-- end of apple books -->';
}

export class IBookHighlightsSettingTab extends PluginSettingTab {
  plugin: IBookHighlightsPlugin;

  constructor(app: App, plugin: IBookHighlightsPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;

    containerEl.empty();

    this.higighlightsFolder();
    this.highlightOnStart();
    // this.backupSetting();
    // this.sortSetting();

    this.noteCountLimit();
    this.localEpubBooksFolder();
    this.showEmptyChapterTitleToggle();
    this.coverSaveLocation();

    // 将今日的高亮添加到今天的日常笔记中
    this.dailyNotes();
    const dailyNotesToggle = this.plugin.settings.dailyNotesToggle;
    if (dailyNotesToggle) {
      this.dailyNotesDays();
      this.dailyNotesFolder();
      this.dailyNoteFormat();
      this.insertAfter();
    }

    // 模板设置
    this.templateSetting();
    this.templateFileNameSetting();
    this.saveEveryHightOneFile();
    const saveEveryHightOneFile = this.plugin.settings.everyHighlightOneFileToggle;
    if (saveEveryHightOneFile) {
      this.templateSingleHighlightSetting();
    }
    this.resetTemplateSetting();

    this.creatorShow();
  }

  private higighlightsFolder(): void {
    const folder = new Setting(this.containerEl)
      .setName('Highlights folder')
      .setDesc('A folder (within the root of your vault) where you want to save imported highlights')
      .setClass('ibooks-highlights-folder');
    folder.addText((text) =>
      text
        .setPlaceholder('Folder to save highlights')
        .setValue(this.plugin.settings.highlightsFolder)
        .onChange(async (value) => {
          if (!value) {
            folder.controlEl.addClass('setting-error');
            return;
          }
          folder.controlEl.removeClass('setting-error');
          this.plugin.settings.highlightsFolder = value;
          await this.plugin.saveSettings();
        }),
    );
  }

  private highlightOnStart(): void {
    new Setting(this.containerEl)
      .setName('Import highlights on start')
      .setDesc('Import all highlights from all your books when Obsidian starts')
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.importOnStart).onChange(async (value) => {
          this.plugin.settings.importOnStart = value;
          await this.plugin.saveSettings();
        });
      });
  }

  private backupSetting(): void {
    new Setting(this.containerEl)
      .setName('Backup highlights')
      .setDesc(
        createFragment((el) => {
          el.appendText('Backup highlights before import.');
          el.createEl('br');
          el.appendText('- Folder template: <highlights-folder>-bk-<timestamp> (For example, ibooks-highlights-bk-1704060001).');
          el.createEl('br');
          el.appendText('- File template: <highlights-file>-bk-<timestamp> (For example, Building a Second Brain-bk-1704060001).');
        }),
      )
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.backup).onChange(async (value) => {
          if (!value) {
            new Notice('Disabling backups imposes a risk of data loss. Please use with caution.', 0);
          }
          this.plugin.settings.backup = value;

          await this.plugin.saveSettings();
        });
      });
  }

  private sortSetting(): void {
    new Setting(this.containerEl)
      .setName('Highlights sorting criterion')
      .setDesc('Sort highlights by a specific criterion. Default: By creation date (from oldest to newest)')
      .setClass('ibooks-highlights-sorting')
      .addDropdown((dropdown) => {
        const options = {
          [IHighlightsSortingCriterion.CreationDateOldToNew]: 'By creation date (from oldest to newest)',
          [IHighlightsSortingCriterion.CreationDateNewToOld]: 'By creation date (from newest to oldest)',
          [IHighlightsSortingCriterion.LastModifiedDateOldToNew]: 'By modification date (from oldest to newest)',
          [IHighlightsSortingCriterion.LastModifiedDateNewToOld]: 'By modification date (from newest to oldest)',
          [IHighlightsSortingCriterion.Book]: 'By location in a book',
        };

        dropdown
          .addOptions(options)
          .setValue(this.plugin.settings.highlightsSortingCriterion)
          .onChange(async (value: IHighlightsSortingCriterion) => {
            this.plugin.settings.highlightsSortingCriterion = value;

            await this.plugin.saveSettings();
          });
      });
  }

  private templateSetting(): void {
    new Setting(this.containerEl)
      .setName('Template')
      .setDesc('Template for highlight files')
      .setClass('ibooks-highlights-template')
      .addTextArea((text) => {
        text
          .setPlaceholder('Template')
          .setValue(this.plugin.settings.template)
          .onChange(async (value) => {
            const valueToSet = value === '' ? defaultTemplate : value;
            this.plugin.settings.template = valueToSet;

            await this.plugin.saveSettings();
          });
        return text;
      });
  }

  private templateFileNameSetting(): void {
    const filenameTemplate = new Setting(this.containerEl)
      .setName('Template for naming highlight files')
      .setDesc(
        createFragment((el) => {
          el.appendText('Template to generate the name of highlight files.');
          el.createEl('br');
          el.appendText('The following template variables are available:');

          const ul = el.createEl('ul');
          for (const variable of allowedFilenameTemplateVariables) {
            ul.createEl('li', {
              text: `{{{${variable}}}}`,
            });
          }
          el.createEl('br');
          // The first variable is the default one
          el.appendText(`Default: {{{${allowedFilenameTemplateVariables[0]}}}}`);
        }),
      )
      .setClass('ibooks-highlights-file-naming-template');

    filenameTemplate.addTextArea((text) => {
      text
        .setPlaceholder('Naming template for highlight files')
        .setValue(this.plugin.settings.filenameTemplate)
        .onChange(async (value) => {
          const valueToSet = value === '' ? '{{{bookTitle}}}' : value;
          this.plugin.settings.filenameTemplate = valueToSet;

          await this.plugin.saveSettings();
        });
      return text;
    });
  }

  private saveEveryHightOneFile(): void {
    new Setting(this.containerEl)
      .setName('是否每个高亮保存一个文件？')
      .setHeading()
      .addToggle((toggle) => {
        return toggle.setValue(this.plugin.settings.everyHighlightOneFileToggle).onChange(async (value) => {
          this.plugin.settings.everyHighlightOneFileToggle = value;
          await this.plugin.saveSettings();
          this.display();
        });
      });
  }

  private templateSingleHighlightSetting(): void {
    new Setting(this.containerEl)
      .setName('Template Single Highlight')
      .setDesc('Template for one highlight file')
      .setClass('ibooks-highlights-template')
      .addTextArea((text) => {
        text
          .setPlaceholder('Template')
          .setValue(this.plugin.settings.singleHighlightTemplate)
          .onChange(async (value) => {
            const valueToSet = value === '' ? defaultSingleHighlightTemplate : value;
            this.plugin.settings.singleHighlightTemplate = valueToSet;

            await this.plugin.saveSettings();
          });
        return text;
      });
  }

  private resetTemplateSetting(): void {
    new Setting(this.containerEl)
      .setName('Reset template')
      .setDesc('Reset template to default')
      .addButton((button) => {
        button.setButtonText('Reset template').onClick(async () => {
          this.plugin.settings.template = defaultTemplate;
          this.plugin.settings.singleHighlightTemplate = defaultSingleHighlightTemplate;

          await this.plugin.saveSettings();
          this.display();
        });
      });
  }

  private creatorShow(): void {
    this.containerEl.createEl('hr');
    this.containerEl
      .createEl('small', {
        text: 'Created by ',
        cls: 'credits',
      })
      .createEl('a', {
        text: 'aisahpA',
        href: 'https://github.com/aisahpA',
      });
  }

  private noteCountLimit() {
    new Setting(this.containerEl)
      .setName('笔记划线数量最小值')
      .setDesc('划线数量小于该值的笔记将不会被同步')
      .addDropdown((dropdown) => {
        dropdown
          .addOptions({
            '-1': '无限制',
            '3': '3条',
            '5': '5条',
            '10': '10条',
            '15': '15条',
            '30': '30条',
          })
          .setValue(this.plugin.settings.noteCountLimit.toString())
          .onChange(async (value) => {
            this.plugin.settings.noteCountLimit = +value;
            await this.plugin.saveSettings();
          });
      });
  }

  private localEpubBooksFolder(): void {
    const folder = new Setting(this.containerEl)
      .setName('本地 Epub 电子书文件夹')
      .setDesc('本地拷贝的 Epub 格式的电子书存放的文件夹，使用绝对路径，用于获取图书的目录');
    folder.addText((text) =>
      text
        .setPlaceholder('Folder to local Epub books')
        .setValue(this.plugin.settings.localEpubBooksFolder)
        .onChange(async (value) => {
          if (!value) {
            folder.controlEl.addClass('setting-error');
            return;
          }
          folder.controlEl.removeClass('setting-error');
          this.plugin.settings.localEpubBooksFolder = value;
          await this.plugin.saveSettings();
        }),
    );
  }

  private showEmptyChapterTitleToggle(): void {
    new Setting(this.containerEl)
      .setName('展示空白章节标题？')
      .setDesc('如果启用，则章节内没有划线也将展示章节标题')
      .setHeading()
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.showEmptyChapterTitleToggle).onChange(async (value) => {
          this.plugin.settings.showEmptyChapterTitleToggle = value;
          await this.plugin.saveSettings();
        });
      });
  }

  private coverSaveLocation(): void {
    const folder = new Setting(this.containerEl)
      .setName('封面图片保存位置')
      .setDesc('A folder (within the root of your vault) where you want to save cover images')
      .setClass('ibooks-highlights-folder');
    folder.addText((text) =>
      text
        .setPlaceholder('Folder to save cover images')
        .setValue(this.plugin.settings.coverSaveLocation)
        .onChange(async (value) => {
          if (!value) {
            folder.controlEl.addClass('setting-error');
            return;
          }
          folder.controlEl.removeClass('setting-error');
          this.plugin.settings.coverSaveLocation = value;
          await this.plugin.saveSettings();
        }),
    );
  }

  private dailyNotes(): void {
    new Setting(this.containerEl)
      .setName('是否保存笔记到 DailyNotes？')
      .setHeading()
      .addToggle((toggle) => {
        return toggle.setValue(this.plugin.settings.dailyNotesToggle).onChange(async (value) => {
          this.plugin.settings.dailyNotesToggle = value;
          await this.plugin.saveSettings();
          this.display();
        });
      });
  }

  private dailyNotesDays() {
    new Setting(this.containerEl)
      .setName('保存最近几天的笔记到日记中')
      .setDesc('笔记保存到日记中时，保存最近几天的笔记')
      .addDropdown((dropdown) => {
        dropdown
          .addOptions({
            '1': '只是今天',
            '3': '最近 3 天',
            '5': '最近 5 天',
          })
          .setValue(this.plugin.settings.dailyNotesDays.toString())
          .onChange(async (value) => {
            this.plugin.settings.dailyNotesDays = +value;
            await this.plugin.saveSettings();
          });
      });
  }

  private dailyNotesFolder(): void {
    new Setting(this.containerEl)
      .setName('Daily Notes文件夹')
      .setDesc('日常笔记保存的目录')
      .addText((text) =>
        text
          .setPlaceholder('Daily Notes 文件夹')
          .setValue(this.plugin.settings.dailyNotesLocation)
          .onChange(async (value) => {
            this.plugin.settings.dailyNotesLocation = value;
            await this.plugin.saveSettings();
          }),
      );
  }

  private dailyNoteFormat(): void {
    new Setting(this.containerEl)
      .setName('Daily Notes Format')
      .setDesc(
        '请填写 Daily Notes 文件名格式，支持官方 Daily Notes 插件的格式，比如：YYYY-MM-DD \
				 和 Periodic Notes 的嵌套格式，比如 YYYY/[W]ww/YYYY-MM-DD',
      )
      .addText((input) => {
        input.setValue(this.plugin.settings.dailyNotesFormat).onChange(async (value: string) => {
          this.plugin.settings.dailyNotesFormat = value;
          await this.plugin.saveSettings();
        });
      });
  }

  private insertAfter(): void {
    const setting = new Setting(this.containerEl)
      .setName('在特定区间之内插入')
      .setDesc(
        '请填写 Daily Notes 中希望读书笔记插入的区间，使用前记得修改 Daily Notes 模板🫡, 💥注意: 区间之内的内容会被覆盖，请不要在区间内修改内容，',
      );

    // 添加第一个文本输入框
    setting.addText((input) => {
      input.setValue(this.plugin.settings.insertAfter).onChange(async (value: string) => {
        this.plugin.settings.insertAfter = value;
        await this.plugin.saveSettings();
      });
    });

    // 添加"至"文本标签
    setting.infoEl.createEl('span', {
      text: '至',
      attr: {
        style: 'margin: 0 10px; color: var(--text-muted);',
      },
    });

    // 添加第二个文本输入框
    setting.addText((input) => {
      input.setValue(this.plugin.settings.insertBefore).onChange(async (value: string) => {
        this.plugin.settings.insertBefore = value;
        await this.plugin.saveSettings();
      });
    });
  }
}
