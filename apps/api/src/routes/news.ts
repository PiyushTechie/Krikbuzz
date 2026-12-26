import { Router } from 'express';
export interface NewsArticle {
    title: string;
    link: string;
    pubDate: string;
    source: string;
}
const RSS_URL = 'https://feeds.bbci.co.uk/sport/cricket/rss.xml';
const CACHE_TTL_MS = 10 * 60 * 1000;
let cache: {
    fetchedAt: number;
    articles: NewsArticle[];
} | null = null;
function decodeXml(str: string): string {
    return str
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();
}
function parseRssItems(xml: string): NewsArticle[] {
    const items: NewsArticle[] = [];
    const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
    for (const match of itemMatches) {
        const block = match[1];
        const title = decodeXml(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '');
        const link = decodeXml(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '');
        const pubDate = decodeXml(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '');
        if (title && link) {
            items.push({ title, link, pubDate, source: 'BBC Sport Cricket' });
        }
        if (items.length >= 10)
            break;
    }
    return items;
}
export const newsRouter: Router = Router();
newsRouter.get('/', async (_req, res) => {
    if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
        res.status(200).json({ articles: cache.articles });
        return;
    }
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const response = await fetch(RSS_URL, {
            signal: controller.signal,
            headers: { 'User-Agent': 'KrikbuzzLive/1.0' },
        });
        clearTimeout(timer);
        if (!response.ok) {
            throw new Error(`RSS HTTP ${response.status}`);
        }
        const xml = await response.text();
        const articles = parseRssItems(xml);
        if (articles.length > 0) {
            cache = { fetchedAt: Date.now(), articles };
            res.status(200).json({ articles });
            return;
        }
    }
    catch {
        if (cache) {
            res.status(200).json({ articles: cache.articles });
            return;
        }
    }
    res.status(200).json({ articles: [] });
});
