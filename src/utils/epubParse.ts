import { DOMParser as dom } from '@xmldom/xmldom';
import * as fs from 'fs';
import JSZip from 'jszip';
import * as path from 'path';
import type { IHighlight } from 'src/types';

export interface EpubParseResult {
  meta: EpubMeta;
  toc: TocItem[];
}

interface EpubMeta {
  title: string;
  creator: string;
  publisher: string;
  date: string;
  language: string;
  description: string;
  isbn: string;
  coverHref: string; // 相对 epub 根路径，可空
}

interface TocItem {
  title: string;
  href: string;      // 原始 href（可能含 #锚点）
  src: string;       // 裸 html 文件（去掉 #锚点）
  order: number;     // 在 spine 中的索引
  level: number;     // 目录层级，从 1 开始
  highlights?: IHighlight[]; // 挂载的高亮列表
}

interface Opf {
  manifest: Map<string, { href: string; mediaType: string }>; // id -> {href, mediaType}
  spine: string[]; // 线性阅读顺序，存放的是 manifest.id
}

/**
 * 解析本地 EPUB 文件，并把高亮挂到目录节点上
 *
 * @param epubPath EPUB 文件路径
 * @param highlights Apple Books 中的高亮信息
 */
export async function parseEpub(epubPath: string, highlights?: IHighlight[]): Promise<EpubParseResult> {
  const zip = await loadEpub(epubPath);

  // 解析元数据
  const opfPath = await getOpfPath(zip);
  const { opf, meta } = await parseOpf(zip, opfPath);

  // 解析目录
  const ncxPath = Object.keys(zip.files).find((k) => k.endsWith('.ncx'));
  if (!ncxPath) {
    throw new Error('未找到 .ncx');
  }
  const tocList = await parseToc(zip, opf, ncxPath);

  // 挂载高亮
  let tocItems: TocItem[] = tocList;
  if (tocList && highlights) {
    tocItems = attachHighlightsToToc(highlights, tocList, opf);
  }

  return {
    meta: meta,
    toc: tocItems,
  };
}

/**
 * 获取 EPUB 封面图像
 * @param epubPath EPUB 文件路径
 * @param coverHref 封面图像的 href
 * @param toDirPath 封面图像保存的目录路径
 * @param toFileName 封面图像保存的文件名
 * @returns 封面图像名称
 */
export async function copyCoverImageFromEpub(epubPath: string, coverHref: string, toDirPath: string, toFileName: string): Promise<string> {
  const zip = await loadEpub(epubPath);
  const coverFile = zip.file(coverHref);
  if (!coverFile) {
    return '';
  }

  const coverData = await coverFile.async('nodebuffer');

  const extension = coverHref.split('.').pop()?.toLowerCase();
  const coverFileFullName = `${toFileName}.${extension}`;
  const destPath = path.join(toDirPath, coverFileFullName);

  // 确保目标目录存在
  if (!fs.existsSync(toDirPath)) {
    fs.mkdirSync(toDirPath, { recursive: true });
  }

  // 写入文件
  fs.writeFileSync(destPath, coverData);

  return coverFileFullName;
}

// ---------- 工具 ----------
const getText = (n: Node | null) => n?.textContent?.trim() ?? '';
const getAttr = (n: Node | null, att: string) => (n as Element)?.getAttribute(att) ?? '';

// ---------- 1. 解压 ----------
async function loadEpub(filePath: string) {
  const buf = fs.readFileSync(filePath);
  return new JSZip().loadAsync(buf);
}

// ---------- 2. 读 container.xml → opf 路径 ----------
async function getOpfPath(zip: JSZip) {
  const str = await zip.file('META-INF/container.xml')!.async('text');
  const doc = new dom().parseFromString(str, 'text/xml');
  return getAttr(doc.getElementsByTagName('rootfile')[0], 'full-path');
}

