import { Router } from 'express';
const PLAYER_WIKI_MAP: Record<string, string> = {
    'R. Sharma': 'Rohit_Sharma',
    'S. Gill': 'Shubman_Gill',
    'V. Kohli': 'Virat_Kohli',
    'S. Yadav': 'Suryakumar_Yadav',
    'H. Pandya': 'Hardik_Pandya',
    'R. Jadeja': 'Ravindra_Jadeja',
    'K. Rahul': 'KL_Rahul',
    'A. Patel': 'Axar_Patel',
    'J. Bumrah': 'Jasprit_Bumrah',
    'M. Shami': 'Mohammed_Shami',
    'K. Yadav': 'Kuldeep_Yadav',
    'R. Pant': 'Rishabh_Pant',
    'A. Singh': 'Arshdeep_Singh',
    'M. Siraj': 'Mohammed_Siraj',
    'G. Gambhir': 'Gautam_Gambhir',
    'T. Head': 'Travis_Head',
    'D. Warner': 'David_Warner_(cricketer)',
    'M. Marsh': 'Mitchell_Marsh',
    'S. Smith': 'Steve_Smith_(cricketer)',
    'G. Maxwell': 'Glenn_Maxwell',
    'M. Stoinis': 'Marcus_Stoinis',
    'J. Inglis': 'Josh_Inglis',
    'P. Cummins': 'Pat_Cummins',
    'M. Starc': 'Mitchell_Starc',
    'A. Zampa': 'Adam_Zampa',
    'J. Hazlewood': 'Josh_Hazlewood',
    'M. Wade': 'Matthew_Wade',
    'N. Ellis': 'Nathan_Ellis',
    'T. David': 'Tim_David',
    'A. McDonald': 'Andrew_McDonald_(cricketer)',
};
const photoCache = new Map<string, string | null>();
let allLoaded = false;
async function fetchWikiThumb(slug: string): Promise<string | null> {
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`, {
            signal: controller.signal,
            headers: { 'User-Agent': 'KrikbuzzLive/1.0 (https://github.com)' },
        });
        clearTimeout(timer);
        if (!res.ok)
            return null;
        const data = (await res.json()) as {
            thumbnail?: {
                source?: string;
            };
            originalimage?: {
                source?: string;
            };
        };
        return data.thumbnail?.source ?? null;
    }
    catch {
        return null;
    }
}
export const playersRouter: Router = Router();
playersRouter.get('/photos', async (_req, res) => {
    if (!allLoaded) {
        const entries = Object.entries(PLAYER_WIKI_MAP);
        await Promise.all(entries.map(async ([name, slug]) => {
            if (!photoCache.has(name)) {
                const url = await fetchWikiThumb(slug);
                photoCache.set(name, url);
            }
        }));
        allLoaded = true;
    }
    const photos: Record<string, string> = {};
    for (const [name, url] of photoCache.entries()) {
        if (url)
            photos[name] = url;
    }
    res.status(200).json({ photos });
});
