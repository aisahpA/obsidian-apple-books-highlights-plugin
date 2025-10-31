import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import Handlebars from 'handlebars';

// TODO: Consider simplifying calculations inside the function and adding unit tests for it.
// Remove ignore comment when done.
export const calculateAppleDate = (date: number) => {
  dayjs.extend(utc);
  dayjs.extend(timezone);

  const timeZone = dayjs.tz.guess();

  const APPLE_EPOCH_START = new Date('2001-01-01').getTime();
  // biome-ignore lint/style/noMagicNumbers: Temporarily ignore hardcoded numbers until refactored.
  const dateInMilliseconds = date * 1000;
  const calculatedDate = dayjs(APPLE_EPOCH_START)
    .add(dateInMilliseconds, 'ms')
    .tz(timeZone || 'UTC');

  return calculatedDate;
};

export const calculateAnnotionId = (date: number): string => {
  const calculatedDate = calculateAppleDate(date);
  const formattedDate = calculatedDate.format("YYYYMMDDHHmmss");

  return formattedDate;
};

(() => {
  Handlebars.registerHelper('eq', function (a, b) {
    if (a == b) {
      return this;
    }
  });

  // TODO: Consider using out-of-the-box date validation via https://day.js.org/docs/en/parse/is-valid
  Handlebars.registerHelper('dateFormat', (date, format) => {
    if (!date) return '';
    const calculatedDate = calculateAppleDate(date);
    const formattedDate = calculatedDate.format(format);

    return formattedDate;
  });

  // 2025-10-30 判断章节是否变化的辅助函数
  Handlebars.registerHelper('hasChapterChanged', function (annotations, index, options) {
    if (index === 0) return options.fn(this);

    const currentChapter = annotations[index].chapter;
    const previousChapter = annotations[index - 1].chapter;

    if (currentChapter !== previousChapter) {
      return options.fn(this);
    }
    return options.inverse(this);
  });

})();