// ---------- 3. 解析 .opf ----------
async function parseOpf(zip: JSZip, opfPath: string): Promise<{ opf: Opf; meta: EpubMeta }> {
  const opfText = await zip.file(opfPath)!.async('text');
  const doc = new dom().parseFromString(opfText, 'text/xml');
  const dir = path.dirname(opfPath);

  /* ===== 1. 原有 manifest & spine ===== */
  const manifest = new Map<string, { href: string; mediaType: string }>();
  Array.from(doc.getElementsByTagName('item')).forEach((it: Element) => {
    const id = it.getAttribute('id')!;
    manifest.set(id, {
      href: path.posix.join(dir, it.getAttribute('href')!),
      mediaType: it.getAttribute('media-type')!,
    });
  });
  const spine = Array.from(doc.getElementsByTagName('itemref')).map((it: Element) => it.getAttribute('idref')!);

  /* ===== 2. 元数据 ===== */
  const $ = (tag: string) => getText(doc.getElementsByTagName(tag)[0] || null);
  const meta: EpubMeta = {
    title: $('dc:title'),
    creator: $('dc:creator'),
    publisher: $('dc:publisher'),
    date: $('dc:date'),
    language: $('dc:language'),
    description: $('dc:description'),
    isbn: '',
    coverHref: '',
  };

  // ISBN 可能带 scheme
  const idNode = Array.from(doc.getElementsByTagName('dc:identifier')).find(
    (n) => n.getAttribute('opf:scheme') === 'ISBN' || /^(97[89])?\d{9}[\dX]$/i.test(getText(n))
  );
  if (idNode) {
    meta.isbn = getText(idNode);
  }

  // 封面：先找 cover 的 id，再回 manifest 拿 href
  // 改进的查找方式，专门查找 name="cover" 的 meta 标签
  const coverMeta = Array.from(doc.getElementsByTagName('meta')).find((meta) => meta.getAttribute('name') === 'cover');
  const coverId =
    coverMeta?.getAttribute('content') ||
    Array.from(doc.getElementsByTagName('item'))
      .find(it => it.getAttribute('properties')?.includes('cover'))
      ?.getAttribute('id') ||
    'cover';
  if (coverId) {
    const coverItem = manifest.get(coverId);
    if (coverItem) {
      meta.coverHref = path.posix.join(dir, coverItem.href);
    }
  }

  return { opf: { manifest, spine }, meta };
}

// ---------- 4. 解析 .ncx → 扁平层级目录 ----------
async function parseToc(zip: JSZip, opf: Opf, ncxPath: string): Promise<TocItem[]> {
  const ncxText = await zip.file(ncxPath)!.async('text');
  const doc = new dom().parseFromString(ncxText, 'text/xml');
  const dir = path.dirname(ncxPath);

  const html2idx = new Map<string, number>();
  opf.spine.forEach((id, idx) => {
    const href = opf.manifest.get(id)!.href;
    html2idx.set(path.basename(href), idx);
  });

  const res: TocItem[] = [];

  /** 只遍历当前节点的「直接」navPoint 子节点 */
  function walk(parent: Element, depth: number) {
    // ① 先拿 navMap 或当前节点的「直接子 navPoint」
    const kids = Array.from(parent.childNodes).filter((n) => n.nodeType === 1 && (n as Element).tagName === 'navPoint') as Element[];

    kids.forEach((nav: Element) => {
      const lbl = getText(nav.getElementsByTagName('navLabel')[0].getElementsByTagName('text')[0]);
      const href = getAttr(nav.getElementsByTagName('content')[0], 'src');
      const src = path.posix.join(dir, href.split('#')[0]);
      const order = html2idx.get(path.basename(src)) ?? Infinity;
      res.push({ title: lbl, href, src, order, level: depth });

      // ② 继续递归处理直接子节点
      walk(nav, depth + 1);
    });
  }

  const navMap = doc.getElementsByTagName('navMap')[0];
  walk(navMap, 1);

  //res.sort((a, b) => a.order - b.order);
  return res;
}

// ---------- 5. 高亮匹配 ----------
/** 把高亮挂到目录节点 */
function attachHighlightsToToc(highlights: IHighlight[], tocList: TocItem[], opf: Opf): TocItem[] {
  // 判断目录中是否有相同 order 的项
  const hasSameOrder = tocList.some((item, idx) => {
    const next = tocList[idx + 1];
    return next && item.order === next.order;
  });

  const groups = groupHighlightsBySpine(highlights, opf, hasSameOrder);

  return tocList.map((item) => ({
    ...item,
    highlights: groups.get(getHighlightGroupSign(item.order, item.title, hasSameOrder)) ?? [],
  }));
}

/**
 * 获取高亮分组的标识符
 * 前面解析的 tocList 中，目录项的 order 属性可能重复，Apple Books 数据库中高亮的地址使用的是大的章节
 * Apple Books 的高亮记录有时候拿不到所属的章节，所以能不使用章节标题就不使用
 */
function getHighlightGroupSign(order: number, title: string, hasSameOrder: boolean): string {
  if (hasSameOrder) {
    return `${order}_${title}`;
  }
  return `${order}`;
}

/** 高亮分组 */
function groupHighlightsBySpine(highlights: IHighlight[], opf: Opf, hasSameOrder: boolean): Map<string, IHighlight[]> {
  const map = new Map<string, IHighlight[]>();
  highlights.forEach((h) => {
    const idx = cfiToSpineIndex(h.highlightLocation, opf);
    if (idx == null || idx < 0) {
      return;
    }
    const chapterSign = getHighlightGroupSign(idx, h.chapter, hasSameOrder);
    if (!map.has(chapterSign)) {
      map.set(chapterSign, []);
    }
    map.get(chapterSign)?.push(h);
  });

  // 对每个分组内的高亮按CFI顺序排序
  map.forEach((highlightsList) => {
    highlightsList.sort((a, b) => {
      // 比较两个CFI字符串的顺序
      return compareCFIs(a.highlightLocation, b.highlightLocation);
    });
  });

  return map;
}

/** 把 CFI 转成 spine 索引 */
function cfiToSpineIndex(cfi: string, opf: Opf): number | null {
  // 1. 去掉前缀
  const body = cfi.replace(/^epubcfi\(/, '').replace(/\)$/, '');
  // 2. 取 ! 之前部分
  const pkgPart = body.split('!')[0];
  // 3. 找第一个带 [] 的步进
  const m = pkgPart.match(/\[(.+?)\]/);
  if (!m) {
    return null;
  }
  const idref = m[1];
  return opf.spine.indexOf(idref);
}

/**
 * 比较两个EPUB CFI的位置顺序
 * @param cfi1 第一个CFI
 * @param cfi2 第二个CFI
 * @returns 如果cfi1在cfi2之前返回负数，相同位置返回0，之后返回正数
 */
function compareCFIs(cfi1: string, cfi2: string): number {
  // 移除epubcfi()包装
  const body1 = cfi1.replace(/^epubcfi\(/, '').replace(/\)$/, '');
  const body2 = cfi2.replace(/^epubcfi\(/, '').replace(/\)$/, '');

  // 分解为路径部分和字符偏移部分
  const [path1, offset1 = ''] = body1.split(':');
  const [path2, offset2 = ''] = body2.split(':');

  // 按路径比较
  const pathComparison = compareCFIPaths(path1, path2);
  if (pathComparison !== 0) {
    return pathComparison;
  }

  // 路径相同时按字符偏移比较
  const offsetNum1 = parseInt(offset1) || 0;
  const offsetNum2 = parseInt(offset2) || 0;

  return offsetNum1 - offsetNum2;
}

/**
 * 比较两个CFI路径部分
 */
function compareCFIPaths(path1: string, path2: string): number {
  // 分割为步骤数组
  const steps1 = path1.split(/[[\]/]/).filter((step) => step.length > 0);
  const steps2 = path2.split(/[[\]/]/).filter((step) => step.length > 0);

  // 逐个比较每一步
  const minLength = Math.min(steps1.length, steps2.length);

  for (let i = 0; i < minLength; i++) {
    const step1 = parseInt(steps1[i]);
    const step2 = parseInt(steps2[i]);

    // 如果其中一个是NaN（非数字），则按字典序比较
    if (Number.isNaN(step1) || Number.isNaN(step2)) {
      if (steps1[i] < steps2[i]) {
        return -1;
      }
      if (steps1[i] > steps2[i]) {
        return 1;
      }
      continue;
    }

    // 数字比较
    const diff = step1 - step2;
    if (diff !== 0) {
      return diff;
    }
  }
  
  // 如果前面都相同，长度短的在前
  return steps1.length - steps2.length;
}
